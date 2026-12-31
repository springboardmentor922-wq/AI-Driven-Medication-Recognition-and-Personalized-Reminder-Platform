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
import asyncio
import base64
import io
import json
import os
import re
from PIL import Image, ImageOps
from fastapi import UploadFile, File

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
    return {"message": "PillSync Backend is running!", "ocr_version": 6, "ai_reader": bool(os.getenv("GEMINI_API_KEY"))}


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
FORM_WORDS = [
    ("Syrup", r"syp|syr|syrup|susp|suspension|solution|elix(?:ir)?"),
    ("Ointment", r"oint|ointment|cream|gel|lotion|paste"),
    ("Drops", r"drops?|gtt|eye\s*drops?|ear\s*drops?|nasal\s*drops?"),
    ("Injection", r"inj|injection|vial|ampoule|prefilled"),
    ("Inhaler", r"inhaler|puffs?|rotacaps?|mdi|dpi"),
    ("Capsule", r"cap|caps|capsule|softgel"),
    ("Tablet", r"tab|tabs|tablet|dispersible|sr|er|xr|od\s*tab|t\."),
]

UNIT_PATTERN = r"(?:mgs|mg|mcg|µg|ug|gm|g|ml|iu|%|meq|mmol)"
STRENGTH_PATTERN = re.compile(
    rf"\b\d+(?:\.\d+)?(?:\s*/\s*\d+(?:\.\d+)?)?\s*{UNIT_PATTERN}(?![a-z])"
    rf"(?:\s*/\s*\d*(?:\.\d+)?\s*ml\b)?",
    re.IGNORECASE,
)
REGIMEN = re.compile(r"(?<![\d-])(?:[012]|0\.5)(?:\s*[-–]\s*(?:[012]|0\.5)){2,3}(?![\d-])")
# "Dolo 650" -> 650 (a strength written without a unit)
BARE_STRENGTH = re.compile(
    r"[A-Za-z]{3,}[ -]+(\d{2,4})(?![\d./])(?!\s*(?:days?|weeks?|months?)\b)"
)

PREFIX = (
    r"^(?:rx\b[:.\-\s]*)?"
    r"(?:\d{1,2}\s*[.)\]]\s*)?"
    r"(?:tablets?|tabs?|tb|capsules?|caps?|syrup|syp|syr|susp|suspension|"
    r"injection|inj|ointment|oint|cream|gel|lotion|drops?|inhaler|t(?=[.\s]))"
    r"(?![a-z])[.:\-]?\s*"
)

NAME_END = re.compile(
    rf"(?:\s*[\(\[\|,;:]|\s+-\s+|\b\d+(?:\.\d+)?\s*{UNIT_PATTERN}(?![a-z])|"
    rf"\b[0-4½](?:\s*-\s*[0-4½]){{1,3}}\b|"
    rf"\b(?:od|bd|bid|tds|tid|qid|hs|sos|stat|once|twice|thrice|daily|"
    rf"after|before|with|for|morning|afternoon|evening|night|x\s*\d+)\b)",
    re.IGNORECASE,
)

NOT_MEDICINE = re.compile(
    r"\b(?:dr\.?|doctor|patient|name|age|sex|gender|date|hospital|clinic|"
    r"phone|mob|address|diagnosis|bp|pulse|temp|weight|wt|reg\.?|signature|"
    r"review|advice|follow\s*up|pharmacy|gst|invoice)\b",
    re.IGNORECASE,
)


def _normalize_ocr_text(text: str) -> str:
    # handwritten "Syp" is often read as gyp / sgp / 5yp
    text = re.sub(r"^\W*(?:gyp|sgp|5yp|syр)\b", "Syp", text.strip(), flags=re.IGNORECASE)
    text = text.replace("µ", "u").replace("μ", "u").replace("½", "0.5")
    text = re.sub(r"(?<=\d)\s*,\s*(?=\d)", ".", text)
    return re.sub(r"\s+", " ", text).strip()


def clean_medicine_name(line: str) -> str:
    cleaned = re.sub(PREFIX, "", line.strip(), flags=re.IGNORECASE)
    cleaned = NAME_END.split(cleaned, maxsplit=1)[0]
    return re.sub(r"\b\d+(?:\.\d+)?\s*$", "", cleaned).strip(" .-*_/;:,")


