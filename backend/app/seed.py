from datetime import date, datetime, timedelta, timezone
import json
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import (
    AdherenceRecord,
    CaregiverAssignment,
    DosageSchedule,
    Medicine,
    Notification,
    NotificationPreference,
    PatientProfile,
    Prescription,
    StockTransaction,
    User,
)
from app.services.refill_engine_service import evaluate_and_notify_low_stock
from app.services.reminder_service import generate_daily_reminders


def seed_demo_data(db: Session) -> None:
    if db.query(User).first():
        return

    # 1. Create Demo Users (Patient, Caregiver, Admin)
    patient = User(
        email="patient@pillsync.health",
        full_name="Aarav Sharma",
        phone="+91-9876543210",
        password_hash=hash_password("Patient@123"),
        role="patient",
        emergency_contact_name="Dr. Priya Nair",
        emergency_contact_phone="+91-9811122233",
    )
    caregiver = User(
        email="caregiver@pillsync.health",
        full_name="Dr. Priya Nair",
        phone="+91-9811122233",
        password_hash=hash_password("Caregiver@123"),
        role="caregiver",
    )
    admin = User(
        email="admin@pillsync.health",
        full_name="System Admin",
        phone="+91-9900011122",
        password_hash=hash_password("Admin@123"),
        role="admin",
    )
    db.add_all([patient, caregiver, admin])
    db.flush()

    for u in (patient, caregiver, admin):
        db.add(
            NotificationPreference(
                user_id=u.id,
                push_enabled=True,
                email_enabled=True,
                sms_enabled=(u.role == "caregiver"),
                whatsapp_enabled=False,
            )
        )

    # 2. Multi-Profile Family Patients
    self_profile = PatientProfile(
        owner_user_id=patient.id,
        full_name="Aarav Sharma",
        relationship_label="Self",
        age=42,
        gender="Male",
        blood_group="O+",
        chronic_conditions_json=json.dumps(["Hypertension", "Type 2 Diabetes"]),
        allergies="Penicillin",
        emergency_contact="+91-9811122233",
    )
    mother_profile = PatientProfile(
        owner_user_id=patient.id,
        full_name="Meera Sharma",
        relationship_label="Mother (Elderly Care)",
        age=68,
        gender="Female",
        blood_group="A+",
        chronic_conditions_json=json.dumps(["Hypothyroidism", "Cardiac Care"]),
        allergies="Sulfa drugs",
        emergency_contact="+91-9876543210",
    )
    db.add_all([self_profile, mother_profile])
    db.flush()

    # 3. Assign Caregiver to Both Profiles
    db.add_all(
        [
            CaregiverAssignment(
                caregiver_id=caregiver.id,
                patient_profile_id=self_profile.id,
                permission_level="full",
                notify_missed_dose=True,
                notify_low_stock=True,
                notify_emergency=True,
            ),
            CaregiverAssignment(
                caregiver_id=caregiver.id,
                patient_profile_id=mother_profile.id,
                permission_level="full",
                notify_missed_dose=True,
                notify_low_stock=True,
                notify_emergency=True,
            ),
        ]
    )

    # 4. Sample Prescription (one expiring soon to test expiry alert)
    rx1 = Prescription(
        patient_profile_id=self_profile.id,
        uploaded_by_user_id=patient.id,
        doctor_name="Dr. Priya Nair",
        clinic_name="City Care Multispeciality Clinic",
        issued_date=date.today() - timedelta(days=80),
        expiry_date=date.today() + timedelta(days=10),
        ocr_engine_used="tesseract-ocr + clinical-nlp",
        raw_ocr_text="1. Amlodipine 5mg - OD Morning\n2. Metformin 500mg - BD Morning & Night",
    )
    db.add(rx1)
    db.flush()

    # 5. Medicines across Disease Categories (including low-stock BP medicine finishing in ~5 days)
    meds_spec = [
        {
            "profile": self_profile,
            "rx": rx1,
            "name": "Amlodipine",
            "dosage": "5mg",
            "category": "Blood Pressure",
            "initial": 30.0,
            "stock": 5.0,
            "per_dose": 1.0,
            "instructions": "Take after breakfast with water",
            "slots": [("morning", "08:00")],
        },
        {
            "profile": self_profile,
            "rx": rx1,
            "name": "Metformin",
            "dosage": "500mg",
            "category": "Diabetes",
            "initial": 60.0,
            "stock": 34.0,
            "per_dose": 1.0,
            "instructions": "Take with morning and evening meals",
            "slots": [("morning", "08:30"), ("night", "20:30")],
        },
        {
            "profile": self_profile,
            "rx": None,
            "name": "Vitamin D3",
            "dosage": "2000 IU",
            "category": "Vitamins",
            "initial": 30.0,
            "stock": 22.0,
            "per_dose": 1.0,
            "instructions": "Take after lunch",
            "slots": [("afternoon", "13:30")],
        },
        {
            "profile": mother_profile,
            "rx": None,
            "name": "Levothyroxine",
            "dosage": "50mcg",
            "category": "Thyroid",
            "initial": 30.0,
            "stock": 18.0,
            "per_dose": 1.0,
            "instructions": "Empty stomach 30 mins before breakfast",
            "slots": [("morning", "07:00")],
        },
        {
            "profile": mother_profile,
            "rx": None,
            "name": "Atorvastatin",
            "dosage": "10mg",
            "category": "Heart Medications",
            "initial": 30.0,
            "stock": 4.0,
            "per_dose": 1.0,
            "instructions": "Take at bedtime",
            "slots": [("night", "21:30")],
        },
        {
            "profile": self_profile,
            "rx": None,
            "name": "Azithromycin",
            "dosage": "250mg",
            "category": "Antibiotics",
            "initial": 10.0,
            "stock": 6.0,
            "per_dose": 1.0,
            "instructions": "Complete full 5-day course",
            "slots": [("afternoon", "14:00")],
        },
    ]

    created_meds: list[Medicine] = []
    for item in meds_spec:
        med = Medicine(
            patient_profile_id=item["profile"].id,
            prescription_id=item["rx"].id if item["rx"] else None,
            name=item["name"],
            dosage=item["dosage"],
            form="tablet",
            disease_category=item["category"],
            initial_quantity=item["initial"],
            current_stock=item["stock"],
            quantity_per_dose=item["per_dose"],
            low_stock_threshold_days=5,
            instructions=item["instructions"],
            start_date=date.today() - timedelta(days=14),
        )
        db.add(med)
        db.flush()
        for slot, t in item["slots"]:
            db.add(
                DosageSchedule(
                    medicine_id=med.id,
                    time_slot=slot,
                    scheduled_time=t,
                )
            )
        db.add(
            StockTransaction(
                medicine_id=med.id,
                change_amount=item["stock"],
                reason="initial",
                balance_after=item["stock"],
                recorded_by_user_id=patient.id,
                notes="Seeded initial inventory",
            )
        )
        created_meds.append(med)

    # 6. Seed 14-day Realistic Adherence History
    now = datetime.now(timezone.utc)
    for day_offset in range(14, 0, -1):
        rec_time = now - timedelta(days=day_offset, hours=2)
        for idx, med in enumerate(created_meds[:5]):
            missed = (day_offset in (4, 9) and idx == 1) or (day_offset == 6 and idx == 4)
            db.add(
                AdherenceRecord(
                    patient_profile_id=med.patient_profile_id,
                    medicine_id=med.id,
                    status="missed" if missed else "taken",
                    quantity_consumed=0.0 if missed else med.quantity_per_dose,
                    recorded_at=rec_time,
                    recorded_by_user_id=patient.id,
                    notes="Seeded historical adherence log",
                )
            )

    db.flush()
    generate_daily_reminders(db, [self_profile.id, mother_profile.id])
    for med in created_meds:
        evaluate_and_notify_low_stock(db, med)

    db.add(
        Notification(
            user_id=patient.id,
            patient_profile_id=self_profile.id,
            category="prescription_expiry",
            channel="in_app",
            title="Prescription Expiring in 10 Days",
            message="Dr. Priya Nair's prescription for Amlodipine & Metformin expires in 10 days.",
        )
    )
    db.commit()
