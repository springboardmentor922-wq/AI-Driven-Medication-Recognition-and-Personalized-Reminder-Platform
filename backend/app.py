from datetime import date, datetime, timedelta, timezone
import os
import subprocess
import sys
import threading
from pathlib import Path

# Ensure backend directory is on sys.path; only load Linux x86_64 .pydeps on Linux Python 3.10 outside a venv
_BACKEND_DIR = Path(__file__).resolve().parent
_PYDEPS_DIR = _BACKEND_DIR.parent / ".pydeps"
if (
    _PYDEPS_DIR.exists()
    and sys.platform.startswith("linux")
    and sys.version_info[:2] == (3, 10)
    and not os.environ.get("VIRTUAL_ENV")
):
    sys.path.insert(0, str(_PYDEPS_DIR))
sys.path.insert(0, str(_BACKEND_DIR))

from flask import Flask, jsonify, redirect, request
from sqlalchemy import func, inspect, text
from auth import create_access_token, hash_password, require_auth, verify_password
from database import Base, SessionLocal, engine, get_db_info
from models import (
    AuditLog,
    CaregiverProfile,
    DoseLog,
    HealthCondition,
    Medication,
    NotificationLog,
    NotificationSetting,
    PatientProfile,
    Role,
    User,
)
from ocr_service import parse_prescription_text, run_tesseract_on_base64
from refill_engine import compute_refill_prediction
from seed import seed_database

app = Flask(__name__)


def _ensure_schema_extensions():
    """Safely add Milestone 1 & 2 columns to pre-existing MySQL/SQLite databases."""
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    alterations = []
    if "patient_profiles" in existing_tables:
        cols = {c["name"] for c in inspector.get_columns("patient_profiles")}
        if "date_of_birth" not in cols:
            alterations.append("ALTER TABLE patient_profiles ADD COLUMN date_of_birth VARCHAR(24) NULL")
        if "phone" not in cols:
            alterations.append("ALTER TABLE patient_profiles ADD COLUMN phone VARCHAR(40) NULL")
        if "email" not in cols:
            alterations.append("ALTER TABLE patient_profiles ADD COLUMN email VARCHAR(180) NULL")
    if "medications" in existing_tables:
        cols = {c["name"] for c in inspector.get_columns("medications")}
        if "medicine_type" not in cols:
            alterations.append("ALTER TABLE medications ADD COLUMN medicine_type VARCHAR(40) NOT NULL DEFAULT 'Tablet'")
        if "start_date" not in cols:
            alterations.append("ALTER TABLE medications ADD COLUMN start_date VARCHAR(24) NULL")
        if "end_date" not in cols:
            alterations.append("ALTER TABLE medications ADD COLUMN end_date VARCHAR(24) NULL")
        if "repeat_days" not in cols:
            alterations.append("ALTER TABLE medications ADD COLUMN repeat_days VARCHAR(64) NOT NULL DEFAULT 'Daily'")
    if alterations:
        with engine.begin() as conn:
            for stmt in alterations:
                conn.execute(text(stmt))


# Initialize database tables & seed starter 1-each accounts if empty
Base.metadata.create_all(bind=engine)
_ensure_schema_extensions()
with SessionLocal() as _db:
    for role_name, role_desc in (
        ("patient", "Patient managing personal medicines, schedules, and reminders"),
        ("caregiver", "Caregiver or clinician monitoring assigned patients and alert settings"),
        ("admin", "Platform administrator managing user accounts and caregiver assignments"),
    ):
        if not _db.query(Role).filter(Role.name == role_name).first():
            _db.add(Role(name=role_name, description=role_desc))
    _db.commit()
    seed_database(_db)


@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    return response


@app.route("/api/<path:_any>", methods=["OPTIONS"])
def handle_options(_any):
    return ("", 204)


def _log_audit(db, user, action: str, resource: str, details: str = ""):
    try:
        db.add(
            AuditLog(
                user_id=user.id if user else None,
                user_email=user.email if user else None,
                user_role=user.role if user else None,
                action=action,
                resource=resource,
                details=details,
            )
        )
    except Exception:
        pass


def _serialize_user(user: User):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "phone": user.phone,
        "avatar_color": user.avatar_color,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def _serialize_patient(p: PatientProfile):
    return {
        "id": p.id,
        "user_id": p.user_id,
        "caregiver_id": p.caregiver_id,
        "caregiver_name": p.caregiver.name if p.caregiver else None,
        "full_name": p.full_name,
        "age": p.age,
        "date_of_birth": getattr(p, "date_of_birth", None),
        "phone": getattr(p, "phone", None),
        "email": getattr(p, "email", None),
        "relationship_label": p.relationship_label,
        "primary_condition": p.primary_condition,
        "emergency_contact": p.emergency_contact,
        "notes": p.notes,
    }


def _serialize_medication(med: Medication, dose_logs=None, threshold_days=5):
    slots = [s.strip() for s in (med.schedule_slots or "morning").split(",") if s.strip()]
    return {
        "id": med.id,
        "patient_id": med.patient_id,
        "name": med.name,
        "medicine_type": getattr(med, "medicine_type", "Tablet") or "Tablet",
        "dosage": med.dosage,
        "condition_category": med.condition_category,
        "initial_quantity": med.initial_quantity,
        "remaining_stock": round(float(med.remaining_stock), 1),
        "unit": med.unit,
        "qty_per_dose": med.qty_per_dose,
        "frequency_per_day": med.frequency_per_day,
        "schedule_slots": slots,
        "morning_time": med.morning_time,
        "afternoon_time": med.afternoon_time,
        "night_time": med.night_time,
        "start_date": getattr(med, "start_date", None),
        "end_date": getattr(med, "end_date", None),
        "repeat_days": getattr(med, "repeat_days", "Daily") or "Daily",
        "instructions": med.instructions,
        "prescription_expiry": med.prescription_expiry,
        "lead_time_days": med.lead_time_days,
        "is_active": med.is_active,
        "refill_prediction": compute_refill_prediction(med, dose_logs=dose_logs, threshold_days=threshold_days),
    }


def _accessible_patient_ids(db, user: User):
    if user.role == "admin":
        return [p.id for p in db.query(PatientProfile).all()]
    if user.role == "caregiver":
        rows = db.query(PatientProfile).filter(PatientProfile.caregiver_id == user.id).all()
        return [p.id for p in rows]
    rows = db.query(PatientProfile).filter(PatientProfile.user_id == user.id).all()
    return [p.id for p in rows]


_TODAY_DOSES_LOCK = threading.Lock()


def _ensure_today_doses(db, patient_ids):
    if not patient_ids:
        return
    today_str = date.today().isoformat()
    with _TODAY_DOSES_LOCK:
        db.expire_all()
        meds = (
            db.query(Medication)
            .filter(Medication.patient_id.in_(patient_ids), Medication.is_active == True)
            .all()
        )
        existing = (
            db.query(DoseLog)
            .filter(DoseLog.patient_id.in_(patient_ids), DoseLog.scheduled_date == today_str)
            .all()
        )
        existing_keys = {(d.medication_id, d.slot) for d in existing}
        created = False
        for med in meds:
            slots = [s.strip() for s in (med.schedule_slots or "morning").split(",") if s.strip()]
            for slot in slots:
                if (med.id, slot) not in existing_keys:
                    existing_keys.add((med.id, slot))
                    sched_time = getattr(med, f"{slot}_time", "08:00")
                    db.add(
                        DoseLog(
                            medication_id=med.id,
                            patient_id=med.patient_id,
                            scheduled_date=today_str,
                            slot=slot,
                            scheduled_time=sched_time,
                            status="pending",
                            quantity_taken=0.0,
                        )
                    )
                    created = True
        if created:
            db.commit()


