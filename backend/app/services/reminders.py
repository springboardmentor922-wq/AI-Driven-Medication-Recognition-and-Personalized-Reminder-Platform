"""The reminder engine. `process_reminders` is called every few seconds by a background task."""
import logging
from datetime import date, datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import DoseLog, Medicine, PatientProfile, Schedule
from ..timeutil import TZ, as_utc, combine_local, local_time_str, utcnow
from . import runtime
from .notifier import already_sent, deliver, notify, notify_caregivers

log = logging.getLogger("pillsync.reminders")


def schedule_runs_on(s: Schedule, d: date) -> bool:
    """Is this schedule active on calendar day `d`? (Date range, medicine status, weekday.)"""
    if not s.is_active or s.medicine.status != "active":
        return False
    start = max(s.start_date, s.medicine.start_date)
    if d < start:
        return False
    ends = [e for e in (s.end_date, s.medicine.end_date) if e]
    if ends and d > min(ends):
        return False
    if s.repeat_type == "weekly":
        days = {int(x) for x in (s.repeat_days or "").split(",") if x != ""}
        return d.weekday() in days
    return True


def planned_times(s: Schedule, d: date) -> list[datetime]:
    """Aware-UTC datetimes at which the schedule fires on day `d`."""
    if not schedule_runs_on(s, d):
        return []
    return [combine_local(d, st.time) for st in s.times]


def apply_action(dose: DoseLog, action: str, now: datetime | None = None) -> None:
    now = now or utcnow()
    if dose.status != "pending":
        raise ValueError("This dose has already been recorded")
    if action == "taken":
        dose.status, dose.action_at, dose.snooze_until = "taken", now, None
    elif action == "missed":
        dose.status, dose.action_at, dose.snooze_until = "missed", now, None
    elif action == "snooze":
        max_snoozes = runtime.get("max_snoozes")
        if dose.snooze_count >= max_snoozes:
            raise ValueError(f"You can snooze a dose at most {max_snoozes} times")
        dose.snooze_until = now + timedelta(minutes=runtime.get("snooze_minutes"))
        dose.snooze_count += 1
    else:
        raise ValueError("Unknown action")


def _reminder_text(dose: DoseLog) -> tuple[str, str]:
    return (
        f"Time for {dose.medicine_name}",
        f"{dose.dose_amount} scheduled for {local_time_str(dose.scheduled_at)}. Please follow your prescribed instructions.",
    )


def process_reminders(db: Session, now: datetime | None = None) -> dict:
    """Generate due reminders, resend snoozed ones, auto-mark old pending doses as missed.
    Safe to run repeatedly: the unique (schedule, time) key prevents duplicate reminders."""
    now = as_utc(now) if now else utcnow()
    runtime.load(db)
    missed_after, snooze_min = runtime.get("missed_after_minutes"), runtime.get("snooze_minutes")
    counts = {"reminders": 0, "snoozed_reminders": 0, "missed": 0}
    patients = {p.id: p for p in db.scalars(select(PatientProfile))}

    # 1. New reminders for doses that are now due
    today = now.astimezone(TZ).date()
    schedules = db.scalars(
        select(Schedule).join(Medicine).where(Schedule.is_active.is_(True), Medicine.status == "active")
    ).all()
    for s in schedules:
        for d in (today - timedelta(days=1), today):
            for t in planned_times(s, d):
                if t <= as_utc(s.effective_from) or t > now or t < now - timedelta(hours=24):
                    continue
                exists = db.scalar(select(DoseLog.id).where(DoseLog.schedule_id == s.id, DoseLog.scheduled_at == t))
                if exists:
                    continue
                dose = DoseLog(
                    patient_id=s.patient_id, medicine_id=s.medicine_id, schedule_id=s.id,
                    medicine_name=s.medicine.name, dose_amount=s.dose_amount, scheduled_at=t,
                )
                if now - t <= timedelta(minutes=missed_after):
                    dose.reminder_sent_at = now
                    db.add(dose)
                    db.flush()
                    notify(db, patients[s.patient_id], "medicine_reminder", *_reminder_text(dose), dose=dose)
                    counts["reminders"] += 1
                else:  # the server was down; record the dose as missed without a late reminder
                    dose.status, dose.auto_missed, dose.action_at = "missed", True, now
                    db.add(dose)
                    counts["missed"] += 1

    # 2. Snoozed reminders that are due again
    for dose in db.scalars(select(DoseLog).where(DoseLog.status == "pending", DoseLog.snooze_until.is_not(None))):
        if as_utc(dose.snooze_until) <= now:
            dose.snooze_until = None
            notify(db, patients[dose.patient_id], "snoozed_reminder", *_reminder_text(dose), dose=dose)
            counts["snoozed_reminders"] += 1

    # 3. Pending doses nobody answered -> missed
    for dose in db.scalars(select(DoseLog).where(DoseLog.status == "pending")):
        limit = as_utc(dose.scheduled_at) + timedelta(minutes=missed_after + dose.snooze_count * snooze_min)
        if dose.snooze_until is None and now >= limit:
            dose.status, dose.auto_missed, dose.action_at = "missed", True, now
            notify(
                db, patients[dose.patient_id], "missed_dose", f"Missed dose: {dose.medicine_name}",
                f"The {local_time_str(dose.scheduled_at)} dose ({dose.dose_amount}) was not recorded and is marked as missed.", dose=dose,
            )
            counts["missed"] += 1
            patient = patients[dose.patient_id]
            who = patient.user.full_name
            notify_caregivers(
                db, patient, "missed_dose", f"Missed dose: {who}",
                f"{who} did not record the {local_time_str(dose.scheduled_at)} dose of {dose.medicine_name} ({dose.dose_amount}).", dose=dose,
            )
            _emergency_check(db, patient, now)

    db.commit()
    return counts


def _emergency_check(db: Session, patient: PatientProfile, now: datetime) -> None:
    """Many missed doses in a day is a warning sign, so tell the caregivers (once per 12 hours)."""
    recent = db.scalar(
        select(func.count(DoseLog.id)).where(
            DoseLog.patient_id == patient.id, DoseLog.status == "missed", DoseLog.scheduled_at >= now - timedelta(hours=24)
        )
    )
    if recent < runtime.get("emergency_missed_count"):
        return
    title = f"Urgent: {patient.user.full_name} is missing doses"
    body = f"{patient.user.full_name} missed {recent} doses in the last 24 hours. Please check in with them."
    for a in patient.assignments:
        cg = a.caregiver
        if cg.user.is_active and not already_sent(db, cg.user_id, "emergency_alert", title, now - timedelta(hours=12)):
            deliver(db, cg.user, cg.contact_number, "emergency_alert", title, body)
