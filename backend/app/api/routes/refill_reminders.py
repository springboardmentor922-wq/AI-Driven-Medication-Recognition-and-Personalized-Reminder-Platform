from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.refill_reminder import RefillReminder
from app.models.user import User, UserRole
from app.schemas.refill_reminders import RefillReminderResponse

router = APIRouter(
    prefix="/patients/me/refill-reminders",
    tags=["refill reminders"],
)


@router.get("", response_model=list[RefillReminderResponse])
def list_my_refill_reminders(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
    include_history: bool = True,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[RefillReminder]:
    statement = select(RefillReminder).where(
        RefillReminder.patient_id == current_user.id,
    )
    if not include_history:
        statement = statement.where(RefillReminder.status == "pending")
    return list(
        db.scalars(
            statement.order_by(
                case((RefillReminder.status == "pending", 0), else_=1),
                RefillReminder.estimated_depletion_date,
                RefillReminder.created_at.desc(),
            ).limit(limit)
        )
    )


@router.patch("/{reminder_id}/acknowledge", response_model=RefillReminderResponse)
def acknowledge_refill_reminder(
    reminder_id: int,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> RefillReminder:
    reminder = db.scalar(
        select(RefillReminder).where(
            RefillReminder.id == reminder_id,
            RefillReminder.patient_id == current_user.id,
        )
    )
    if reminder is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Refill reminder was not found.",
        )
    if reminder.status == "resolved":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This refill reminder is no longer active.",
        )
    if reminder.status != "acknowledged":
        reminder.status = "acknowledged"
        reminder.acknowledged_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(reminder)
    return reminder