@app.get("/")
def root_redirect():
    frontend_port = os.environ.get("PORT", "3000")
    return redirect(f"http://localhost:{frontend_port}", code=302)


@app.get("/favicon.ico")
def favicon_empty():
    return ("", 204)


_TESSERACT_INFO = None


def _get_tesseract_info():
    global _TESSERACT_INFO
    if _TESSERACT_INFO is not None:
        return _TESSERACT_INFO
    tesseract_ok = False
    tesseract_version = None
    try:
        res = subprocess.run(["tesseract", "--version"], capture_output=True, text=True, timeout=3)
        if res.returncode == 0:
            tesseract_ok = True
            tesseract_version = res.stdout.splitlines()[0] if res.stdout else "tesseract"
    except Exception:
        pass
    _TESSERACT_INFO = {"available": tesseract_ok, "version": tesseract_version}
    return _TESSERACT_INFO


@app.get("/api/health")
def health_check():
    return jsonify(
        {
            "status": "ok",
            "service": "PillSync Flask API",
            "database": get_db_info(),
            "tesseract": _get_tesseract_info(),
        }
    )


@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    db = SessionLocal()
    try:
        user = db.query(User).filter(func.lower(User.email) == email).first()
        if not user or not verify_password(password, user.password_hash):
            return jsonify({"error": "Invalid email or password"}), 401
        _log_audit(db, user, "LOGIN", "auth", f"Signed in as {user.role}")
        db.commit()
        token = create_access_token(user)
        return jsonify({"token": token, "user": _serialize_user(user)})
    finally:
        db.close()


@app.post("/api/auth/register")
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = (data.get("role") or "patient").strip().lower()
    if role not in ("patient", "caregiver", "admin"):
        role = "patient"
    if not name or not email or len(password) < 6:
        return jsonify({"error": "Name, valid email, and password (6+ chars) are required"}), 400

    db = SessionLocal()
    try:
        if db.query(User).filter(func.lower(User.email) == email).first():
            return jsonify({"error": "An account with this email already exists"}), 409

        user = User(
            name=name,
            email=email,
            password_hash=hash_password(password),
            role=role,
            phone=data.get("phone"),
            avatar_color="#0F766E" if role == "patient" else "#0369A1",
        )
        db.add(user)
        db.flush()

        db.add(NotificationSetting(user_id=user.id))
        if role == "patient":
            caregiver = db.query(User).filter(User.role == "caregiver").first()
            db.add(
                PatientProfile(
                    user_id=user.id,
                    caregiver_id=caregiver.id if caregiver else None,
                    full_name=name,
                    relationship_label="Self",
                    primary_condition=data.get("primary_condition") or "Personal Wellness",
                )
            )
        _log_audit(db, user, "REGISTER", "users", f"Created {role} account for {email}")
        db.commit()
        token = create_access_token(user)
        return jsonify({"token": token, "user": _serialize_user(user)}), 201
    finally:
        db.close()


@app.get("/api/auth/me")
@require_auth()
def get_me():
    user = request.current_user
    db = SessionLocal()
    try:
        setting = db.query(NotificationSetting).filter(NotificationSetting.user_id == user.id).first()
        return jsonify(
            {
                "user": _serialize_user(user),
                "database": get_db_info(),
                "notification_settings": {
                    "push_enabled": setting.push_enabled if setting else True,
                    "email_enabled": setting.email_enabled if setting else True,
                    "sms_enabled": setting.sms_enabled if setting else False,
                    "low_stock_threshold_days": setting.low_stock_threshold_days if setting else 5,
                    "caregiver_escalation_minutes": setting.caregiver_escalation_minutes if setting else 45,
                    "morning_window": setting.morning_window if setting else "08:00",
                    "afternoon_window": setting.afternoon_window if setting else "13:30",
                    "night_window": setting.night_window if setting else "21:00",
                },
            }
        )
    finally:
        db.close()


@app.get("/api/profile")
@require_auth()
def get_profile():
    user = request.current_user
    db = SessionLocal()
    try:
        if user.role == "caregiver":
            cg = db.query(CaregiverProfile).filter(CaregiverProfile.user_id == user.id).first()
            assigned = db.query(PatientProfile).filter(PatientProfile.caregiver_id == user.id).all()
            return jsonify(
                {
                    "user": _serialize_user(user),
                    "caregiver_profile": {
                        "full_name": cg.full_name if cg else user.name,
                        "email": cg.email if cg else user.email,
                        "phone": cg.phone if cg else (user.phone or ""),
                        "specialization": cg.specialization if cg else "Medication Care",
                        "notes": cg.notes if cg else "",
                    },
                    "assigned_patients": [_serialize_patient(p) for p in assigned],
                }
            )
        patient = db.query(PatientProfile).filter(PatientProfile.user_id == user.id).first()
        return jsonify(
            {
                "user": _serialize_user(user),
                "patient_profile": _serialize_patient(patient) if patient else None,
            }
        )
    finally:
        db.close()


@app.put("/api/profile")
@require_auth()
def update_profile():
    user = request.current_user
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        db_user = db.query(User).filter(User.id == user.id).first()
        if not db_user:
            return jsonify({"error": "User not found"}), 404
        if data.get("name"):
            db_user.name = str(data["name"]).strip()
        if "phone" in data:
            db_user.phone = (str(data["phone"]).strip() if data["phone"] is not None else None)

        if db_user.role == "caregiver":
            cg = db.query(CaregiverProfile).filter(CaregiverProfile.user_id == db_user.id).first()
            if not cg:
                cg = CaregiverProfile(
                    user_id=db_user.id,
                    full_name=db_user.name,
                    email=db_user.email,
                )
                db.add(cg)
            cg.full_name = str(data.get("full_name") or db_user.name).strip()
            db_user.name = cg.full_name
            if "phone" in data:
                cg.phone = db_user.phone
            if "specialization" in data:
                cg.specialization = str(data.get("specialization") or "").strip()
            if "notes" in data:
                cg.notes = str(data.get("notes") or "").strip()
        elif db_user.role == "patient":
            patient = db.query(PatientProfile).filter(PatientProfile.user_id == db_user.id).first()
            if patient:
                if data.get("full_name") or data.get("name"):
                    patient.full_name = str(data.get("full_name") or data.get("name")).strip()
                    db_user.name = patient.full_name
                if "age" in data and data["age"] not in (None, ""):
                    patient.age = int(data["age"])
                if "date_of_birth" in data:
                    patient.date_of_birth = data["date_of_birth"] or None
                if "phone" in data:
                    patient.phone = db_user.phone
                if "primary_condition" in data and data["primary_condition"]:
                    patient.primary_condition = str(data["primary_condition"]).strip()
                if "emergency_contact" in data:
                    patient.emergency_contact = data["emergency_contact"]
                if "notes" in data:
                    patient.notes = data["notes"]
        db.commit()
        db.refresh(db_user)
        return jsonify({"updated": True, "user": _serialize_user(db_user)})
    finally:
        db.close()


