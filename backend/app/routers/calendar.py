from datetime import date, timedelta
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import User
from app.services.access_service import get_accessible_profile_ids, verify_profile_access
from app.services.calendar_service import build_ics_feed, get_calendar_events
from app.services.notification_service import ensure_notification_preferences
from app.services.reminder_service import generate_daily_reminders

router = APIRouter(prefix="/calendar", tags=["Medication Calendar Integration"])


@router.get("/events")
def list_calendar_events(
    patient_profile_id: int | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)

    today = date.today()
    s_date = start_date or date(today.year, today.month, 1)
    if end_date is not None:
        e_date = end_date
    else:
        next_month = (s_date.replace(day=28) + timedelta(days=4)).replace(day=1)
        e_date = next_month - timedelta(days=1)

    if profile_ids:
        generate_daily_reminders(db, profile_ids)

    events = get_calendar_events(db, profile_ids, s_date, e_date)
    return {
        "start_date": s_date.isoformat(),
        "end_date": e_date.isoformat(),
        "events": events,
    }


@router.get("/export.ics")
def export_calendar_ics(
    patient_profile_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)

    pref = ensure_notification_preferences(db, current_user.id)
    ics_text = build_ics_feed(db, profile_ids, advance_minutes=pref.reminder_advance_minutes)
    return Response(
        content=ics_text,
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="pillsync_schedule.ics"'},
    )