def _extract_strengths(text: str, form: Optional[str]) -> list[str]:
    result = []
    for match in STRENGTH_PATTERN.finditer(text):
        item = match.group(0).strip()
        # A plain "5 ml" on a tablet line is not a strength
        only_ml = re.fullmatch(r"[\d.\s/]+ml", item, re.IGNORECASE)
        if only_ml and form not in {"Syrup", "Drops", "Injection"}:
            continue
        # "650MG" / "650mg" -> "650 mg"
        item = re.sub(r"(?<=\d)\s*(?=[a-zµ])", " ", item, flags=re.IGNORECASE)
        result.append(item.lower())
    return [r for r in result if not re.fullmatch(r"[\d.\s]+ml", r)]


def _parse_slots(raw: str) -> list[str]:
    regimen = REGIMEN.search(raw)
    if regimen:
        values = re.split(r"\s*[-–]\s*", regimen.group(0))
        labels = ("Morning", "Noon", "Night", "Bedtime")
        slots = [label for label, v in zip(labels, values) if float(v) > 0]
        if slots:
            return slots

    words = [("Morning", "morning"), ("Noon", "aft(?:ernoon)?|noon"), ("Evening", "eve(?:ning)?"), ("Night", "night")]
    written = [slot for slot, p in words if re.search(rf"(?<![\d/])(?:1/2|[1-9])\s*(?:{p})\b", raw, re.IGNORECASE)]
    if written:
        return written

    codes = [
        (r"\bq6h\b", ["Morning", "Noon", "Evening", "Night"]),
        (r"\bq8h\b", ["Morning", "Noon", "Night"]),
        (r"\bqid\b", ["Morning", "Noon", "Evening", "Night"]),
        (r"\b(?:tds|tid|thrice|3\s*times)\b", ["Morning", "Noon", "Night"]),
        (r"\b(?:bd|bid|twice|2\s*times)\b", ["Morning", "Night"]),
        (r"\b(?:hs|bedtime|at\s*night)\b", ["Night"]),
        (r"\b(?:od|once|daily)\b", ["Morning"]),
    ]
    for pattern, slots in codes:
        if re.search(pattern, raw, re.IGNORECASE):
            return slots
    return []


def _parse_duration_days(raw: str) -> Optional[int]:
    match = re.search(
        r"(?:(?:for|x|\b)\s*)(\d{1,3})\s*(days?|d|weeks?|wks?|months?|mos?)\b",
        raw,
        re.IGNORECASE,
    )
    if not match:
        return None
    qty, unit = int(match.group(1)), match.group(2).lower()
    if unit.startswith("w"):
        return qty * 7
    if unit.startswith("m"):
        return qty * 30
    return qty


NOT_A_NAME = re.compile(
    r"^(?:after|before|with|without|for|take|apply|use|wash|avoid|continue|if|at|on|in|"
    r"once|twice|thrice|daily|weekly|monthly|alternate|q\d|morning|noon|afternoon|evening|night|empty|then|and|"
    r"sos|stat|od|bd|bid|tds|tid|qid|hs|days?|weeks?|months?|acne|fever|pain|cough|cold)\b",
    re.IGNORECASE,
)
FREQUENCY = re.compile(r"\b(?:od|bd|bid|tds|tid|qid|hs|sos|q\d{1,2}h)\b", re.IGNORECASE)


