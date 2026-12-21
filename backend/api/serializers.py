import os
from django.utils import timezone
from rest_framework import serializers
from .models import (
    ACTIVE_QUEUE_STATUSES,
    ALL_STATUSES,
    Booking,
    SLOT_TIMES,
    Service,
    User,
)


def compute_live_queue_metrics(booking: Booking):
    """
    Compute position_in_queue and now_serving freshly from the DB.
    Never stored on the row because queue state changes every minute.
    """
    if booking.service_id is None:
        return {
            "position_in_queue": None,
            "now_serving": None,
            "estimated_wait_minutes": None,
        }

    same_day_active = Booking.objects.filter(
        service_id=booking.service_id,
        booking_date=booking.booking_date,
        status__in=ACTIVE_QUEUE_STATUSES,
    )

    serving_obj = (
        same_day_active.filter(status="serving")
        .order_by("token_number")
        .values_list("token_number", flat=True)
        .first()
    )

    if booking.status in ("booked", "checked_in"):
        ahead_count = same_day_active.filter(
            token_number__lt=booking.token_number
        ).count()
        position = ahead_count + 1
        duration = booking.service.duration_minutes if booking.service else 15
        est_wait = position * duration
    elif booking.status == "serving":
        position = 0
        est_wait = 0
    else:
        position = None
        est_wait = None

    return {
        "position_in_queue": position,
        "now_serving": serving_obj,
        "estimated_wait_minutes": est_wait,
    }


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(required=False, allow_blank=True, default="")

    class Meta:
        model = User
        fields = ["username", "email", "password", "phone"]

    def validate_username(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Username is required.")
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("A user with that username already exists.")
        return value

    def create(self, validated_data):
        # Always create citizen accounts via public registration.
        return User.objects.create_user(
            username=validated_data["username"],
            email=validated_data.get("email", ""),
            password=validated_data["password"],
            phone=validated_data.get("phone", ""),
            user_type="citizen",
        )


class UserProfileSerializer(serializers.ModelSerializer):
    is_staff_member = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "phone",
            "user_type",
            "counter_name",
            "department",
            "is_staff_member",
        ]
        read_only_fields = fields


class PublicServiceSerializer(serializers.ModelSerializer):
    """Public service serializer — intentionally uses camelCase imageUrl."""

    imageUrl = serializers.URLField(source="image_url", read_only=True)
    counter_name = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = [
            "id",
            "name",
            "description",
            "department",
            "category",
            "fee",
            "duration_minutes",
            "capacity_per_slot",
            "rating",
            "imageUrl",
            "mode",
            "is_priority",
            "total_visits",
            "counter_name",
        ]

    def get_counter_name(self, obj):
        if obj.counter and obj.counter.counter_name:
            return obj.counter.counter_name
        return obj.counter.username if obj.counter else ""


class CounterServiceSerializer(serializers.ModelSerializer):
    """Counter staff serializer — intentionally renames imageUrl to image_url."""

    image_url = serializers.URLField(required=False, allow_blank=True, default="")
    counter_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Service
        fields = [
            "id",
            "name",
            "description",
            "department",
            "category",
            "fee",
            "duration_minutes",
            "capacity_per_slot",
            "rating",
            "image_url",
            "mode",
            "is_priority",
            "total_visits",
            "counter_name",
        ]
        read_only_fields = ["id", "total_visits", "counter_name"]

    def get_counter_name(self, obj):
        if obj.counter and obj.counter.counter_name:
            return obj.counter.counter_name
        return obj.counter.username if obj.counter else ""

    def validate_fee(self, value):
        if value < 0:
            raise serializers.ValidationError("Fee cannot be negative.")
        return value

    def validate_duration_minutes(self, value):
        if value <= 0 or value > 240:
            raise serializers.ValidationError("Duration must be between 1 and 240 minutes.")
        return value

    def validate_capacity_per_slot(self, value):
        if value <= 0 or value > 100:
            raise serializers.ValidationError("Capacity per slot must be between 1 and 100.")
        return value

    def validate_rating(self, value):
        if value < 1.0 or value > 5.0:
            raise serializers.ValidationError("Rating must be between 1.0 and 5.0.")
        return value

    def create(self, validated_data):
        if not validated_data.get("image_url"):
            default_frontend = (
                "https://queuewise-1ezz.vercel.app"
                if os.getenv("VERCEL")
                else "http://localhost:3000"
            )
            image_base = f"{os.getenv('PUBLIC_FRONTEND_URL', default_frontend).rstrip('/')}/images"
            category_images = {
                "Certificates": f"{image_base}/archival-certificate.jpg",
                "Licences": f"{image_base}/licences-permit.jpg",
                "Property & Tax": f"{image_base}/property-tax.jpg",
                "Health Services": f"{image_base}/health-services.jpg",
                "Pension Services": f"{image_base}/senior-citizen-id.jpg",
            }
            validated_data["image_url"] = category_images.get(
                validated_data.get("category"),
                f"{image_base}/archival-certificate.jpg",
            )
        return super().create(validated_data)


