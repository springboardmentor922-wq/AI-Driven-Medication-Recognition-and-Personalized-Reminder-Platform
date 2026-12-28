
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .database import get_db
from .models import Dose, Schedule, Medicine, User
from .schemas import DoseAction, DoseResponse
from .auth import get_current_user


router = APIRouter(
    prefix="/doses",
    tags=["Dose Tracking"]
)


def get_user_dose(
    dose_id: int,
    user_id: int,
    db: Session
):
    dose = db.query(Dose).filter(
        Dose.id == dose_id,
        Dose.user_id == user_id
    ).first()

    if not dose:
        raise HTTPException(
            status_code=404,
            detail="Dose record not found"
        )

    return dose


# Create a dose record for a schedule
@router.post("/", response_model=DoseResponse)
def create_dose(
    schedule_id: int,
    scheduled_at: datetime,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    schedule = db.query(Schedule).join(
        Medicine,
        Schedule.medicine_id == Medicine.id
    ).filter(
        Schedule.id == schedule_id,
        Schedule.user_id == current_user.id,
        Medicine.user_id == current_user.id
    ).first()

    if not schedule:
        raise HTTPException(
            status_code=404,
            detail="Schedule not found"
        )

    if not schedule.is_active:
        raise HTTPException(
            status_code=400,
            detail="Cannot create a dose for an inactive schedule"
        )

    existing = db.query(Dose).filter(
        Dose.schedule_id == schedule_id,
        Dose.user_id == current_user.id,
        Dose.scheduled_at == scheduled_at
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="A dose record already exists for this schedule and time"
        )

    dose = Dose(
        user_id=current_user.id,
        schedule_id=schedule_id,
        scheduled_at=scheduled_at,
        status="pending"
    )

    db.add(dose)
    db.commit()
    db.refresh(dose)

    return dose


# Get all dose records
@router.get("/", response_model=list[DoseResponse])
def get_doses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return db.query(Dose).filter(
        Dose.user_id == current_user.id
    ).order_by(Dose.scheduled_at.desc()).all()


# Get today's dose records
@router.get("/today", response_model=list[DoseResponse])
def get_today_doses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    now = datetime.now(timezone.utc)
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=1)

    return db.query(Dose).filter(
        Dose.user_id == current_user.id,
        Dose.scheduled_at >= start,
        Dose.scheduled_at < end
    ).order_by(Dose.scheduled_at.asc()).all()


# Mark dose as taken
@router.patch("/{dose_id}/taken", response_model=DoseResponse)
def mark_taken(
    dose_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    dose = get_user_dose(dose_id, current_user.id, db)

    if dose.status == "taken":
        raise HTTPException(
            status_code=400,
            detail="Dose is already marked as taken"
        )

    dose.status = "taken"
    dose.taken_at = datetime.now(timezone.utc)
    dose.snooze_until = None

    db.commit()
    db.refresh(dose)

    return dose


# Mark dose as missed
@router.patch("/{dose_id}/missed", response_model=DoseResponse)
def mark_missed(
    dose_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    dose = get_user_dose(dose_id, current_user.id, db)

    if dose.status == "taken":
        raise HTTPException(
            status_code=400,
            detail="A taken dose cannot be marked as missed"
        )

    dose.status = "missed"
    dose.snooze_until = None

    db.commit()
    db.refresh(dose)

    return dose


# Snooze dose
@router.patch("/{dose_id}/snooze", response_model=DoseResponse)
def snooze_dose(
    dose_id: int,
    action: DoseAction,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    dose = get_user_dose(dose_id, current_user.id, db)

    if dose.status in ("taken", "missed"):
        raise HTTPException(
            status_code=400,
            detail="This dose can no longer be snoozed"
        )

    if not action.snooze_minutes or action.snooze_minutes < 1:
        raise HTTPException(
            status_code=400,
            detail="Enter a valid snooze duration"
        )

    if action.snooze_minutes > 1440:
        raise HTTPException(
            status_code=400,
            detail="Snooze duration cannot exceed 24 hours"
        )

    dose.status = "snoozed"
    dose.snooze_until = (
        datetime.now(timezone.utc)
        + timedelta(minutes=action.snooze_minutes)
    )

    db.commit()
    db.refresh(dose)

    return dose


# Get one dose record
@router.get("/{dose_id}", response_model=DoseResponse)
def get_dose(
    dose_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return get_user_dose(dose_id, current_user.id, db)
