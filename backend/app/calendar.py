
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from .database import get_db
from .auth import get_current_user
from .models import User, CalendarEvent, Schedule, Medicine


router = APIRouter(
    prefix="/api/calendar",
    tags=["Calendar"]
)



class CalendarEventCreate(BaseModel):
    event_title: str = Field(min_length=1, max_length=200)
    event_start: datetime
    event_end: Optional[datetime] = None
    schedule_id: Optional[int] = None


class CalendarEventUpdate(BaseModel):
    event_title: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=200
    )
    event_start: Optional[datetime] = None
    event_end: Optional[datetime] = None
    schedule_id: Optional[int] = None


class CalendarEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    schedule_id: Optional[int] = None
    event_title: str
    external_event_id: Optional[str] = None
    event_start: datetime
    event_end: Optional[datetime] = None
    sync_status: Optional[str] = None
    created_at: Optional[datetime] = None




def get_user_event(
    db: Session,
    event_id: int,
    user_id: int
):
    event = db.query(CalendarEvent).filter(
        CalendarEvent.id == event_id,
        CalendarEvent.user_id == user_id
    ).first()

    if not event:
        raise HTTPException(
            status_code=404,
            detail="Calendar event not found"
        )

    return event


def check_schedule(
    db: Session,
    schedule_id: Optional[int],
    user_id: int
):
    if schedule_id is None:
        return

    schedule = db.query(Schedule).join(
        Medicine,
        Schedule.medicine_id == Medicine.id
    ).filter(
        Schedule.id == schedule_id,
        Schedule.user_id == user_id,
        Medicine.user_id == user_id
    ).first()

    if not schedule:
        raise HTTPException(
            status_code=404,
            detail="Medication schedule not found"
        )




def validate_event_dates(start, end):
    if end is not None:
        if start.tzinfo != end.tzinfo:
            raise HTTPException(
                status_code=400,
                detail="Event dates must use compatible time zones"
            )

        if end < start:
            raise HTTPException(
                status_code=400,
                detail="Event end cannot be before event start"
            )




@router.get(
    "/",
    response_model=list[CalendarEventResponse]
)
def get_calendar(
    year: int,
    month: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if month < 1 or month > 12:
        raise HTTPException(
            status_code=400,
            detail="Month must be between 1 and 12"
        )

    if year < 2000 or year > 2100:
        raise HTTPException(
            status_code=400,
            detail="Invalid calendar year"
        )

    start_date = datetime(year, month, 1)

    if month == 12:
        end_date = datetime(year + 1, 1, 1)
    else:
        end_date = datetime(year, month + 1, 1)

    return db.query(CalendarEvent).filter(
        CalendarEvent.user_id == current_user.id,
        CalendarEvent.event_start >= start_date,
        CalendarEvent.event_start < end_date
    ).order_by(
        CalendarEvent.event_start.asc()
    ).all()




@router.post(
    "/",
    response_model=CalendarEventResponse,
    status_code=status.HTTP_201_CREATED
)
def create_calendar_event(
    event_data: CalendarEventCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    validate_event_dates(
        event_data.event_start,
        event_data.event_end
    )

    check_schedule(
        db,
        event_data.schedule_id,
        current_user.id
    )

    event = CalendarEvent(
        user_id=current_user.id,
        schedule_id=event_data.schedule_id,
        event_title=event_data.event_title,
        event_start=event_data.event_start,
        event_end=event_data.event_end,
        sync_status="pending"
    )

    db.add(event)
    db.commit()
    db.refresh(event)

    return event




@router.get(
    "/day/{selected_date}",
    response_model=list[CalendarEventResponse]
)
def get_day_events(
    selected_date: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        day = datetime.strptime(
            selected_date,
            "%Y-%m-%d"
        )
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Date must use YYYY-MM-DD format"
        )

    next_day = day + timedelta(days=1)

    return db.query(CalendarEvent).filter(
        CalendarEvent.user_id == current_user.id,
        CalendarEvent.event_start >= day,
        CalendarEvent.event_start < next_day
    ).order_by(
        CalendarEvent.event_start.asc()
    ).all()




@router.get(
    "/{event_id}",
    response_model=CalendarEventResponse
)
def get_calendar_event(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return get_user_event(
        db,
        event_id,
        current_user.id
    )




@router.put(
    "/{event_id}",
    response_model=CalendarEventResponse
)
def update_calendar_event(
    event_id: int,
    event_data: CalendarEventUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    event = get_user_event(
        db,
        event_id,
        current_user.id
    )

    updates = event_data.model_dump(
        exclude_unset=True
    )

    new_start = updates.get(
        "event_start",
        event.event_start
    )

    new_end = updates.get(
        "event_end",
        event.event_end
    )

    validate_event_dates(new_start, new_end)

    if "schedule_id" in updates:
        check_schedule(
            db,
            updates["schedule_id"],
            current_user.id
        )

    for field, value in updates.items():
        setattr(event, field, value)

    event.sync_status = "pending"

    db.commit()
    db.refresh(event)

    return event




@router.delete("/{event_id}")
def delete_calendar_event(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    event = get_user_event(
        db,
        event_id,
        current_user.id
    )

    db.delete(event)
    db.commit()

    return {
        "message": "Calendar event deleted successfully"
    }
