from datetime import date, datetime, timedelta, timezone
import json
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import (
    AdherenceRecord,
    DosageSchedule,
    Medicine,
    PatientProfile,
    Prescription,
    ReminderLog,
    StockTransaction,
    User,
)
from app.services.notification_service import notify_caregivers, send_notification
from app.services.refill_engine_service import evaluate_and_notify_low_stock

WEEKDAY_NAMES = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def generate_daily_reminders(db: Session, patient_profile_ids: list[int], target_date: date | None = None) -> int:
    day = target_date or date.today()
    day_code = WEEKDAY_NAMES[day.weekday()]
    day_start = datetime(day.year, day.month, day.day, 0, 0, 0, tzinfo=timezone.utc)
    day_end = day_start + timedelta(days=1)

    medicines = (
        db.query(Medicine)
        .filter(
            Medicine.patient_profile_id.in_(patient_profile_ids),
            Medicine.is_active.is_(True),
        )
        .all()
    )

    created_count = 0
    for med in medicines:
        schedules = (
            db.query(DosageSchedule)
            .filter(DosageSchedule.medicine_id == med.id, DosageSchedule.is_active.is_(True))
            .all()
        )
        for sched in schedules:
            try:
                allowed_days = json.loads(sched.days_of_week_json or "[]")
            except Exception:
                allowed_days = WEEKDAY_NAMES
            if allowed_days and day_code not in allowed_days:
                continue

            existing = (
                db.query(ReminderLog)
                .filter(
                    ReminderLog.schedule_id == sched.id,
                    ReminderLog.scheduled_for >= day_start,
                    ReminderLog.scheduled_for < day_end,
                )
                .first()
            )
            if existing:
                continue

            try:
                hh, mm = [int(x) for x in sched.scheduled_time.split(":")[:2]]
            except Exception:
                hh, mm = 8, 0
            scheduled_dt = datetime(day.year, day.month, day.day, hh, mm, 0, tzinfo=timezone.utc)

            log = ReminderLog(
                schedule_id=sched.id,
                medicine_id=med.id,
                patient_profile_id=med.patient_profile_id,
                scheduled_for=scheduled_dt,
                status="pending",
            )
            db.add(log)
            created_count += 1

    if created_count:
        db.commit()
    return created_count


def _format_reminder(db: Session, log: ReminderLog) -> dict:
    med = db.query(Medicine).filter(Medicine.id == log.medicine_id).first()
    sched = db.query(DosageSchedule).filter(DosageSchedule.id == log.schedule_id).first()
    return {
        "id": log.id,
        "schedule_id": log.schedule_id,
        "medicine_id": log.medicine_id,
        "medicine_name": med.name if med else "Medicine",
        "dosage": med.dosage if med else "",
        "disease_category": med.disease_category if med else "Other",
        "time_slot": sched.time_slot if sched else "morning",
        "scheduled_time": sched.scheduled_time if sched else "08:00",
        "quantity_per_dose": med.quantity_per_dose if med else 1.0,
        "patient_profile_id": log.patient_profile_id,
        "scheduled_for": log.scheduled_for,
        "status": log.status,
        "snoozed_until": log.snoozed_until,
        "repeat_count": log.repeat_count,
        "action_at": log.action_at,
        "notes": log.notes,
    }


def list_reminders(
    db: Session,
    patient_profile_ids: list[int],
    status_filter: str | None = None,
    time_slot: str | None = None,
) -> list[dict]:
    if not patient_profile_ids:
        return []
    generate_daily_reminders(db, patient_profile_ids)

    query = db.query(ReminderLog).filter(ReminderLog.patient_profile_id.in_(patient_profile_ids))
    if status_filter:
        query = query.filter(ReminderLog.status == status_filter)
    logs = query.order_by(ReminderLog.scheduled_for.desc()).limit(100).all()

    results = [_format_reminder(db, log) for log in logs]
    if time_slot:
        results = [r for r in results if r["time_slot"] == time_slot]
    return results


