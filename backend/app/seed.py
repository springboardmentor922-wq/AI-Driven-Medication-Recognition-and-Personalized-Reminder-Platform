import argparse
from datetime import date, datetime, timedelta, timezone
import json
import logging
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models import (
    AdherenceRecord,
    CaregiverAssignment,
    DosageSchedule,
    Medicine,
    Notification,
    NotificationPreference,
    PatientProfile,
    Prescription,
    ReminderLog,
    StockTransaction,
    User,
)
from app.services.refill_engine_service import evaluate_and_notify_low_stock
from app.services.reminder_service import generate_daily_reminders

logger = logging.getLogger("pillsync.seed")

DEMO_ACCOUNTS = [
    {
        "key": "patient",
        "email": "patient@pillsync.health",
        "full_name": "Aarav Sharma",
        "phone": "+91-9876543210",
        "password": "Patient@123",
        "role": "patient",
        "emergency_contact_name": "Dr. Priya Nair",
        "emergency_contact_phone": "+91-9811122233",
    },
    {
        "key": "caregiver",
        "email": "caregiver@pillsync.health",
        "full_name": "Dr. Priya Nair",
        "phone": "+91-9811122233",
        "password": "Caregiver@123",
        "role": "caregiver",
        "emergency_contact_name": None,
        "emergency_contact_phone": None,
    },
    {
        "key": "admin",
        "email": "admin@pillsync.health",
        "full_name": "System Admin",
        "phone": "+91-9900011122",
        "password": "Admin@123",
        "role": "admin",
        "emergency_contact_name": None,
        "emergency_contact_phone": None,
    },
]

DEMO_PROFILES = [
    {
        "key": "self",
        "full_name": "Aarav Sharma",
        "relationship_label": "Self",
        "age": 42,
        "gender": "Male",
        "blood_group": "O+",
        "chronic_conditions": ["Hypertension", "Type 2 Diabetes"],
        "allergies": "Penicillin",
        "emergency_contact": "+91-9811122233",
    },
    {
        "key": "mother",
        "full_name": "Meera Sharma",
        "relationship_label": "Mother (Elderly Care)",
        "age": 68,
        "gender": "Female",
        "blood_group": "A+",
        "chronic_conditions": ["Hypothyroidism", "Cardiac Care"],
        "allergies": "Sulfa drugs",
        "emergency_contact": "+91-9876543210",
    },
]

DEMO_RX = {
    "doctor_name": "Dr. Priya Nair",
    "clinic_name": "City Care Multispeciality Clinic",
    "ocr_engine_used": "tesseract-ocr + clinical-nlp",
    "raw_ocr_text": "1. Amlodipine 5mg - OD Morning\n2. Metformin 500mg - BD Morning & Night",
}

DEMO_MEDICINES = [
    {
        "profile_key": "self",
        "attach_rx": True,
        "name": "Amlodipine",
        "dosage": "5mg",
        "category": "Blood Pressure",
        "initial": 30.0,
        "stock": 5.0,
        "per_dose": 1.0,
        "instructions": "Take after breakfast with water",
        "slots": [("morning", "08:00")],
        "seed_adherence": True,
        "missed_offsets": (),
    },
    {
        "profile_key": "self",
        "attach_rx": True,
        "name": "Metformin",
        "dosage": "500mg",
        "category": "Diabetes",
        "initial": 60.0,
        "stock": 34.0,
        "per_dose": 1.0,
        "instructions": "Take with morning and evening meals",
        "slots": [("morning", "08:30"), ("night", "20:30")],
        "seed_adherence": True,
        "missed_offsets": (4, 9),
    },
    {
        "profile_key": "self",
        "attach_rx": False,
        "name": "Vitamin D3",
        "dosage": "2000 IU",
        "category": "Vitamins",
        "initial": 30.0,
        "stock": 22.0,
        "per_dose": 1.0,
        "instructions": "Take after lunch",
        "slots": [("afternoon", "13:30")],
        "seed_adherence": True,
        "missed_offsets": (),
    },
    {
        "profile_key": "mother",
        "attach_rx": False,
        "name": "Levothyroxine",
        "dosage": "50mcg",
        "category": "Thyroid",
        "initial": 30.0,
        "stock": 18.0,
        "per_dose": 1.0,
        "instructions": "Empty stomach 30 mins before breakfast",
        "slots": [("morning", "07:00")],
        "seed_adherence": True,
        "missed_offsets": (),
    },
    {
        "profile_key": "mother",
        "attach_rx": False,
        "name": "Atorvastatin",
        "dosage": "10mg",
        "category": "Heart Medications",
        "initial": 30.0,
        "stock": 4.0,
        "per_dose": 1.0,
        "instructions": "Take at bedtime",
        "slots": [("night", "21:30")],
        "seed_adherence": True,
        "missed_offsets": (6,),
    },
    {
        "profile_key": "self",
        "attach_rx": False,
        "name": "Azithromycin",
        "dosage": "250mg",
        "category": "Antibiotics",
        "initial": 10.0,
        "stock": 6.0,
        "per_dose": 1.0,
        "instructions": "Complete full 5-day course",
        "slots": [("afternoon", "14:00")],
        "seed_adherence": False,
        "missed_offsets": (),
    },
]

