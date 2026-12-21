from datetime import date, timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Count, Max, Q, Sum
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import NotAuthenticated, NotFound, PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .filters import ServiceFilter
from .models import (
    ALL_STATUSES,
    ALLOWED_TRANSITIONS,
    Booking,
    DEPARTMENTS,
    EXCLUDED_FROM_QUEUE_STATUSES,
    SLOT_TIMES,
    Service,
)
from .permissions import IsStaffMember
from .serializers import (
    BookingCreateSerializer,
    BookingSerializer,
    BookingStatusUpdateSerializer,
    CounterQueueSerializer,
    CounterServiceSerializer,
    PublicServiceSerializer,
    RegisterSerializer,
    UserProfileSerializer,
)


def parse_iso_date(raw_date: str | None) -> date | None:
    """Parse YYYY-MM-DD or return today's local date when omitted. Returns None on invalid."""
    if not raw_date:
        return timezone.localdate()
    try:
        return date.fromisoformat(raw_date)
    except ValueError:
        return None


# ---------------------------------------------------------------------------
# Auth & User Views
# ---------------------------------------------------------------------------


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        # Intentional: creating an account does NOT return a login token.
        return Response(
            {"message": "Account created!"},
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    permission_classes = [AllowAny]


class CustomTokenRefreshView(TokenRefreshView):
    permission_classes = [AllowAny]


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response(
                {"detail": "Refresh token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except TokenError:
            return Response(
                {"detail": "Invalid or expired refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_205_RESET_CONTENT)


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UserProfileSerializer(request.user)
        return Response(serializer.data)


# ---------------------------------------------------------------------------
# Public Service Views
# ---------------------------------------------------------------------------


class ServiceListView(generics.ListAPIView):
    serializer_class = PublicServiceSerializer
    permission_classes = [AllowAny]
    filterset_class = ServiceFilter
    search_fields = ["name", "department"]
    ordering_fields = ["fee", "rating", "duration_minutes", "name", "id", "total_visits"]
    ordering = ["id"]

    def get_queryset(self):
        raw_priority = self.request.query_params.get("is_priority", "").strip().lower()
        asks_priority = raw_priority in ("true", "1", "yes")

        if asks_priority and not self.request.user.is_authenticated:
            raise NotAuthenticated("Authentication required to view priority desks.")

        qs = Service.objects.select_related("counter").all()
        if not self.request.user.is_authenticated:
            qs = qs.filter(is_priority=False)
        return qs


class ServiceDetailView(generics.RetrieveAPIView):
    serializer_class = PublicServiceSerializer
    permission_classes = [AllowAny]

    def get_object(self):
        service = (
            Service.objects.select_related("counter")
            .filter(pk=self.kwargs["pk"])
            .first()
        )
        # Return 404 (not 403) when a visitor opens a priority desk by id,
        # so nobody can enumerate hidden service IDs.
        if service is None or (
            service.is_priority and not self.request.user.is_authenticated
        ):
            raise NotFound("Service not found.")
        return service


class DepartmentListView(APIView):
    """Intentional plain array (NOT wrapped in results)."""

    permission_classes = [AllowAny]

    def get(self, request):
        return Response(sorted(DEPARTMENTS))


class ServiceAvailabilityView(APIView):
    """Intentional plain array of exactly 8 slots (no 13:00 slot)."""

    permission_classes = [AllowAny]

    def get(self, request, pk):
        service = Service.objects.filter(pk=pk).first()
        if service is None or (
            service.is_priority and not self.request.user.is_authenticated
        ):
            raise NotFound("Service not found.")

        target_date = parse_iso_date(request.query_params.get("date"))
        if target_date is None:
            return Response(
                {"date": ["Invalid date format. Use YYYY-MM-DD."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Cancelled bookings release their seat.
        # no_show bookings do NOT release their seat (the slot is already spent).
        slot_counts = dict(
            Booking.objects.filter(service=service, booking_date=target_date)
            .exclude(status="cancelled")
            .values("slot_time")
            .annotate(c=Count("id"))
            .values_list("slot_time", "c")
        )

        capacity = service.capacity_per_slot
        slots = []
        for slot in SLOT_TIMES:
            booked = slot_counts.get(slot, 0)
            available = max(0, capacity - booked)
            is_full = booked >= capacity
            slots.append(
                {
                    "slot_time": slot,
                    "capacity": capacity,
                    "booked": booked,
                    "available": available,
                    "is_full": is_full,
                    "is_available": not is_full,
                }
            )
        return Response(slots)


# ---------------------------------------------------------------------------
# Citizen Booking Views
# ---------------------------------------------------------------------------


class BookingListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = BookingSerializer

    def get_queryset(self):
        return (
            Booking.objects.filter(user=self.request.user)
            .select_related("service", "service__counter")
            .order_by("-booked_at", "-id")
        )

    def create(self, request, *args, **kwargs):
        input_serializer = BookingCreateSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        data = input_serializer.validated_data

        service_id = data["service"]
        booking_date = data["booking_date"]
        slot_time = data["slot_time"]

        try:
            with transaction.atomic():
                # Lock the service row so concurrent requests cannot race
                # for the last seat OR compute duplicate token numbers.
                service = Service.objects.select_for_update().filter(pk=service_id).first()
                if service is None:
                    raise NotFound("Service not found.")

                # Prevent the same citizen from booking the same slot twice.
                duplicate_exists = (
                    Booking.objects.filter(
                        user=request.user,
                        service=service,
                        booking_date=booking_date,
                        slot_time=slot_time,
                    )
                    .exclude(status="cancelled")
                    .exists()
                )
                if duplicate_exists:
                    return Response(
                        {
                            "slot_time": [
                                "You already have an active booking for this service and time slot."
                            ]
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                # Count occupied seats (exclude ONLY cancelled; no_show keeps the seat spent).
                occupied = (
                    Booking.objects.filter(
                        service=service,
                        booking_date=booking_date,
                        slot_time=slot_time,
                    )
                    .exclude(status="cancelled")
                    .count()
                )
                if occupied >= service.capacity_per_slot:
                    return Response(
                        {
                            "detail": "This time slot is now full. Please pick another slot."
                        },
                        status=status.HTTP_409_CONFLICT,
                    )

                max_token = (
                    Booking.objects.filter(service=service, booking_date=booking_date)
                    .aggregate(m=Max("token_number"))["m"]
                    or 0
                )
                next_token = max_token + 1

                booking = Booking.objects.create(
                    service=service,
                    user=request.user,
                    booking_date=booking_date,
                    slot_time=slot_time,
                    token_number=next_token,
                    status="booked",
                    # Snapshot values from the server — never trust client input.
                    fee_charged=service.fee,
                    service_name=service.name,
                    service_department=service.department,
                    visitor_name=data["visitor_name"],
                    visitor_phone=data["visitor_phone"],
                    notes=data.get("notes", ""),
                )

                # Keep total_visits loosely accurate
                Service.objects.filter(pk=service.pk).update(
                    total_visits=service.total_visits + 1
                )
        except IntegrityError:
            return Response(
                {
                    "detail": "A conflicting booking occurred. Please refresh and try again."
                },
                status=status.HTTP_409_CONFLICT,
            )

        out = BookingSerializer(booking)
        return Response(out.data, status=status.HTTP_201_CREATED)


class BookingDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = BookingSerializer

    def get_object(self):
        booking = (
            Booking.objects.select_related("service", "service__counter")
            .filter(pk=self.kwargs["pk"])
            .first()
        )
        if booking is None:
            raise NotFound("Booking not found.")

        is_owner = booking.user_id == self.request.user.id
        is_counter_owner = (
            self.request.user.is_staff_member
            and booking.service is not None
            and booking.service.counter_id == self.request.user.id
        )
        if not (is_owner or is_counter_owner):
            raise NotFound("Booking not found.")
        return booking


class BookingCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        with transaction.atomic():
            booking = (
                Booking.objects.select_for_update()
                .select_related("service", "service__counter")
                .filter(pk=pk)
                .first()
            )
            if booking is None:
                raise NotFound("Booking not found.")
            if booking.user_id != request.user.id:
                raise PermissionDenied("You may only cancel your own bookings.")

            if not booking.can_cancel:
                readable = booking.status.replace("_", " ")
                return Response(
                    {"detail": f"Cannot cancel a booking that is already {readable}."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            booking.status = "cancelled"
            booking.save(update_fields=["status"])

        return Response(BookingSerializer(booking).data, status=status.HTTP_200_OK)


# ---------------------------------------------------------------------------
# Staff Counter Views (scoped strictly to request.user's own counter)
# ---------------------------------------------------------------------------


class CounterServiceListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsStaffMember]
    serializer_class = CounterServiceSerializer

    def get_queryset(self):
        return (
            Service.objects.filter(counter=self.request.user)
            .select_related("counter")
            .order_by("id")
        )

    def perform_create(self, serializer):
        serializer.save(counter=self.request.user)


class CounterServiceDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAuthenticated, IsStaffMember]
    serializer_class = CounterServiceSerializer

    def get_object(self):
        service = (
            Service.objects.select_related("counter")
            .filter(pk=self.kwargs["pk"])
            .first()
        )
        if service is None:
            raise NotFound("Service not found.")
        if service.counter_id != self.request.user.id:
            raise PermissionDenied("You may only manage services assigned to your counter.")
        return service

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        self.perform_destroy(instance)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CounterQueueListView(APIView):
    """Intentional plain array ordered by token_number. Excludes cancelled & no_show."""

    permission_classes = [IsAuthenticated, IsStaffMember]

    def get(self, request):
        target_date = parse_iso_date(request.query_params.get("date"))
        if target_date is None:
            return Response(
                {"date": ["Invalid date format. Use YYYY-MM-DD."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        qs = (
            Booking.objects.filter(
                service__counter=request.user,
                booking_date=target_date,
            )
            .exclude(status__in=EXCLUDED_FROM_QUEUE_STATUSES)
            .select_related("service", "service__counter")
            .order_by("token_number", "id")
        )
        serializer = CounterQueueSerializer(qs, many=True)
        return Response(serializer.data)


class CounterQueueStatusView(APIView):
    permission_classes = [IsAuthenticated, IsStaffMember]

    def patch(self, request, pk):
        serializer = BookingStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_status = serializer.validated_data["status"]

        with transaction.atomic():
            booking = (
                Booking.objects.select_for_update()
                .select_related("service", "service__counter")
                .filter(pk=pk)
                .first()
            )
            if booking is None:
                raise NotFound("Booking not found.")

            if booking.service is None or booking.service.counter_id != request.user.id:
                raise PermissionDenied("You may only update bookings for your own counter.")

            allowed = ALLOWED_TRANSITIONS.get(booking.status, ())
            if new_status not in allowed:
                current_label = booking.status.replace("_", " ")
                target_label = new_status.replace("_", " ")
                if not allowed:
                    detail = f"Booking is already {current_label} and cannot be updated further."
                else:
                    detail = (
                        f"Cannot move a booking from '{current_label}' to '{target_label}'. "
                        f"Allowed next step: {', '.join(s.replace('_', ' ') for s in allowed)}."
                    )
                return Response({"detail": detail}, status=status.HTTP_400_BAD_REQUEST)

            if new_status == "serving":
                # Lock counter's service row & prevent calling a second token while one is serving.
                Service.objects.select_for_update().get(pk=booking.service_id)
                currently_serving = (
                    Booking.objects.filter(
                        service__counter=request.user,
                        booking_date=booking.booking_date,
                        status="serving",
                    )
                    .exclude(pk=booking.pk)
                    .order_by("token_number")
                    .first()
                )
                if currently_serving is not None:
                    return Response(
                        {
                            "detail": (
                                f"Token #{currently_serving.token_number} "
                                f"({currently_serving.service_name}) is currently being served. "
                                "Complete it before calling the next token."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            booking.status = new_status
            update_fields = ["status"]
            if new_status == "served":
                booking.served_at = timezone.now()
                update_fields.append("served_at")
            booking.save(update_fields=update_fields)

        return Response(CounterQueueSerializer(booking).data, status=status.HTTP_200_OK)


class CounterDashboardView(APIView):
    permission_classes = [IsAuthenticated, IsStaffMember]

    def get(self, request):
        target_date = parse_iso_date(request.query_params.get("date"))
        if target_date is None:
            return Response(
                {"date": ["Invalid date format. Use YYYY-MM-DD."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        counter_services = Service.objects.filter(counter=request.user)
        total_services = counter_services.count()

        day_bookings = Booking.objects.filter(
            service__counter=request.user,
            booking_date=target_date,
        )

        # Status breakdown MUST always include all 6 status keys, including zeros.
        raw_breakdown = dict(
            day_bookings.values("status").annotate(c=Count("id")).values_list("status", "c")
        )
        status_breakdown = {s: raw_breakdown.get(s, 0) for s in ALL_STATUSES}

        total_bookings_today = sum(status_breakdown.values())
        waiting_count = status_breakdown["booked"] + status_breakdown["checked_in"]
        serving_count = status_breakdown["serving"]
        served_today = status_breakdown["served"]

        # revenue_today counts served bookings ONLY — cancelling never moves it.
        revenue_sum = (
            day_bookings.filter(status="served").aggregate(total=Sum("fee_charged"))["total"]
            or Decimal("0.00")
        )
        revenue_today = f"{Decimal(revenue_sum):.2f}"

        # avg_wait_minutes arrives as text just like fees/revenue.
        served_qs = day_bookings.filter(status="served", served_at__isnull=False)
        wait_minutes = []
        for b in served_qs.only("booked_at", "served_at"):
            diff = (b.served_at - b.booked_at).total_seconds() / 60.0
            if diff >= 0:
                wait_minutes.append(min(diff, 240.0))

        if wait_minutes:
            avg_wait = Decimal(str(round(sum(wait_minutes) / len(wait_minutes), 2)))
        else:
            avg_wait = Decimal("0.00")
        avg_wait_minutes = f"{avg_wait:.2f}"

        # Daily trend MUST always have 7 entries, even if days are zero.
        daily_trend = []
        start_date = target_date - timedelta(days=6)
        trend_rows = (
            Booking.objects.filter(
                service__counter=request.user,
                booking_date__gte=start_date,
                booking_date__lte=target_date,
            )
            .values("booking_date")
            .annotate(
                booked=Count("id", filter=~Q(status="cancelled")),
                served=Count("id", filter=Q(status="served")),
            )
        )
        trend_map = {
            row["booking_date"]: {"booked": row["booked"], "served": row["served"]}
            for row in trend_rows
        }
        for i in range(7):
            d = start_date + timedelta(days=i)
            entry = trend_map.get(d, {"booked": 0, "served": 0})
            daily_trend.append(
                {
                    "date": d.isoformat(),
                    "label": d.strftime("%a"),
                    "booked": entry["booked"],
                    "served": entry["served"],
                }
            )

        # Busiest slots (non-cancelled)
        busiest_slots = list(
            day_bookings.exclude(status="cancelled")
            .values("slot_time")
            .annotate(count=Count("id"))
            .order_by("-count", "slot_time")[:5]
        )

        # Busiest services (non-cancelled)
        busiest_services = list(
            day_bookings.exclude(status="cancelled")
            .values("service_id", "service_name")
            .annotate(count=Count("id"))
            .order_by("-count", "service_name")[:5]
        )

        return Response(
            {
                "date": target_date.isoformat(),
                "total_services": total_services,
                "total_bookings_today": total_bookings_today,
                "waiting_count": waiting_count,
                "serving_count": serving_count,
                "served_today": served_today,
                "avg_wait_minutes": avg_wait_minutes,
                "revenue_today": revenue_today,
                "status_breakdown": status_breakdown,
                "daily_trend": daily_trend,
                "busiest_slots": busiest_slots,
                "busiest_services": busiest_services,
            }
        )
