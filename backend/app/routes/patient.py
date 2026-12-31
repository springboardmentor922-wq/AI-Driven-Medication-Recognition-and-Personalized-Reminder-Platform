
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import date

from app.models.medication import Medication
from app.models.reminder import Reminder
from app.models.notification import Notification
from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.models.patient_profile import PatientProfile
from app.schemas import PatientProfileUpdate, PatientProfileResponse


router = APIRouter(
    prefix="/patient",
    tags=["Patient Profile"]
)


@router.get("/profile", response_model=PatientProfileResponse)
def get_patient_profile(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    profile = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.user_id
    ).first()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile not found. Please update your profile first."
        )

    return {
        "user_id": current_user.user_id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "date_of_birth": profile.date_of_birth,
        "contact_number": profile.contact_number
    }


@router.put("/profile", response_model=PatientProfileResponse)
def update_patient_profile(
    profile_data: PatientProfileUpdate,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    profile = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.user_id
    ).first()

    if not profile:
        profile = PatientProfile(user_id=current_user.user_id)
        db.add(profile)

    profile.date_of_birth = profile_data.date_of_birth
    profile.contact_number = profile_data.contact_number

    try:
        db.commit()
        db.refresh(profile)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update patient profile."
        )

    return {
        "user_id": current_user.user_id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "date_of_birth": profile.date_of_birth,
        "contact_number": profile.contact_number
    }

@router.get("/dashboard")
def get_patient_dashboard(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    today = date.today()

    profile = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.user_id
    ).first()

    if not profile:
        raise HTTPException(
            status_code=404,
            detail="Patient profile not found."
        )

    medications = db.query(Medication).filter(
        Medication.patient_id == profile.patient_id,
        Medication.is_active == True
    ).all()

    reminders = db.query(Reminder).filter(
        Reminder.patient_id == profile.patient_id,
        Reminder.reminder_date == today
    ).order_by(
        Reminder.reminder_time.asc()
    ).all()

    unread_count = db.query(Notification).filter(
        Notification.user_id == current_user.user_id,
        Notification.is_read == "Unread"
    ).count()

    return {
        "patient_profile": {
            "user_id": current_user.user_id,
            "full_name": current_user.full_name,
            "email": current_user.email,
            "date_of_birth": profile.date_of_birth,
            "contact_number": profile.contact_number
        },
        "active_medications": [
            {
                "medication_id": medication.medication_id,
                "medication_name": medication.medication_name,
                "dosage": medication.dosage,
                "frequency": medication.frequency,
                "scheduled_time": medication.scheduled_time,
                "start_date": medication.start_date,
                "end_date": medication.end_date
            }
            for medication in medications
        ],
        "todays_reminders": [
            {
                "reminder_id": reminder.reminder_id,
                "medication_id": reminder.medication_id,
                "reminder_time": reminder.reminder_time,
                "status": reminder.status,
                "message": reminder.message
            }
            for reminder in reminders
        ],
        "unread_notification_count": unread_count
    }
