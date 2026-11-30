from datetime import date, time, timedelta
from decimal import Decimal
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.caregivers.models import CaregiverAssignment, CaregiverProfile
from apps.medicines.models import Medicine
from apps.notifications.models import Notification
from apps.patients.models import PatientProfile
from apps.schedules.models import DoseRecord, MedicationSchedule
from apps.stock.models import MedicineStock


class PillSyncMVPApiTests(TestCase):
    """End-to-end verification of PillSync MVP roles, permissions, schedules, stock, and adherence."""

    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(
            email="admin@example.com",
            name="Admin User",
            password="StrongPassword123!",
            role=Role.ADMIN,
            is_staff=True,
        )

    def _register_patient(self, email="p1@example.com", name="Patient One"):
        return self.client.post(
            "/api/auth/register/",
            {
                "name": name,
                "email": email,
                "password": "StrongPassword123!",
                "role": "patient",
                "contact_number": "9876543210",
                "date_of_birth": "1980-01-15",
            },
            format="json",
        )

    def _register_caregiver(self, email="c1@example.com", name="Caregiver One"):
        return self.client.post(
            "/api/auth/register/",
            {
                "name": name,
                "email": email,
                "password": "StrongPassword123!",
                "role": "caregiver",
                "contact_number": "9876500000",
            },
            format="json",
        )

    def test_registration_login_role_mismatch_and_duplicate_email(self):
        res = self._register_patient()
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        dup = self._register_patient()
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

        # Role mismatch must be rejected
        mismatch = self.client.post(
            "/api/auth/login/",
            {"email": "p1@example.com", "password": "StrongPassword123!", "role": "caregiver"},
            format="json",
        )
        self.assertEqual(mismatch.status_code, status.HTTP_400_BAD_REQUEST)

        # Correct login succeeds
        ok = self.client.post(
            "/api/auth/login/",
            {"email": "p1@example.com", "password": "StrongPassword123!", "role": "patient"},
            format="json",
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.assertIn("access", ok.data["tokens"])

    def test_unauthenticated_endpoints_rejected(self):
        for url in [
            "/api/patient/profile/",
            "/api/medicines/",
            "/api/doses/",
            "/api/stock/",
            "/api/adherence/",
            "/api/caregiver/patients/",
            "/api/admin/assignments/",
        ]:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_patient_medicine_schedule_dose_taken_stock_and_refill_alert(self):
        p_res = self._register_patient()
        token = p_res.data["tokens"]["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        med_res = self.client.post(
            "/api/medicines/",
            {
                "medicine_name": "Metformin",
                "strength": "500 mg",
                "dosage_instructions": "1 tablet",
                "purpose": "Glucose control",
                "initial_stock": 3,
                "stock_unit": "tablets",
            },
            format="json",
        )
        self.assertEqual(med_res.status_code, status.HTTP_201_CREATED)
        med_id = med_res.data["id"]

        today = timezone.localdate().isoformat()
        sched_res = self.client.post(
            "/api/schedules/",
            {
                "medicine": med_id,
                "scheduled_time": "08:00:00",
                "frequency": "daily",
                "units_per_dose": "1.00",
                "instructions": "After breakfast",
                "start_date": today,
            },
            format="json",
        )
        self.assertEqual(sched_res.status_code, status.HTTP_201_CREATED)

        # Stock should NOT be deducted merely by creating a schedule
        stock_res = self.client.get("/api/stock/")
        self.assertEqual(float(stock_res.data["results"][0]["quantity_remaining"]), 3.0)

        # Fetch today's doses and mark taken
        doses_res = self.client.get(f"/api/doses/?date={today}")
        dose_id = doses_res.data["results"][0]["id"]
        taken_res = self.client.post(f"/api/doses/{dose_id}/taken/", {}, format="json")
        self.assertEqual(taken_res.status_code, status.HTTP_200_OK)
        self.assertEqual(taken_res.data["status"], "taken")

        # Stock drops from 3 to 2 -> <= 2 days remaining -> triggers refill alert
        stock_after = self.client.get("/api/stock/")
        stock_row = stock_after.data["results"][0]
        self.assertEqual(float(stock_row["quantity_remaining"]), 2.0)
        self.assertTrue(stock_row["needs_refill"])

        notif_res = self.client.get("/api/notifications/")
        self.assertTrue(any(n["notification_type"] == "low_stock" for n in notif_res.data["results"]))

        # Adherence should be 100.0%
        adh_res = self.client.get(f"/api/adherence/?start_date={today}&end_date={today}")
        self.assertEqual(adh_res.data["summary"]["adherence_percentage"], 100.0)

    def test_caregiver_assignment_isolation_and_five_minute_reminder(self):
        p1 = self._register_patient(email="assigned@example.com", name="Assigned Patient").data
        p2 = self._register_patient(email="other@example.com", name="Unassigned Patient").data
        cg = self._register_caregiver().data

        p1_profile = PatientProfile.objects.get(user_id=p1["user"]["id"])
        p2_profile = PatientProfile.objects.get(user_id=p2["user"]["id"])
        cg_profile = CaregiverProfile.objects.get(user_id=cg["user"]["id"])

        # Admin assigns p1 to cg, NOT p2
        self.client.force_authenticate(user=self.admin)
        assign_res = self.client.post(
            "/api/admin/assignments/",
            {"caregiver": cg_profile.id, "patient": p1_profile.id},
            format="json",
        )
        self.assertEqual(assign_res.status_code, status.HTTP_201_CREATED)

        # Create a medicine & dose scheduled 10 minutes ago for p1
        med = Medicine.objects.create(patient=p1_profile, medicine_name="Amlodipine", strength="5 mg")
        MedicineStock.objects.create(medicine=med, quantity_remaining=10, unit="tablets")
        ten_min_ago = timezone.localtime() - timedelta(minutes=10)
        sched = MedicationSchedule.objects.create(
            medicine=med,
            scheduled_time=ten_min_ago.time().replace(microsecond=0),
            frequency=MedicationSchedule.DAILY,
            units_per_dose=Decimal("1"),
            start_date=ten_min_ago.date(),
        )
        dose = DoseRecord.objects.create(
            schedule=sched,
            scheduled_for=ten_min_ago.date(),
            scheduled_datetime=ten_min_ago,
            status=DoseRecord.PENDING,
        )

        # Caregiver can view p1, cannot view p2
        self.client.force_authenticate(user=User.objects.get(id=cg["user"]["id"]))
        list_res = self.client.get("/api/caregiver/patients/")
        self.assertEqual(len(list_res.data["results"]), 1)
        self.assertEqual(list_res.data["results"][0]["id"], p1_profile.id)

        unassigned_res = self.client.get(f"/api/caregiver/patients/{p2_profile.id}/")
        self.assertEqual(unassigned_res.status_code, status.HTTP_403_FORBIDDEN)

        # Caregiver sends 5-minute reminder for p1's pending dose
        rem_res = self.client.post(
            "/api/caregiver/reminders/",
            {"dose_record_id": dose.id},
            format="json",
        )
        self.assertEqual(rem_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            Notification.objects.filter(
                user=p1_profile.user, notification_type=Notification.CAREGIVER_REMINDER
            ).exists()
        )

    def test_prescription_upload_requires_confirmation_before_creating_medicines(self):
        p = self._register_patient(email="rx@example.com", name="Rx Patient").data
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {p['tokens']['access']}")

        fake_img = SimpleUploadedFile("rx.png", b"fake-png-bytes", content_type="image/png")
        upload_res = self.client.post("/api/prescriptions/upload/", {"file": fake_img}, format="multipart")
        self.assertEqual(upload_res.status_code, status.HTTP_201_CREATED)
        rx_id = upload_res.data["id"]

        # No medicines created yet before confirmation
        self.assertEqual(Medicine.objects.filter(patient__user_id=p["user"]["id"]).count(), 0)

        confirm_res = self.client.post(
            f"/api/prescriptions/{rx_id}/confirm/",
            {
                "items": [
                    {
                        "medicine_name": "Atorvastatin",
                        "strength": "20 mg",
                        "dosage": "1 tablet",
                        "frequency": "daily",
                        "scheduled_time": "21:00:00",
                        "instructions": "At bedtime",
                        "review_status": "approved",
                        "initial_stock": 30,
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)
        self.assertEqual(Medicine.objects.filter(patient__user_id=p["user"]["id"]).count(), 1)