@app.get("/api/patients")
@require_auth()
def list_patients():
    user = request.current_user
    db = SessionLocal()
    try:
        ids = _accessible_patient_ids(db, user)
        if not ids:
            return jsonify({"patients": []})
        patients = db.query(PatientProfile).filter(PatientProfile.id.in_(ids)).all()
        return jsonify({"patients": [_serialize_patient(p) for p in patients]})
    finally:
        db.close()


@app.post("/api/patients")
@require_auth()
def create_patient():
    user = request.current_user
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    if not full_name:
        return jsonify({"error": "Patient full name is required"}), 400

    db = SessionLocal()
    try:
        caregiver_id = user.id if user.role == "caregiver" else None
        if not caregiver_id:
            cg = db.query(User).filter(User.role == "caregiver").first()
            caregiver_id = cg.id if cg else None

        profile = PatientProfile(
            user_id=user.id if user.role == "patient" else data.get("user_id"),
            caregiver_id=caregiver_id,
            full_name=full_name,
            age=int(data["age"]) if data.get("age") else None,
            date_of_birth=data.get("date_of_birth"),
            phone=data.get("phone"),
            email=data.get("email"),
            relationship_label=data.get("relationship_label") or ("Assigned Patient" if user.role == "caregiver" else "Family Member"),
            primary_condition=data.get("primary_condition") or "Chronic Care",
            emergency_contact=data.get("emergency_contact"),
            notes=data.get("notes"),
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)
        return jsonify({"patient": _serialize_patient(profile)}), 201
    finally:
        db.close()


@app.get("/api/medications")
@require_auth()
def list_medications():
    user = request.current_user
    patient_id = request.args.get("patient_id", type=int)
    condition = request.args.get("condition")
    status_filter = (request.args.get("status") or "all").strip().lower()
    search_q = (request.args.get("q") or "").strip().lower()

    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify({"medications": []})

        target_ids = [patient_id] if (patient_id and patient_id in allowed_ids) else allowed_ids
        query = db.query(Medication).filter(Medication.patient_id.in_(target_ids))
        if status_filter == "active":
            query = query.filter(Medication.is_active == True)
        elif status_filter == "discontinued":
            query = query.filter(Medication.is_active == False)
        if condition and condition != "All":
            query = query.filter(Medication.condition_category == condition)
        meds = query.order_by(Medication.created_at.desc()).all()
        if search_q:
            meds = [m for m in meds if search_q in (m.name or "").lower() or search_q in (m.condition_category or "").lower()]

        med_ids = [m.id for m in meds]
        logs = db.query(DoseLog).filter(DoseLog.medication_id.in_(med_ids)).all() if med_ids else []
        setting = db.query(NotificationSetting).filter(NotificationSetting.user_id == user.id).first()
        threshold = setting.low_stock_threshold_days if setting else 5

        return jsonify(
            {
                "medications": [
                    _serialize_medication(m, dose_logs=logs, threshold_days=threshold)
                    for m in meds
                ]
            }
        )
    finally:
        db.close()


@app.post("/api/medications")
@require_auth()
def create_medication():
    user = request.current_user
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify({"error": "No patient profile found for user"}), 400
        patient_id = int(data.get("patient_id") or allowed_ids[0])
        if patient_id not in allowed_ids:
            return jsonify({"error": "Access denied to patient profile"}), 403

        name = (data.get("name") or "").strip()
        dosage = (data.get("dosage") or "").strip()
        if not name or not dosage:
            return jsonify({"error": "Medication name and dosage are required"}), 400

        slots_input = data.get("schedule_slots") or ["morning"]
        if isinstance(slots_input, str):
            slots = [s.strip() for s in slots_input.split(",") if s.strip()]
        else:
            slots = [str(s).strip() for s in slots_input if str(s).strip()]
        if not slots:
            slots = ["morning"]

        initial_qty = float(data.get("initial_quantity") or 30)
        remaining_qty = float(data.get("remaining_stock") if data.get("remaining_stock") is not None else initial_qty)

        med = Medication(
            patient_id=patient_id,
            name=name,
            medicine_type=data.get("medicine_type") or "Tablet",
            dosage=dosage,
            condition_category=data.get("condition_category") or "General Wellness",
            initial_quantity=initial_qty,
            remaining_stock=remaining_qty,
            unit=data.get("unit") or "tablets",
            qty_per_dose=float(data.get("qty_per_dose") or 1.0),
            frequency_per_day=int(data.get("frequency_per_day") or len(slots)),
            schedule_slots=",".join(slots),
            morning_time=data.get("morning_time") or "08:00",
            afternoon_time=data.get("afternoon_time") or "13:30",
            night_time=data.get("night_time") or "21:00",
            start_date=data.get("start_date") or date.today().isoformat(),
            end_date=data.get("end_date") or None,
            repeat_days=data.get("repeat_days") or "Daily",
            instructions=data.get("instructions") or "Take as prescribed.",
            prescription_expiry=data.get("prescription_expiry") or "2027-12-31",
            lead_time_days=int(data.get("lead_time_days") or 5),
            ocr_source_text=data.get("ocr_source_text"),
            is_active=bool(data.get("is_active", True)),
        )
        db.add(med)
        db.flush()

        if med.is_active:
            today_str = date.today().isoformat()
            for slot in slots:
                db.add(
                    DoseLog(
                        medication_id=med.id,
                        patient_id=patient_id,
                        scheduled_date=today_str,
                        slot=slot,
                        scheduled_time=getattr(med, f"{slot}_time", "08:00"),
                        status="pending",
                        quantity_taken=0.0,
                    )
                )
        _log_audit(db, user, "CREATE_MEDICATION", "medications", f"Added {med.name} {med.dosage}")
        db.commit()
        db.refresh(med)
        return jsonify({"medication": _serialize_medication(med)}), 201
    finally:
        db.close()


@app.put("/api/medications/<int:med_id>")
@require_auth()
def update_medication(med_id):
    user = request.current_user
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        med = db.query(Medication).filter(Medication.id == med_id).first()
        if not med or med.patient_id not in allowed_ids:
            return jsonify({"error": "Medication not found"}), 404

        for field in [
            "name", "medicine_type", "dosage", "condition_category", "unit", "instructions",
            "prescription_expiry", "morning_time", "afternoon_time", "night_time",
            "start_date", "end_date", "repeat_days",
        ]:
            if field in data:
                setattr(med, field, data[field])

        if "is_active" in data and data["is_active"] is not None:
            med.is_active = bool(data["is_active"])
        if "remaining_stock" in data and data["remaining_stock"] is not None:
            med.remaining_stock = max(0.0, float(data["remaining_stock"]))
        if "initial_quantity" in data and data["initial_quantity"] is not None:
            med.initial_quantity = max(1.0, float(data["initial_quantity"]))
        if "qty_per_dose" in data and data["qty_per_dose"] is not None:
            med.qty_per_dose = max(0.25, float(data["qty_per_dose"]))
        if "frequency_per_day" in data and data["frequency_per_day"] is not None:
            med.frequency_per_day = max(1, int(data["frequency_per_day"]))
        if "schedule_slots" in data and data["schedule_slots"]:
            slots = data["schedule_slots"]
            med.schedule_slots = ",".join(slots) if isinstance(slots, list) else str(slots)

        db.commit()
        db.refresh(med)

        calendar_sync = {"synced": 0, "status": "not_linked"}
        try:
            from google_calendar import has_saved_token, sync_medication_reminders
            if has_saved_token():
                events = sync_medication_reminders(
                    [
                        {
                            "name": med.name,
                            "dosage": med.dosage,
                            "schedule_slots": med.schedule_slots,
                            "morning_time": med.morning_time,
                            "afternoon_time": med.afternoon_time,
                            "night_time": med.night_time,
                            "start_date": med.start_date,
                            "end_date": med.end_date,
                            "repeat_days": med.repeat_days or "Daily",
                            "instructions": med.instructions or "",
                            "is_active": med.is_active,
                        }
                    ],
                    allow_interactive=False,
                )
                calendar_sync = {"synced": len(events), "status": "ok", "events": events}
        except Exception as exc:
            calendar_sync = {"synced": 0, "status": "error", "error": str(exc)}

        return jsonify({"medication": _serialize_medication(med), "calendar_sync": calendar_sync})
    finally:
        db.close()


