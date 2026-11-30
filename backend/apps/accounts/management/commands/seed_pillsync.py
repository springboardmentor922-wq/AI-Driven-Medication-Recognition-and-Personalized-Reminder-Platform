from datetime import date, time, timedelta
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import Role, User
from apps.caregivers.models import CaregiverAssignment, CaregiverProfile
from apps.medicines.models import Medicine
from apps.patients.models import HealthCondition, PatientProfile
from apps.schedules.models import DoseRecord, MedicationSchedule
from apps.schedules.services import ensure_dose_records_for_patient
from apps.stock.models import MedicineStock


class Command(BaseCommand):
    help = "Seed PillSync with demo Admin, Caregiver, and Patient accounts and sample medication data."

    @transaction.atomic
    def handle(self, *args, **options):
        for r, desc in [
            (Role.PATIENT, "Patient managing personal medications"),
            (Role.CAREGIVER, "Caregiver monitoring assigned patients"),
            (Role.ADMIN, "System administrator"),
        ]:
            Role.objects.get_or_create(role_name=r, defaults={"description": desc})

        admin_user, created = User.objects.get_or_create(
            email="admin@pillsync.local",
            defaults={"name": "System Admin", "role": Role.ADMIN, "is_staff": True, "is_superuser": True},
        )
        if created:
            admin_user.set_password("AdminPass123!")
            admin_user.save()

        patient_user, p_created = User.objects.get_or_create(
            email="patient@pillsync.local",
            defaults={"name": "Aarav Sharma", "role": Role.PATIENT},
        )
        if p_created:
            patient_user.set_password("PatientPass123!")
            patient_user.save()
        patient_profile, _ = PatientProfile.objects.get_or_create(
            user=patient_user,
            defaults={
                "date_of_birth": date(1962, 5, 14),
                "contact_number": "+91-9876543210",
                "emergency_contact": "Meera Sharma (+91-9876500001)",
                "blood_group": "O+",
                "address": "42 Green Park Avenue, Bengaluru",
            },
        )

        caregiver_user, c_created = User.objects.get_or_create(
            email="caregiver@pillsync.local",
            defaults={"name": "Meera Sharma", "role": Role.CAREGIVER},
        )
        if c_created:
            caregiver_user.set_password("CaregiverPass123!")
            caregiver_user.save()
        caregiver_profile, _ = CaregiverProfile.objects.get_or_create(
            user=caregiver_user,
            defaults={
                "contact_number": "+91-9876500001",
                "relationship_notes": "Primary family caregiver",
            },
        )

        CaregiverAssignment.objects.get_or_create(
            caregiver=caregiver_profile,
            patient=patient_profile,
            defaults={"status": CaregiverAssignment.ACTIVE},
        )

        HealthCondition.objects.get_or_create(
            patient=patient_profile,
            condition_name="Type 2 Diabetes",
            defaults={"notes": "Monitor blood glucose before breakfast"},
        )
        HealthCondition.objects.get_or_create(
            patient=patient_profile,
            condition_name="Hypertension",
            defaults={"notes": "Regular morning blood pressure check"},
        )

        today = timezone.localdate()
        meds_spec = [
            {
                "medicine_name": "Metformin",
                "strength": "500 mg",
                "dosage_instructions": "1 tablet after breakfast and dinner",
                "purpose": "Blood glucose management",
                "composition": "Metformin Hydrochloride 500 mg",
                "is_verified_info": True,
                "stock": Decimal("18"),
                "times": [(time(8, 0), "After breakfast"), (time(20, 0), "After dinner")],
            },
            {
                "medicine_name": "Amlodipine",
                "strength": "5 mg",
                "dosage_instructions": "1 tablet once daily",
                "purpose": "Blood pressure control",
                "composition": "Amlodipine Besylate 5 mg",
                "is_verified_info": True,
                "stock": Decimal("2"),
                "times": [(time(9, 0), "With water after breakfast")],
            },
            {
                "medicine_name": "Atorvastatin",
                "strength": "20 mg",
                "dosage_instructions": "1 tablet at bedtime",
                "purpose": "Lipid management",
                "composition": "Atorvastatin Calcium 20 mg",
                "is_verified_info": True,
                "stock": Decimal("25"),
                "times": [(time(21, 30), "Before sleep")],
            },
        ]

        for item in meds_spec:
            med, m_created = Medicine.objects.get_or_create(
                patient=patient_profile,
                medicine_name=item["medicine_name"],
                strength=item["strength"],
                defaults={
                    "dosage_instructions": item["dosage_instructions"],
                    "purpose": item["purpose"],
                    "composition": item["composition"],
                    "is_verified_info": item["is_verified_info"],
                    "start_date": today - timedelta(days=7),
                    "status": Medicine.ACTIVE,
                },
            )
            MedicineStock.objects.get_or_create(
                medicine=med,
                defaults={"quantity_remaining": item["stock"], "unit": "tablets"},
            )
            if m_created:
                for sched_time, instr in item["times"]:
                    MedicationSchedule.objects.create(
                        medicine=med,
                        scheduled_time=sched_time,
                        frequency=MedicationSchedule.DAILY,
                        units_per_dose=Decimal("1"),
                        instructions=instr,
                        start_date=today - timedelta(days=7),
                        is_active=True,
                    )

        ensure_dose_records_for_patient(patient_profile, today)
        self.stdout.write(self.style.SUCCESS("Seeded PillSync demo accounts and medication records."))
