from datetime import timedelta
from decimal import Decimal
import os
import random

from django.core.management.base import BaseCommand
from django.core.management.color import no_style
from django.db import connection, transaction
from django.utils import timezone

from api.models import Booking, SLOT_TIMES, Service, User

PRIORITY_IDS = {4, 18, 25, 33, 45, 51}

_DEFAULT_FRONTEND_URL = (
    "https://queuewise-1ezz.vercel.app" if os.getenv("VERCEL") else "http://localhost:3000"
)
IMAGE_BASE = f"{os.getenv('PUBLIC_FRONTEND_URL', _DEFAULT_FRONTEND_URL).rstrip('/')}/images"

# Exact realistic civic certificate & desk photo per service (served from frontend/public/images).
SERVICE_IMAGES = {
    # Certificates (15)
    1: f"{IMAGE_BASE}/income-certificate.jpg",
    2: f"{IMAGE_BASE}/domicile-certificate.jpg",
    3: f"{IMAGE_BASE}/birth-certificate.jpg",
    4: f"{IMAGE_BASE}/birth-certificate.jpg",
    5: f"{IMAGE_BASE}/archival-certificate.jpg",
    6: f"{IMAGE_BASE}/marriage-certificate.jpg",
    7: f"{IMAGE_BASE}/archival-certificate.jpg",
    8: f"{IMAGE_BASE}/domicile-certificate.jpg",
    9: f"{IMAGE_BASE}/income-certificate.jpg",
    10: f"{IMAGE_BASE}/legal-heir-noc.jpg",
    11: f"{IMAGE_BASE}/property-tax.jpg",
    12: f"{IMAGE_BASE}/archival-certificate.jpg",
    13: f"{IMAGE_BASE}/legal-heir-noc.jpg",
    14: f"{IMAGE_BASE}/senior-citizen-id.jpg",
    15: f"{IMAGE_BASE}/medical-certificate.jpg",
    # Licences (14)
    25: f"{IMAGE_BASE}/income-certificate.jpg",
    26: f"{IMAGE_BASE}/medical-certificate.jpg",
    27: f"{IMAGE_BASE}/medical-certificate.jpg",
    28: f"{IMAGE_BASE}/legal-heir-noc.jpg",
    # Property & Tax (13)
    34: f"{IMAGE_BASE}/legal-heir-noc.jpg",
    39: f"{IMAGE_BASE}/income-certificate.jpg",
    42: f"{IMAGE_BASE}/licences-permit.jpg",
    # Health Services (12)
    47: f"{IMAGE_BASE}/medical-certificate.jpg",
    49: f"{IMAGE_BASE}/senior-citizen-id.jpg",
    50: f"{IMAGE_BASE}/archival-certificate.jpg",
    54: f"{IMAGE_BASE}/licences-permit.jpg",
    # Pension Services (2)
    55: f"{IMAGE_BASE}/senior-citizen-id.jpg",
    56: f"{IMAGE_BASE}/archival-certificate.jpg",
}

CATEGORY_DEFAULT_IMAGES = {
    "Certificates": f"{IMAGE_BASE}/archival-certificate.jpg",
    "Licences": f"{IMAGE_BASE}/licences-permit.jpg",
    "Property & Tax": f"{IMAGE_BASE}/property-tax.jpg",
    "Health Services": f"{IMAGE_BASE}/health-services.jpg",
    "Pension Services": f"{IMAGE_BASE}/senior-citizen-id.jpg",
}


def image_url_for(sid, category):
    return SERVICE_IMAGES.get(sid, CATEGORY_DEFAULT_IMAGES.get(category, f"{IMAGE_BASE}/archival-certificate.jpg"))