@app.post("/api/medications/<int:med_id>/refill")
@require_auth()
def refill_medication(med_id):
    user = request.current_user
    data = request.get_json(silent=True) or {}
    added_qty = float(data.get("added_quantity") or 30)
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        med = db.query(Medication).filter(Medication.id == med_id).first()
        if not med or med.patient_id not in allowed_ids:
            return jsonify({"error": "Medication not found"}), 404

        med.remaining_stock = round(float(med.remaining_stock) + added_qty, 1)
        if med.remaining_stock > med.initial_quantity:
            med.initial_quantity = med.remaining_stock

        db.add(
            NotificationLog(
                patient_id=med.patient_id,
                recipient_user_id=user.id,
                medication_id=med.id,
                alert_type="refill",
                channel="push",
                title=f"Refill Logged: {med.name}",
                message=f"Added {int(added_qty)} {med.unit}. Updated stock: {int(med.remaining_stock)} {med.unit}.",
                is_read=True,
            )
        )
        _log_audit(db, user, "REFILL_MEDICATION", "medications", f"Refilled {med.name} by +{int(added_qty)} {med.unit}")
        db.commit()
        db.refresh(med)
        return jsonify({"medication": _serialize_medication(med)})
    finally:
        db.close()


@app.delete("/api/medications/<int:med_id>")
@require_auth()
def delete_medication(med_id):
    user = request.current_user
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        med = db.query(Medication).filter(Medication.id == med_id).first()
        if not med or med.patient_id not in allowed_ids:
            return jsonify({"error": "Medication not found"}), 404
        med_name = med.name
        db.delete(med)
        _log_audit(db, user, "DELETE_MEDICATION", "medications", f"Deleted {med_name} (id={med_id})")
        db.commit()
        return jsonify({"deleted": True, "id": med_id})
    finally:
        db.close()


@app.get("/api/doses/today")
@require_auth()
def get_today_doses():
    user = request.current_user
    patient_id = request.args.get("patient_id", type=int)
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify({"date": date.today().isoformat(), "doses": []})
        target_ids = [patient_id] if (patient_id and patient_id in allowed_ids) else [allowed_ids[0]]

        _ensure_today_doses(db, target_ids)
        today_str = date.today().isoformat()
        logs = (
            db.query(DoseLog)
            .filter(DoseLog.patient_id.in_(target_ids), DoseLog.scheduled_date == today_str)
            .order_by(DoseLog.scheduled_time.asc())
            .all()
        )
        meds_map = {
            m.id: m
            for m in db.query(Medication).filter(Medication.patient_id.in_(target_ids)).all()
        }
        all_logs = db.query(DoseLog).filter(DoseLog.patient_id.in_(target_ids)).all()

        result = []
        seen_slots = set()
        for log in logs:
            key = (log.medication_id, log.slot)
            if key in seen_slots:
                continue
            seen_slots.add(key)
            med = meds_map.get(log.medication_id)
            if not med or not med.is_active:
                continue
            pred = compute_refill_prediction(med, dose_logs=all_logs)
            result.append(
                {
                    "id": log.id,
                    "medication_id": med.id,
                    "patient_id": log.patient_id,
                    "medication_name": med.name,
                    "medicine_type": getattr(med, "medicine_type", "Tablet") or "Tablet",
                    "dosage": med.dosage,
                    "condition_category": med.condition_category,
                    "unit": med.unit,
                    "qty_per_dose": med.qty_per_dose,
                    "remaining_stock": round(float(med.remaining_stock), 1),
                    "days_remaining": pred["days_remaining"],
                    "urgency": pred["urgency"],
                    "instructions": med.instructions,
                    "scheduled_date": log.scheduled_date,
                    "slot": log.slot,
                    "scheduled_time": log.scheduled_time,
                    "status": log.status,
                    "action_at": log.action_at.isoformat() if log.action_at else None,
                }
            )
        return jsonify({"date": today_str, "doses": result})
    finally:
        db.close()


@app.get("/api/doses/history")
@require_auth()
def get_dose_history():
    user = request.current_user
    patient_id = request.args.get("patient_id", type=int)
    period = (request.args.get("period") or "weekly").strip().lower()
    date_filter = (request.args.get("date") or "").strip()
    status_filter = (request.args.get("status") or "all").strip().lower()

    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify({"history": [], "summary": {"taken": 0, "missed": 0, "snoozed": 0, "pending": 0}})
        target_ids = [patient_id] if (patient_id and patient_id in allowed_ids) else [allowed_ids[0]]

        query = db.query(DoseLog).filter(DoseLog.patient_id.in_(target_ids))
        today = date.today()
        if date_filter:
            query = query.filter(DoseLog.scheduled_date == date_filter)
        elif period == "daily":
            query = query.filter(DoseLog.scheduled_date == today.isoformat())
        elif period == "weekly":
            query = query.filter(DoseLog.scheduled_date >= (today - timedelta(days=6)).isoformat())
        elif period == "monthly":
            query = query.filter(DoseLog.scheduled_date >= (today - timedelta(days=29)).isoformat())

        if status_filter in ("taken", "missed", "snoozed", "pending"):
            query = query.filter(DoseLog.status == status_filter)

        logs = query.order_by(DoseLog.scheduled_date.desc(), DoseLog.scheduled_time.asc()).limit(250).all()
        meds_map = {
            m.id: m
            for m in db.query(Medication).filter(Medication.patient_id.in_(target_ids)).all()
        }

        history = []
        summary = {"taken": 0, "missed": 0, "snoozed": 0, "pending": 0}
        for log in logs:
            med = meds_map.get(log.medication_id)
            if not med:
                continue
            if log.status in summary:
                summary[log.status] += 1
            history.append(
                {
                    "id": log.id,
                    "medication_id": med.id,
                    "patient_id": log.patient_id,
                    "medication_name": med.name,
                    "medicine_type": getattr(med, "medicine_type", "Tablet") or "Tablet",
                    "dosage": med.dosage,
                    "condition_category": med.condition_category,
                    "scheduled_date": log.scheduled_date,
                    "slot": log.slot,
                    "scheduled_time": log.scheduled_time,
                    "status": log.status,
                    "action_at": log.action_at.isoformat() if log.action_at else None,
                    "quantity_taken": log.quantity_taken,
                }
            )
        return jsonify({"history": history, "summary": summary})
    finally:
        db.close()


