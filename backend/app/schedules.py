
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .database import get_db
from .models import Schedule, Medicine, User, Dose
from .schemas import (
    ScheduleCreate,
    ScheduleUpdate,
    ScheduleResponse
)
from .auth import get_current_user


router = APIRouter(
    prefix="/schedules",
    tags=["Medicine Schedules"]
)


def validate_schedule_data(time_value=None, frequency=None):
    if time_value is not None:
        try:
            datetime.strptime(time_value, "%H:%M")
        except (ValueError, TypeError):
            raise HTTPException(
                status_code=400,
                detail="Time must use HH:MM format, for example 08:30."
            )

    if frequency is not None:
        allowed = ["daily", "weekly", "monthly"]

        if not isinstance(frequency, str) or frequency.lower() not in allowed:
            raise HTTPException(
                status_code=400,
                detail="Frequency must be Daily, Weekly, or Monthly."
            )


def remove_future_pending_doses(db: Session, schedule_id: int):
    """
    Remove obsolete future pending doses for one schedule.
    Preserve taken, missed, and past dose records.
    Database scheduled_time values are stored as naive UTC.
    """

    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)

    db.query(Dose).filter(
        Dose.schedule_id == schedule_id,
        Dose.status == "pending",
        Dose.scheduled_time > now_utc
    ).delete(synchronize_session=False)


# Create schedule
@router.post("/", response_model=ScheduleResponse)
def create_schedule(
    schedule_data: ScheduleCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    medicine = db.query(Medicine).filter(
        Medicine.id == schedule_data.medicine_id,
        Medicine.user_id == current_user.id
    ).first()

    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")

    validate_schedule_data(
        schedule_data.time,
        schedule_data.frequency
    )

    if (
        schedule_data.end_date is not None
        and schedule_data.end_date < schedule_data.start_date
    ):
        raise HTTPException(
            status_code=400,
            detail="End date cannot be before start date."
        )

    if not medicine.dosage:
        raise HTTPException(
            status_code=400,
            detail="Please add a dosage to this medicine before creating a schedule."
        )

    schedule = Schedule(
        patient_id=current_user.id,
        medicine_id=medicine.id,
        dosage=medicine.dosage,
        times=[schedule_data.time],
        repeat=schedule_data.frequency.lower(),
        frequency=1,
        start_date=schedule_data.start_date,
        end_date=schedule_data.end_date,
        is_active=True
    )

    try:
        db.add(schedule)
        db.commit()
        db.refresh(schedule)
        return schedule

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to create medication schedule."
        )


# Get all schedules
@router.get("/", response_model=list[ScheduleResponse])
def get_schedules(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return db.query(Schedule).filter(
        Schedule.user_id == current_user.id
    ).order_by(Schedule.id.desc()).all()


# Get active schedules
@router.get("/active/list", response_model=list[ScheduleResponse])
def get_active_schedules(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return db.query(Schedule).filter(
        Schedule.user_id == current_user.id,
        Schedule.is_active.is_(True)
    ).order_by(Schedule.id.desc()).all()


# Get one schedule
@router.get("/{schedule_id}", response_model=ScheduleResponse)
def get_schedule(
    schedule_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    schedule = db.query(Schedule).filter(
        Schedule.id == schedule_id,
        Schedule.user_id == current_user.id
    ).first()

    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")

    return schedule


# Update schedule
@router.put("/{schedule_id}", response_model=ScheduleResponse)
def update_schedule(
    schedule_id: int,
    schedule_data: ScheduleUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    schedule = db.query(Schedule).filter(
        Schedule.id == schedule_id,
        Schedule.user_id == current_user.id
    ).first()

    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")

    updates = schedule_data.model_dump(exclude_unset=True)

    try:
        if "medicine_id" in updates:
            medicine = db.query(Medicine).filter(
                Medicine.id == updates["medicine_id"],
                Medicine.user_id == current_user.id
            ).first()

            if not medicine:
                raise HTTPException(status_code=404, detail="Medicine not found")

            if not medicine.dosage:
                raise HTTPException(
                    status_code=400,
                    detail="Selected medicine has no dosage."
                )

            schedule.medicine_id = medicine.id
            schedule.dosage = medicine.dosage

        if "time" in updates:
            if not updates["time"]:
                raise HTTPException(
                    status_code=400,
                    detail="Schedule time cannot be empty."
                )

            validate_schedule_data(time_value=updates["time"])
            schedule.times = [updates["time"]]

        if "frequency" in updates:
            if not updates["frequency"]:
                raise HTTPException(
                    status_code=400,
                    detail="Schedule frequency cannot be empty."
                )

            validate_schedule_data(frequency=updates["frequency"])
            schedule.repeat = updates["frequency"].lower()

        if "start_date" in updates:
            schedule.start_date = updates["start_date"]

        if "end_date" in updates:
            schedule.end_date = updates["end_date"]

        if (
            schedule.end_date is not None
            and schedule.end_date < schedule.start_date
        ):
            raise HTTPException(
                status_code=400,
                detail="End date cannot be before start date."
            )

        if "is_active" in updates:
            schedule.is_active = updates["is_active"]

        # Remove obsolete future pending doses after an edit.
        remove_future_pending_doses(db, schedule.id)

        db.commit()
        db.refresh(schedule)
        return schedule

    except HTTPException:
        db.rollback()
        raise

    except Exception as error:
        db.rollback()
        print("Schedule update error:", error)
        raise HTTPException(
            status_code=500,
            detail="Unable to update medication schedule."
        )


# Activate or deactivate schedule
@router.patch("/{schedule_id}/toggle")
def toggle_schedule(
    schedule_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    schedule = db.query(Schedule).filter(
        Schedule.id == schedule_id,
        Schedule.user_id == current_user.id
    ).first()

    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")

    try:
        schedule.is_active = not schedule.is_active

        if not schedule.is_active:
            remove_future_pending_doses(db, schedule.id)

        db.commit()
        db.refresh(schedule)

        return {
            "message": "Schedule status updated",
            "is_active": schedule.is_active
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to update schedule status."
        )


# Delete schedule
@router.delete("/{schedule_id}")
def delete_schedule(
    schedule_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    schedule = db.query(Schedule).filter(
        Schedule.id == schedule_id,
        Schedule.user_id == current_user.id
    ).first()

    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")

    try:
        # Preserve dose history; only remove future pending doses.
        remove_future_pending_doses(db, schedule.id)
        schedule.is_active = False

        db.commit()

        return {
            "message": "Schedule deactivated successfully. Dose history preserved."
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Unable to deactivate this schedule."
        )
