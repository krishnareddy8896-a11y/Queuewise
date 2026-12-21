from django.contrib.auth.models import AbstractUser
from django.db import models

# Exactly eight time windows — there is no 13:00 slot (centre closes for lunch).
SLOT_TIMES = [
    "09:00",
    "10:00",
    "11:00",
    "12:00",
    "14:00",
    "15:00",
    "16:00",
    "17:00",
]

DEPARTMENTS = [
    "Health",
    "Municipal",
    "Revenue",
    "Social Welfare",
    "Transport",
]

CATEGORIES = [
    "Certificates",
    "Licences",
    "Property & Tax",
    "Health Services",
    "Pension Services",
]

MODES = [
    "In Person",
    "Online",
]

ALL_STATUSES = [
    "booked",
    "checked_in",
    "serving",
    "served",
    "no_show",
    "cancelled",
]

ACTIVE_QUEUE_STATUSES = ["booked", "checked_in", "serving"]
EXCLUDED_FROM_QUEUE_STATUSES = ["cancelled", "no_show"]

NEXT_STATUS_MAP = {
    "booked": "checked_in",
    "checked_in": "serving",
    "serving": "served",
    "served": None,
    "no_show": None,
    "cancelled": None,
}

ALLOWED_TRANSITIONS = {
    "booked": ("checked_in", "no_show"),
    "checked_in": ("serving", "no_show"),
    "serving": ("served",),
    "served": (),
    "no_show": (),
    "cancelled": (),
}


class User(AbstractUser):
    USER_TYPE_CHOICES = [
        ("citizen", "Citizen"),
        ("staff", "Staff"),
    ]

    user_type = models.CharField(
        max_length=20,
        choices=USER_TYPE_CHOICES,
        default="citizen",
    )
    phone = models.CharField(max_length=30, blank=True, default="")
    counter_name = models.CharField(max_length=100, blank=True, default="")
    department = models.CharField(max_length=100, blank=True, default="")

    @property
    def is_staff_member(self) -> bool:
        return self.user_type == "staff"

    def __str__(self) -> str:
        return f"{self.username} ({self.user_type})"


class Service(models.Model):
    CATEGORY_CHOICES = [(c, c) for c in CATEGORIES]
    DEPARTMENT_CHOICES = [(d, d) for d in DEPARTMENTS]
    MODE_CHOICES = [(m, m) for m in MODES]

    name = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    department = models.CharField(max_length=100, choices=DEPARTMENT_CHOICES)
    category = models.CharField(max_length=100, choices=CATEGORY_CHOICES)
    fee = models.DecimalField(max_digits=10, decimal_places=2)
    duration_minutes = models.PositiveIntegerField(default=15)
    capacity_per_slot = models.PositiveIntegerField(default=8)
    rating = models.FloatField(default=4.0)
    image_url = models.URLField(max_length=500, blank=True, default="")
    mode = models.CharField(max_length=30, choices=MODE_CHOICES, default="In Person")
    is_priority = models.BooleanField(default=False)
    total_visits = models.PositiveIntegerField(default=0)
    counter = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="services",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]

    def __str__(self) -> str:
        return f"{self.name} ({self.department})"


class Booking(models.Model):
    STATUS_CHOICES = [(s, s.replace("_", " ").title()) for s in ALL_STATUSES]
    SLOT_CHOICES = [(s, s) for s in SLOT_TIMES]

    service = models.ForeignKey(
        Service,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bookings",
    )
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="bookings",
    )
    booking_date = models.DateField()
    slot_time = models.CharField(max_length=5, choices=SLOT_CHOICES)
    token_number = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="booked",
    )
    # Snapshots taken at booking time so future edits/withdrawals never rewrite history.
    fee_charged = models.DecimalField(max_digits=10, decimal_places=2)
    service_name = models.CharField(max_length=200)
    service_department = models.CharField(max_length=100)

    visitor_name = models.CharField(max_length=150)
    visitor_phone = models.CharField(max_length=30)
    notes = models.TextField(blank=True, default="")

    booked_at = models.DateTimeField(auto_now_add=True)
    served_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ("service", "booking_date", "token_number")
        ordering = ["-booked_at", "-id"]

    @property
    def can_cancel(self) -> bool:
        return self.status in ("booked", "checked_in")

    @property
    def next_status(self):
        return NEXT_STATUS_MAP.get(self.status)

    @property
    def can_no_show(self) -> bool:
        return self.status in ("booked", "checked_in")

    def __str__(self) -> str:
        return f"Token #{self.token_number} — {self.service_name} ({self.booking_date} {self.slot_time})"