@app.post("/api/reminders/check-due")
@require_auth()
def check_due_reminders():
    user = request.current_user
    data = request.get_json(silent=True) or {}
    patient_id = data.get("patient_id")
    now_hhmm = datetime.now().strftime("%H:%M")
    today_str = date.today().isoformat()

    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify({"due_reminders": [], "generated": 0})
        target_ids = [int(patient_id)] if (patient_id and int(patient_id) in allowed_ids) else allowed_ids
        _ensure_today_doses(db, target_ids)

        logs = (
            db.query(DoseLog)
            .filter(
                DoseLog.patient_id.in_(target_ids),
                DoseLog.scheduled_date == today_str,
                DoseLog.status.in_(["pending", "snoozed"]),
            )
            .all()
        )
        meds_map = {m.id: m for m in db.query(Medication).filter(Medication.patient_id.in_(target_ids)).all()}
        existing_notifs = (
            db.query(NotificationLog)
            .filter(NotificationLog.patient_id.in_(target_ids), NotificationLog.alert_type == "reminder")
            .all()
        )
        existing_titles = {(n.patient_id, n.medication_id, n.title) for n in existing_notifs}

        due_list = []
        generated = 0
        for log in logs:
            med = meds_map.get(log.medication_id)
            if not med or not med.is_active:
                continue
            if (log.scheduled_time or "08:00") <= now_hhmm:
                title = f"Dose Due ({today_str} {log.scheduled_time}): {med.name}"
                due_list.append(
                    {
                        "dose_id": log.id,
                        "patient_id": log.patient_id,
                        "medication_id": med.id,
                        "medication_name": med.name,
                        "dosage": med.dosage,
                        "scheduled_time": log.scheduled_time,
                        "slot": log.slot,
                        "status": log.status,
                    }
                )
                if (log.patient_id, med.id, title) not in existing_titles:
                    existing_titles.add((log.patient_id, med.id, title))
                    db.add(
                        NotificationLog(
                            patient_id=log.patient_id,
                            recipient_user_id=user.id,
                            medication_id=med.id,
                            alert_type="reminder",
                            channel="push",
                            title=title,
                            message=f"Time to take {med.name} {med.dosage} ({log.slot} schedule at {log.scheduled_time}).",
                            is_read=False,
                        )
                    )
                    generated += 1
        if generated > 0:
            db.commit()

        # Also check Prescription Expiry & Low-Stock Refill Alerts (deduplicated per day)
        all_meds = (
            db.query(Medication)
            .filter(Medication.patient_id.in_(target_ids), Medication.is_active == True)
            .all()
        )
        all_logs_for_refill = (
            db.query(DoseLog).filter(DoseLog.patient_id.in_(target_ids)).all()
        )
        existing_auto = (
            db.query(NotificationLog)
            .filter(
                NotificationLog.patient_id.in_(target_ids),
                NotificationLog.alert_type.in_(["expiry", "refill"]),
            )
            .all()
        )
        existing_auto_keys = {(n.patient_id, n.medication_id, n.alert_type, n.title) for n in existing_auto}
        expiry_alerts = 0
        refill_generated = 0

        for med in all_meds:
            pred = compute_refill_prediction(med, dose_logs=all_logs_for_refill)
            if pred.get("expiry_status") in ("expired", "expiring_soon"):
                days_left = pred.get("expiry_days_left")
                label = "Prescription Expired" if days_left < 0 else f"Prescription Expiring ({days_left}d)"
                title = f"{label}: {med.name}"
                if (med.patient_id, med.id, "expiry", title) not in existing_auto_keys:
                    existing_auto_keys.add((med.patient_id, med.id, "expiry", title))
                    db.add(
                        NotificationLog(
                            patient_id=med.patient_id,
                            recipient_user_id=user.id,
                            medication_id=med.id,
                            alert_type="expiry",
                            channel="email",
                            title=title,
                            message=(
                                f"{med.name} ({med.dosage}) prescription expired on {med.prescription_expiry}. Please renew."
                                if days_left < 0
                                else f"{med.name} ({med.dosage}) prescription expires on {med.prescription_expiry} ({days_left} days left)."
                            ),
                            is_read=False,
                        )
                    )
                    expiry_alerts += 1
            if pred.get("urgency") == "critical":
                title = f"Refill Needed ({today_str}): {med.name}"
                if (med.patient_id, med.id, "refill", title) not in existing_auto_keys:
                    existing_auto_keys.add((med.patient_id, med.id, "refill", title))
                    db.add(
                        NotificationLog(
                            patient_id=med.patient_id,
                            recipient_user_id=user.id,
                            medication_id=med.id,
                            alert_type="refill",
                            channel="push",
                            title=title,
                            message=f"{med.name} ({med.dosage}) has {int(med.remaining_stock)} {med.unit} left (~{pred['days_remaining']} days). Please arrange a refill.",
                            is_read=False,
                        )
                    )
                    refill_generated += 1

        if expiry_alerts > 0 or refill_generated > 0:
            db.commit()

        return jsonify(
            {
                "due_reminders": due_list,
                "generated": generated,
                "expiry_alerts_generated": expiry_alerts,
                "refill_alerts_generated": refill_generated,
                "checked_at": now_hhmm,
            }
        )
    finally:
        db.close()


@app.post("/api/doses/<int:dose_id>/action")
@require_auth()
def act_on_dose(dose_id):
    user = request.current_user
    data = request.get_json(silent=True) or {}
    action = (data.get("action") or "").strip().lower()
    if action not in ("taken", "missed", "snoozed", "pending"):
        return jsonify({"error": "Invalid action. Must be taken, missed, snoozed, or pending"}), 400

    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        log = db.query(DoseLog).filter(DoseLog.id == dose_id).first()
        if not log or log.patient_id not in allowed_ids:
            return jsonify({"error": "Dose schedule entry not found"}), 404

        med = db.query(Medication).filter(Medication.id == log.medication_id).first()
        prev_status = log.status
        log.status = action
        log.action_at = datetime.now(timezone.utc).replace(tzinfo=None) if action != "pending" else None

        if med:
            # Adjust stock accurately when transitioning into or out of 'taken'
            if prev_status != "taken" and action == "taken":
                med.remaining_stock = max(0.0, round(float(med.remaining_stock) - float(med.qty_per_dose), 2))
                log.quantity_taken = med.qty_per_dose

                pred = compute_refill_prediction(med)
                if pred["urgency"] == "critical":
                    db.add(
                        NotificationLog(
                            patient_id=med.patient_id,
                            recipient_user_id=user.id,
                            medication_id=med.id,
                            alert_type="refill",
                            channel="push",
                            title=f"Low Stock Alert: {med.name}",
                            message=f"{med.name} ({med.dosage}) has {int(med.remaining_stock)} {med.unit} left (~{pred['days_remaining']} days). Arrange a refill soon.",
                        )
                    )
            elif prev_status == "taken" and action != "taken":
                med.remaining_stock = round(float(med.remaining_stock) + float(log.quantity_taken or med.qty_per_dose), 2)
                log.quantity_taken = 0.0

            if action == "missed" and prev_status != "missed":
                patient = db.query(PatientProfile).filter(PatientProfile.id == log.patient_id).first()
                recipient_id = (patient.caregiver_id if patient and patient.caregiver_id else user.id)
                db.add(
                    NotificationLog(
                        patient_id=log.patient_id,
                        recipient_user_id=recipient_id,
                        medication_id=med.id,
                        alert_type="missed_dose",
                        channel="push",
                        title=f"Missed Dose: {med.name} ({log.slot.title()})",
                        message=f"{patient.full_name if patient else 'Patient'} missed {med.name} {med.dosage} scheduled for {log.scheduled_time}.",
                    )
                )

        db.commit()
        return jsonify(
            {
                "dose": {
                    "id": log.id,
                    "status": log.status,
                    "action_at": log.action_at.isoformat() if log.action_at else None,
                    "remaining_stock": round(float(med.remaining_stock), 1) if med else None,
                }
            }
        )
    finally:
        db.close()