# Exact 54 services:
# 1..15  -> Certificates (15)      [priority: 4]
# 16..29 -> Licences (14)          [priority: 18, 25]
# 30..42 -> Property & Tax (13)    [priority: 33]
# 43..54 -> Health Services (12)   [priority: 45, 51]
# 55..56 -> Pension Services (2)
SEED_SERVICES = [
    # --- Certificates (15) ---
    (1, "Income Certificate — annual renewal", "Revenue", "Certificates", "100.00", 15, 8, 4.4, "In Person"),
    (2, "Domicile Certificate — state residency", "Revenue", "Certificates", "120.00", 20, 8, 4.1, "In Person"),
    (3, "Birth Certificate — new application", "Revenue", "Certificates", "150.00", 15, 8, 4.3, "In Person"),
    (4, "Urgent Birth & Death Certificate — Fast Track", "Municipal", "Certificates", "350.00", 10, 6, 4.8, "In Person"),
    (5, "Death Certificate — certified copy", "Municipal", "Certificates", "100.00", 15, 8, 4.5, "Online"),
    (6, "Marriage Registration Certificate", "Municipal", "Certificates", "250.00", 30, 6, 4.6, "In Person"),
    (7, "Caste Certificate — verification & issue", "Social Welfare", "Certificates", "50.00", 20, 8, 3.9, "In Person"),
    (8, "Community Status Certificate", "Social Welfare", "Certificates", "50.00", 20, 8, 3.8, "Online"),
    (9, "Non-Creamy Layer Certificate", "Social Welfare", "Certificates", "75.00", 20, 8, 4.0, "In Person"),
    (10, "Legal Heir Certificate", "Revenue", "Certificates", "300.00", 30, 6, 4.2, "In Person"),
    (11, "Revenue Record Extract — certified copy", "Municipal", "Certificates", "90.00", 15, 10, 4.1, "Online"),
    (12, "Character & Conduct Certificate", "Municipal", "Certificates", "125.00", 15, 8, 4.3, "Online"),
    (13, "No Objection Certificate — local body", "Municipal", "Certificates", "200.00", 20, 8, 3.7, "In Person"),
    (14, "Senior Citizen Identity Certificate", "Social Welfare", "Certificates", "0.00", 10, 10, 4.9, "In Person"),
    (15, "Disability Assessment Certificate", "Health", "Certificates", "0.00", 30, 6, 4.7, "In Person"),

    # --- Licences (14) ---
    (16, "Learner's Driving Licence", "Transport", "Licences", "200.00", 20, 8, 4.2, "In Person"),
    (17, "Permanent Driving Licence — renewal", "Transport", "Licences", "400.00", 20, 8, 4.5, "In Person"),
    (18, "Commercial Driving Permit — Priority Desk", "Transport", "Licences", "750.00", 15, 6, 4.6, "In Person"),
    (19, "International Driving Permit", "Transport", "Licences", "1000.00", 30, 6, 4.4, "In Person"),
    (20, "Two-Wheeler Registration Transfer", "Transport", "Licences", "350.00", 20, 8, 3.9, "In Person"),
    (21, "Duplicate Vehicle RC Issue", "Transport", "Licences", "300.00", 15, 8, 4.0, "Online"),
    (22, "Trade Licence — new retail shop", "Municipal", "Licences", "600.00", 30, 6, 3.6, "In Person"),
    (23, "Trade Licence — annual renewal", "Municipal", "Licences", "450.00", 15, 8, 4.1, "Online"),
    (24, "Street Vendor Registration Permit", "Municipal", "Licences", "100.00", 15, 10, 4.3, "In Person"),
    (25, "Revenue Stamp Vendor Licence — Priority", "Revenue", "Licences", "800.00", 20, 6, 4.7, "In Person"),
    (26, "Food Safety Hygiene Permit", "Health", "Licences", "500.00", 20, 8, 4.2, "In Person"),
    (27, "Private Clinic Registration Licence", "Health", "Licences", "1200.00", 30, 4, 4.0, "In Person"),
    (28, "Signage & Hoarding Display Permit", "Municipal", "Licences", "550.00", 20, 6, 3.5, "Online"),
    (29, "Vehicle Fitness Renewal Certificate", "Transport", "Licences", "450.00", 20, 8, 4.1, "In Person"),

    # --- Property & Tax (13) ---
    (30, "Property Tax — annual assessment", "Revenue", "Property & Tax", "250.00", 15, 10, 4.2, "Online"),
    (31, "Property Tax — payment & receipt", "Revenue", "Property & Tax", "0.00", 10, 10, 4.6, "Online"),
    (32, "Property Mutation — name transfer", "Revenue", "Property & Tax", "500.00", 30, 6, 3.8, "In Person"),
    (33, "Express Land Title Mutation — Priority", "Revenue", "Property & Tax", "950.00", 20, 4, 4.8, "In Person"),
    (34, "Encumbrance Certificate (EC)", "Revenue", "Property & Tax", "200.00", 15, 8, 4.4, "Online"),
    (35, "Land Survey & Boundary Demarcation", "Revenue", "Property & Tax", "700.00", 30, 4, 3.7, "In Person"),
    (36, "Building Plan Approval Filing", "Municipal", "Property & Tax", "1500.00", 30, 4, 3.4, "In Person"),
    (37, "Occupancy Certificate Inspection", "Municipal", "Property & Tax", "850.00", 30, 6, 3.9, "In Person"),
    (38, "Water & Sewerage Tax Assessment", "Municipal", "Property & Tax", "120.00", 15, 8, 4.3, "Online"),
    (39, "Professional Tax Registration", "Revenue", "Property & Tax", "200.00", 15, 8, 4.5, "Online"),
    (40, "Khata / Assessment Extract Copy", "Municipal", "Property & Tax", "150.00", 15, 10, 4.2, "Online"),
    (41, "Agricultural Land Revenue Assessment", "Revenue", "Property & Tax", "180.00", 20, 8, 4.0, "In Person"),
    (42, "Road Tax Clearance Receipt", "Transport", "Property & Tax", "100.00", 10, 10, 4.4, "Online"),

    # --- Health Services (12) ---
    (43, "Child Immunisation Slot Booking", "Health", "Health Services", "0.00", 15, 10, 4.9, "In Person"),
    (44, "Annual Preventive Health Check-up", "Health", "Health Services", "250.00", 30, 8, 4.6, "In Person"),
    (45, "Maternal Care Consultation — Priority", "Health", "Health Services", "0.00", 20, 6, 4.9, "In Person"),
    (46, "Public Health Card Registration", "Health", "Health Services", "50.00", 15, 10, 4.5, "Online"),
    (47, "Medical Fitness Certificate", "Health", "Health Services", "200.00", 20, 8, 4.3, "In Person"),
    (48, "Blood Donation Camp Appointment", "Health", "Health Services", "0.00", 20, 10, 4.8, "In Person"),
    (49, "Senior Health Screening Pass", "Social Welfare", "Health Services", "0.00", 20, 8, 4.7, "In Person"),
    (50, "Sanitation Inspection Request", "Municipal", "Health Services", "150.00", 20, 6, 3.6, "Online"),
    (51, "Emergency Vaccination Desk — Priority", "Health", "Health Services", "100.00", 10, 6, 4.9, "In Person"),
    (52, "Mental Health Helpline Intake", "Health", "Health Services", "0.00", 30, 6, 4.6, "Online"),
    (53, "Ayush & Wellness Clinic Booking", "Health", "Health Services", "100.00", 20, 8, 4.2, "In Person"),
    (54, "Ambulance Subsidised Pass Renewal", "Social Welfare", "Health Services", "50.00", 15, 8, 4.4, "Online"),

    # --- Pension Services (2) ---
    (55, "Old Age Pension — new application", "Social Welfare", "Pension Services", "0.00", 20, 8, 4.6, "In Person"),
    (56, "Monthly Pension Life Certificate — renewal", "Social Welfare", "Pension Services", "0.00", 15, 10, 4.7, "Online"),
]