def apply_reminder_action(
    db: Session,
    reminder_id: int,
    action: str,
    acting_user: User,
    snooze_minutes: int = 15,
    notes: str | None = None,
) -> dict:
    log = db.query(ReminderLog).filter(ReminderLog.id == reminder_id).first()
    if not log:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found")

    med = db.query(Medicine).filter(Medicine.id == log.medicine_id).first()
    sched = db.query(DosageSchedule).filter(DosageSchedule.id == log.schedule_id).first()
    profile = db.query(PatientProfile).filter(PatientProfile.id == log.patient_profile_id).first()
    now = datetime.now(timezone.utc)

    if action == "snooze":
        max_repeats = sched.max_repeats if sched else 3
        if log.repeat_count >= max_repeats:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Maximum snooze repeats ({max_repeats}) reached for this dose.",
            )
        log.status = "snoozed"
        log.snoozed_until = now + timedelta(minutes=max(snooze_minutes, 5))
        log.repeat_count += 1
        log.notes = notes
        db.commit()
        db.refresh(log)
        return {"reminder": _format_reminder(db, log), "refill_prediction": None}

    if action == "taken":
        if log.status == "taken":
            return {"reminder": _format_reminder(db, log), "refill_prediction": None}
        log.status = "taken"
        log.action_at = now
        log.notes = notes

        qty = med.quantity_per_dose if med else 1.0
        adherence = AdherenceRecord(
            patient_profile_id=log.patient_profile_id,
            medicine_id=log.medicine_id,
            reminder_log_id=log.id,
            status="taken",
            quantity_consumed=qty,
            recorded_at=now,
            recorded_by_user_id=acting_user.id,
            notes=notes,
        )
        db.add(adherence)

        refill_prediction = None
        if med:
            med.current_stock = round(max(0.0, med.current_stock - qty), 2)
            tx = StockTransaction(
                medicine_id=med.id,
                change_amount=-qty,
                reason="dose_taken",
                balance_after=med.current_stock,
                recorded_by_user_id=acting_user.id,
                notes=f"Dose taken for reminder #{log.id}",
            )
            db.add(tx)
            db.flush()
            refill_prediction = evaluate_and_notify_low_stock(db, med)

        db.commit()
        db.refresh(log)
        return {"reminder": _format_reminder(db, log), "refill_prediction": refill_prediction}

    if action == "missed":
        if log.status == "missed":
            return {"reminder": _format_reminder(db, log), "refill_prediction": None}
        log.status = "missed"
        log.action_at = now
        log.notes = notes

        adherence = AdherenceRecord(
            patient_profile_id=log.patient_profile_id,
            medicine_id=log.medicine_id,
            reminder_log_id=log.id,
            status="missed",
            quantity_consumed=0.0,
            recorded_at=now,
            recorded_by_user_id=acting_user.id,
            notes=notes,
        )
        db.add(adherence)

        if profile and med:
            owner = db.query(User).filter(User.id == profile.owner_user_id).first()
            title = f"Missed Dose Alert: {med.name}"
            msg = f"A scheduled dose of {med.name} ({med.dosage}) for {profile.full_name} was marked missed."
            if owner:
                send_notification(
                    db=db,
                    user=owner,
                    category="missed_dose",
                    title=title,
                    message=msg,
                    patient_profile_id=profile.id,
                    medicine_id=med.id,
                )
            notify_caregivers(
                db=db,
                patient_profile=profile,
                category="missed_dose",
                title=f"Caregiver Missed Dose Alert ({profile.full_name})",
                message=msg,
                medicine_id=med.id,
            )

        db.commit()
        db.refresh(log)
        return {"reminder": _format_reminder(db, log), "refill_prediction": None}

    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid reminder action")


def check_prescription_expiries(db: Session, patient_profile_ids: list[int]) -> list[dict]:
    today = date.today()
    soon = today + timedelta(days=14)
    prescriptions = (
        db.query(Prescription)
        .filter(
            Prescription.patient_profile_id.in_(patient_profile_ids),
            Prescription.expiry_date.isnot(None),
            Prescription.expiry_date <= soon,
        )
        .all()
    )
    alerts = []
    for rx in prescriptions:
        days_left = (rx.expiry_date - today).days
        alerts.append(
            {
                "prescription_id": rx.id,
                "patient_profile_id": rx.patient_profile_id,
                "doctor_name": rx.doctor_name,
                "expiry_date": rx.expiry_date.isoformat(),
                "days_left": days_left,
                "expired": days_left < 0,
            }
        )
    return alerts
