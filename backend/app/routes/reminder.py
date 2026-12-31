
from datetime import date, time
import logging
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.google_calendar_service import create_medication_calendar_event
from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.models.patient_profile import PatientProfile
from app.models.medication import Medication
from app.models.reminder import Reminder


router = APIRouter(
    prefix="/patient/reminders",
    tags=["Patient Medication Reminders"]
)


def get_patient(current_user: User, db: Session):
    patient = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.user_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient profile not found."
        )

    return patient


@router.post("/{medication_id}", status_code=201)
def create_reminder(
    medication_id: int,
    reminder_date: date,
    reminder_time: time,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    medication = db.query(Medication).filter(
        Medication.medication_id == medication_id,
        Medication.patient_id == patient.patient_id,
        Medication.is_active.is_(True)
    ).first()

    if not medication:
        raise HTTPException(
            status_code=404,
            detail="Active medication not found."
        )


    if medication.end_date and reminder_date > medication.end_date:
        raise HTTPException(
            status_code=400,
            detail="Reminder date is after the medication end date."
        )

    if reminder_date < medication.start_date:
        raise HTTPException(
            status_code=400,
            detail="Reminder date is before the medication start date."
        )

    existing_reminder = db.query(Reminder).filter(
        Reminder.medication_id == medication_id,
        Reminder.patient_id == patient.patient_id,
        Reminder.reminder_date == reminder_date,
        Reminder.reminder_time == reminder_time,
        Reminder.status != "Cancelled"
    ).first()

    if existing_reminder:
        raise HTTPException(
            status_code=409,
            detail="A reminder already exists for this date and time."
        )

    reminder = Reminder(
        medication_id=medication.medication_id,
        patient_id=patient.patient_id,
        reminder_date=reminder_date,
        reminder_time=reminder_time,
        status="Pending",
        message=f"Time to take {medication.medication_name}."
    )
 
    
    db.add(reminder)
    db.commit()
    db.refresh(reminder)

    calendar_event_created = False

    try:
        create_medication_calendar_event(
            db=db,
            user_id=current_user.user_id,
            reminder_id=reminder.reminder_id,
            medication_name=medication.medication_name,
            dosage=medication.dosage,
            reminder_date=reminder.reminder_date,
            reminder_time=reminder.reminder_time
        )

        calendar_event_created = True

    except Exception:
        logging.exception(
            "Google Calendar event creation failed for reminder %s",
            reminder.reminder_id
        )

    return {
        "message": "Medication reminder created successfully.",
        "reminder_id": reminder.reminder_id,
        "medication_id": reminder.medication_id,
        "reminder_date": reminder.reminder_date,
        "reminder_time": reminder.reminder_time,
        "status": reminder.status,
        "reminder_message": reminder.message,
        "google_calendar_event_created": calendar_event_created
    }
@router.get("/")
def get_reminders(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    reminders = db.query(Reminder).filter(
        Reminder.patient_id == patient.patient_id
    ).order_by(
        Reminder.reminder_date.asc(),
        Reminder.reminder_time.asc()
    ).all()

    return [
        {
            "reminder_id": reminder.reminder_id,
            "medication_id": reminder.medication_id,
            "reminder_date": reminder.reminder_date,
            "reminder_time": reminder.reminder_time,
            "status": reminder.status,
            "message": reminder.message
        }
        for reminder in reminders
    ]