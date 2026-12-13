from datetime import date, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from . import models
from .database import get_db
from .deps import get_current_user

router = APIRouter(prefix="/analytics", tags=["Adherence Analytics"])


def resolve_patient_id(db: Session, user, patient_id: Optional[int]) -> int:
    """Patient sees own data. Caregiver/admin can pass patient_id (caregiver only for assigned patients)."""
    role = user.role.name if user.role else ""
    if role == "patient" or patient_id is None:
        return user.id
    if role == "caregiver":
        assigned = db.query(models.CaregiverAssignment).filter(
            models.CaregiverAssignment.caregiver_id == user.id,
            models.CaregiverAssignment.patient_id == patient_id,
        ).first()
        if not assigned:
            raise HTTPException(status_code=403, detail="This patient is not assigned to you")
    return patient_id


def period_start(period: str) -> Optional[str]:
    today = date.today()
    if period == "weekly":
        return (today - timedelta(days=7)).strftime("%Y-%m-%d")
    if period == "monthly":
        return (today - timedelta(days=30)).strftime("%Y-%m-%d")
    return None


def slot_of(time_str: str) -> str:
    try:
        hour = int(time_str.split(":")[0])
    except Exception:
        return "Morning"
    if hour < 12:
        return "Morning"
    if hour < 17:
        return "Afternoon"
    return "Night"


def pct(taken: int, missed: int):
    decided = taken + missed
    return round(taken / decided * 100) if decided else None


@router.get("/summary")
def summary(period: str = "weekly", patient_id: Optional[int] = None,
            user=Depends(get_current_user), db: Session = Depends(get_db)):
    pid = resolve_patient_id(db, user, patient_id)
    q = db.query(models.DoseHistory).filter(models.DoseHistory.patient_id == pid)
    start = period_start(period)
    if start:
        q = q.filter(models.DoseHistory.scheduled_date >= start)
    doses = q.all()

    taken = sum(1 for d in doses if d.status == "Taken")
    missed = sum(1 for d in doses if d.status == "Missed")
    pending = sum(1 for d in doses if d.status in ("Pending", "Snoozed"))

    per_med = {}
    for d in doses:
        name = d.medicine.name if d.medicine else "Medicine"
        row = per_med.setdefault(name, {"taken": 0, "missed": 0})
        if d.status == "Taken":
            row["taken"] += 1
        elif d.status == "Missed":
            row["missed"] += 1

    return {
        "period": period,
        "patient_id": pid,
        "total_doses": len(doses),
        "taken": taken,
        "missed": missed,
        "pending": pending,
        "adherence_pct": pct(taken, missed),
        "by_medicine": [
            {"medicine": n, "taken": r["taken"], "missed": r["missed"], "adherence_pct": pct(r["taken"], r["missed"])}
            for n, r in per_med.items()
        ],
    }


@router.get("/missed-analysis")
def missed_analysis(period: str = "monthly", patient_id: Optional[int] = None,
                    user=Depends(get_current_user), db: Session = Depends(get_db)):
    pid = resolve_patient_id(db, user, patient_id)
    q = db.query(models.DoseHistory).filter(
        models.DoseHistory.patient_id == pid, models.DoseHistory.status == "Missed")
    start = period_start(period)
    if start:
        q = q.filter(models.DoseHistory.scheduled_date >= start)
    missed = q.all()

    slots = {"Morning": 0, "Afternoon": 0, "Night": 0}
    for d in missed:
        slots[slot_of(d.scheduled_time)] += 1

    worst = max(slots, key=slots.get) if missed else None
    insight = (f"Most doses are missed in the {worst.lower()} ({slots[worst]} of {len(missed)})."
               if worst else "No missed doses in this period.")

    return {
        "period": period,
        "total_missed": len(missed),
        "by_time_slot": [{"slot": k, "missed": v} for k, v in slots.items()],
        "worst_slot": worst,
        "insight": insight,
    }


@router.get("/trends")
def trends(days: int = 14, patient_id: Optional[int] = None,
           user=Depends(get_current_user), db: Session = Depends(get_db)):
    pid = resolve_patient_id(db, user, patient_id)
    days = max(1, min(days, 90))
    today = date.today()
    start = (today - timedelta(days=days - 1)).strftime("%Y-%m-%d")
    doses = db.query(models.DoseHistory).filter(
        models.DoseHistory.patient_id == pid,
        models.DoseHistory.scheduled_date >= start).all()

    by_day = {}
    for d in doses:
        row = by_day.setdefault(d.scheduled_date, {"taken": 0, "missed": 0})
        if d.status == "Taken":
            row["taken"] += 1
        elif d.status == "Missed":
            row["missed"] += 1

    series = []
    for i in range(days):
        day = (today - timedelta(days=days - 1 - i)).strftime("%Y-%m-%d")
        r = by_day.get(day, {"taken": 0, "missed": 0})
        series.append({"date": day, "taken": r["taken"], "missed": r["missed"],
                       "adherence_pct": pct(r["taken"], r["missed"])})

    first = [s["adherence_pct"] for s in series[: days // 2] if s["adherence_pct"] is not None]
    last = [s["adherence_pct"] for s in series[days // 2:] if s["adherence_pct"] is not None]
    trend = "no data"
    if first and last:
        diff = sum(last) / len(last) - sum(first) / len(first)
        trend = "improving" if diff > 5 else "declining" if diff < -5 else "stable"

    return {"days": days, "trend": trend, "series": series}
import random


@router.post("/seed-demo-data")
def seed_demo_data(user=Depends(get_current_user), db: Session = Depends(get_db)):
    """TEST ONLY: creates 14 days of fake dose history for the logged-in patient."""
    sched = db.query(models.MedicationSchedule).filter(
        models.MedicationSchedule.patient_id == user.id).first()
    if not sched:
        raise HTTPException(status_code=400, detail="Create a schedule first (POST /schedules)")

    today = date.today()
    times = ["08:00", "14:00", "21:00"]
    created = 0
    for i in range(1, 15):
        day = (today - timedelta(days=i)).strftime("%Y-%m-%d")
        for t in times:
            # more misses at night, fewer in the morning
            miss_chance = {"08:00": 0.1, "14:00": 0.25, "21:00": 0.45}[t]
            status = "Missed" if random.random() < miss_chance else "Taken"
            db.add(models.DoseHistory(
                patient_id=user.id,
                medicine_id=sched.medicine_id,
                schedule_id=sched.id,
                scheduled_time=t,
                scheduled_date=day,
                actual_action_time="-" if status == "Missed" else t,
                status=status,
            ))
            created += 1
    db.commit()
    return {"message": f"Created {created} demo doses for the last 14 days"}


@router.delete("/seed-demo-data")
def delete_demo_data(user=Depends(get_current_user), db: Session = Depends(get_db)):
    """TEST ONLY: removes the demo doses (those with 08:00/14:00/21:00 in past days)."""
    today_str = date.today().strftime("%Y-%m-%d")
    n = db.query(models.DoseHistory).filter(
        models.DoseHistory.patient_id == user.id,
        models.DoseHistory.scheduled_date < today_str,
        models.DoseHistory.scheduled_time.in_(["08:00", "14:00", "21:00"]),
    ).delete(synchronize_session=False)
    db.commit()
    return {"message": f"Deleted {n} demo doses"}