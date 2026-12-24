from sqlalchemy import inspect, text
from sqlalchemy.orm import Session
from backend.app.core.database import Base, engine, SessionLocal
from backend.app.models.role import Role
from backend.app.models.user import User
from backend.app.models.medicine import Medicine, MedicineSchedule
import backend.app.models.notification  # Ensure Notification models are registered with Base
import backend.app.models.ocr  # Ensure PrescriptionScan model is registered with Base
import backend.app.models.capstone  # Ensure CarePlan & EmergencySOSAlert models are registered
from backend.app.models.admin_ops import SystemNotificationSettings  # Ensure Admin Ops models registered


def _run_lightweight_migrations() -> None:
    """Ensure newly added columns exist across existing SQLite and PostgreSQL databases."""
    try:
        inspector = inspect(engine)
        table_names = set(inspector.get_table_names())
        dt_type = "DATETIME" if engine.dialect.name == "sqlite" else "TIMESTAMP"

        with engine.connect() as conn:
            if "medicines" in table_names:
                cols_m = {c["name"] for c in inspector.get_columns("medicines")}
                if "health_condition" not in cols_m:
                    conn.execute(text("ALTER TABLE medicines ADD COLUMN health_condition VARCHAR(100)"))
                if "start_date" not in cols_m:
                    conn.execute(text("ALTER TABLE medicines ADD COLUMN start_date VARCHAR(20)"))
                if "end_date" not in cols_m:
                    conn.execute(text("ALTER TABLE medicines ADD COLUMN end_date VARCHAR(20)"))
                if "family_member_id" not in cols_m:
                    conn.execute(text("ALTER TABLE medicines ADD COLUMN family_member_id INTEGER"))

            if "medicine_schedules" in table_names:
                cols_s = {c["name"] for c in inspector.get_columns("medicine_schedules")}
                if "dosage" not in cols_s:
                    conn.execute(text("ALTER TABLE medicine_schedules ADD COLUMN dosage VARCHAR(100)"))
                if "frequency" not in cols_s:
                    conn.execute(text("ALTER TABLE medicine_schedules ADD COLUMN frequency VARCHAR(50)"))
                if "start_date" not in cols_s:
                    conn.execute(text("ALTER TABLE medicine_schedules ADD COLUMN start_date VARCHAR(20)"))
                if "end_date" not in cols_s:
                    conn.execute(text("ALTER TABLE medicine_schedules ADD COLUMN end_date VARCHAR(20)"))
                if "repeat_days" not in cols_s:
                    conn.execute(text("ALTER TABLE medicine_schedules ADD COLUMN repeat_days VARCHAR(100) DEFAULT 'Daily'"))

            if "dose_logs" in table_names:
                cols_d = {c["name"] for c in inspector.get_columns("dose_logs")}
                if "snooze_until" not in cols_d:
                    conn.execute(text(f"ALTER TABLE dose_logs ADD COLUMN snooze_until {dt_type}"))
                if "snooze_count" not in cols_d:
                    conn.execute(text("ALTER TABLE dose_logs ADD COLUMN snooze_count INTEGER DEFAULT 0"))
                if "notes" not in cols_d:
                    conn.execute(text("ALTER TABLE dose_logs ADD COLUMN notes TEXT"))

            conn.commit()
    except Exception as exc:
        print(f"Migration notice: {exc}")


def init_db(db: Session = None) -> None:
    """Create all tables and seed initial roles and default demo medications."""
    Base.metadata.create_all(bind=engine)
    _run_lightweight_migrations()

    close_session = False
    if db is None:
        db = SessionLocal()
        close_session = True

    try:
        roles_to_seed = [
            {"name": "PATIENT", "description": "Patient managing personal medications and health conditions"},
            {"name": "CAREGIVER", "description": "Caregiver monitoring assigned patients"},
            {"name": "ADMIN", "description": "Platform administrator managing users and assignments"},
        ]

        for role_data in roles_to_seed:
            existing_role = db.query(Role).filter(Role.name == role_data["name"]).first()
            if not existing_role:
                new_role = Role(name=role_data["name"], description=role_data["description"])
                db.add(new_role)

        # Seed singleton system notification settings if absent
        if not db.query(SystemNotificationSettings).first():
            db.add(SystemNotificationSettings(updated_by_email="system@pillsync.local"))

        db.commit()

        # Seed starter medications for existing demo patient accounts if empty
        patient_users = db.query(User).join(Role).filter(Role.name == "PATIENT").all()
        for patient in patient_users:
            med_count = db.query(Medicine).filter(Medicine.user_id == patient.id, Medicine.is_active == True).count()
            if med_count == 0:
                demo_meds = [
                    {
                        "name": "Metformin",
                        "dosage": "500 mg",
                        "form": "Tablet",
                        "disease_category": "Diabetes",
                        "health_condition": "Type 2 Diabetes",
                        "frequency": "Twice daily",
                        "meal_relation": "After Meal",
                        "current_stock": 24,
                        "low_stock_threshold": 5,
                        "start_date": "2026-05-01",
                        "end_date": "2026-12-31",
                        "instructions": "Take with water immediately after breakfast and dinner.",
                        "times": [("08:00", "Morning"), ("20:00", "Night")],
                    },
                    {
                        "name": "Amlodipine",
                        "dosage": "5 mg",
                        "form": "Tablet",
                        "disease_category": "Blood Pressure",
                        "health_condition": "Hypertension",
                        "frequency": "Once daily",
                        "meal_relation": "After Meal",
                        "current_stock": 14,
                        "low_stock_threshold": 5,
                        "start_date": "2026-05-01",
                        "end_date": "2026-12-31",
                        "instructions": "Take once daily in the afternoon at 2:00 PM.",
                        "times": [("14:00", "Afternoon")],
                    },
                    {
                        "name": "Vitamin D3",
                        "dosage": "1000 IU",
                        "form": "Capsule",
                        "disease_category": "Wellness",
                        "health_condition": "General Wellness",
                        "frequency": "Once daily",
                        "meal_relation": "With Food",
                        "current_stock": 30,
                        "low_stock_threshold": 5,
                        "start_date": "2026-05-01",
                        "end_date": "2026-12-31",
                        "instructions": "Take at night before bed.",
                        "times": [("21:00", "Night")],
                    },
                ]

                for m_data in demo_meds:
                    med = Medicine(
                        user_id=patient.id,
                        name=m_data["name"],
                        dosage=m_data["dosage"],
                        form=m_data["form"],
                        disease_category=m_data["disease_category"],
                        health_condition=m_data.get("health_condition"),
                        frequency=m_data["frequency"],
                        meal_relation=m_data["meal_relation"],
                        current_stock=m_data["current_stock"],
                        low_stock_threshold=m_data["low_stock_threshold"],
                        start_date=m_data.get("start_date"),
                        end_date=m_data.get("end_date"),
                        instructions=m_data["instructions"],
                    )
                    db.add(med)
                    db.flush()

                    for t_str, period in m_data["times"]:
                        sched = MedicineSchedule(
                            medicine_id=med.id,
                            time_str=t_str,
                            label=f"{period} Dose",
                            dosage=med.dosage,
                            frequency=med.frequency,
                            start_date=med.start_date,
                            end_date=med.end_date,
                            repeat_days="Daily",
                        )
                        db.add(sched)

                db.commit()

    finally:
        if close_session:
            db.close()
