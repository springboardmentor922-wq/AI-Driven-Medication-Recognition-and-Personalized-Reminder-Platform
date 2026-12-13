from datetime import datetime
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from . import models
from .database import get_db, SessionLocal
from .deps import get_current_user
from .medication import send_email

router = APIRouter(tags=["Refill Alerts"])

LOW_DAYS = 7  # alert when stock lasts 7 days or less


def per_day(frequency: str) -> int:
    f = (frequency or "").lower()
    if "four" in f:
        return 4
    if "three" in f or "thrice" in f:
        return 3
    if "twice" in f:
        return 2
    return 1


def run_refill_alerts(db: Session) -> list:
    today = datetime.now().strftime("%Y-%m-%d")
    sent = []
    meds = db.query(models.Medicine).filter(models.Medicine.status == "Active").all()

    for med in meds:
        daily = per_day(med.frequency)
        days_left = med.total_quantity // daily
        if days_left > LOW_DAYS:
            continue

        already = db.query(models.RefillAlertLog).filter(
            models.RefillAlertLog.medicine_id == med.id,
            models.RefillAlertLog.alert_date == today,
        ).first()
        if already:
            continue

        patient = db.query(models.User).filter(models.User.id == med.patient_id).first()
        if not patient:
            continue

        if med.total_quantity <= 0:
            msg = f"{med.name} is out of stock."
        else:
            msg = f"{med.name} ({med.dosage}) will finish in about {days_left} day(s). Only {med.total_quantity} left."

        send_email(patient.email, f"PillSync Refill Alert: {med.name}",
                   f"Hello {patient.full_name},\n\n{msg}\nPlease refill soon.\n\n- PillSync")
        recipients = [patient.email]

        links = db.query(models.CaregiverAssignment).filter(
            models.CaregiverAssignment.patient_id == med.patient_id).all()
        for link in links:
            cg = db.query(models.User).filter(models.User.id == link.caregiver_id).first()
            if cg:
                send_email(cg.email, f"PillSync Refill Alert for {patient.full_name}: {med.name}",
                           f"Hello {cg.full_name},\n\nYour patient {patient.full_name}: {msg}\nPlease help arrange a refill.\n\n- PillSync")
                recipients.append(cg.email)

        db.add(models.RefillAlertLog(medicine_id=med.id, alert_date=today))
        db.commit()
        sent.append({"medicine": med.name, "days_left": days_left, "notified": recipients})

    return sent


def scheduled_refill_job():
    db = SessionLocal()
    try:
        run_refill_alerts(db)
    finally:
        db.close()


@router.post("/refills/run-alerts")
def run_alerts_now(user=Depends(get_current_user), db: Session = Depends(get_db)):
    """Test button: runs the daily refill check right now."""
    sent = run_refill_alerts(db)
    return {"alerts_sent": len(sent), "details": sent}