class BookingCreateSerializer(serializers.Serializer):
    """
    Only reads the fields the citizen is allowed to submit.
    Server-owned fields like token_number, fee_charged, and status are ignored.
    """

    service = serializers.IntegerField()
    booking_date = serializers.DateField()
    slot_time = serializers.CharField(max_length=5)
    visitor_name = serializers.CharField(max_length=150)
    visitor_phone = serializers.CharField(max_length=30)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_booking_date(self, value):
        today = timezone.localdate()
        if value < today:
            raise serializers.ValidationError("Booking date cannot be in the past.")
        return value

    def validate_slot_time(self, value):
        value = value.strip()
        if value not in SLOT_TIMES:
            raise serializers.ValidationError(
                f"Invalid slot time. Choose one of: {', '.join(SLOT_TIMES)}."
            )
        return value

    def validate_visitor_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Visitor name is required.")
        return value

    def validate_visitor_phone(self, value):
        value = value.strip()
        digits = "".join(ch for ch in value if ch.isdigit())
        if len(digits) < 7 or len(digits) > 15:
            raise serializers.ValidationError("Enter a valid phone number.")
        return value


class BookingSerializer(serializers.ModelSerializer):
    can_cancel = serializers.BooleanField(read_only=True)
    position_in_queue = serializers.SerializerMethodField()
    now_serving = serializers.SerializerMethodField()
    estimated_wait_minutes = serializers.SerializerMethodField()
    duration_minutes = serializers.SerializerMethodField()
    counter_name = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = [
            "id",
            "service",
            "service_name",
            "service_department",
            "counter_name",
            "duration_minutes",
            "booking_date",
            "slot_time",
            "token_number",
            "status",
            "fee_charged",
            "visitor_name",
            "visitor_phone",
            "notes",
            "booked_at",
            "served_at",
            "can_cancel",
            "position_in_queue",
            "now_serving",
            "estimated_wait_minutes",
        ]
        read_only_fields = fields

    def _metrics(self, obj):
        cache_attr = f"_live_metrics_{obj.pk}"
        if not hasattr(self, cache_attr):
            setattr(self, cache_attr, compute_live_queue_metrics(obj))
        return getattr(self, cache_attr)

    def get_position_in_queue(self, obj):
        return self._metrics(obj)["position_in_queue"]

    def get_now_serving(self, obj):
        return self._metrics(obj)["now_serving"]

    def get_estimated_wait_minutes(self, obj):
        return self._metrics(obj)["estimated_wait_minutes"]

    def get_duration_minutes(self, obj):
        return obj.service.duration_minutes if obj.service else None

    def get_counter_name(self, obj):
        if obj.service and obj.service.counter:
            return obj.service.counter.counter_name or obj.service.counter.username
        return ""


class CounterQueueSerializer(BookingSerializer):
    next_status = serializers.CharField(read_only=True, allow_null=True)
    can_no_show = serializers.BooleanField(read_only=True)

    class Meta(BookingSerializer.Meta):
        fields = BookingSerializer.Meta.fields + [
            "next_status",
            "can_no_show",
        ]
        read_only_fields = fields


class BookingStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=ALL_STATUSES)
