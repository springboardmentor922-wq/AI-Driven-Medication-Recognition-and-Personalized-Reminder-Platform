from datetime import date, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from . import models
from .database import get_db
from .deps import get_current_user

router = APIRouter(tags=["Refill Prediction"])

BUFFER_DAYS = 3     # suggest refilling this many days before stock runs out
LOW_DAYS = 5        # status becomes "Low" when stock lasts this many days or fewer
HISTORY_DAYS = 14   # look at the last 14 days of doses
MIN_DAYS_DATA = 3   # need at least 3 days of dose records to trust real usage
PER_DAY = {"Once daily": 1, "Twice daily": 2, "Three times daily": 3}


def daily_consumption(db: Session, med: models.Medicine):
    """Returns (tablets per day, planned per day, basis)."""
    scheduled = db.query(models.MedicationSchedule).filter(
        models.MedicationSchedule.medicine_id == med.id,
        models.MedicationSchedule.is_active == True,
    ).count()
    planned = scheduled or PER_DAY.get(med.frequency, 1)  # 1 tablet per dose

    since = (date.today() - timedelta(days=HISTORY_DAYS)).strftime("%Y-%m-%d")
    rows = db.query(models.DoseHistory).filter(
        models.DoseHistory.medicine_id == med.id,
        models.DoseHistory.status.in_(["Taken", "Missed"]),
        models.DoseHistory.scheduled_date >= since,
    ).all()
    days_seen = {r.scheduled_date for r in rows}
    taken = sum(1 for r in rows if r.status == "Taken")
    if len(days_seen) >= MIN_DAYS_DATA and taken > 0:
        return round(taken / len(days_seen), 2), planned, "actual usage"
    return float(planned), planned, "planned schedule"


def predict_refill(db: Session, med: models.Medicine) -> dict:
    remaining = med.total_quantity or 0
    per_day, planned, basis = daily_consumption(db, med)
    today = date.today()
    days_left = int(remaining // per_day) if per_day > 0 else 0
    depletion = today + timedelta(days=days_left)
    refill_on = max(today, depletion - timedelta(days=BUFFER_DAYS))

    if remaining <= 0:
        status, msg = "Out of stock", f"Your {med.name} has run out. Please arrange a refill now."
    elif days_left <= LOW_DAYS:
        status = "Low"
        msg = f"Your {med.name} is expected to finish in {days_left} day(s). Please arrange a refill."
    else:
        status, msg = "Good", f"{med.name} stock is fine for about {days_left} days."

    return {
        "medicine_id": med.id, "medicine_name": med.name, "dosage": med.dosage,
        "remaining_stock": remaining, "daily_consumption": per_day,
        "planned_per_day": planned, "calculated_from": basis,
        "days_left": days_left, "depletion_date": depletion.isoformat(),
        "recommended_refill_date": refill_on.isoformat(),
        "status": status, "message": msg,
    }


class StockUpdate(BaseModel):
    quantity: int
    mode: Optional[str] = "set"  # "set" = exact stock, "add" = add after a refill


@router.get("/refills")
def my_refills(user=Depends(get_current_user), db: Session = Depends(get_db)):
    meds = db.query(models.Medicine).filter(
        models.Medicine.patient_id == user.id, models.Medicine.status == "Active").all()
    return sorted((predict_refill(db, m) for m in meds), key=lambda r: r["days_left"])


@router.put("/medicines/{med_id}/stock")
def update_stock(med_id: int, data: StockUpdate, user=Depends(get_current_user), db: Session = Depends(get_db)):
    med = db.query(models.Medicine).filter(
        models.Medicine.id == med_id, models.Medicine.patient_id == user.id).first()
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found")
    if data.quantity < 0:
        raise HTTPException(status_code=400, detail="Quantity cannot be negative")
    med.total_quantity = (med.total_quantity or 0) + data.quantity if data.mode == "add" else data.quantity
    db.commit()
    return predict_refill(db, med)