class Command(BaseCommand):
    help = "Idempotently seed 54 QueueWise services, test users, and optional sample bookings."

    def add_arguments(self, parser):
        parser.add_argument(
            "--with-bookings",
            action="store_true",
            help="Also seed realistic bookings across the past 7 days including today's live queue.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        with_bookings = options["with_bookings"]
        rng = random.Random(42)

        # Ensure standard test accounts exist (never delete user-registered accounts).
        meera, _ = User.objects.get_or_create(
            username="Meera",
            defaults={
                "email": "meera@example.com",
                "user_type": "citizen",
                "phone": "9876500011",
            },
        )
        meera.user_type = "citizen"
        meera.phone = "9876500011"
        meera.set_password("secret123")
        meera.save()

        arjun, _ = User.objects.get_or_create(
            username="Arjun",
            defaults={
                "email": "arjun@queuewise.local",
                "user_type": "staff",
                "counter_name": "Counter 3",
                "department": "Revenue",
            },
        )
        arjun.user_type = "staff"
        arjun.counter_name = "Counter 3"
        arjun.department = "Revenue"
        arjun.set_password("secret123")
        arjun.save()

        # Additional staff counters so counter isolation is real and verifiable.
        other_staff_specs = [
            ("Priya", "Counter 1", "Municipal"),
            ("Vikram", "Counter 2", "Transport"),
            ("Kavya", "Counter 4", "Health"),
            ("Rohan", "Counter 5", "Social Welfare"),
        ]
        counter_by_dept = {"Revenue": arjun}
        for username, cname, dept in other_staff_specs:
            staff_user, _ = User.objects.get_or_create(
                username=username,
                defaults={
                    "email": f"{username.lower()}@queuewise.local",
                    "user_type": "staff",
                    "counter_name": cname,
                    "department": dept,
                },
            )
            staff_user.user_type = "staff"
            staff_user.counter_name = cname
            staff_user.department = dept
            staff_user.set_password("secret123")
            staff_user.save()
            counter_by_dept[dept] = staff_user

        # Clear previously seeded rows safely.
        seeded_ids = [row[0] for row in SEED_SERVICES]
        Booking.objects.filter(service_id__in=seeded_ids).delete()
        # Also remove any orphaned seeded bookings if running repeatedly
        if with_bookings:
            Booking.objects.filter(user__in=[meera]).delete()
        Service.objects.filter(id__in=seeded_ids).delete()

        # Insert 54 services with explicit IDs so priority desks stay at 4, 18, 25, 33, 45, 51.
        created_services = []
        for sid, name, dept, cat, fee, duration, capacity, rating, mode in SEED_SERVICES:
            is_priority = sid in PRIORITY_IDS
            counter = counter_by_dept[dept]
            description = (
                f"Official city services centre desk for {name}. "
                f"Handled by the {dept} department ({counter.counter_name}). "
                f"Average processing time is {duration} minutes with up to {capacity} citizens per hourly slot. "
                + (
                    "Priority fast-track desk — login required to view details and book."
                    if is_priority
                    else "Please carry a valid government photo ID and relevant supporting documents."
                )
            )
            svc = Service(
                id=sid,
                name=name,
                description=description,
                department=dept,
                category=cat,
                fee=Decimal(fee),
                duration_minutes=duration,
                capacity_per_slot=capacity,
                rating=rating,
                image_url=image_url_for(sid, cat),
                mode=mode,
                is_priority=is_priority,
                total_visits=rng.randint(80, 950),
                counter=counter,
            )
            svc.save()
            created_services.append(svc)

        # Keep PostgreSQL primary-key sequences in sync after inserting explicit service IDs.
        sequence_sql = connection.ops.sequence_reset_sql(no_style(), [Service])
        if sequence_sql:
            with connection.cursor() as cursor:
                for sql in sequence_sql:
                    cursor.execute(sql)

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(created_services)} services "
                f"({len(PRIORITY_IDS)} priority desks at IDs {sorted(PRIORITY_IDS)})."
            )
        )

        if with_bookings:
            self._seed_bookings(created_services, meera, arjun, rng)

    def _seed_bookings(self, services, meera, arjun, rng):
        today = timezone.localdate()
        now = timezone.now()

        # Extra citizen visitors for realistic queues (won't collide with custom registrations)
        demo_citizens = [meera]
        for uname, phone in [
            ("Ravi", "9876500022"),
            ("Ananya", "9876500033"),
            ("Suresh", "9876500044"),
            ("Divya", "9876500055"),
            ("Karthik", "9876500066"),
            ("Neha", "9876500077"),
        ]:
            u, _ = User.objects.get_or_create(
                username=uname,
                defaults={
                    "email": f"{uname.lower()}@example.com",
                    "user_type": "citizen",
                    "phone": phone,
                },
            )
            if not u.password:
                u.set_password("secret123")
                u.save()
            demo_citizens.append(u)

        revenue_services = [s for s in services if s.counter_id == arjun.id]
        other_services = [s for s in services if s.counter_id != arjun.id]

        token_tracker = {}

        def next_token(svc, d):
            key = (svc.id, d)
            token_tracker[key] = token_tracker.get(key, 0) + 1
            return token_tracker[key]

        total_created = 0

        # Seed past 6 days of history for Arjun's Revenue counter so the 7-bar chart is rich.
        # Intentionally leave 2 days sparse/zero or low to demonstrate zero-safe 7-bar rendering.
        for offset in range(6, 0, -1):
            d = today - timedelta(days=offset)
            count_for_day = 0 if offset in (5, 4) else rng.randint(3, 6)
            for _ in range(count_for_day):
                svc = rng.choice(revenue_services)
                citizen = rng.choice(demo_citizens)
                slot = rng.choice(SLOT_TIMES)
                b_status = rng.choices(
                    ["served", "cancelled", "no_show"],
                    weights=[0.75, 0.15, 0.10],
                )[0]
                t_num = next_token(svc, d)
                b = Booking.objects.create(
                    service=svc,
                    user=citizen,
                    booking_date=d,
                    slot_time=slot,
                    token_number=t_num,
                    status=b_status,
                    fee_charged=svc.fee,
                    service_name=svc.name,
                    service_department=svc.department,
                    visitor_name=citizen.username,
                    visitor_phone=citizen.phone or "9876500099",
                    notes="Seeded historical booking.",
                )
                if b_status == "served":
                    Booking.objects.filter(pk=b.pk).update(
                        booked_at=now - timedelta(days=offset, minutes=25),
                        served_at=now - timedelta(days=offset, minutes=7),
                    )
                total_created += 1

        # Seed TODAY's live queue for Arjun's Counter 3 (covers all 6 statuses!).
        # Pick svc #3 (Birth Certificate) as main active queue + svc #1 (Income) + svc #30 (Property Tax)
        svc_birth = next(s for s in revenue_services if s.id == 3)
        svc_income = next(s for s in revenue_services if s.id == 1)
        svc_tax = next(s for s in revenue_services if s.id == 30)

        today_plan = [
            (svc_birth, demo_citizens[1], "09:00", "served", 28, 12),
            (svc_birth, demo_citizens[2], "09:00", "served", 24, 9),
            (svc_birth, demo_citizens[3], "10:00", "no_show", None, None),
            (svc_birth, demo_citizens[4], "10:00", "serving", None, None),
            (svc_birth, demo_citizens[5], "11:00", "checked_in", None, None),
            (svc_birth, meera, "11:00", "booked", None, None),
            (svc_birth, demo_citizens[6], "12:00", "booked", None, None),
            (svc_income, demo_citizens[2], "14:00", "cancelled", None, None),
            (svc_income, meera, "15:00", "booked", None, None),
            (svc_tax, demo_citizens[3], "10:00", "served", 32, 14),
            (svc_tax, demo_citizens[5], "14:00", "checked_in", None, None),
        ]

        for svc, citizen, slot, b_status, booked_ago, served_ago in today_plan:
            t_num = next_token(svc, today)
            b = Booking.objects.create(
                service=svc,
                user=citizen,
                booking_date=today,
                slot_time=slot,
                token_number=t_num,
                status=b_status,
                fee_charged=svc.fee,
                service_name=svc.name,
                service_department=svc.department,
                visitor_name=citizen.username,
                visitor_phone=citizen.phone or "9876500011",
                notes="Please bring original ID proof." if b_status == "booked" else "",
            )
            if b_status == "served" and booked_ago is not None and served_ago is not None:
                Booking.objects.filter(pk=b.pk).update(
                    booked_at=now - timedelta(minutes=booked_ago),
                    served_at=now - timedelta(minutes=served_ago),
                )
            total_created += 1

        # Seed a couple of bookings on other counters so isolation tests see separate queues.
        for svc in other_services[:3]:
            t_num = next_token(svc, today)
            Booking.objects.create(
                service=svc,
                user=demo_citizens[4],
                booking_date=today,
                slot_time="11:00",
                token_number=t_num,
                status="booked",
                fee_charged=svc.fee,
                service_name=svc.name,
                service_department=svc.department,
                visitor_name=demo_citizens[4].username,
                visitor_phone=demo_citizens[4].phone or "9876500055",
                notes="Other counter booking.",
            )
            total_created += 1

        self.stdout.write(
            self.style.SUCCESS(f"Seeded {total_created} sample bookings across 7 days.")
        )
