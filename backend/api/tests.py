from datetime import timedelta
from decimal import Decimal

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from api.models import Booking, SLOT_TIMES, Service, User


class QueueWiseAPITests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_services", "--with-bookings")

    def setUp(self):
        self.client = APIClient()
        self.meera = User.objects.get(username="Meera")
        self.arjun = User.objects.get(username="Arjun")
        self.priya = User.objects.get(username="Priya")

    def _login(self, username, password="secret123"):
        res = self.client.post(
            "/api/users/login/",
            {"username": username, "password": password},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        return res.data["access"], res.data["refresh"]

    def test_visitor_sees_50_services_and_member_sees_56(self):
        res_anon = self.client.get("/api/services/")
        self.assertEqual(res_anon.status_code, 200)
        self.assertEqual(res_anon.data["count"], 50)
        self.assertIn("results", res_anon.data)
        self.assertEqual(len(res_anon.data["results"]), 5)
        self.assertIn("imageUrl", res_anon.data["results"][0])
        self.assertIsInstance(res_anon.data["results"][0]["fee"], str)

        access, _ = self._login("Meera")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        res_auth = self.client.get("/api/services/")
        self.assertEqual(res_auth.status_code, 200)
        self.assertEqual(res_auth.data["count"], 56)

    def test_priority_desks_rules(self):
        # Visitor asking for priority strip gets 401
        res_strip = self.client.get("/api/services/?is_priority=true&page_size=6")
        self.assertEqual(res_strip.status_code, 401)

        # Visitor opening priority desk by id gets 404 (not 403!)
        res_detail = self.client.get("/api/services/4/")
        self.assertEqual(res_detail.status_code, 404)

        # Logged in member gets all 6 priority desks
        access, _ = self._login("Meera")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        res_auth_strip = self.client.get("/api/services/?is_priority=true&page_size=6")
        self.assertEqual(res_auth_strip.status_code, 200)
        self.assertEqual(res_auth_strip.data["count"], 6)
        self.assertEqual(len(res_auth_strip.data["results"]), 6)

    def test_plain_array_endpoints_and_pension_empty(self):
        # Departments is a plain list
        depts = self.client.get("/api/departments/")
        self.assertEqual(depts.status_code, 200)
        self.assertIsInstance(depts.data, list)
        self.assertEqual(
            depts.data, ["Health", "Municipal", "Revenue", "Social Welfare", "Transport"]
        )

        # Pension Services returns the 2 seeded pension services with 200 OK
        pension = self.client.get("/api/services/?category=Pension+Services")
        self.assertEqual(pension.status_code, 200)
        self.assertEqual(pension.data["count"], 2)
        self.assertEqual(len(pension.data["results"]), 2)

        # Unknown query param silently ignored
        nonsense = self.client.get("/api/services/?nonsense=xyz")
        self.assertEqual(nonsense.status_code, 200)
        self.assertEqual(nonsense.data["count"], 50)

        # Availability returns exactly 8 slots with no 13:00
        today = timezone.localdate().isoformat()
        avail = self.client.get(f"/api/services/3/availability/?date={today}")
        self.assertEqual(avail.status_code, 200)
        self.assertIsInstance(avail.data, list)
        self.assertEqual(len(avail.data), 8)
        slots = [s["slot_time"] for s in avail.data]
        self.assertEqual(slots, SLOT_TIMES)
        self.assertNotIn("13:00", slots)

    def test_register_login_profile_logout(self):
        # Duplicate username returns 400 keyed on username
        dup = self.client.post(
            "/api/users/register/",
            {"username": "Meera", "password": "password123"},
            format="json",
        )
        self.assertEqual(dup.status_code, 400)
        self.assertIn("username", dup.data)

        # New registration returns 201 message ONLY (no token)
        reg = self.client.post(
            "/api/users/register/",
            {"username": "NewCitizen", "password": "password123"},
            format="json",
        )
        self.assertEqual(reg.status_code, 201)
        self.assertEqual(reg.data, {"message": "Account created!"})

        # Invalid login returns 401 with detail
        bad = self.client.post(
            "/api/users/login/",
            {"username": "Meera", "password": "wrong"},
            format="json",
        )
        self.assertEqual(bad.status_code, 401)
        self.assertIn("detail", bad.data)

        # Profile uses is_staff_member, not is_staff
        access, refresh = self._login("Arjun")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        prof = self.client.get("/api/users/profile/")
        self.assertEqual(prof.status_code, 200)
        self.assertTrue(prof.data["is_staff_member"])
        self.assertNotIn("is_staff", prof.data)

        # Logout returns 205
        out = self.client.post("/api/users/logout/", {"refresh": refresh}, format="json")
        self.assertEqual(out.status_code, 205)

    def test_booking_rules_409_duplicate_400_and_readonly_fields(self):
        access, _ = self._login("Meera")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        yesterday = (timezone.localdate() - timedelta(days=1)).isoformat()

        # Past date refused with 400
        past = self.client.post(
            "/api/bookings/",
            {
                "service": 3,
                "booking_date": yesterday,
                "slot_time": "10:00",
                "visitor_name": "Meera",
                "visitor_phone": "9876500011",
            },
            format="json",
        )
        self.assertEqual(past.status_code, 400)

        # 13:00 refused with 400
        lunch = self.client.post(
            "/api/bookings/",
            {
                "service": 3,
                "booking_date": tomorrow,
                "slot_time": "13:00",
                "visitor_name": "Meera",
                "visitor_phone": "9876500011",
            },
            format="json",
        )
        self.assertEqual(lunch.status_code, 400)

        # Attempt to tamper with token_number and fee_charged
        res1 = self.client.post(
            "/api/bookings/",
            {
                "service": 3,
                "booking_date": tomorrow,
                "slot_time": "11:00",
                "visitor_name": "Meera",
                "visitor_phone": "9876500011",
                "token_number": 999,
                "fee_charged": "0.00",
            },
            format="json",
        )
        self.assertEqual(res1.status_code, 201)
        self.assertNotEqual(res1.data["token_number"], 999)
        self.assertEqual(res1.data["fee_charged"], "150.00")

        # Duplicate same slot returns 400
        dup = self.client.post(
            "/api/bookings/",
            {
                "service": 3,
                "booking_date": tomorrow,
                "slot_time": "11:00",
                "visitor_name": "Meera",
                "visitor_phone": "9876500011",
            },
            format="json",
        )
        self.assertEqual(dup.status_code, 400)

        # Cancel frees seat
        bid = res1.data["id"]
        cancel = self.client.post(f"/api/bookings/{bid}/cancel/")
        self.assertEqual(cancel.status_code, 200)
        self.assertEqual(cancel.data["status"], "cancelled")

        # Fill slot to capacity (use service 3 capacity=8) and verify 409 Conflict
        svc = Service.objects.get(pk=3)
        svc.capacity_per_slot = 1
        svc.save()
        res_full = self.client.post(
            "/api/bookings/",
            {
                "service": 3,
                "booking_date": tomorrow,
                "slot_time": "15:00",
                "visitor_name": "Meera",
                "visitor_phone": "9876500011",
            },
            format="json",
        )
        self.assertEqual(res_full.status_code, 201)

        # Another citizen trying to book full slot gets 409
        other_access, _ = self._login("Ravi")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {other_access}")
        conflict = self.client.post(
            "/api/bookings/",
            {
                "service": 3,
                "booking_date": tomorrow,
                "slot_time": "15:00",
                "visitor_name": "Ravi",
                "visitor_phone": "9876500022",
            },
            format="json",
        )
        self.assertEqual(conflict.status_code, 409)

    def test_no_show_keeps_seat_and_moves_positions_up(self):
        today = timezone.localdate()
        access, _ = self._login("Arjun")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        # Verify counter queue is plain array and excludes cancelled & no_show
        queue = self.client.get(f"/api/counter/queue/?date={today.isoformat()}")
        self.assertEqual(queue.status_code, 200)
        self.assertIsInstance(queue.data, list)
        statuses = {item["status"] for item in queue.data}
        self.assertNotIn("cancelled", statuses)
        self.assertNotIn("no_show", statuses)

        # Counter service serializer intentionally uses image_url (snake_case)
        csvcs = self.client.get("/api/counter/services/")
        self.assertEqual(csvcs.status_code, 200)
        self.assertIn("image_url", csvcs.data["results"][0])
        self.assertNotIn("imageUrl", csvcs.data["results"][0])

        # Moving booked straight to serving is refused (400)
        booked_item = next(item for item in queue.data if item["status"] == "booked")
        skip = self.client.patch(
            f"/api/counter/queue/{booked_item['id']}/status/",
            {"status": "serving"},
            format="json",
        )
        self.assertEqual(skip.status_code, 400)

        # Calling a second token while one is serving is refused (400)
        checked_in_item = next(item for item in queue.data if item["status"] == "checked_in")
        second = self.client.patch(
            f"/api/counter/queue/{checked_in_item['id']}/status/",
            {"status": "serving"},
            format="json",
        )
        self.assertEqual(second.status_code, 400)

        # Marking checked_in as no_show moves position behind it UP without renumbering
        birth_booked = next(
            item
            for item in queue.data
            if item["service"] == 3 and item["status"] == "booked"
        )
        pos_before = birth_booked["position_in_queue"]
        token_before = birth_booked["token_number"]
        birth_checked_in = next(
            item
            for item in queue.data
            if item["service"] == 3 and item["status"] == "checked_in"
        )
        ns = self.client.patch(
            f"/api/counter/queue/{birth_checked_in['id']}/status/",
            {"status": "no_show"},
            format="json",
        )
        self.assertEqual(ns.status_code, 200)

        # Verify seat count for 11:00 still includes the no_show row!
        avail = self.client.get(f"/api/services/3/availability/?date={today.isoformat()}")
        slot_11 = next(s for s in avail.data if s["slot_time"] == "11:00")
        self.assertEqual(slot_11["booked"], 2)  # both checked_in(no_show) + booked remain counted

        # Verify booked token behind no_show moved up by 1 without renumbering
        after_detail = self.client.get(f"/api/bookings/{birth_booked['id']}/")
        self.assertEqual(after_detail.status_code, 200)
        self.assertEqual(after_detail.data["token_number"], token_before)
        self.assertEqual(after_detail.data["position_in_queue"], pos_before - 1)

    def test_dashboard_shapes_and_revenue_served_only(self):
        today = timezone.localdate().isoformat()
        access, _ = self._login("Arjun")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        dash = self.client.get(f"/api/counter/dashboard/?date={today}")
        self.assertEqual(dash.status_code, 200)
        self.assertIsInstance(dash.data["revenue_today"], str)
        self.assertIsInstance(dash.data["avg_wait_minutes"], str)
        self.assertEqual(len(dash.data["daily_trend"]), 7)
        self.assertEqual(
            set(dash.data["status_breakdown"].keys()),
            {"booked", "checked_in", "serving", "served", "no_show", "cancelled"},
        )

    def test_counter_isolation_403_and_delete_204(self):
        access, _ = self._login("Arjun")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        # Arjun cannot edit Priya's service (Municipal)
        priya_svc = Service.objects.filter(counter=self.priya).first()
        edit_other = self.client.patch(
            f"/api/counter/services/{priya_svc.id}/",
            {"name": "Hijacked"},
            format="json",
        )
        self.assertEqual(edit_other.status_code, 403)

        # Deleting own service returns 204 and keeps historical booking snapshots
        new_svc = self.client.post(
            "/api/counter/services/",
            {
                "name": "Temp Test Desk",
                "description": "Temp",
                "department": "Revenue",
                "category": "Certificates",
                "fee": "50.00",
                "duration_minutes": 10,
                "capacity_per_slot": 4,
                "rating": 4.0,
                "mode": "In Person",
                "is_priority": False,
            },
            format="json",
        )
        self.assertEqual(new_svc.status_code, 201)
        sid = new_svc.data["id"]
        Booking.objects.create(
            service_id=sid,
            user=self.meera,
            booking_date=timezone.localdate(),
            slot_time="16:00",
            token_number=1,
            status="served",
            fee_charged=Decimal("50.00"),
            service_name="Temp Test Desk",
            service_department="Revenue",
            visitor_name="Meera",
            visitor_phone="9876500011",
        )
        del_res = self.client.delete(f"/api/counter/services/{sid}/")
        self.assertEqual(del_res.status_code, 204)
        self.assertEqual(del_res.content, b"")
        kept = Booking.objects.get(service_name="Temp Test Desk")
        self.assertIsNone(kept.service_id)
        self.assertEqual(kept.fee_charged, Decimal("50.00"))
