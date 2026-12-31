
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.models.patient_profile import PatientProfile
from app.models.medication import Medication
from app.models.dose import Dose
from app.models.medication_schedule import MedicationSchedule
from app.models.reminder import Reminder
from app.dose_stock_service import (
    deduct_stock_for_taken_dose
)
router = APIRouter(
    prefix="/patient/doses",
    tags=["Patient Dose Tracking"]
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


@router.post("/{medication_id}")
def record_dose(
    medication_id: int,
    scheduled_date: str,
    scheduled_time: str,
    status: str,
    notes: str | None = None,
    schedule_id: int | None = None,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    medication = db.query(Medication).filter(
        Medication.medication_id == medication_id,
        Medication.patient_id == patient.patient_id,
        Medication.is_active == True
    ).with_for_update().populate_existing().first()

    if not medication:
        raise HTTPException(
            status_code=404,
            detail="Active medication not found."
        )

    if status not in ["Taken", "Missed", "Skipped"]:
        raise HTTPException(
            status_code=400,
            detail="Status must be Taken, Missed, or Skipped."
        )

    try:
        dose_date = datetime.strptime(
            scheduled_date, "%Y-%m-%d"
        ).date()

        dose_time = datetime.strptime(
            scheduled_time, "%H:%M:%S"
        ).time()
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid date or time format."
        )
    if schedule_id is not None:
        schedule = db.query(MedicationSchedule).filter(
            MedicationSchedule.schedule_id == schedule_id,
            MedicationSchedule.medication_id == medication_id,
            MedicationSchedule.is_active == True,
            MedicationSchedule.scheduled_time == dose_time,
            MedicationSchedule.day_of_week == dose_date.weekday()
        ).first()

        if not schedule:
            raise HTTPException(
                status_code=400,
                detail="Schedule does not match this medication, date or time."
            )

    if dose_date < medication.start_date or (
        medication.end_date and dose_date > medication.end_date
    ):
        raise HTTPException(
            status_code=400,
            detail="Dose date is outside the medication period."
        )

    existing_dose = db.query(Dose).filter(
        Dose.medication_id == medication_id,
        Dose.patient_id == patient.patient_id,
        Dose.scheduled_date == dose_date,
        Dose.scheduled_time == dose_time
    ).first()

    if existing_dose:
        raise HTTPException(
            status_code=409,
            detail="This dose has already been recorded."
        )

    dose = Dose(
        medication_id=medication_id,
        patient_id=patient.patient_id,
        schedule_id=schedule_id,
        scheduled_date=dose_date,
        scheduled_time=dose_time,
        status=status,
        taken_at=(
            datetime.now(timezone.utc)
            if status == "Taken"
            else None
        ),
        notes=notes,
        action_at=datetime.now(timezone.utc)
    )

    db.add(dose)
    stock_result = deduct_stock_for_taken_dose(
        db,
        dose
    )
    db.commit()
    db.refresh(dose)

    return {
        "message": "Dose recorded successfully.",
        "dose_id": dose.dose_id,
        "medication_id": dose.medication_id,
        "schedule_id": dose.schedule_id,
        "scheduled_date": dose.scheduled_date,
        "scheduled_time": dose.scheduled_time,
        "status": dose.status,
        "taken_at": dose.taken_at,
        "action_at": dose.action_at,
        "stock_deduction": stock_result,
        "notes": dose.notes
    }



@router.get("/")
def get_dose_history(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    doses = db.query(Dose).filter(
        Dose.patient_id == patient.patient_id
    ).order_by(
        Dose.scheduled_date.desc(),
        Dose.scheduled_time.desc()
    ).all()

    return doses
@router.put("/{dose_id}/snooze")
def snooze_dose(
    dose_id: int,
    minutes: int = 10,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    if not 1 <= minutes <= 120:
        raise HTTPException(
            status_code=400,
            detail="Snooze minutes must be between 1 and 120."
        )

    patient = get_patient(current_user, db)

    dose = (
    db.query(Dose)
    .filter(
        Dose.dose_id == dose_id,
        Dose.patient_id == patient.patient_id
    )
    .with_for_update()
    .populate_existing()
    .first()
)

    if not dose:
        raise HTTPException(
            status_code=404,
            detail="Dose not found."
        )

    if dose.status not in ("Pending", "Snoozed"):
        raise HTTPException(
            status_code=409,
            detail="Only pending or snoozed doses can be snoozed."
        )

    now = datetime.now(timezone.utc)

    dose.status = "Snoozed"
    dose.snooze_until = now + timedelta(minutes=minutes)
    dose.action_at = now
    db.query(Reminder).filter(
        Reminder.dose_id == dose.dose_id,
        Reminder.status == "Pending",
        Reminder.sent_at.is_(None)
    ).update(
        {Reminder.status: "Cancelled"},
        synchronize_session=False
    )
    db.commit()
    db.refresh(dose)

    return {
        "message": "Dose snoozed successfully.",
        "dose_id": dose.dose_id,
        "status": dose.status,
        "snooze_until": dose.snooze_until,
        "action_at": dose.action_at
    }
@router.put("/{dose_id}/action")
def update_dose_action(
    dose_id: int,
    status: str,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    if status not in ("Taken", "Missed", "Skipped"):
        raise HTTPException(
            status_code=400,
            detail="Invalid dose action."
        )

    patient = get_patient(current_user, db)

    dose = (
        db.query(Dose)
        .filter(
            Dose.dose_id == dose_id,
            Dose.patient_id == patient.patient_id
        )
        .with_for_update()
        .populate_existing()
        .first()
    )

    if not dose:
        raise HTTPException(
            status_code=404,
            detail="Dose not found."
        )

    if dose.status not in ("Pending", "Snoozed"):
        raise HTTPException(
            status_code=409,
            detail="Dose already completed."
        )

    now = datetime.now(timezone.utc)

    dose.status = status
    dose.action_at = now
    dose.snooze_until = None

    if status == "Taken":
        dose.taken_at = now
    stock_result = deduct_stock_for_taken_dose(
        db,
        dose
    )
    db.commit()
    db.refresh(dose)

    return {
        "dose_id": dose.dose_id,
        "status": dose.status,
        "taken_at": dose.taken_at,
        "action_at": dose.action_at,
        "stock_deduction": stock_result,
        "snooze_until": dose.snooze_until
    }
@router.get("/analysis/{medication_id}")
def analyze_dosage(
    medication_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    medication = db.query(Medication).filter(
        Medication.medication_id == medication_id,
        Medication.patient_id == patient.patient_id
    ).first()

    if not medication:
        raise HTTPException(
            status_code=404,
            detail="Medication not found."
        )

    doses = db.query(Dose).filter(
        Dose.patient_id == patient.patient_id,
        Dose.medication_id == medication_id
    ).all()

    taken = sum(d.status == "Taken" for d in doses)
    missed = sum(d.status == "Missed" for d in doses)
    skipped = sum(d.status == "Skipped" for d in doses)

    total = taken + missed + skipped

    adherence = round(
        (taken / total) * 100, 1
    ) if total else None

    return {
        "medication_id": medication_id,
        "medication_name": medication.medication_name,
        "recorded_doses": total,
        "taken": taken,
        "missed": missed,
        "skipped": skipped,
        "adherence_percentage": adherence
    }