@app.post("/api/ocr/extract")
@require_auth()
def ocr_extract():
    """
    Runs Tesseract OCR on uploaded image (base64 or file) or parses raw Tesseract text,
    returning structured medicine fields ready to save into SQLAlchemy.
    """
    raw_text = ""
    engine_used = "tesseract-server"

    if request.content_type and "multipart/form-data" in request.content_type:
        file = request.files.get("file")
        if not file:
            return jsonify({"error": "No image file provided"}), 400
        import base64
        b64 = base64.b64encode(file.read()).decode("ascii")
        try:
            raw_text = run_tesseract_on_base64(b64)
        except Exception as exc:
            return jsonify({"error": f"Tesseract OCR error: {exc}"}), 422
    else:
        data = request.get_json(silent=True) or {}
        if data.get("raw_text"):
            raw_text = data["raw_text"]
            engine_used = data.get("engine") or "tesseract-client"
        elif data.get("image_base64"):
            try:
                raw_text = run_tesseract_on_base64(data["image_base64"])
            except Exception as exc:
                return jsonify({"error": f"Tesseract OCR error: {exc}"}), 422
        else:
            return jsonify({"error": "Provide image_base64 or raw_text"}), 400

    parsed = parse_prescription_text(raw_text)
    parsed["ocr_engine"] = engine_used
    return jsonify({"extraction": parsed})


@app.get("/api/analytics")
@require_auth()
def get_analytics():
    user = request.current_user
    patient_id = request.args.get("patient_id", type=int)
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify({"adherence_rate": 0, "daily_trend": [], "slot_consistency": [], "condition_distribution": [], "refill_runway": []})
        target_ids = [patient_id] if (patient_id and patient_id in allowed_ids) else [allowed_ids[0]]

        _ensure_today_doses(db, target_ids)
        meds = db.query(Medication).filter(Medication.patient_id.in_(target_ids), Medication.is_active == True).all()
        logs = db.query(DoseLog).filter(DoseLog.patient_id.in_(target_ids)).all()

        completed = [l for l in logs if l.status in ("taken", "missed")]
        taken_total = sum(1 for l in completed if l.status == "taken")
        missed_total = sum(1 for l in completed if l.status == "missed")
        pending_today = sum(1 for l in logs if l.scheduled_date == date.today().isoformat() and l.status in ("pending", "snoozed"))
        adherence_rate = round((taken_total / len(completed)) * 100, 1) if completed else 0.0

        # 14-day daily trend
        today = date.today()
        daily_trend = []
        streak_days = 0
        streak_broken = False
        for offset in range(13, -1, -1):
            d_obj = today - timedelta(days=offset)
            d_str = d_obj.isoformat()
            d_logs = [l for l in logs if l.scheduled_date == d_str]
            t = sum(1 for l in d_logs if l.status == "taken")
            m = sum(1 for l in d_logs if l.status == "missed")
            denom = t + m
            pct = round((t / denom) * 100, 1) if denom > 0 else 0.0
            daily_trend.append(
                {
                    "date": d_str,
                    "label": d_obj.strftime("%b %d"),
                    "taken": t,
                    "missed": m,
                    "adherence_pct": pct,
                }
            )

        for day_item in reversed(daily_trend[:-1]):
            if not streak_broken and day_item["missed"] == 0 and day_item["taken"] > 0:
                streak_days += 1
            elif day_item["missed"] > 0:
                streak_broken = True

        # Slot consistency
        slot_consistency = []
        for slot_name in ("morning", "afternoon", "night"):
            s_logs = [l for l in completed if l.slot == slot_name]
            s_t = sum(1 for l in s_logs if l.status == "taken")
            s_m = sum(1 for l in s_logs if l.status == "missed")
            rate = round((s_t / len(s_logs)) * 100, 1) if s_logs else 0.0
            slot_consistency.append(
                {
                    "slot": slot_name.title(),
                    "taken": s_t,
                    "missed": s_m,
                    "rate": rate,
                }
            )

        # Condition distribution & Refill runway
        cond_map = {}
        refill_runway = []
        for med in meds:
            pred = compute_refill_prediction(med, dose_logs=logs)
            refill_runway.append(
                {
                    "id": med.id,
                    "name": med.name,
                    "dosage": med.dosage,
                    "condition": med.condition_category,
                    "remaining_stock": pred["remaining_stock"],
                    "unit": med.unit,
                    "days_remaining": pred["days_remaining"],
                    "estimated_depletion_date": pred["estimated_depletion_date"],
                    "recommended_refill_date": pred["recommended_refill_date"],
                    "urgency": pred["urgency"],
                    "status_label": pred["status_label"],
                    "prescription_expiry": med.prescription_expiry,
                    "expiry_days_left": pred.get("expiry_days_left"),
                    "expiry_status": pred.get("expiry_status", "valid"),
                }
            )
            c = cond_map.setdefault(med.condition_category, {"condition": med.condition_category, "count": 0, "days_sum": 0.0})
            c["count"] += 1
            c["days_sum"] += pred["days_remaining"]

        refill_runway.sort(key=lambda x: x["days_remaining"])
        condition_distribution = [
            {
                "condition": v["condition"],
                "count": v["count"],
                "avg_days_left": round(v["days_sum"] / v["count"], 1),
            }
            for v in cond_map.values()
        ]

        return jsonify(
            {
                "adherence_rate": adherence_rate,
                "streak_days": streak_days,
                "taken_count": taken_total,
                "missed_count": missed_total,
                "pending_today": pending_today,
                "active_medications": len(meds),
                "low_stock_count": sum(1 for r in refill_runway if r["urgency"] in ("critical", "warning")),
                "daily_trend": daily_trend,
                "slot_consistency": slot_consistency,
                "condition_distribution": condition_distribution,
                "refill_runway": refill_runway,
            }
        )
    finally:
        db.close()


@app.get("/api/notifications")
@require_auth()
def list_notifications():
    user = request.current_user
    patient_id = request.args.get("patient_id", type=int)
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify({"notifications": []})
        target_ids = [patient_id] if (patient_id and patient_id in allowed_ids) else allowed_ids
        notifs = (
            db.query(NotificationLog)
            .filter(NotificationLog.patient_id.in_(target_ids))
            .order_by(NotificationLog.created_at.desc())
            .limit(40)
            .all()
        )
        patients_map = {p.id: p.full_name for p in db.query(PatientProfile).filter(PatientProfile.id.in_(target_ids)).all()}
        return jsonify(
            {
                "notifications": [
                    {
                        "id": n.id,
                        "patient_id": n.patient_id,
                        "patient_name": patients_map.get(n.patient_id, "Patient"),
                        "medication_id": n.medication_id,
                        "alert_type": n.alert_type,
                        "channel": n.channel,
                        "title": n.title,
                        "message": n.message,
                        "is_read": n.is_read,
                        "created_at": n.created_at.isoformat() if n.created_at else None,
                    }
                    for n in notifs
                ]
            }
        )
    finally:
        db.close()


