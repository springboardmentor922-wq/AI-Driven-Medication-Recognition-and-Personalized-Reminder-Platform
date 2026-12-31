from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_roles
from ..models import ROLE_PATIENT, DoseLog, Schedule, ScheduleTime, User
from ..schemas import ActiveIn, ScheduleIn, ScheduleOut
from ..services.notifier import notify
from ..timeutil import utcnow
from datetime import time as dtime
from .medicines import own_medicine

router = APIRouter(prefix="/schedules", tags=["schedules"])


def out(s: Schedule) -> ScheduleOut:
    return ScheduleOut(
        id=s.id, medicine_id=s.medicine_id, medicine_name=s.medicine.name, dose_amount=s.dose_amount,
        frequency=len(s.times), times=[t.time.strftime("%H:%M") for t in s.times], start_date=s.start_date,
        end_date=s.end_date, repeat_type=s.repeat_type,
        repeat_days=[int(x) for x in s.repeat_days.split(",")] if s.repeat_days else None, is_active=s.is_active,
    )


def own_schedule(db: Session, user: User, schedule_id: int) -> Schedule:
    s = db.get(Schedule, schedule_id)
    if s is None or s.patient_id != user.patient_profile.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Schedule not found")
    return s


def _apply(s: Schedule, data: ScheduleIn) -> None:
    s.dose_amount, s.start_date, s.end_date = data.dose_amount, data.start_date, data.end_date
    s.repeat_type = data.repeat_type
    s.repeat_days = ",".join(map(str, data.repeat_days)) if data.repeat_days else None
    s.is_active = data.is_active
    s.times = [ScheduleTime(time=dtime(int(t[:2]), int(t[3:]))) for t in data.times]
    s.effective_from = utcnow()  # changes only affect future doses


def _tell(db, user, s, verb):
    notify(db, user.patient_profile, "schedule_update", f"Schedule {verb}", f"{s.medicine.name}: {', '.join(t.time.strftime('%H:%M') for t in s.times)}")


@router.get("", response_model=list[ScheduleOut])
def list_schedules(medicine_id: int | None = None, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    stmt = select(Schedule).where(Schedule.patient_id == user.patient_profile.id)
    if medicine_id:
        stmt = stmt.where(Schedule.medicine_id == medicine_id)
    return [out(s) for s in db.scalars(stmt.order_by(Schedule.id))]


@router.post("", response_model=ScheduleOut, status_code=status.HTTP_201_CREATED)
def create_schedule(data: ScheduleIn, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    med = own_medicine(db, user, data.medicine_id)
    s = Schedule(medicine_id=med.id, patient_id=user.patient_profile.id)
    _apply(s, data)
    db.add(s)
    db.flush()
    db.refresh(s)
    _tell(db, user, s, "created")
    db.commit()
    return out(s)


@router.get("/{schedule_id}", response_model=ScheduleOut)
def get_schedule(schedule_id: int, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    return out(own_schedule(db, user, schedule_id))


@router.put("/{schedule_id}", response_model=ScheduleOut)
def update_schedule(schedule_id: int, data: ScheduleIn, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    s = own_schedule(db, user, schedule_id)
    if data.medicine_id != s.medicine_id:
        s.medicine_id = own_medicine(db, user, data.medicine_id).id
    _apply(s, data)
    db.flush()
    db.refresh(s)
    _tell(db, user, s, "updated")
    db.commit()
    return out(s)


@router.patch("/{schedule_id}/active", response_model=ScheduleOut)
def set_active(schedule_id: int, data: ActiveIn, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    s = own_schedule(db, user, schedule_id)
    s.is_active = data.is_active
    if data.is_active:
        s.effective_from = utcnow()
    _tell(db, user, s, "resumed" if data.is_active else "paused")
    db.commit()
    return out(s)


@router.delete("/{schedule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_schedule(schedule_id: int, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    s = own_schedule(db, user, schedule_id)
    if db.scalar(select(DoseLog.id).where(DoseLog.schedule_id == s.id).limit(1)):
        raise HTTPException(status.HTTP_409_CONFLICT, "This schedule has dose history. Pause it instead of deleting it.")
    db.delete(s)
    db.commit()
