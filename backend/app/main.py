from datetime import date, datetime, timezone, timedelta
from typing import Optional
import httpx
from pydantic import BaseModel
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import Column, Integer, String, inspect, text
from sqlalchemy.orm import Session

from . import models, schemas, auth, reminders
from .database import engine, get_db
import io
import os
import re
import spacy
from PIL import Image, ImageOps, ImageEnhance
from fastapi import UploadFile, File
import pytesseract

pytesseract.pytesseract.tesseract_cmd = os.getenv(
    "TESSERACT_CMD",
    "tesseract"
)

NEW_MED_COLUMNS = {
    "durationDays": (Column(Integer, nullable=True), "INTEGER"),
    "startDate": (Column(String, nullable=True), "VARCHAR"),
    "frequency": (Column(String, default="daily"), "VARCHAR"),
    "statusDate": (Column(String, nullable=True), "VARCHAR"),
    "tablets_per_dose": (Column(Integer, nullable=False, server_default="1"), "INTEGER"),
}
for _name, (_column, _sql_type) in NEW_MED_COLUMNS.items():
    if not hasattr(models.Medication, _name):
        setattr(models.Medication, _name, _column)

models.Base.metadata.create_all(bind=engine)

with engine.begin() as connection:
    connection.execute(text("ALTER TABLE medications ADD COLUMN IF NOT EXISTS form VARCHAR DEFAULT 'Tablet'"))
    connection.execute(text("""
        ALTER TABLE medications
        ADD COLUMN IF NOT EXISTS tablets_per_dose
        INTEGER NOT NULL DEFAULT 1
    """))

    connection.execute(text("""
        ALTER TABLE dose_history
        ADD COLUMN IF NOT EXISTS schedule_id
        INTEGER REFERENCES medication_schedules(id)
    """))

    connection.execute(text("""
        INSERT INTO medication_schedules
            (medication_id, "timeSlot", "scheduledTime", tablets_per_dose)
        SELECT
            m.id,
            m."timeSlot",
            m."scheduledTime",
            COALESCE(m.tablets_per_dose, 1)
        FROM medications m
        WHERE NOT EXISTS (
            SELECT 1
            FROM medication_schedules s
            WHERE s.medication_id = m.id
        )
    """))

    connection.execute(text("""
        UPDATE dose_history dh
        SET schedule_id = ms.id
        FROM medication_schedules ms
        WHERE dh.medication_id = ms.medication_id
          AND dh.schedule_id IS NULL
    """))

inspector = inspect(engine)
patient_columns = [
    column["name"]
    for column in inspector.get_columns("patient_profiles")
]

with engine.begin() as connection:
    if "date_of_birth" not in patient_columns:
        connection.execute(
            text("ALTER TABLE patient_profiles ADD COLUMN date_of_birth DATE")
        )

    if "contact_number" not in patient_columns:
        connection.execute(
            text("ALTER TABLE patient_profiles ADD COLUMN contact_number VARCHAR")
        )


def add_missing_medication_columns():
    table = models.Medication.__tablename__
    existing = {col["name"] for col in inspect(engine).get_columns(table)}
    with engine.begin() as conn:
        for name, (_column, sql_type) in NEW_MED_COLUMNS.items():
            if name not in existing:
                conn.execute(text(f'ALTER TABLE {table} ADD COLUMN "{name}" {sql_type}'))


add_missing_medication_columns()
app = FastAPI(title="PillSync: Intelligent Medicine Reminder API")

reminders.add_cascades(engine)


@app.on_event("startup")
def start_reminders():
    reminders.start_scheduler(engine)


@app.on_event("shutdown")
def stop_reminders():
    reminders.stop_scheduler()


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(reminders.router)
from .dashboard_routes import router as dashboard_router
app.include_router(dashboard_router)


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------
class UserUpdate(BaseModel):
    full_name: str
    role: str


class MedicationScheduleInput(BaseModel):
    id: Optional[int] = None
    timeSlot: str
    scheduledTime: str
    tablets_per_dose: int = 1


class MedicationCreate(BaseModel):
    user_id: int
    name: str
    dosage: str
    category: str = "General"

    timeSlot: Optional[str] = None
    scheduledTime: Optional[str] = None
    schedules: Optional[list[MedicationScheduleInput]] = None

    instructions: str = "As prescribed"
    stock: int = 30
    tablets_per_dose: int = 1
    durationDays: Optional[int] = None
    startDate: Optional[str] = None
    frequency: str = "daily"
    form: Optional[str] = None


class DoseStatusUpdate(BaseModel):
    status: str  # "Taken", "Missed", or "Pending"
    schedule_id: Optional[int] = None


def _normalize_schedules(med: MedicationCreate) -> list[MedicationScheduleInput]:
    if med.schedules:
        cleaned = []
        for s in med.schedules:
            tabs = max(1, int(s.tablets_per_dose or 1))
            cleaned.append(
                MedicationScheduleInput(
                    id=s.id,
                    timeSlot=s.timeSlot,
                    scheduledTime=s.scheduledTime,
                    tablets_per_dose=tabs,
                )
            )
        return cleaned

    fallback_slot = med.timeSlot or "Morning"
    fallback_time = med.scheduledTime or "08:00 AM"
    fallback_tabs = max(1, int(med.tablets_per_dose or 1))
    return [
        MedicationScheduleInput(
            timeSlot=fallback_slot,
            scheduledTime=fallback_time,
            tablets_per_dose=fallback_tabs,
        )
    ]


