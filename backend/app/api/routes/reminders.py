from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, status
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.medication_dose_reminder import MedicationDoseReminder
from app.models.user import User, UserRole
from app.schemas.medication_dose_reminders import (
    MedicationDoseReminderResponse,
    MedicationDoseReminderSnooze,
)
from app.services.medication_history import sync_medication_history

router = APIRouter(
    prefix="/patients/me/reminders",
    tags=["medication reminders"],
)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _response(
    reminder: MedicationDoseReminder,
) -> MedicationDoseReminderResponse:
    return MedicationDoseReminderResponse(
        id=reminder.id,
        patient_id=reminder.patient_id,
        medicine_id=reminder.medicine_id,
        schedule_id=reminder.schedule_id,
        scheduled_at=reminder.scheduled_at,
        generated_at=reminder.generated_at,
        snoozed_until=reminder.snoozed_until,
        snooze_count=reminder.snooze_count,
        status=reminder.status,
        action_at=reminder.action_at,
        medicine_name=reminder.medicine.medicine_name,
        dosage_per_dose=reminder.schedule.dosage_per_dose,
    )


def _get_patient_reminder(
    db: Session,
    reminder_id: int,
    patient_id: int,
) -> MedicationDoseReminder:
    reminder = db.scalar(
        select(MedicationDoseReminder).where(
            MedicationDoseReminder.id == reminder_id,
            MedicationDoseReminder.patient_id == patient_id,
        )
    )
    if reminder is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication reminder was not found.",
        )
    return reminder


def _require_actionable_reminder(
    reminder: MedicationDoseReminder,
    now: datetime,
) -> None:
    is_due = (
        reminder.status == "pending"
        and _as_utc(reminder.scheduled_at) <= now
    ) or (
        reminder.status == "snoozed"
        and reminder.snoozed_until is not None
        and _as_utc(reminder.snoozed_until) <= now
    )
    if not is_due:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This medication reminder is not currently due for a response.",
        )


def _commit_reminder(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Medication reminder could not be updated.",
        ) from None


@router.get("", response_model=list[MedicationDoseReminderResponse])
def list_due_reminders(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> list[MedicationDoseReminderResponse]:
    now = datetime.now(timezone.utc)
    statement = (
        select(MedicationDoseReminder)
        .where(
            MedicationDoseReminder.patient_id == current_user.id,
            or_(
                and_(
                    MedicationDoseReminder.status == "pending",
                    MedicationDoseReminder.scheduled_at <= now,
                ),
                and_(
                    MedicationDoseReminder.status == "snoozed",
                    MedicationDoseReminder.snoozed_until <= now,
                ),
            ),
        )
        .order_by(
            MedicationDoseReminder.scheduled_at.asc(),
            MedicationDoseReminder.id.asc(),
        )
    )
    return [_response(reminder) for reminder in db.scalars(statement)]


def _respond_to_reminder(
    db: Session,
    reminder_id: int,
    patient_id: int,
    action: Literal["taken", "missed"],
) -> MedicationDoseReminderResponse:
    reminder = _get_patient_reminder(db, reminder_id, patient_id)
    now = datetime.now(timezone.utc)
    _require_actionable_reminder(reminder, now)
    reminder.status = action
    reminder.action_at = now
    sync_medication_history(db, reminder)
    _commit_reminder(db)
    db.refresh(reminder)
    return _response(reminder)


@router.post(
    "/{reminder_id}/taken",
    response_model=MedicationDoseReminderResponse,
)
def mark_reminder_taken(
    reminder_id: Annotated[int, Path(gt=0)],
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> MedicationDoseReminderResponse:
    return _respond_to_reminder(
        db,
        reminder_id,
        current_user.id,
        "taken",
    )


@router.post(
    "/{reminder_id}/missed",
    response_model=MedicationDoseReminderResponse,
)
def mark_reminder_missed(
    reminder_id: Annotated[int, Path(gt=0)],
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> MedicationDoseReminderResponse:
    return _respond_to_reminder(
        db,
        reminder_id,
        current_user.id,
        "missed",
    )


@router.post(
    "/{reminder_id}/snooze",
    response_model=MedicationDoseReminderResponse,
)
def snooze_reminder(
    reminder_id: Annotated[int, Path(gt=0)],
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
    snooze_data: MedicationDoseReminderSnooze | None = None,
) -> MedicationDoseReminderResponse:
    reminder = _get_patient_reminder(db, reminder_id, current_user.id)
    now = datetime.now(timezone.utc)
    _require_actionable_reminder(reminder, now)
    minutes = snooze_data.minutes if snooze_data is not None else 10
    reminder.status = "snoozed"
    reminder.snoozed_until = now + timedelta(minutes=minutes)
    reminder.snooze_count += 1
    reminder.action_at = now
    sync_medication_history(db, reminder)
    _commit_reminder(db)
    db.refresh(reminder)
    return _response(reminder)
