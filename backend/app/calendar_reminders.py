
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .database import get_db
from .models import CalendarReminder
from .schemas import (
    CalendarReminderCreate,
    CalendarReminderUpdate,
    CalendarReminderResponse,
)
from .auth import get_current_user


router = APIRouter(
    prefix="/calendar-reminders",
    tags=["Personal Calendar Reminders"],
)


ALLOWED_REPEAT_VALUES = {"none", "daily", "weekly", "monthly"}


def validate_reminder_time(value: str):
    """Validate time in strict HH:MM 24-hour format."""

    try:
        parsed = datetime.strptime(value, "%H:%M")

        if parsed.strftime("%H:%M") != value:
            raise ValueError

    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Time must be in HH:MM format, such as 09:30.",
        )


def validate_repeat(value: str):
    value = value.lower().strip()

    if value not in ALLOWED_REPEAT_VALUES:
        raise HTTPException(
            status_code=422,
            detail="Repeat must be none, daily, weekly, or monthly.",
        )

    return value


def get_owned_reminder(
    reminder_id: int,
    user_id: int,
    db: Session,
):
    reminder = db.query(CalendarReminder).filter(
        CalendarReminder.id == reminder_id,
        CalendarReminder.user_id == user_id,
    ).first()

    if not reminder:
        raise HTTPException(
            status_code=404,
            detail="Calendar reminder not found.",
        )

    return reminder




@router.get(
    "/",
    response_model=list[CalendarReminderResponse],
)
def get_calendar_reminders(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return db.query(CalendarReminder).filter(
        CalendarReminder.user_id == current_user.id
    ).order_by(
        CalendarReminder.reminder_date.asc(),
        CalendarReminder.reminder_time.asc(),
    ).all()




@router.post(
    "/",
    response_model=CalendarReminderResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_calendar_reminder(
    data: CalendarReminderCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    validate_reminder_time(data.reminder_time)

    repeat = validate_repeat(data.repeat)

    title = data.title.strip()

    if not title:
        raise HTTPException(
            status_code=422,
            detail="Reminder title cannot be empty.",
        )

    reminder = CalendarReminder(
        user_id=current_user.id,
        title=title,
        description=data.description,
        reminder_date=data.reminder_date,
        reminder_time=data.reminder_time,
        repeat=repeat,
        notify_before_minutes=data.notify_before_minutes,
        is_active=True,
        advance_notification_sent=False,
        due_notification_sent=False,
    )

    try:
        db.add(reminder)
        db.commit()
        db.refresh(reminder)

        return reminder

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not create calendar reminder.",
        )




@router.put(
    "/{reminder_id}",
    response_model=CalendarReminderResponse,
)
def update_calendar_reminder(
    reminder_id: int,
    data: CalendarReminderUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    reminder = get_owned_reminder(
        reminder_id,
        current_user.id,
        db,
    )

    updates = data.model_dump(exclude_unset=True)

    required_fields = {
        "title",
        "reminder_date",
        "reminder_time",
        "repeat",
        "notify_before_minutes",
        "is_active",
    }

    for field in required_fields:
        if field in updates and updates[field] is None:
            raise HTTPException(
                status_code=422,
                detail=f"{field} cannot be empty.",
            )

    if "title" in updates:
        updates["title"] = updates["title"].strip()

        if not updates["title"]:
            raise HTTPException(
                status_code=422,
                detail="Reminder title cannot be empty.",
            )

    if "reminder_time" in updates:
        validate_reminder_time(updates["reminder_time"])

    if "repeat" in updates:
        updates["repeat"] = validate_repeat(updates["repeat"])

    for field, value in updates.items():
        setattr(reminder, field, value)

    # Reset notification flags when reminder timing changes.
    timing_fields = {
        "reminder_date",
        "reminder_time",
        "notify_before_minutes",
        "repeat",
    }

    if timing_fields.intersection(updates):
        reminder.advance_notification_sent = False
        reminder.due_notification_sent = False

    try:
        db.commit()
        db.refresh(reminder)
        return reminder

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not update calendar reminder.",
        )




@router.delete("/{reminder_id}")
def delete_calendar_reminder(
    reminder_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    reminder = get_owned_reminder(
        reminder_id,
        current_user.id,
        db,
    )

    try:
        db.delete(reminder)
        db.commit()

        return {
            "message": "Calendar reminder deleted successfully.",
            "reminder_id": reminder_id,
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not delete calendar reminder.",
        )