@app.post("/api/notifications/ping")
@require_auth(roles=["caregiver"])
def send_reminder_ping():
    user = request.current_user
    data = request.get_json(silent=True) or {}
    patient_id = int(data.get("patient_id") or 0)
    channel = (data.get("channel") or "push").lower()
    if channel not in ("push", "email", "sms"):
        channel = "push"
    message = (data.get("message") or "").strip()
    title = (data.get("title") or f"Reminder from {user.name}").strip()

    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if patient_id not in allowed_ids:
            return jsonify({"error": "Access denied to patient"}), 403
        if not message:
            return jsonify({"error": "Notification message is required"}), 400

        notif = NotificationLog(
            patient_id=patient_id,
            recipient_user_id=user.id,
            alert_type="caregiver_ping",
            channel=channel,
            title=title,
            message=message,
            is_read=False,
        )
        db.add(notif)
        _log_audit(db, user, "DISPATCH_REMINDER", "notifications", f"Sent {channel} reminder to patient #{patient_id}")
        db.commit()
        db.refresh(notif)
        return jsonify({"sent": True, "id": notif.id}), 201
    finally:
        db.close()


@app.post("/api/alerts/emergency")
@require_auth(roles=["patient"])
def send_emergency_alert():
    """Allow a patient to trigger an emergency alert to their assigned caregiver."""
    user = request.current_user
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "Patient requested immediate medication assistance.").strip()
    requested_pid = data.get("patient_id")

    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify({"error": "No accessible patient profile found"}), 400
        patient_id = int(requested_pid) if (requested_pid and int(requested_pid) in allowed_ids) else allowed_ids[0]
        patient = db.query(PatientProfile).filter(PatientProfile.id == patient_id).first()
        recipient_id = (patient.caregiver_id if patient and patient.caregiver_id else user.id)

        notif = NotificationLog(
            patient_id=patient_id,
            recipient_user_id=recipient_id,
            alert_type="emergency",
            channel="sms",
            title=f"EMERGENCY ALERT: {patient.full_name if patient else user.name}",
            message=message,
            is_read=False,
        )
        db.add(notif)
        _log_audit(db, user, "EMERGENCY_ALERT", "notifications", f"Emergency alert for patient #{patient_id}: {message[:120]}")
        db.commit()
        db.refresh(notif)
        return jsonify({"sent": True, "id": notif.id, "alert_type": "emergency"}), 201
    finally:
        db.close()


@app.patch("/api/notifications/<int:notif_id>/read")
@require_auth()
def mark_notification_read(notif_id):
    user = request.current_user
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        notif = db.query(NotificationLog).filter(NotificationLog.id == notif_id).first()
        if not notif or notif.patient_id not in allowed_ids:
            return jsonify({"error": "Notification not found"}), 404
        notif.is_read = True
        db.commit()
        return jsonify({"id": notif.id, "is_read": True})
    finally:
        db.close()


@app.put("/api/settings/notifications")
@require_auth(roles=["caregiver", "admin"])
def update_notification_settings():
    user = request.current_user
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        setting = db.query(NotificationSetting).filter(NotificationSetting.user_id == user.id).first()
        if not setting:
            setting = NotificationSetting(user_id=user.id)
            db.add(setting)

        for bool_field in ("push_enabled", "email_enabled", "sms_enabled"):
            if bool_field in data:
                setattr(setting, bool_field, bool(data[bool_field]))
        if "low_stock_threshold_days" in data:
            setting.low_stock_threshold_days = max(1, min(30, int(data["low_stock_threshold_days"])))
        if "caregiver_escalation_minutes" in data:
            setting.caregiver_escalation_minutes = max(10, min(240, int(data["caregiver_escalation_minutes"])))
        for time_field in ("morning_window", "afternoon_window", "night_window"):
            if time_field in data and data[time_field]:
                setattr(setting, time_field, str(data[time_field]))

        _log_audit(db, user, "UPDATE_ALERT_SETTINGS", "notification_settings", f"Updated escalation={setting.caregiver_escalation_minutes}m, lead={setting.low_stock_threshold_days}d")
        db.commit()
        return jsonify({"updated": True})
    finally:
        db.close()


@app.get("/api/caregiver/overview")
@require_auth(roles=["caregiver", "admin"])
def caregiver_overview():
    user = request.current_user
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify(
                {
                    "summary": {
                        "assigned_patients": 0,
                        "doses_taken_today": 0,
                        "doses_missed_today": 0,
                        "doses_pending_today": 0,
                        "total_doses_today": 0,
                        "refill_alerts": 0,
                        "adherence_rate": 0.0,
                        "taken_14d": 0,
                        "missed_14d": 0,
                        "total_14d": 0,
                    },
                    "patients": [],
                    "today_schedule": [],
                    "alerts": [],
                }
            )

        _ensure_today_doses(db, allowed_ids)
        today_str = date.today().isoformat()
        cutoff_str = (date.today() - timedelta(days=13)).isoformat()

        patients = (
            db.query(PatientProfile)
            .filter(PatientProfile.id.in_(allowed_ids))
            .order_by(PatientProfile.id.asc())
            .all()
        )
        meds = (
            db.query(Medication)
            .filter(Medication.patient_id.in_(allowed_ids), Medication.is_active == True)
            .all()
        )
        all_logs = (
            db.query(DoseLog)
            .filter(DoseLog.patient_id.in_(allowed_ids))
            .order_by(DoseLog.scheduled_time.asc())
            .all()
        )
        notifs = (
            db.query(NotificationLog)
            .filter(NotificationLog.patient_id.in_(allowed_ids))
            .order_by(NotificationLog.created_at.desc())
            .limit(12)
            .all()
        )

        patients_map = {p.id: p for p in patients}
        meds_map = {m.id: m for m in meds}

        med_predictions = {}
        meds_by_patient = {}
        for m in meds:
            p_logs = [l for l in all_logs if l.patient_id == m.patient_id]
            pred = compute_refill_prediction(m, dose_logs=p_logs)
            med_predictions[m.id] = pred
            meds_by_patient.setdefault(m.patient_id, []).append(m)

        # Deduplicate today's logs per (patient_id, medication_id, slot)
        today_schedule = []
        seen_today = set()
        for log in all_logs:
            if log.scheduled_date != today_str:
                continue
            key = (log.patient_id, log.medication_id, log.slot)
            if key in seen_today:
                continue
            seen_today.add(key)
            med = meds_map.get(log.medication_id)
            pat = patients_map.get(log.patient_id)
            if not med or not pat:
                continue
            pred = med_predictions.get(med.id)
            today_schedule.append(
                {
                    "id": log.id,
                    "patient_id": pat.id,
                    "patient_name": pat.full_name,
                    "medication_id": med.id,
                    "medication_name": med.name,
                    "dosage": med.dosage,
                    "unit": med.unit,
                    "condition_category": med.condition_category,
                    "slot": log.slot,
                    "scheduled_time": log.scheduled_time,
                    "status": log.status,
                    "remaining_stock": round(float(med.remaining_stock), 1),
                    "days_remaining": pred["days_remaining"] if pred else 0,
                    "urgency": pred["urgency"] if pred else "nominal",
                }
            )

        completed_14d = [
            l for l in all_logs
            if l.scheduled_date >= cutoff_str and l.status in ("taken", "missed")
        ]
        taken_14d = sum(1 for l in completed_14d if l.status == "taken")
        missed_14d = sum(1 for l in completed_14d if l.status == "missed")
        total_14d = len(completed_14d)
        adherence_rate = round((taken_14d / total_14d) * 100, 1) if total_14d else 0.0

        patient_cards = []
        for p in patients:
            p_meds = meds_by_patient.get(p.id, [])
            p_today = [d for d in today_schedule if d["patient_id"] == p.id]
            p_completed = [
                l for l in completed_14d
                if l.patient_id == p.id
            ]
            p_taken = sum(1 for l in p_completed if l.status == "taken")
            p_adh = round((p_taken / len(p_completed)) * 100, 1) if p_completed else 0.0
            p_low_stock = sum(
                1 for m in p_meds
                if med_predictions.get(m.id, {}).get("urgency") in ("critical", "warning")
            )
            patient_cards.append(
                {
                    **_serialize_patient(p),
                    "active_medications": len(p_meds),
                    "today_taken": sum(1 for d in p_today if d["status"] == "taken"),
                    "today_missed": sum(1 for d in p_today if d["status"] == "missed"),
                    "today_total": len(p_today),
                    "adherence_rate": p_adh,
                    "low_stock_count": p_low_stock,
                }
            )

        refill_alerts = sum(
            1 for pred in med_predictions.values()
            if pred.get("urgency") in ("critical", "warning")
        )
        doses_taken_today = sum(1 for d in today_schedule if d["status"] == "taken")
        doses_missed_today = sum(1 for d in today_schedule if d["status"] == "missed")
        doses_pending_today = sum(
            1 for d in today_schedule if d["status"] in ("pending", "snoozed")
        )

        return jsonify(
            {
                "summary": {
                    "assigned_patients": len(patients),
                    "doses_taken_today": doses_taken_today,
                    "doses_missed_today": doses_missed_today,
                    "doses_pending_today": doses_pending_today,
                    "total_doses_today": len(today_schedule),
                    "refill_alerts": refill_alerts,
                    "adherence_rate": adherence_rate,
                    "taken_14d": taken_14d,
                    "missed_14d": missed_14d,
                    "total_14d": total_14d,
                },
                "patients": patient_cards,
                "today_schedule": today_schedule,
                "alerts": [
                    {
                        "id": n.id,
                        "patient_id": n.patient_id,
                        "patient_name": patients_map[n.patient_id].full_name
                        if n.patient_id in patients_map
                        else "Patient",
                        "medication_id": n.medication_id,
                        "alert_type": n.alert_type,
                        "channel": n.channel,
                        "title": n.title,
                        "message": n.message,
                        "is_read": n.is_read,
                        "created_at": n.created_at.isoformat() if n.created_at else None,
                    }
                    for n in notifs
                ],
            }
        )
    finally:
        db.close()


