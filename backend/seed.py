from datetime import date, datetime, timedelta
import random
from auth import hash_password
from models import (
    DoseLog,
    Medication,
    NotificationLog,
    NotificationSetting,
    PatientProfile,
    User,
)


def seed_database(db):
    if db.query(User).count() > 0:
        return

    # 1. Seed 1 User for each role (Patient, Doctor/Caregiver, Admin)
    patient_user = User(
        name="Ava Miller",
        email="patient@pillsync.health",
        password_hash=hash_password("Patient123!"),
        role="patient",
        phone="+1 (415) 555-0148",
        avatar_color="#0F766E",
    )
    doctor_user = User(
        name="Dr. Marcus Chen",
        email="doctor@pillsync.health",
        password_hash=hash_password("Doctor123!"),
        role="caregiver",
        phone="+1 (415) 555-0192",
        avatar_color="#0369A1",
    )
    admin_user = User(
        name="Sarah Jenkins",
        email="admin@pillsync.health",
        password_hash=hash_password("Admin123!"),
        role="admin",
        phone="+1 (415) 555-0105",
        avatar_color="#334155",
    )

    all_users = [patient_user, doctor_user, admin_user]
    db.add_all(all_users)
    db.flush()

    for u in all_users:
        db.add(
            NotificationSetting(
                user_id=u.id,
                push_enabled=True,
                email_enabled=True,
                sms_enabled=(u.role == "caregiver"),
                low_stock_threshold_days=5,
                caregiver_escalation_minutes=45,
                morning_window="08:00",
                afternoon_window="13:30",
                night_window="21:00",
            )
        )

    # 2. Seed 1 Patient Profile linked to the Patient and Doctor
    patient_profile = PatientProfile(
        user_id=patient_user.id,
        caregiver_id=doctor_user.id,
        full_name="Ava Miller",
        age=54,
        relationship_label="Self",
        primary_condition="Hypertension",
        emergency_contact="David Miller · +1 (415) 555-0177",
        notes="Monitor morning blood pressure before Lisinopril dose.",
    )
    db.add(patient_profile)
    db.flush()

    # 3. Seed 1 Starter Medication
    med = Medication(
        patient_id=patient_profile.id,
        name="Lisinopril",
        dosage="10 mg",
        condition_category="Blood Pressure",
        initial_quantity=30,
        remaining_stock=8,
        unit="tablets",
        qty_per_dose=1,
        frequency_per_day=2,
        schedule_slots="morning,night",
        morning_time="08:00",
        afternoon_time="13:30",
        night_time="21:00",
        instructions="Take 1 tablet twice daily with water.",
        prescription_expiry="2027-06-30",
        lead_time_days=5,
    )
    db.add(med)
    db.flush()

    # 4. Seed 14 days of Dose Logs for analytics & today's schedule
    rng = random.Random(42)
    today = date.today()
    for day_offset in range(13, -1, -1):
        d_str = (today - timedelta(days=day_offset)).isoformat()
        for slot in ("morning", "night"):
            sched_time = getattr(med, f"{slot}_time", "08:00")
            if day_offset == 0:
                status = "taken" if slot == "morning" else "pending"
                action_at = datetime.utcnow() if status == "taken" else None
                qty = med.qty_per_dose if status == "taken" else 0.0
            else:
                if rng.random() < 0.9:
                    status = "taken"
                    qty = med.qty_per_dose
                else:
                    status = "missed"
                    qty = 0.0
                action_at = datetime.combine(today - timedelta(days=day_offset), datetime.min.time())

            db.add(
                DoseLog(
                    medication_id=med.id,
                    patient_id=patient_profile.id,
                    scheduled_date=d_str,
                    slot=slot,
                    scheduled_time=sched_time,
                    status=status,
                    action_at=action_at,
                    quantity_taken=qty,
                )
            )

    # 5. Seed 1 Starter Notification
    db.add(
        NotificationLog(
            patient_id=patient_profile.id,
            recipient_user_id=patient_user.id,
            medication_id=med.id,
            alert_type="refill",
            channel="push",
            title="Refill Alert: Lisinopril 10 mg",
            message="8 tablets remaining (~4 days left). Refill recommended soon.",
            is_read=False,
        )
    )
    db.commit()