EXPIRY_NOTIFICATION_TITLE = "Prescription Expiring in 10 Days"
EXPIRY_NOTIFICATION_MESSAGE = (
    "Dr. Priya Nair's prescription for Amlodipine & Metformin expires in 10 days."
)


def _find_user_by_email(db: Session, email: str) -> User | None:
    return db.query(User).filter(func.lower(User.email) == email.strip().lower()).first()


def _get_or_create_demo_user(
    db: Session, spec: dict, summary: dict
) -> User:
    existing = _find_user_by_email(db, spec["email"])
    if existing:
        summary["existing_users"].append(existing.email)
        if existing.role != spec["role"]:
            warning = (
                f"Demo email '{spec['email']}' already exists with role '{existing.role}' "
                f"(expected '{spec['role']}'). Preserved existing account without overwriting role or password."
            )
            summary["role_mismatches"].append(
                {
                    "email": existing.email,
                    "expected_role": spec["role"],
                    "actual_role": existing.role,
                }
            )
            summary["warnings"].append(warning)
            logger.warning(warning)
        else:
            warning = (
                f"Demo account '{spec['email']}' already exists; preserved existing password, role, and profile data."
            )
            summary["warnings"].append(warning)
            logger.info(warning)
        if not existing.is_active:
            inactive_msg = (
                f"Demo account '{spec['email']}' exists but is disabled (is_active=False); not re-enabled automatically."
            )
            summary["warnings"].append(inactive_msg)
            logger.warning(inactive_msg)
        return existing

    user = User(
        email=spec["email"].lower(),
        full_name=spec["full_name"],
        phone=spec["phone"],
        password_hash=hash_password(spec["password"]),
        role=spec["role"],
        emergency_contact_name=spec["emergency_contact_name"],
        emergency_contact_phone=spec["emergency_contact_phone"],
    )
    try:
        with db.begin_nested():
            db.add(user)
            db.flush()
    except IntegrityError:
        existing = _find_user_by_email(db, spec["email"])
        if existing:
            summary["existing_users"].append(existing.email)
            return existing
        raise

    summary["created_users"].append(user.email)
    return user


