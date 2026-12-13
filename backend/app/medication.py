import os
import smtplib
from email.mime.text import MIMEText
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from . import models
from .database import get_db, SessionLocal
from .deps import get_current_user

router = APIRouter(tags=["Medication & Reminders"])

SMTP_EMAIL = os.getenv("SMTP_EMAIL", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")


def send_email(to_email: str, subject: str, body: str) -> bool:
    """Generic email sender (Gmail SMTP). Returns True if sent."""
    if not SMTP_EMAIL or not SMTP_PASSWORD:
        print(f"[EMAIL LOG] To: {to_email} | {subject}")
        return False
    try:
        msg = MIMEText(body)
        msg["Subject"] = subject
        msg["From"] = SMTP_EMAIL
        msg["To"] = to_email
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=20) as server:
            server.login(SMTP_EMAIL, SMTP_PASSWORD)
            server.send_message(msg)
        print(f"[EMAIL SENT] To: {to_email} | {subject}")
        return True
    except Exception as e:
        print("Email send skipped/error:", e)
        return False


def send_email_reminder(to_email: str, patient_name: str, med_name: str, dosage: str, time_str: str):
    body = (
        f"Hello {patient_name},\n\n"
        f"This is your PillSync Medicine Reminder:\n"
        f"Medicine: {med_name} ({dosage})\n"
        f"Scheduled Time: {time_str}\n\n"
        f"Please log in to PillSync to mark this dose as Taken."
    )
    send_email(to_email, f"PillSync Reminder: Time for {med_name}", body)


def check_scheduled_reminders():
    db = SessionLocal()
    try:
        now = datetime.now()
        current_time = now.strftime("%H:%M")
        today_str = now.strftime("%Y-%m-%d")

        active_schedules = db.query(models.MedicationSchedule).filter(
            models.MedicationSchedule.is_active == True,
            models.MedicationSchedule.exact_time == current_time
        ).all()

        for sched in active_schedules:
            existing = db.query(models.DoseHistory).filter(
                models.DoseHistory.schedule_id == sched.id,
                models.DoseHistory.scheduled_date == today_str,
                models.DoseHistory.scheduled_time == current_time
            ).first()
            if not existing:
                dose = models.DoseHistory(
                    patient_id=sched.patient_id,
                    medicine_id=sched.medicine_id,
                    schedule_id=sched.id,
                    scheduled_time=current_time,
                    scheduled_date=today_str,
                    status="Pending"
                )
                db.add(dose)
                user = db.query(models.User).filter(models.User.id == sched.patient_id).first()
                if user and sched.medicine:
                    send_email_reminder(user.email, user.full_name, sched.medicine.name, sched.dosage, current_time)

        snoozed = db.query(models.DoseHistory).filter(
            models.DoseHistory.status == "Snoozed",
            models.DoseHistory.snooze_until == current_time
        ).all()
        for d in snoozed:
            d.status = "Pending"
            d.snooze_until = None

        db.commit()
    finally:
        db.close()


class MedicineIn(BaseModel):
    name: str
    medicine_type: str = "Tablet"
    dosage: str
    total_quantity: int = 30
    frequency: str = "Once daily"
    health_condition: Optional[str] = ""
    start_date: Optional[str] = ""
    end_date: Optional[str] = ""
    instructions: Optional[str] = ""
    status: Optional[str] = "Active"


class ScheduleIn(BaseModel):
    medicine_id: int
    dosage: str
    frequency: str = "Once daily"
    time_slot: str = "Morning"
    exact_time: str
    start_date: Optional[str] = ""
    end_date: Optional[str] = ""
    repeat_days: Optional[str] = "Daily"


class ReminderActionIn(BaseModel):
    action: str
    snooze_minutes: Optional[int] = 10