def extract_medicine_details(lines: list[str]) -> list[dict]:
    found, current = [], None

    for raw_line in lines:
        line = _normalize_ocr_text(raw_line)
        if not line:
            continue

        body = re.sub(r"^[\W_]*(?:\d{1,2}\s*[.)\]]\s*|rx\b\s*[:.]?\s*)?", "", line, flags=re.IGNORECASE)
        form = next(
            (f for f, p in FORM_WORDS if re.search(rf"(?<![a-z])(?:{p})(?![a-z])", body, re.IGNORECASE)),
            None,
        )
        prefix = re.match(PREFIX, line, re.IGNORECASE)
        starts_with_prefix = bool(prefix)
        if prefix:
            word = re.findall(r"[a-z]+", prefix.group(0).lower())[-1]
            form = next((f for f, p in FORM_WORDS if re.fullmatch(p, word)), "Tablet" if word in ("t", "tb", "tablets") else "Capsule" if word == "capsules" else form)
        has_regimen = bool(REGIMEN.search(body))
        strengths = _extract_strengths(body, form)
        name = clean_medicine_name(re.split(r"\s+\d+(?:\.\d+)?\s*ml\b|\s+(?=(?:1/2|\d)\s+(?:morning|night))", body, flags=re.IGNORECASE)[0])
        is_header = (
            not starts_with_prefix and not has_regimen and not strengths
            and bool(NOT_MEDICINE.search(body))
        )
        is_dose_only = bool(re.match(
            r"^(?:take|apply|inhale|instill|after|before|with|for|x\s*\d|\d+\s*(?:ml|drops?|tabs?|caps?|puffs?)\b)",
            body,
            re.IGNORECASE,
        ))

        if not strengths and (starts_with_prefix or has_regimen or FREQUENCY.search(body)) and not is_dose_only:
            bare = re.search(
                re.escape(name) + r"[ -]+(\d{2,4})(?![\d./])(?!\s*(?:days?|weeks?|months?|ml)\b)", body, re.IGNORECASE
            ) if name else None
            if bare:
                strengths = [bare.group(1)]

        if not strengths and starts_with_prefix:
            ratio = re.search(r"\(\s*(\d+(?:\.\d+)?\s*/\s*\d+)\s*\)", body)
            if ratio:
                strengths = [ratio.group(1).replace(" ", "")]

        looks_like_med = (
            not is_header
            and not is_dose_only
            and bool(re.search(r"[a-z]{3}", name, re.IGNORECASE))
            and not NOT_A_NAME.match(name)
            and (starts_with_prefix or has_regimen or bool(strengths) or bool(FREQUENCY.search(body)))
        )

        if looks_like_med:
            current = {
                "medicine_name": name.title() if name.isupper() else name,
                "strengths": strengths,
                "form": form or "",
                "raw": [body],
                "requires_review": True,
            }
            found.append(current)
        elif current and not is_header and len(current["raw"]) < 4:
            if is_dose_only or has_regimen or re.search(
                r"\b(?:od|bd|bid|tds|tid|qid|hs|sos|days?|weeks?|months?|meals?|food|daily|night|morning)\b",
                body, re.IGNORECASE,
            ):
                current["raw"].append(body)
                if not current["strengths"]:
                    current["strengths"] = _extract_strengths(body, current["form"])

    for med in found:
        raw = " ".join(med.pop("raw"))
        med["strength"] = " / ".join(med["strengths"])
        med["unit_missing"] = bool(med["strength"]) and not re.search(r"[a-z%]", med["strength"])
        med["slots"] = _parse_slots(raw)
        med["duration_days"] = _parse_duration_days(raw)
        med["instructions"] = sorted({
            m.group(0).strip()
            for m in re.finditer(
                r"(?:after|before|with)\s+(?:food|meals?|breakfast|lunch|dinner)|"
                r"empty\s+stomach|\d+(?:\.\d+)?\s*ml\b|\bq\d{1,2}h\b|\b(?:od|bd|bid|tds|tid|qid|hs|sos|stat)\b",
                raw,
                re.IGNORECASE,
            )
        })
        med["raw_text"] = raw

    return found