@app.get("/api/admin/overview")
@require_auth(roles=["admin"])
def admin_overview():
    db = SessionLocal()
    try:
        users = db.query(User).order_by(User.id.asc()).all()
        patients = db.query(PatientProfile).order_by(PatientProfile.id.asc()).all()
        meds_count = db.query(Medication).filter(Medication.is_active == True).count()
        logs = db.query(DoseLog).filter(DoseLog.status.in_(["taken", "missed"])).all()
        taken = sum(1 for l in logs if l.status == "taken")
        platform_adherence = round((taken / len(logs)) * 100, 1) if logs else 0.0
        notif_count = db.query(NotificationLog).count()

        return jsonify(
            {
                "database": get_db_info(),
                "stats": {
                    "total_users": len(users),
                    "total_patients": len(patients),
                    "active_medications": meds_count,
                    "platform_adherence": platform_adherence,
                    "notifications_dispatched": notif_count,
                },
                "users": [_serialize_user(u) for u in users],
                "patients": [_serialize_patient(p) for p in patients],
            }
        )
    finally:
        db.close()


@app.patch("/api/admin/patients/<int:patient_id>/assign")
@require_auth(roles=["admin"])
def admin_assign_caregiver(patient_id):
    user = request.current_user
    data = request.get_json(silent=True) or {}
    caregiver_id = data.get("caregiver_id")
    db = SessionLocal()
    try:
        patient = db.query(PatientProfile).filter(PatientProfile.id == patient_id).first()
        if not patient:
            return jsonify({"error": "Patient not found"}), 404
        if caregiver_id:
            cg = db.query(User).filter(User.id == int(caregiver_id), User.role == "caregiver").first()
            if not cg:
                return jsonify({"error": "Valid caregiver user not found"}), 400
            patient.caregiver_id = cg.id
        else:
            patient.caregiver_id = None
        _log_audit(db, user, "ASSIGN_CAREGIVER", "patient_profiles", f"Patient #{patient_id} assigned to caregiver #{caregiver_id}")
        db.commit()
        db.refresh(patient)
        return jsonify({"patient": _serialize_patient(patient)})
    finally:
        db.close()


@app.get("/api/admin/audit-logs")
@require_auth(roles=["admin"])
def admin_audit_logs():
    limit = min(200, max(10, request.args.get("limit", default=60, type=int)))
    db = SessionLocal()
    try:
        rows = (
            db.query(AuditLog)
            .order_by(AuditLog.created_at.desc())
            .limit(limit)
            .all()
        )
        return jsonify(
            {
                "logs": [
                    {
                        "id": r.id,
                        "user_email": r.user_email or "system",
                        "user_role": r.user_role or "system",
                        "action": r.action,
                        "resource": r.resource,
                        "details": r.details or "",
                        "created_at": r.created_at.isoformat() if r.created_at else None,
                    }
                    for r in rows
                ]
            }
        )
    finally:
        db.close()


@app.post("/api/calendar/sync")
@require_auth()
def sync_google_calendar():
    """Local VS Code endpoint: sync active medication schedules via backend/google_calendar.py."""
    user = request.current_user
    data = request.get_json(silent=True) or {}
    patient_id = data.get("patient_id")
    db = SessionLocal()
    try:
        allowed_ids = _accessible_patient_ids(db, user)
        if not allowed_ids:
            return jsonify({"error": "No accessible patient profile found"}), 400
        target_id = int(patient_id) if (patient_id and int(patient_id) in allowed_ids) else allowed_ids[0]
        meds = (
            db.query(Medication)
            .filter(Medication.patient_id == target_id, Medication.is_active == True)
            .all()
        )
        med_payload = [
            {
                "name": m.name,
                "dosage": m.dosage,
                "schedule_slots": m.schedule_slots,
                "morning_time": m.morning_time,
                "afternoon_time": m.afternoon_time,
                "night_time": m.night_time,
                "start_date": m.start_date,
                "end_date": m.end_date,
                "repeat_days": m.repeat_days or "Daily",
                "instructions": m.instructions or "",
                "is_active": m.is_active,
            }
            for m in meds
        ]
        try:
            from google_calendar import sync_medication_reminders
            events = sync_medication_reminders(med_payload, allow_interactive=False)
            _log_audit(db, user, "CALENDAR_SYNC", "google_calendar", f"Synced {len(events)} event(s) for patient #{target_id}")
            db.commit()
            return jsonify({"synced": len(events), "events": events})
        except FileNotFoundError as exc:
            return jsonify({"error": str(exc)}), 400
        except ImportError:
            return (
                jsonify(
                    {
                        "error": (
                            "Google Calendar packages are not installed. Run: "
                            "pip install google-api-python-client google-auth-httplib2 google-auth-oauthlib"
                        )
                    }
                ),
                400,
            )
    finally:
        db.close()


if __name__ == "__main__":
    port = int(os.environ.get("FLASK_PORT", "5001"))
    app.run(host="127.0.0.1", port=port, debug=False)