@router.get("/medicines")
def list_medicines(search: str = "", status: str = "All", user=Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(models.Medicine).filter(models.Medicine.patient_id == user.id)
    if search:
        q = q.filter(models.Medicine.name.ilike(f"%{search}%"))
    if status != "All":
        q = q.filter(models.Medicine.status == status)
    return q.all()


@router.post("/medicines")
def create_medicine(data: MedicineIn, user=Depends(get_current_user), db: Session = Depends(get_db)):
    med = models.Medicine(patient_id=user.id, **data.dict())
    db.add(med)
    db.commit()
    db.refresh(med)
    return med


@router.put("/medicines/{med_id}")
def update_medicine(med_id: int, data: MedicineIn, user=Depends(get_current_user), db: Session = Depends(get_db)):
    med = db.query(models.Medicine).filter(models.Medicine.id == med_id, models.Medicine.patient_id == user.id).first()
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found")
    for k, v in data.dict().items():
        setattr(med, k, v)
    db.commit()
    return {"message": "Updated"}


@router.delete("/medicines/{med_id}")
def delete_medicine(med_id: int, user=Depends(get_current_user), db: Session = Depends(get_db)):
    med = db.query(models.Medicine).filter(models.Medicine.id == med_id, models.Medicine.patient_id == user.id).first()
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found")
    db.query(models.MedicationSchedule).filter(models.MedicationSchedule.medicine_id == med_id).delete()
    db.delete(med)
    db.commit()
    return {"message": "Deleted"}


@router.get("/schedules")
def list_schedules(user=Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(models.MedicationSchedule).filter(models.MedicationSchedule.patient_id == user.id).all()
    return [
        {
            "id": s.id,
            "medicine_id": s.medicine_id,
            "medicine_name": s.medicine.name if s.medicine else "Medicine",
            "dosage": s.dosage,
            "frequency": s.frequency,
            "time_slot": s.time_slot,
            "exact_time": s.exact_time,
            "start_date": s.start_date,
            "end_date": s.end_date,
            "repeat_days": s.repeat_days,
            "is_active": s.is_active,
        }
        for s in rows
    ]


@router.post("/schedules")
def create_schedule(data: ScheduleIn, user=Depends(get_current_user), db: Session = Depends(get_db)):
    med = db.query(models.Medicine).filter(models.Medicine.id == data.medicine_id, models.Medicine.patient_id == user.id).first()
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found")
    sched = models.MedicationSchedule(patient_id=user.id, **data.dict())
    db.add(sched)
    db.commit()
    db.refresh(sched)
    return {"message": "Schedule saved", "id": sched.id}


@router.get("/reminders/pending")
def pending_reminders(user=Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(models.DoseHistory).filter(
        models.DoseHistory.patient_id == user.id,
        models.DoseHistory.status == "Pending"
    ).all()
    return [
        {
            "id": r.id,
            "medicine_name": r.medicine.name if r.medicine else "Medicine",
            "dosage": r.medicine.dosage if r.medicine else "",
            "instructions": r.medicine.instructions if r.medicine else "Follow prescribed instructions",
            "scheduled_time": r.scheduled_time,
            "scheduled_date": r.scheduled_date,
        }
        for r in rows
    ]


@router.post("/reminders/trigger-test/{sched_id}")
def trigger_test(sched_id: int, user=Depends(get_current_user), db: Session = Depends(get_db)):
    sched = db.query(models.MedicationSchedule).filter(models.MedicationSchedule.id == sched_id, models.MedicationSchedule.patient_id == user.id).first()
    if not sched:
        raise HTTPException(status_code=404, detail="Schedule not found")
    now = datetime.now()
    dose = models.DoseHistory(
        patient_id=user.id,
        medicine_id=sched.medicine_id,
        schedule_id=sched.id,
        scheduled_time=sched.exact_time,
        scheduled_date=now.strftime("%Y-%m-%d"),
        status="Pending"
    )
    db.add(dose)
    db.commit()
    if sched.medicine:
        send_email_reminder(user.email, user.full_name, sched.medicine.name, sched.dosage, sched.exact_time)
    return {"message": "Reminder triggered. Check terminal for [EMAIL SENT] or error."}


@router.post("/reminders/{dose_id}/respond")
def respond_reminder(dose_id: int, data: ReminderActionIn, user=Depends(get_current_user), db: Session = Depends(get_db)):
    dose = db.query(models.DoseHistory).filter(models.DoseHistory.id == dose_id, models.DoseHistory.patient_id == user.id).first()
    if not dose:
        raise HTTPException(status_code=404, detail="Reminder not found")
    now = datetime.now()
    if data.action == "Taken":
        dose.status = "Taken"
        dose.actual_action_time = now.strftime("%I:%M %p")
        if dose.medicine and dose.medicine.total_quantity > 0:
            dose.medicine.total_quantity -= 1
    elif data.action == "Missed":
        dose.status = "Missed"
        dose.actual_action_time = now.strftime("%I:%M %p")
    elif data.action == "Snooze":
        dose.status = "Snoozed"
        snooze_dt = now + timedelta(minutes=data.snooze_minutes or 10)
        dose.snooze_until = snooze_dt.strftime("%H:%M")
        dose.actual_action_time = f"Snoozed until {snooze_dt.strftime('%I:%M %p')}"
    db.commit()
    return {"message": f"Marked as {dose.status}"}


@router.get("/history")
def dose_history(period: str = "all", user=Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(models.DoseHistory).filter(models.DoseHistory.patient_id == user.id)
    today = datetime.now().date()
    if period == "daily":
        today_str = today.strftime("%Y-%m-%d")
        q = q.filter(models.DoseHistory.scheduled_date == today_str)
    elif period == "weekly":
        week_start = (today - timedelta(days=7)).strftime("%Y-%m-%d")
        q = q.filter(models.DoseHistory.scheduled_date >= week_start)
    elif period == "monthly":
        month_start = (today - timedelta(days=30)).strftime("%Y-%m-%d")
        q = q.filter(models.DoseHistory.scheduled_date >= month_start)

    rows = q.order_by(models.DoseHistory.id.desc()).all()
    return [
        {
            "id": r.id,
            "medicine_name": r.medicine.name if r.medicine else "Medicine",
            "dosage": r.medicine.dosage if r.medicine else "",
            "scheduled_date": r.scheduled_date,
            "scheduled_time": r.scheduled_time,
            "actual_action_time": r.actual_action_time or "-",
            "status": r.status,
        }
        for r in rows
    ]