def group_ocr_words_into_lines(ocr_words):
    """Rebuild rows from word boxes, without splitting the page into columns."""
    if not ocr_words:
        return {"left_column": [], "right_column": []}

    heights = sorted(w["height"] for w in ocr_words if w["height"] > 0)
    tolerance = 0.6 * (heights[len(heights) // 2] if heights else 30)

    def centre(word):
        return word["y"] + word["height"] / 2

    rows = []
    for word in sorted(ocr_words, key=lambda w: w["x"]):
        best = min(rows, key=lambda r: abs(centre(r[-1]) - centre(word)), default=None)
        if best and abs(centre(best[-1]) - centre(word)) <= tolerance:
            best.append(word)
        else:
            rows.append([word])

    rows.sort(key=lambda r: sum(centre(w) for w in r) / len(r))
    lines = [
        {"y": min(w["y"] for w in r), "x": r[0]["x"], "text": " ".join(w["text"] for w in r)}
        for r in rows
    ]
    return {"left_column": lines, "right_column": []}


def extract_instruction_candidates(ocr_text):
    keywords = r"\b(?:daily|weekly|once|twice|night|morning|afternoon|food|avoid|months?|weeks|days|times)\b"
    return [
        {"text": line.strip(), "assigned_medicine": None, "requires_review": True}
        for line in ocr_text.splitlines()
        if re.search(keywords, line, re.IGNORECASE)
    ]


def _prepare_image(contents: bytes) -> bytes:
    image = ImageOps.exif_transpose(Image.open(io.BytesIO(contents)))
    image = ImageOps.grayscale(image)
    factor = 2200 / max(image.size)
    image = image.resize(
        (max(1, int(image.width * factor)), max(1, int(image.height * factor))),
        Image.Resampling.LANCZOS,
    )
    image = ImageOps.autocontrast(image, cutoff=1)

    # Keep under the free OCR API file-size limit
    buffer, quality = io.BytesIO(), 85
    while True:
        buffer.seek(0)
        buffer.truncate(0)
        image.save(buffer, format="JPEG", quality=quality, optimize=True)
        if buffer.tell() <= 950 * 1024:
            return buffer.getvalue()
        if quality > 65:
            quality -= 10
        else:
            image = image.resize(
                (max(1, int(image.width * 0.85)), max(1, int(image.height * 0.85))),
                Image.Resampling.LANCZOS,
            )
            quality = 75


AI_PROMPT = """Read this prescription image. List only medicines, never advice or patient details.
For each medicine give:
medicine_name: the brand or generic name as written, without Tab/Cap/Syp.
strength: only the strength written for the product, such as "650 mg" or "250/5". Never the amount to take (like 3 mL or 1 tablet). Never add a unit or number that is not written. Empty if none.
form: Tablet, Capsule, Syrup, Ointment, Drops, Injection, Inhaler, or empty if unclear.
raw_text: the whole written line with its instructions, copied exactly.
unsure: true if any letter or digit of the name or strength is hard to read."""

AI_SCHEMA = {
    "type": "ARRAY",
    "items": {
        "type": "OBJECT",
        "properties": {
            "medicine_name": {"type": "STRING"},
            "strength": {"type": "STRING"},
            "form": {"type": "STRING"},
            "raw_text": {"type": "STRING"},
            "unsure": {"type": "BOOLEAN"},
        },
        "required": ["medicine_name", "strength", "form", "raw_text", "unsure"],
    },
}


async def read_with_ai(image_bytes: bytes, api_key: str) -> dict:
    # if one model is busy, try the next
    models_to_try = [
        os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        "gemini-3.5-flash",
    ]
    body = {
        "contents": [{"parts": [
            {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(image_bytes).decode()}},
            {"text": AI_PROMPT},
        ]}],
        "generationConfig": {"responseMimeType": "application/json", "responseSchema": AI_SCHEMA},
    }
    problem = "no model answered"
    medicines = None
    async with httpx.AsyncClient(timeout=25.0) as client:
        for attempt, model in enumerate(models_to_try):
            if attempt:
                await asyncio.sleep(1)
            try:
                response = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                    headers={"x-goog-api-key": api_key},
                    json=body,
                )
                response.raise_for_status()
                parts = response.json()["candidates"][0]["content"]["parts"]
                medicines = json.loads("".join(p.get("text", "") for p in parts))
                break
            except httpx.HTTPStatusError as error:
                code = error.response.status_code
                problem = f"{model} returned {code}"
                if code not in (404, 429, 500, 502, 503, 504):
                    break  # a bad key or request will not fix itself
            except (httpx.RequestError, KeyError, IndexError, ValueError) as error:
                problem = f"{model}: {type(error).__name__}"

    if medicines is None:
        raise HTTPException(502, f"AI reading failed ({problem}). Please try again in a few minutes.")

    for med in medicines:
        raw = med["raw_text"]
        med["strengths"] = [med["strength"]] if med["strength"] else []
        med["slots"] = _parse_slots(raw)
        med["duration_days"] = _parse_duration_days(raw)
        med["instructions"] = [raw]
        med["requires_review"] = True

    text = "\n".join(m["raw_text"] for m in medicines)
    return {
        "success": True,
        "message": "Prescription read by AI. Check every field.",
        "ocr_text": text,
        "ocr_words": [],
        "ocr_lines": {"left_column": [], "right_column": []},
        "detected_lines": text.splitlines(),
        "medicines": medicines,
        "instruction_candidates": [],
        "requires_review": True,
    }


