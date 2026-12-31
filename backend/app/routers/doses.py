from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_roles
from ..models import ROLE_PATIENT, DoseLog, Medicine, User
from ..schemas import DashboardOut, DoseActionIn, DoseOut, HistoryOut
from ..services import doses as svc
from ..services.reminders import apply_action
from ..timeutil import TZ, as_utc, day_bounds, utcnow

router = APIRouter(tags=["doses"])
patient_only = require_roles(ROLE_PATIENT)


@router.get("/doses/today", response_model=list[DoseOut])
def today(user: User = Depends(patient_only), db: Session = Depends(get_db)):
    return svc.today_rows(db, user.patient_profile)


@router.get("/doses/due", response_model=list[DoseOut])
def due(user: User = Depends(patient_only), db: Session = Depends(get_db)):
    """Reminders waiting for an answer (shown as the in-app reminder pop-up)."""
    now = utcnow()
    logs = db.scalars(
        select(DoseLog).where(
            DoseLog.patient_id == user.patient_profile.id, DoseLog.status == "pending", DoseLog.reminder_sent_at.is_not(None)
        ).order_by(DoseLog.scheduled_at)
    )
    return [svc.dose_out(d, now) for d in logs if d.snooze_until is None or as_utc(d.snooze_until) <= now]


@router.post("/doses/{dose_id}/action", response_model=DoseOut)
def act(dose_id: int, data: DoseActionIn, user: User = Depends(patient_only), db: Session = Depends(get_db)):
    dose = db.get(DoseLog, dose_id)
    if dose is None or dose.patient_id != user.patient_profile.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dose not found")
    try:
        apply_action(dose, data.action)
    except ValueError as e:
        raise HTTPException(status.HTTP_409_CONFLICT if "already" in str(e) else status.HTTP_400_BAD_REQUEST, str(e))
    db.commit()
    return svc.dose_out(dose)


@router.get("/doses/history", response_model=HistoryOut)
def history(
    range_: str = Query(default="day", alias="range", pattern="^(day|week|month)$"),
    on: date | None = None,
    status_: str | None = Query(default=None, alias="status", pattern="^(taken|missed|pending)$"),
    user: User = Depends(patient_only),
    db: Session = Depends(get_db),
):
    anchor = on or utcnow().astimezone(TZ).date()
    return svc.history(db, user.patient_profile, range_, anchor, status_)


@router.get("/dashboard/patient", response_model=DashboardOut)
def dashboard(user: User = Depends(patient_only), db: Session = Depends(get_db)):
    patient = user.patient_profile
    now = utcnow()
    rows = svc.today_rows(db, patient, now)
    today_date = now.astimezone(TZ).date()
    week_start = today_date - timedelta(days=6)
    lo, _ = day_bounds(week_start)
    _, hi = day_bounds(today_date)
    logs = db.scalars(select(DoseLog).where(DoseLog.patient_id == patient.id, DoseLog.scheduled_at >= lo, DoseLog.scheduled_at < hi)).all()
    week = svc.day_counts(logs, week_start, today_date)
    taken, missed = sum(d.taken for d in week), sum(d.missed for d in week)
    upcoming = [r for r in rows if r.status in ("upcoming", "pending", "snoozed")]
    return DashboardOut(
        medicines_active=len(db.scalars(select(Medicine.id).where(Medicine.patient_id == patient.id, Medicine.status == "active")).all()),
        today=rows,
        taken_today=sum(r.status == "taken" for r in rows),
        missed_today=sum(r.status == "missed" for r in rows),
        total_today=len(rows),
        next_dose=upcoming[0] if upcoming else None,
        week=week,
        week_adherence=svc.adherence(taken, missed),
        streak=svc.streak(week),
    )