# ---------------------------------------------------------------------------
# Basic + auth routes
# ---------------------------------------------------------------------------
@app.get("/")
def read_root():
    return {"message": "PillSync Backend is running!"}


@app.post("/register", response_model=schemas.UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
    if user.role not in ["patient", "caregiver"]:
        raise HTTPException(
            status_code=400,
            detail="Public registration is only allowed for patients and caregivers"
        )

    existing_user = db.query(models.User).filter(
        models.User.email == user.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    new_user = models.User(
        full_name=user.full_name,
        email=user.email,
        hashed_password=auth.hash_password(user.password),
        role=user.role,
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    if new_user.role == "patient":
        db.add(models.PatientProfile(user_id=new_user.id))
        db.commit()
    elif new_user.role == "caregiver":
        db.add(models.CaregiverProfile(user_id=new_user.id))
        db.commit()

    return new_user


@app.post("/login", response_model=schemas.Token)
def login_user(credentials: schemas.UserLogin, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == credentials.email).first()
    if not user or not auth.verify_password(credentials.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    access_token = auth.create_access_token(data={"sub": user.email, "role": user.role})
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "full_name": user.full_name,
    }


@app.get("/users/me", response_model=schemas.UserResponse)
def get_my_info(current_user: models.User = Depends(auth.get_current_user)):
    return current_user


@app.get("/profile", response_model=schemas.ProfileResponse)
def get_my_profile(
    current_user: models.User = Depends(auth.require_role(["patient"])),
    db: Session = Depends(get_db),
):
    profile = db.query(models.PatientProfile).filter(models.PatientProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@app.put("/profile", response_model=schemas.ProfileResponse)
def update_my_profile(
    profile_data: schemas.ProfileUpdate,
    current_user: models.User = Depends(auth.require_role(["patient"])),
    db: Session = Depends(get_db),
):
    profile = db.query(models.PatientProfile).filter(
        models.PatientProfile.user_id == current_user.id
    ).first()

    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    if profile_data.age is not None:
        profile.age = profile_data.age
    if profile_data.medical_conditions is not None:
        profile.medical_conditions = profile_data.medical_conditions
    if profile_data.emergency_contact is not None:
        profile.emergency_contact = profile_data.emergency_contact
    if profile_data.date_of_birth is not None:
        profile.date_of_birth = profile_data.date_of_birth
    if profile_data.contact_number is not None:
        profile.contact_number = profile_data.contact_number

    db.commit()
    db.refresh(profile)
    return profile


@app.post("/caregiver/link")
def link_caregiver(
    link_data: schemas.CaregiverLinkCreate,
    current_user: models.User = Depends(auth.require_role(["patient"])),
    db: Session = Depends(get_db),
):
    caregiver = db.query(models.User).filter(
        models.User.email == link_data.caregiver_email
    ).first()

    if not caregiver:
        raise HTTPException(status_code=404, detail="Caregiver not found")

    if caregiver.role != "caregiver":
        raise HTTPException(status_code=400, detail="This user is not registered as a caregiver")

    existing_link = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == caregiver.id,
        models.CaregiverPatient.patient_id == current_user.id
    ).first()

    if existing_link:
        raise HTTPException(status_code=400, detail="Caregiver is already linked to this patient")

    new_link = models.CaregiverPatient(
        caregiver_id=caregiver.id,
        patient_id=current_user.id
    )
    db.add(new_link)
    db.commit()
    db.refresh(new_link)

    return {
        "success": True,
        "message": "Caregiver linked successfully",
        "caregiver_name": caregiver.full_name,
        "caregiver_email": caregiver.email
    }


@app.get("/caregiver/profile", response_model=schemas.CaregiverProfileResponse)
def get_caregiver_profile(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db),
):
    profile = db.query(models.CaregiverProfile).filter(
        models.CaregiverProfile.user_id == current_user.id
    ).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Caregiver profile not found")
    return profile


@app.put("/caregiver/profile", response_model=schemas.CaregiverProfileResponse)
def update_caregiver_profile(
    profile_data: schemas.CaregiverProfileUpdate,
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db),
):
    profile = db.query(models.CaregiverProfile).filter(
        models.CaregiverProfile.user_id == current_user.id
    ).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Caregiver profile not found")

    if profile_data.contact_number is not None:
        profile.contact_number = profile_data.contact_number
    if profile_data.details is not None:
        profile.details = profile_data.details

    db.commit()
    db.refresh(profile)
    return profile


@app.get("/caregiver/patients")
def get_linked_patients(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    return {
        "success": True,
        "patients": [
            {
                "id": link.patient.id,
                "full_name": link.patient.full_name,
                "email": link.patient.email
            }
            for link in links
            if link.patient
        ]
    }


@app.get("/caregiver/medications")
def get_caregiver_medications(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    result = []
    for link in links:
        patient = db.query(models.User).filter(models.User.id == link.patient_id).first()
        if not patient:
            continue

        medications = db.query(models.Medication).filter(models.Medication.user_id == patient.id).all()
        medication_list = [medication_json(med, db) for med in medications]
        result.append({
            "patient_id": patient.id,
            "patient_name": patient.full_name,
            "medications": medication_list
        })

    return {"success": True, "patients": result}


@app.get("/caregiver/doses")
def get_caregiver_doses(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    today = date.today().isoformat()
    current_time = datetime.now().strftime("%I:%M %p")

    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    result = []
    for link in links:
        patient = db.query(models.User).filter(models.User.id == link.patient_id).first()
        if not patient:
            continue

        medications = db.query(models.Medication).filter(models.Medication.user_id == patient.id).all()
        doses = []
        for med in medications:
            for sched in reminders.schedules_for(db, med):
                hist = reminders.history_for(db, sched.id, date.today())
                dose_status = hist.status if hist else (med.status if med.statusDate == today else "Pending")
                if dose_status == "Pending":
                    try:
                        scheduled = datetime.strptime(sched.scheduledTime, "%I:%M %p")
                        current = datetime.strptime(current_time, "%I:%M %p")
                        if scheduled.time() < current.time():
                            dose_status = "Missed"
                    except (ValueError, TypeError):
                        pass

                doses.append({
                    "medication_id": med.id,
                    "schedule_id": sched.id,
                    "medicine_name": med.name,
                    "dosage": med.dosage,
                    "time_slot": sched.timeSlot,
                    "scheduled_time": sched.scheduledTime,
                    "tablets_per_dose": sched.tablets_per_dose,
                    "status": dose_status
                })

        result.append({
            "patient_id": patient.id,
            "patient_name": patient.full_name,
            "doses": doses
        })

    return {"success": True, "patients": result}


@app.get("/caregiver/dose-history")
def get_caregiver_dose_history(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    today = date.today()
    start_date = today - timedelta(days=6)

    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    result = []
    for link in links:
        patient = db.query(models.User).filter(models.User.id == link.patient_id).first()
        if not patient:
            continue

        records = db.query(models.DoseHistory).filter(
            models.DoseHistory.patient_id == patient.id,
            models.DoseHistory.dose_date >= start_date,
            models.DoseHistory.dose_date <= today
        ).order_by(models.DoseHistory.dose_date.desc()).all()

        taken = sum(1 for r in records if r.status == "Taken")
        missed = sum(1 for r in records if r.status == "Missed")
        total_recorded = taken + missed
        adherence = round((taken / total_recorded) * 100, 1) if total_recorded > 0 else None

        result.append({
            "patient_id": patient.id,
            "patient_name": patient.full_name,
            "period": "Last 7 days",
            "taken": taken,
            "missed": missed,
            "total_recorded": total_recorded,
            "adherence_percentage": adherence,
            "history": [
                {
                    "medication_id": r.medication_id,
                    "schedule_id": r.schedule_id,
                    "dose_date": r.dose_date.isoformat(),
                    "status": r.status
                }
                for r in records
            ]
        })

    return {"success": True, "patients": result}


@app.get("/caregiver/stock-alerts")
def get_caregiver_stock_alerts(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    result = []
    for link in links:
        patient = db.query(models.User).filter(models.User.id == link.patient_id).first()
        if not patient:
            continue

        medications = db.query(models.Medication).filter(models.Medication.user_id == patient.id).all()
        for med in medications:
            info = reminders.prediction_for(db, med)
            if not info["refill_needed"]:
                continue
            alert_level = "Critical" if info["alert_level"] == "Out" else info["alert_level"]
            result.append({
                "patient_id": patient.id,
                "patient_name": patient.full_name,
                "medication_id": med.id,
                "medicine_name": med.name,
                "dosage": med.dosage,
                "stock": info["stock"],
                "alert_level": alert_level
            })

    return {"success": True, "total_alerts": len(result), "alerts": result}


@app.get("/admin/users", response_model=list[schemas.UserResponse])
def list_all_users(
    current_user: models.User = Depends(auth.require_role(["admin"])),
    db: Session = Depends(get_db),
):
    return db.query(models.User).all()


@app.get("/caregiver/refill-predictions")
def get_caregiver_refill_predictions(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    predictions = []
    for link in links:
        patient = db.query(models.User).filter(models.User.id == link.patient_id).first()
        if not patient:
            continue

        medications = db.query(models.Medication).filter(models.Medication.user_id == patient.id).all()
        for med in medications:
            prediction = reminders.prediction_for(db, med)
            predictions.append({
                "patient_id": patient.id,
                "patient_name": patient.full_name,
                "medication_id": med.id,
                "medicine_name": med.name,
                "dosage": med.dosage,
                **prediction
            })

    return {"success": True, "total_predictions": len(predictions), "predictions": predictions}


@app.get("/medications/refill-predictions")
def get_refill_predictions(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    if current_user.role == "patient":
        medications = db.query(models.Medication).filter(models.Medication.user_id == current_user.id).all()
    elif current_user.role == "caregiver":
        links = db.query(models.CaregiverPatient).filter(models.CaregiverPatient.caregiver_id == current_user.id).all()
        patient_ids = [link.patient_id for link in links]
        medications = db.query(models.Medication).filter(models.Medication.user_id.in_(patient_ids)).all() if patient_ids else []
    elif current_user.role == "admin":
        medications = db.query(models.Medication).all()
    else:
        raise HTTPException(status_code=403, detail="Not authorized")

    predictions = [
        {
            "medication_id": med.id,
            "patient_id": med.user_id,
            "medicine_name": med.name,
            **reminders.prediction_for(db, med),
        }
        for med in medications
    ]

    return {"success": True, "total_predictions": len(predictions), "predictions": predictions}


@app.put("/users/{user_id}")
def update_user_profile(
    user_id: int,
    user_data: UserUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    if current_user.id != user_id:
        raise HTTPException(status_code=403, detail="You can only update your own profile")
    if user_data.role != current_user.role:
        raise HTTPException(status_code=403, detail="You cannot change your own role")

    current_user.full_name = user_data.full_name
    db.commit()
    db.refresh(current_user)

    return {
        "id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "role": current_user.role,
    }


# ---------------------------------------------------------------------------
# Medication routes
# ---------------------------------------------------------------------------
def medication_json(med, db):
    schedules = reminders.schedules_for(db, med)
    today = reminders.now_local().date()

    states = []
    for schedule in schedules:
        record = reminders.history_for(db, schedule.id, today)
        states.append(record.status if record else "Pending")

    if all(state == "Pending" for state in states) and med.statusDate == today.isoformat():
        current = med.status or "Pending"
    elif "Pending" in states:
        current = "Pending"
    else:
        current = "Missed" if "Missed" in states else "Taken"

    primary_slot = schedules[0].timeSlot if schedules else (med.timeSlot or "Morning")
    primary_time = schedules[0].scheduledTime if schedules else (med.scheduledTime or "08:00 AM")
    primary_tabs = schedules[0].tablets_per_dose if schedules else (med.tablets_per_dose or 1)

    return {
        "id": med.id,
        "user_id": med.user_id,
        "name": med.name,
        "dosage": med.dosage,
        "category": med.category,
        "timeSlot": primary_slot,
        "scheduledTime": primary_time,
        "instructions": med.instructions,
        "stock": med.stock,
        "tablets_per_dose": primary_tabs,
        "status": current,
        "statusDate": today.isoformat() if current != "Pending" else med.statusDate,
        "durationDays": med.durationDays,
        "startDate": med.startDate,
        "frequency": med.frequency,
        "form": med.form or "Tablet",
        "schedules": [
            {
                "id": schedule.id,
                "timeSlot": schedule.timeSlot,
                "scheduledTime": schedule.scheduledTime,
                "tablets_per_dose": schedule.tablets_per_dose,
            }
            for schedule in schedules
        ],
    }


@app.get("/users/{user_id}/medications")
def get_medications(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    if current_user.id == user_id or current_user.role == "admin":
        pass
    elif current_user.role == "caregiver":
        link = db.query(models.CaregiverPatient).filter(
            models.CaregiverPatient.caregiver_id == current_user.id,
            models.CaregiverPatient.patient_id == user_id
        ).first()
        if not link:
            raise HTTPException(status_code=403, detail="You are not authorized to view these medicines")
    else:
        raise HTTPException(status_code=403, detail="You are not authorized to view these medicines")

    medications = db.query(models.Medication).filter(models.Medication.user_id == user_id).all()
    return [medication_json(med, db) for med in medications]


@app.post("/medications")
def create_medication(
    med: MedicationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    if current_user.role == "patient":
        if current_user.id != med.user_id:
            raise HTTPException(status_code=403, detail="You can only add medicines to your own account")
    elif current_user.role == "caregiver":
        link = db.query(models.CaregiverPatient).filter(
            models.CaregiverPatient.caregiver_id == current_user.id,
            models.CaregiverPatient.patient_id == med.user_id
        ).first()
        if not link:
            raise HTTPException(status_code=403, detail="You are not authorized to add medicines for this patient")
    elif current_user.role != "admin":
        raise HTTPException(status_code=403, detail="You are not authorized to add medicines")

    patient = db.query(models.User).filter(models.User.id == med.user_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="User not found")
    if patient.role != "patient":
        raise HTTPException(status_code=400, detail="Medicines can only be assigned to patients")

    schedules_to_save = _normalize_schedules(med)
    if not schedules_to_save:
        raise HTTPException(status_code=400, detail="At least one schedule slot is required")

    try:
        medication_data = med.dict(exclude={"schedules"})
        medication_data["timeSlot"] = schedules_to_save[0].timeSlot
        medication_data["scheduledTime"] = schedules_to_save[0].scheduledTime
        medication_data["tablets_per_dose"] = schedules_to_save[0].tablets_per_dose

        db_med = models.Medication(**medication_data)
        db.add(db_med)
        db.flush()

        for schedule in schedules_to_save:
            if schedule.tablets_per_dose < 1:
                raise HTTPException(status_code=400, detail="Tablets per dose must be at least 1")
            db.add(models.MedicationSchedule(
                medication_id=db_med.id,
                timeSlot=schedule.timeSlot,
                scheduledTime=schedule.scheduledTime,
                tablets_per_dose=schedule.tablets_per_dose
            ))

        db.commit()
        db.refresh(db_med)
        return medication_json(db_med, db)
    except Exception:
        db.rollback()
        raise


@app.put("/medications/{med_id}")
def update_medication(
    med_id: int,
    med: MedicationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    db_med = db.query(models.Medication).filter(models.Medication.id == med_id).first()
    if not db_med:
        raise HTTPException(status_code=404, detail="Medication not found")

    if current_user.role == "patient":
        if db_med.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif current_user.role == "caregiver":
        link = db.query(models.CaregiverPatient).filter(
            models.CaregiverPatient.caregiver_id == current_user.id,
            models.CaregiverPatient.patient_id == db_med.user_id
        ).first()
        if not link:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")

    if med.user_id != db_med.user_id:
        raise HTTPException(status_code=400, detail="Medication owner cannot be changed")

    schedules_to_save = _normalize_schedules(med)
    if not schedules_to_save:
        raise HTTPException(status_code=400, detail="At least one schedule slot is required")

    try:
        db_med.name = med.name
        db_med.dosage = med.dosage
        db_med.category = med.category
        db_med.timeSlot = schedules_to_save[0].timeSlot
        db_med.scheduledTime = schedules_to_save[0].scheduledTime
        db_med.tablets_per_dose = schedules_to_save[0].tablets_per_dose
        db_med.instructions = med.instructions
        db_med.stock = med.stock
        db_med.durationDays = med.durationDays
        db_med.startDate = med.startDate
        db_med.frequency = med.frequency
        if med.form:
            db_med.form = med.form

        existing_rows = db.query(models.MedicationSchedule).filter(
            models.MedicationSchedule.medication_id == db_med.id
        ).order_by(models.MedicationSchedule.id).all()

        kept_ids = []
        for idx, sched_in in enumerate(schedules_to_save):
            if sched_in.tablets_per_dose < 1:
                raise HTTPException(status_code=400, detail="Tablets per dose must be at least 1")

            target_row = None
            if sched_in.id is not None:
                target_row = next((r for r in existing_rows if r.id == sched_in.id), None)
            if target_row is None and idx < len(existing_rows):
                candidate = existing_rows[idx]
                if candidate.id not in kept_ids:
                    target_row = candidate

            if target_row:
                target_row.timeSlot = sched_in.timeSlot
                target_row.scheduledTime = sched_in.scheduledTime
                target_row.tablets_per_dose = sched_in.tablets_per_dose
                kept_ids.append(target_row.id)
            else:
                new_row = models.MedicationSchedule(
                    medication_id=db_med.id,
                    timeSlot=sched_in.timeSlot,
                    scheduledTime=sched_in.scheduledTime,
                    tablets_per_dose=sched_in.tablets_per_dose,
                )
                db.add(new_row)
                db.flush()
                kept_ids.append(new_row.id)

        for row in existing_rows:
            if row.id not in kept_ids:
                db.query(reminders.DoseSnooze).filter_by(schedule_id=row.id).delete()
                db.query(models.DoseHistory).filter(models.DoseHistory.schedule_id == row.id).delete()
                db.delete(row)

        db.commit()
        db.refresh(db_med)
        return medication_json(db_med, db)
    except Exception:
        db.rollback()
        raise


@app.patch("/medications/{med_id}/status")
def update_medication_status(
    med_id: int,
    payload: DoseStatusUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    db_med = db.query(models.Medication).filter(models.Medication.id == med_id).first()
    if not db_med:
        raise HTTPException(status_code=404, detail="Medication not found")

    if current_user.role == "patient":
        if db_med.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif current_user.role == "caregiver":
        link = db.query(models.CaregiverPatient).filter(
            models.CaregiverPatient.caregiver_id == current_user.id,
            models.CaregiverPatient.patient_id == db_med.user_id
        ).first()
        if not link:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")

    if payload.status not in ["Taken", "Missed", "Pending"]:
        raise HTTPException(status_code=400, detail="Invalid dose status")

    schedules = reminders.schedules_for(db, db_med)
    if payload.schedule_id is not None:
        schedule = next((s for s in schedules if s.id == payload.schedule_id), None)
    else:
        if len(schedules) != 1:
            raise HTTPException(status_code=400, detail="Please provide a schedule_id for this medication")
        schedule = schedules[0]

    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")

    today_date = reminders.now_local().date()
    history = db.query(models.DoseHistory).filter(
        models.DoseHistory.schedule_id == schedule.id,
        models.DoseHistory.dose_date == today_date
    ).first()

    previous_status = history.status if history else "Pending"
    tablets = max(1, schedule.tablets_per_dose or 1)

    if db_med.form == "Ointment":
        pass  # creams cannot be counted
    elif payload.status == "Taken" and previous_status != "Taken":
        if db_med.stock < tablets:
            raise HTTPException(status_code=400, detail="Not enough stock left")
        db_med.stock -= tablets
    elif payload.status != "Taken" and previous_status == "Taken":
        db_med.stock += tablets

    if payload.status == "Pending":
        if history:
            db.delete(history)
    else:
        if history:
            history.status = payload.status
            history.recorded_by_user_id = current_user.id
            history.updated_at = datetime.now(timezone.utc)
        else:
            db.add(models.DoseHistory(
                medication_id=med_id,
                schedule_id=schedule.id,
                patient_id=db_med.user_id,
                dose_date=today_date,
                status=payload.status,
                recorded_by_user_id=current_user.id,
                updated_at=datetime.now(timezone.utc)
            ))

    db_med.status = payload.status
    db_med.statusDate = today_date.isoformat()
    db.query(reminders.DoseSnooze).filter_by(
        schedule_id=schedule.id, dose_date=today_date
    ).delete()

    db.commit()
    db.refresh(db_med)

    return {
        **medication_json(db_med, db),
        "success": True,
        "medication_id": med_id,
        "schedule_id": schedule.id,
    }


@app.delete("/medications/{med_id}")
def delete_medication(
    med_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    db_med = db.query(models.Medication).filter(models.Medication.id == med_id).first()
    if not db_med:
        raise HTTPException(status_code=404, detail="Medication not found")

    if current_user.role == "admin":
        pass
    elif current_user.role == "patient":
        if db_med.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="You can only delete your own medications")
    elif current_user.role == "caregiver":
        link = db.query(models.CaregiverPatient).filter(
            models.CaregiverPatient.caregiver_id == current_user.id,
            models.CaregiverPatient.patient_id == db_med.user_id
        ).first()
        if not link:
            raise HTTPException(status_code=403, detail="You are not authorized to delete this medication")
    else:
        raise HTTPException(status_code=403, detail="Not authorized")

    db.delete(db_med)
    db.commit()
    return {"message": "Deleted"}


# ---------------------------------------------------------------------------
# Prescription OCR
# ---------------------------------------------------------------------------
try:
    nlp = spacy.load("en_core_web_sm")
except OSError:
    nlp = spacy.blank("en")
    nlp.add_pipe("sentencizer")


FORM_WORDS = [
    ("Syrup", r"syp|syr|syrup|susp|suspension"), ("Ointment", r"oint|ointment|cream|gel|lotion"),
    ("Drops", r"drops?|gtt"), ("Injection", r"inj|injection"), ("Inhaler", r"inhaler|puffs?|rotacaps?"),
    ("Capsule", r"cap|caps|capsule"), ("Tablet", r"tab|tabs|tablet|t\."),
]
STRENGTH = r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|gm|g|ml|iu|%)(?!\w)(?:\s*/\s*\d*\s*ml)?"


PREFIX = r"^(?:tablets?|tabs?|tb|capsules?|caps?|syrup|syp|syr|susp|suspension|injection|inj|ointment|oint|cream|gel|lotion|drops?|inhaler|t(?=[.\s]))(?![a-z])[.:\-]?\s*"
# the name ends where strength, dose, timing or food advice begins
NAME_END = (r"\s*(?:[(\[|,;:]|\s-\s|\b\d+(?:\.\d+)?\s*(?:mg|mcg|gm|g|ml|iu|%)(?!\w)|\b[01½]\s*-\s*[01½]|"
            r"\b\d+\s*(?:tabs?|caps?|drops?|puffs?|tsp)\b|\b(?:od|bd|bid|tds|tid|qid|hs|sos|stat|once|twice|thrice|daily|"
            r"after|before|with|for|at night|morning|night|x\s*\d)\b|\s\d+(?:\.\d+)?(?=\s|$))")
NOT_MEDICINE = r"\b(?:dr|doctor|patient|name|age|sex|date|hospital|clinic|phone|mob|address|diagnosis|bp|weight|wt|reg|signature|review|advice)\b"


def clean_medicine_name(line):
    name = re.sub(PREFIX, "", line, flags=re.I)
    name = re.split(NAME_END, name, maxsplit=1, flags=re.I)[0]
    name = re.sub(r"\b(?:tablets?|tabs?|capsules?|caps?|syrup|ointment|cream|gel|drops|injection)\b.*$", "", name, flags=re.I)
    return name.strip(" .-*_/")


def extract_medicine_details(lines):
    found, current = [], None
    for line in lines:
        text_ = re.sub(r"\s+", " ", line).strip()
        body = re.sub(r"^[\W_]*(?:\d{1,2}\s*[.)\]]\s*|rx\b\s*[:.]?\s*)?", "", text_, flags=re.I)
        form = next((f for f, p in FORM_WORDS if re.search(rf"(?<![a-z])(?:{p})(?![a-z])", body, re.I)), None)
        starts = re.match(PREFIX, body, re.I)
        strength = re.search(STRENGTH, body, re.I)
        dose_line = re.match(r"(?:take|apply|after|before|[\d½]\s*-|\d+\s*(?:ml|drops?|tabs?)\b)", body, re.I)
        name = clean_medicine_name(body)
        header = not starts and re.search(NOT_MEDICINE, body, re.I)
        if (starts or strength or form) and not dose_line and not header and re.search(r"[a-z]{3}", name, re.I):
            number = re.search(re.escape(clean_medicine_name(body)) + r"\s*\(?(\d+(?:\.\d+)?)(?![\d-])", body, re.I)  # "Dolo 650"
            current = {"medicine_name": name.title() if name.isupper() else name,
                       "strength": strength.group(0) if strength else (number[1] if number else ""),
                       "form": form or "Tablet", "raw": [body], "requires_review": True}
            found.append(current)
        elif current and len(current["raw"]) < 3 and not header:
            current["raw"].append(text_)

    for med in found:
        raw = " ".join(med.pop("raw"))
        slots = []
        pattern = re.search(r"(?<![\d-])([01½])\s*-\s*([01½])\s*-\s*([01½])(?![\d-])", raw)
        if pattern:
            slots = [s for s, v in zip(("Morning", "Noon", "Night"), pattern.groups()) if v != "0"]
        else:
            for code, value in ((r"tds|tid|thrice", ["Morning", "Noon", "Night"]), (r"bd|bid|twice", ["Morning", "Night"]),
                                (r"hs|at night|bedtime", ["Night"]), (r"od|once", ["Morning"])):
                if re.search(rf"\b(?:{code})\b", raw, re.I):
                    slots = value
                    break
        span = re.search(r"(?:\bx|\bfor)\s*(\d+)\s*(day|week|month)", raw, re.I)
        med["slots"] = slots
        med["duration_days"] = int(span[1]) * {"day": 1, "week": 7, "month": 30}[span[2].lower()] if span else None
        med["instructions"] = [m.group(0) for m in re.finditer(r"(?:after|before|with) (?:food|meals?|breakfast|lunch|dinner)|empty stomach|[01½]-[01½]-[01½]|\b(?:od|bd|tds|hs|sos)\b", raw, re.I)]
    return found


def group_ocr_words_into_lines(ocr_words):
    left_column = []
    right_column = []

    for word in ocr_words:
        if word["x"] < 900:
            left_column.append(word)
        else:
            right_column.append(word)

    def make_lines(words):
        grouped_lines = []
        for word in sorted(words, key=lambda item: item["y"]):
            matched_line = next((line for line in grouped_lines if abs(line["y"] - word["y"]) <= 20), None)
            if matched_line:
                matched_line["words"].append(word)
            else:
                grouped_lines.append({"y": word["y"], "words": [word]})

        result = []
        for line in grouped_lines:
            sorted_words = sorted(line["words"], key=lambda item: item["x"])
            result.append({
                "y": line["y"],
                "x": min(w["x"] for w in sorted_words),
                "text": " ".join(w["text"] for w in sorted_words)
            })
        return result

    return {"left_column": make_lines(left_column), "right_column": make_lines(right_column)}


def extract_instruction_candidates(ocr_text):
    lines = [line.strip() for line in ocr_text.splitlines() if line.strip()]
    instruction_keywords = [
        "daily", "weekly", "once", "twice", "night", "morning",
        "afternoon", "food", "avoid", "month", "months", "weeks", "days", "times"
    ]
    instructions = []
    for line in lines:
        lower_line = line.lower()
        if any(re.search(rf"\b{re.escape(keyword)}\b", lower_line) for keyword in instruction_keywords):
            instructions.append({"text": line, "assigned_medicine": None, "requires_review": True})
    return instructions




@app.post("/prescriptions/analyze")
async def analyze_prescription(
    file: UploadFile = File(...),
    current_user: models.User = Depends(auth.get_current_user)
):
    allowed_types = ["image/jpeg", "image/png", "image/webp"]

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Please upload a JPG, PNG, or WEBP image."
        )

    try:
        contents = await file.read()

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="Uploaded image is empty."
            )

        if len(contents) > 10 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail="Image must be smaller than 10 MB."
            )

        # Image preprocessing
        image = Image.open(io.BytesIO(contents))
        image = ImageOps.exif_transpose(image)
        image = ImageOps.grayscale(image)

        width, height = image.size
        factor = 2200 / max(width, height)
        image = image.resize((int(width * factor), int(height * factor)), Image.Resampling.LANCZOS)
        image = ImageOps.autocontrast(image, cutoff=1)

        # Extract text using OCR.space API
        api_key = os.getenv("OCR_SPACE_API_KEY")

        if not api_key:
            raise HTTPException(
                status_code=503,
                detail="OCR API key is not configured."
            )

        # Compress image to fit the free API file-size limit
        image_buffer = io.BytesIO()
        quality = 85

        while True:
            image_buffer.seek(0)
            image_buffer.truncate(0)

            image.save(
                image_buffer,
                format="JPEG",
                quality=quality,
                optimize=True
            )

            if image_buffer.tell() <= 950 * 1024:
                break

            if quality > 45:
                quality -= 10
            else:
                width, height = image.size
                image = image.resize(
                    (
                        max(1, int(width * 0.8)),
                        max(1, int(height * 0.8))
                    ),
                    Image.Resampling.LANCZOS
                )
                quality = 75

        image_bytes = image_buffer.getvalue()

        # Send image to OCR.space
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                for engine_no in ("2", "1"):
                    response = await client.post(
                        "https://api.ocr.space/parse/image",
                        headers={"apikey": api_key},
                        data={"language": "eng", "isOverlayRequired": "true", "isTable": "true",
                              "scale": "true", "detectOrientation": "true", "OCREngine": engine_no},
                        files={"file": ("prescription.jpg", image_bytes, "image/jpeg")},
                    )
                    response.raise_for_status()
                    ocr_result = response.json()
                    pages = ocr_result.get("ParsedResults") or []
                    if pages and pages[0].get("ParsedText", "").strip():
                        break

        except httpx.RequestError:
            raise HTTPException(
                status_code=502,
                detail="Could not connect to the OCR service."
            )

        except httpx.HTTPStatusError:
            raise HTTPException(
                status_code=502,
                detail="OCR service returned an HTTP error."
            )

        # Check OCR processing result
        if ocr_result.get("IsErroredOnProcessing"):
            raise HTTPException(
                status_code=502,
                detail="OCR failed: " + str(
                    ocr_result.get(
                        "ErrorMessage",
                        "Unknown OCR error"
                    )
                )
            )

        parsed_results = ocr_result.get("ParsedResults", [])

        if not parsed_results:
            raise HTTPException(
                status_code=422,
                detail="No readable text found in the prescription."
            )

        extracted_text = parsed_results[0].get("ParsedText", "")

        # Collect OCR words and their positions
        ocr_words = []

        overlay = parsed_results[0].get("TextOverlay", {})
        overlay_lines = overlay.get("Lines", [])

        for line in overlay_lines:
            for word in line.get("Words", []):
                word_text = word.get("WordText", "").strip()

                if word_text:
                    ocr_words.append({
                        "text": word_text,
                        "x": word.get("Left", 0),
                        "y": word.get("Top", 0),
                        "width": word.get("Width", 0),
                        "height": word.get("Height", 0),
                        "confidence": word.get("Confidence", 0)
                    })

        # Group OCR words into lines
        ocr_lines = group_ocr_words_into_lines(ocr_words)

        if not extracted_text.strip():
            raise HTTPException(
                status_code=422,
                detail="No readable text found. Please upload a clearer image."
            )

        # Process extracted text using spaCy
        _ = nlp(extracted_text)

        detected_lines = [
            line.strip()
            for line in extracted_text.splitlines()
            if line.strip()
        ]

        # Extract medicine and instruction details
        medicines = extract_medicine_details(detected_lines)

        instruction_candidates = extract_instruction_candidates(
            extracted_text
        )

        return {
            "success": True,
            "message": "Prescription text extracted successfully.",
            "ocr_text": extracted_text,
            "ocr_words": ocr_words,
            "ocr_lines": ocr_lines,
            "detected_lines": detected_lines,
            "medicines": medicines,
            "instruction_candidates": instruction_candidates,
            "requires_review": True
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Prescription analysis failed: {str(error)}"
        )

    finally:
        await file.close()


@app.get("/medications/consumption-trend")
def get_consumption_trend(
    days: int = 7,
    patient_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    days = max(1, min(days, 30))
    today = reminders.now_local().date()
    start_date = today - timedelta(days=days - 1)

    if current_user.role == "patient":
        target_ids = [current_user.id]
    elif current_user.role == "caregiver":
        links = db.query(models.CaregiverPatient).filter(
            models.CaregiverPatient.caregiver_id == current_user.id
        ).all()
        linked_ids = [l.patient_id for l in links]
        target_ids = [patient_id] if (patient_id and patient_id in linked_ids) else linked_ids
    elif current_user.role == "admin":
        target_ids = [patient_id] if patient_id else None
    else:
        raise HTTPException(status_code=403, detail="Not authorized")

    med_query = db.query(models.Medication)
    if target_ids is not None:
        if not target_ids:
            series = [
                {
                    "date": (start_date + timedelta(days=i)).isoformat(),
                    "tablets": 0,
                    "doses_taken": 0,
                }
                for i in range(days)
            ]
            return {"days": days, "series": series, "total_tablets": 0}
        med_query = med_query.filter(models.Medication.user_id.in_(target_ids))

    meds = med_query.all()
    med_map = {m.id: m for m in meds}
    sched_map = {
        s.id: s
        for s in db.query(models.MedicationSchedule)
        .filter(models.MedicationSchedule.medication_id.in_(list(med_map.keys()) or [-1]))
        .all()
    }

    records = (
        db.query(models.DoseHistory)
        .filter(
            models.DoseHistory.medication_id.in_(list(med_map.keys()) or [-1]),
            models.DoseHistory.dose_date >= start_date,
            models.DoseHistory.dose_date <= today,
            models.DoseHistory.status == "Taken",
        )
        .all()
    )

    counts_by_day = {
        (start_date + timedelta(days=i)).isoformat(): {"tablets": 0, "doses_taken": 0}
        for i in range(days)
    }

    for rec in records:
        key = rec.dose_date.isoformat()
        if key not in counts_by_day:
            continue
        sched = sched_map.get(rec.schedule_id)
        med = med_map.get(rec.medication_id)
        tabs = max(
            1,
            (sched.tablets_per_dose if sched and sched.tablets_per_dose else None)
            or (med.tablets_per_dose if med and med.tablets_per_dose else 1),
        )
        counts_by_day[key]["tablets"] += tabs
        counts_by_day[key]["doses_taken"] += 1

    series = [{"date": d, **counts_by_day[d]} for d in sorted(counts_by_day.keys())]
    return {
        "days": days,
        "series": series,
        "total_tablets": sum(item["tablets"] for item in series),
    }