@app.post("/prescriptions/analyze")
async def analyze_prescription(
    file: UploadFile = File(...),
    current_user: models.User = Depends(auth.get_current_user),
):
    if file.content_type not in ["image/jpeg", "image/png", "image/webp"]:
        raise HTTPException(400, "Please upload a JPG, PNG, or WEBP image.")

    try:
        contents = await file.read()
        if not contents:
            raise HTTPException(400, "Uploaded image is empty.")
        if len(contents) > 10 * 1024 * 1024:
            raise HTTPException(413, "Image must be smaller than 10 MB.")

        ai_key = os.getenv("GEMINI_API_KEY")
        if ai_key:
            return await read_with_ai(_prepare_image(contents), ai_key)

        api_key = os.getenv("OCR_SPACE_API_KEY")
        if not api_key:
            raise HTTPException(503, "OCR API key is not configured.")

        image_bytes = _prepare_image(contents)

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                for engine_no in ("2", "1"):
                    response = await client.post(
                        "https://api.ocr.space/parse/image",
                        headers={"apikey": api_key},
                        data={
                            "language": "eng",
                            "isOverlayRequired": "true",
                            "isTable": "true",
                            "scale": "true",
                            "detectOrientation": "true",
                            "OCREngine": engine_no,
                        },
                        files={"file": ("prescription.jpg", image_bytes, "image/jpeg")},
                    )
                    response.raise_for_status()
                    ocr_result = response.json()
                    pages = ocr_result.get("ParsedResults") or []
                    if pages and pages[0].get("ParsedText", "").strip():
                        break
        except httpx.RequestError:
            raise HTTPException(502, "Could not connect to the OCR service.")
        except httpx.HTTPStatusError:
            raise HTTPException(502, "OCR service returned an HTTP error.")

        if ocr_result.get("IsErroredOnProcessing"):
            raise HTTPException(502, f"OCR failed: {ocr_result.get('ErrorMessage', 'Unknown OCR error')}")

        pages = ocr_result.get("ParsedResults") or []
        extracted_text = pages[0].get("ParsedText", "") if pages else ""
        if not extracted_text.strip():
            raise HTTPException(422, "No readable text found. Please upload a clearer image.")

        overlay = pages[0].get("TextOverlay") or {}
        ocr_words = [
            {
                "text": w.get("WordText", "").strip(),
                "x": w.get("Left", 0),
                "y": w.get("Top", 0),
                "width": w.get("Width", 0),
                "height": w.get("Height", 0),
                "confidence": w.get("Confidence", 0),
            }
            for line in overlay.get("Lines", [])
            for w in line.get("Words", [])
            if w.get("WordText", "").strip()
        ]

        ocr_lines = group_ocr_words_into_lines(ocr_words)
        detected_lines = [entry["text"] for entry in ocr_lines["left_column"]] or [
            line.strip() for line in extracted_text.splitlines() if line.strip()
        ]

        return {
            "success": True,
            "message": "Prescription text extracted successfully.",
            "ocr_text": extracted_text,
            "ocr_words": ocr_words,
            "ocr_lines": ocr_lines,
            "detected_lines": detected_lines,
            "medicines": extract_medicine_details(detected_lines),
            "instruction_candidates": extract_instruction_candidates(extracted_text),
            "requires_review": True,
        }

    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(500, f"Prescription analysis failed: {error}")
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