def seed_demo_data(db: Session) -> dict:
    """
    Selectively and idempotently seed demo accounts and sample clinical data.

    - Creates only missing demo accounts and missing related demo records.
    - Never overwrites existing users' passwords, roles, or profile data.
    - Never overwrites existing medicines, prescriptions, adherence logs, or stock records.
    - Never deletes, truncates, drops, or recreates tables.
    """
    summary: dict = {
        "created_users": [],
        "existing_users": [],
        "role_mismatches": [],
        "created_preferences": 0,
        "created_profiles": 0,
        "created_assignments": 0,
        "created_prescriptions": 0,
        "created_medicines": 0,
        "created_schedules": 0,
        "created_stock_transactions": 0,
        "created_adherence_records": 0,
        "created_reminders": 0,
        "created_notifications": 0,
        "warnings": [],
    }

    try:
        # 1. Seed each demo account independently (never overwrite existing accounts)
        users_by_key: dict[str, User] = {}
        for spec in DEMO_ACCOUNTS:
            user = _get_or_create_demo_user(db, spec, summary)
            users_by_key[spec["key"]] = user

            pref = (
                db.query(NotificationPreference)
                .filter(NotificationPreference.user_id == user.id)
                .first()
            )
            if not pref:
                db.add(
                    NotificationPreference(
                        user_id=user.id,
                        push_enabled=True,
                        email_enabled=True,
                        sms_enabled=(user.role == "caregiver"),
                        whatsapp_enabled=False,
                    )
                )
                summary["created_preferences"] += 1

        patient = users_by_key["patient"]
        caregiver = users_by_key["caregiver"]

        # 2. Seed patient profiles only if the demo patient user actually has the patient role
        profiles_by_key: dict[str, PatientProfile] = {}
        seeded_meds: list[Medicine] = []

        if patient.role != "patient":
            skip_msg = (
                f"Skipping demo patient profiles/medicines because '{patient.email}' "
                f"has role '{patient.role}' instead of 'patient'."
            )
            summary["warnings"].append(skip_msg)
            logger.warning(skip_msg)
        else:
            for spec in DEMO_PROFILES:
                profile = (
                    db.query(PatientProfile)
                    .filter(
                        PatientProfile.owner_user_id == patient.id,
                        func.lower(PatientProfile.full_name) == spec["full_name"].lower(),
                        func.lower(PatientProfile.relationship_label)
                        == spec["relationship_label"].lower(),
                    )
                    .first()
                )
                if not profile:
                    profile = PatientProfile(
                        owner_user_id=patient.id,
                        full_name=spec["full_name"],
                        relationship_label=spec["relationship_label"],
                        age=spec["age"],
                        gender=spec["gender"],
                        blood_group=spec["blood_group"],
                        chronic_conditions_json=json.dumps(spec["chronic_conditions"]),
                        allergies=spec["allergies"],
                        emergency_contact=spec["emergency_contact"],
                    )
                    db.add(profile)
                    db.flush()
                    summary["created_profiles"] += 1
                profiles_by_key[spec["key"]] = profile

            # 3. Assign demo caregiver to both demo patient profiles if caregiver role matches
            if caregiver.role != "caregiver":
                skip_cg_msg = (
                    f"Skipping demo caregiver assignments because '{caregiver.email}' "
                    f"has role '{caregiver.role}' instead of 'caregiver'."
                )
                summary["warnings"].append(skip_cg_msg)
                logger.warning(skip_cg_msg)
            else:
                for profile in profiles_by_key.values():
                    existing_assign = (
                        db.query(CaregiverAssignment)
                        .filter(
                            CaregiverAssignment.caregiver_id == caregiver.id,
                            CaregiverAssignment.patient_profile_id == profile.id,
                        )
                        .first()
                    )
                    if not existing_assign:
                        db.add(
                            CaregiverAssignment(
                                caregiver_id=caregiver.id,
                                patient_profile_id=profile.id,
                                permission_level="full",
                                notify_missed_dose=True,
                                notify_low_stock=True,
                                notify_emergency=True,
                            )
                        )
                        summary["created_assignments"] += 1

            # 4. Sample Prescription (idempotent check on self_profile + doctor + clinic)
            self_profile = profiles_by_key["self"]
            rx1 = (
                db.query(Prescription)
                .filter(
                    Prescription.patient_profile_id == self_profile.id,
                    Prescription.doctor_name == DEMO_RX["doctor_name"],
                    Prescription.clinic_name == DEMO_RX["clinic_name"],
                )
                .first()
            )
            if not rx1:
                rx1 = Prescription(
                    patient_profile_id=self_profile.id,
                    uploaded_by_user_id=patient.id,
                    doctor_name=DEMO_RX["doctor_name"],
                    clinic_name=DEMO_RX["clinic_name"],
                    issued_date=date.today() - timedelta(days=80),
                    expiry_date=date.today() + timedelta(days=10),
                    ocr_engine_used=DEMO_RX["ocr_engine_used"],
                    raw_ocr_text=DEMO_RX["raw_ocr_text"],
                )
                db.add(rx1)
                db.flush()
                summary["created_prescriptions"] += 1

            # 5. Medicines, Dosage Schedules, Stock Transactions, and 14-day Adherence History
            now = datetime.now(timezone.utc)
            for item in DEMO_MEDICINES:
                profile = profiles_by_key[item["profile_key"]]
                med = (
                    db.query(Medicine)
                    .filter(
                        Medicine.patient_profile_id == profile.id,
                        func.lower(Medicine.name) == item["name"].lower(),
                        func.lower(Medicine.dosage) == item["dosage"].lower(),
                    )
                    .first()
                )
                if not med:
                    med = Medicine(
                        patient_profile_id=profile.id,
                        prescription_id=rx1.id if item["attach_rx"] else None,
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
                    summary["created_medicines"] += 1

                for slot, scheduled_time in item["slots"]:
                    existing_sched = (
                        db.query(DosageSchedule)
                        .filter(
                            DosageSchedule.medicine_id == med.id,
                            DosageSchedule.time_slot == slot,
                            DosageSchedule.scheduled_time == scheduled_time,
                        )
                        .first()
                    )
                    if not existing_sched:
                        db.add(
                            DosageSchedule(
                                medicine_id=med.id,
                                time_slot=slot,
                                scheduled_time=scheduled_time,
                            )
                        )
                        summary["created_schedules"] += 1

                has_stock_tx = (
                    db.query(StockTransaction.id)
                    .filter(StockTransaction.medicine_id == med.id)
                    .first()
                )
                if not has_stock_tx:
                    db.add(
                        StockTransaction(
                            medicine_id=med.id,
                            change_amount=med.current_stock,
                            reason="initial",
                            balance_after=med.current_stock,
                            recorded_by_user_id=patient.id,
                            notes="Seeded initial inventory",
                        )
                    )
                    summary["created_stock_transactions"] += 1

                if item["seed_adherence"]:
                    has_adherence = (
                        db.query(AdherenceRecord.id)
                        .filter(AdherenceRecord.medicine_id == med.id)
                        .first()
                    )
                    if not has_adherence:
                        for day_offset in range(14, 0, -1):
                            rec_time = now - timedelta(days=day_offset, hours=2)
                            missed = day_offset in item["missed_offsets"]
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
                            summary["created_adherence_records"] += 1

                seeded_meds.append(med)

            # 6. Prescription expiry notification (deduplicated by user, profile, category, title)
            existing_expiry_notif = (
                db.query(Notification.id)
                .filter(
                    Notification.user_id == patient.id,
                    Notification.patient_profile_id == self_profile.id,
                    Notification.category == "prescription_expiry",
                    Notification.title == EXPIRY_NOTIFICATION_TITLE,
                )
                .first()
            )
            if not existing_expiry_notif:
                db.add(
                    Notification(
                        user_id=patient.id,
                        patient_profile_id=self_profile.id,
                        category="prescription_expiry",
                        channel="in_app",
                        title=EXPIRY_NOTIFICATION_TITLE,
                        message=EXPIRY_NOTIFICATION_MESSAGE,
                    )
                )
                summary["created_notifications"] += 1

        # Commit core entities atomically before calling services that manage their own commits
        db.commit()

        # 7. Daily reminders and low-stock notifications (idempotent across repeated startups)
        if profiles_by_key:
            profile_ids = [p.id for p in profiles_by_key.values()]
            summary["created_reminders"] = generate_daily_reminders(db, profile_ids)

        if seeded_meds:
            for med in seeded_meds:
                has_refill_notif = (
                    db.query(Notification.id)
                    .filter(
                        Notification.medicine_id == med.id,
                        Notification.category == "refill",
                    )
                    .first()
                )
                if has_refill_notif:
                    continue
                before_count = db.query(Notification).count()
                evaluate_and_notify_low_stock(db, med)
                db.commit()
                after_count = db.query(Notification).count()
                summary["created_notifications"] += max(0, after_count - before_count)

        return summary
    except Exception:
        db.rollback()
        raise


def inspect_demo_seed_status(db: Session, verify_passwords: bool = False) -> dict:
    """Read-only diagnostic check for demo accounts and populated data. Never modifies data."""
    accounts_status = []
    for spec in DEMO_ACCOUNTS:
        user = _find_user_by_email(db, spec["email"])
        entry: dict = {
            "email": spec["email"],
            "expected_role": spec["role"],
            "exists": user is not None,
        }
        if user:
            entry["actual_role"] = user.role
            entry["role_matches"] = user.role == spec["role"]
            entry["is_active"] = user.is_active
            if verify_passwords:
                entry["password_matches_demo"] = verify_password(spec["password"], user.password_hash)
        accounts_status.append(entry)

    return {
        "accounts": accounts_status,
        "counts": {
            "users_total": db.query(User).count(),
            "patient_profiles": db.query(PatientProfile).count(),
            "caregiver_assignments": db.query(CaregiverAssignment).count(),
            "prescriptions": db.query(Prescription).count(),
            "medicines": db.query(Medicine).count(),
            "dosage_schedules": db.query(DosageSchedule).count(),
            "stock_transactions": db.query(StockTransaction).count(),
            "adherence_records": db.query(AdherenceRecord).count(),
            "reminder_logs": db.query(ReminderLog).count(),
            "notifications": db.query(Notification).count(),
        },
    }


def _main() -> None:
    parser = argparse.ArgumentParser(description="PillSync idempotent demo data utility")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Read-only check of demo accounts and table counts without modifying data.",
    )
    parser.add_argument(
        "--verify-demo-passwords",
        action="store_true",
        help="With --check, report boolean whether existing demo accounts match expected demo passwords.",
    )
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(levelname)s:%(name)s:%(message)s")

    from app.core.database import Base, SessionLocal, engine

    if args.check:
        db = SessionLocal()
        try:
            report = inspect_demo_seed_status(db, verify_passwords=args.verify_demo_passwords)
            print(json.dumps(report, indent=2))
        finally:
            db.close()
        return

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        summary = seed_demo_data(db)
        print(json.dumps(summary, indent=2))
    finally:
        db.close()


if __name__ == "__main__":
    _main()
