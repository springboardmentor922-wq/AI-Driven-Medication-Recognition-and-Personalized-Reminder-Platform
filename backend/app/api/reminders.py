from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Reminder, User
from app.services.dose_history_service import record_reminder_event
from app.schemas.reminder import (
    ReminderResponse,
    ReminderStatus,
    SnoozeRequest,
)


router = APIRouter(
    prefix="/api/reminders",
    tags=["Reminders"],
)

MISSED_GRACE_PERIOD = timedelta(hours=2)


def require_patient(current_user: User):
    if current_user.role != "patient":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patient accounts can manage reminders.",
        )


def get_patient_reminder(
    reminder_id: int,
    patient_id: int,
    db: Session,
    lock: bool = False,
):
    query = db.query(Reminder).filter(
        Reminder.id == reminder_id,
        Reminder.patient_id == patient_id,
    )

    if lock:
        query = query.with_for_update()

    reminder = query.first()

    if reminder is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reminder not found.",
        )

    return reminder


@router.get("/", response_model=list[ReminderResponse])
def list_reminders(
    reminder_status: ReminderStatus | None = Query(
        default=None,
        alias="status",
    ),
    medication_id: int | None = Query(default=None, gt=0),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    query = db.query(Reminder).filter(
        Reminder.patient_id == current_user.id
    )

    if reminder_status is not None:
        query = query.filter(Reminder.status == reminder_status)

    if medication_id is not None:
        query = query.filter(Reminder.medication_id == medication_id)

    return (
        query
        .order_by(Reminder.scheduled_for.asc())
        .offset(offset)
        .limit(limit)
        .all()
    )


@router.get("/{reminder_id}", response_model=ReminderResponse)
def get_reminder(
    reminder_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    return get_patient_reminder(
        reminder_id,
        current_user.id,
        db,
    )


@router.post(
    "/{reminder_id}/taken",
    response_model=ReminderResponse,
)
def mark_reminder_taken(
    reminder_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    reminder = get_patient_reminder(
        reminder_id,
        current_user.id,
        db,
        lock=True,
    )

    # Repeated requests are safe and do not change the original action time.
    if reminder.status == "taken":
        return reminder

    if reminder.status not in ("pending", "snoozed", "missed"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This reminder cannot be marked as taken.",
        )

    reminder.status = "taken"
    reminder.actual_action_at = datetime.now(timezone.utc)
    reminder.snooze_until = None

    record_reminder_event(
        db=db,
        reminder=reminder,
        event_type="taken",
        occurred_at=reminder.actual_action_at,
    )

    db.commit()
    db.refresh(reminder)

    return reminder


@router.post(
    "/{reminder_id}/snooze",
    response_model=ReminderResponse,
)
def snooze_reminder(
    reminder_id: int,
    data: SnoozeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    reminder = get_patient_reminder(
        reminder_id,
        current_user.id,
        db,
        lock=True,
    )

    if reminder.status not in ("pending", "snoozed"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only pending or snoozed reminders can be snoozed.",
        )

    now = datetime.now(timezone.utc)
    missed_cutoff = reminder.scheduled_for + MISSED_GRACE_PERIOD

    if now >= missed_cutoff:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The reminder has passed its missed-reminder grace period.",
        )

    reminder.status = "snoozed"
    reminder.snooze_until = now + timedelta(
        minutes=data.snooze_minutes
    )
    reminder.snooze_count += 1
    reminder.delivered_at = None

    record_reminder_event(
        db=db,
        reminder=reminder,
        event_type="snoozed",
        occurred_at=now,
        snooze_minutes=data.snooze_minutes,
    )

    db.commit()
    db.refresh(reminder)

    return reminder
