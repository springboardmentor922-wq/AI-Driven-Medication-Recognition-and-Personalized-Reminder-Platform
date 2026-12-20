"""
Server-side reminders: dose reminders, snooze, missed-dose and refill alerts.

A background thread checks every 30 seconds, so email and SMS go out even when
nobody has PillSync open. The browser pop-up asks this same module what is due.
"""
import logging
import os
import threading
import uuid
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import (Boolean, Column, Date, DateTime, ForeignKey, Integer, String,
                        UniqueConstraint, inspect, text)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import auth, models, notifications, refill
from .database import get_db

log = logging.getLogger("uvicorn.error")
router = APIRouter()

CHECK_EVERY = 30          # seconds
SEND_WINDOW = 60          # never email/SMS a reminder more than this many minutes late
MISSED_AFTER = 60         # minutes without an answer before caregivers are told
MISSED_UNTIL = 360
POPUP_WINDOW = 240        # the in-app pop-up stays this long
MAX_SNOOZES = 3
REFILL_HOUR = 9           # refill alerts are sent from 9 AM
REFILL_REPEAT_DAYS = 3
MAX_ATTEMPTS = 3


# ---------------------------------------------------------------- tables
class NotificationPreference(models.Base):
    __tablename__ = "notification_preferences"
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    email_enabled = Column(Boolean, nullable=False, default=True)
    sms_enabled = Column(Boolean, nullable=False, default=False)
    phone = Column(String, nullable=True)


class DoseSnooze(models.Base):
    __tablename__ = "dose_snoozes"
    id = Column(Integer, primary_key=True)
    schedule_id = Column(Integer, ForeignKey("medication_schedules.id", ondelete="CASCADE"), nullable=False)
    dose_date = Column(Date, nullable=False)
    until = Column(DateTime, nullable=False)
    count = Column(Integer, nullable=False, default=1)
    __table_args__ = (UniqueConstraint("schedule_id", "dose_date", name="uq_snooze"),)


class NotificationLog(models.Base):
    __tablename__ = "notification_log"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    channel = Column(String, nullable=False)        # app / email / sms
    dedupe_key = Column(String, nullable=False)     # stops the same alert going twice
    subject = Column(String, nullable=False)
    status = Column(String, nullable=False)         # sending / sent / failed
    error = Column(String, nullable=True)
    attempts = Column(Integer, nullable=False, default=1)
    updated_at = Column(DateTime, nullable=False)
    __table_args__ = (UniqueConstraint("user_id", "channel", "dedupe_key", name="uq_notification"),)


# ---------------------------------------------------------------- helpers
def now_local():
    """Dose times are wall-clock times. Set APP_TIMEZONE when the server is elsewhere."""
    zone = os.getenv("APP_TIMEZONE", "").strip()
    if zone:
        try:
            from zoneinfo import ZoneInfo
            return datetime.now(ZoneInfo(zone)).replace(tzinfo=None)
        except Exception:
            log.warning("APP_TIMEZONE %r not available (pip install tzdata); using local time", zone)
    return datetime.now()


def parse_time(value):
    for pattern in ("%I:%M %p", "%H:%M"):
        try:
            return datetime.strptime((value or "").strip().upper(), pattern).time()
        except ValueError:
            pass
    return None


def schedules_for(db, med):
    """Schedule rows of a medicine; creates a default row if none exist yet."""
    rows = db.query(models.MedicationSchedule).filter(
        models.MedicationSchedule.medication_id == med.id
    ).order_by(models.MedicationSchedule.id).all()
    if not rows:
        row = models.MedicationSchedule(
            medication_id=med.id,
            timeSlot=med.timeSlot or "Morning",
            scheduledTime=med.scheduledTime or "08:00 AM",
            tablets_per_dose=max(1, med.tablets_per_dose or 1),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return [row]
    return rows

def history_for(db, schedule_id, day):
    return db.query(models.DoseHistory).filter(
        models.DoseHistory.schedule_id == schedule_id,
        models.DoseHistory.dose_date == day,
    ).order_by(models.DoseHistory.id.desc()).first()


def doses_on(db, day, user_ids=None):
    """Every dose scheduled on `day`, with its status and snooze."""
    query = db.query(models.Medication)
    if user_ids is not None:
        query = query.filter(models.Medication.user_id.in_(user_ids))
    for med in query.all():
        if not refill.is_due_on(med, day):
            continue
        for schedule in schedules_for(db, med):
            at = parse_time(schedule.scheduledTime)
            if at is None:
                continue
            record = history_for(db, schedule.id, day)
            if record:
                state = record.status
            elif med.statusDate == day.isoformat() and med.status:
                state = med.status
            else:
                state = "Pending"
            snooze = db.query(DoseSnooze).filter_by(schedule_id=schedule.id, dose_date=day).first()
            planned = datetime.combine(day, at)
            yield {
                "med": med, "schedule": schedule, "status": state, "snooze": snooze,
                "planned": planned, "due_at": snooze.until if snooze else planned,
            }


def prediction_for(db, med, today=None):
    today = today or now_local().date()
    schedules = schedules_for(db, med)
    records = db.query(models.DoseHistory).filter(
        models.DoseHistory.medication_id == med.id,
        models.DoseHistory.dose_date >= today - timedelta(days=30),
        models.DoseHistory.dose_date <= today,
    ).all()
    done = {r.schedule_id for r in records if r.dose_date == today}
    if med.statusDate == today.isoformat() and med.status in ("Taken", "Missed") and len(schedules) == 1:
        done.add(schedules[0].id)
    return refill.predict(med, schedules, today, done, records)


def preferences(db, user_id):
    pref = db.get(NotificationPreference, user_id)
    if not pref:
        pref = NotificationPreference(user_id=user_id, email_enabled=True, sms_enabled=False)
        db.add(pref)
        db.commit()
    return pref


def phone_of(db, user, pref):
    number = pref.phone
    if not number:
        model = models.CaregiverProfile if user.role == "caregiver" else models.PatientProfile
        profile = db.query(model).filter(model.user_id == user.id).first()
        number = profile.contact_number if profile else None
    return notifications.normalise_phone(number)


def caregivers_of(db, patient_id):
    links = db.query(models.CaregiverPatient).filter(models.CaregiverPatient.patient_id == patient_id).all()
    return [link.caregiver for link in links if link.caregiver]


# ---------------------------------------------------------------- delivery
def claim(db, user_id, channel, key, subject, now):
    """Return a log row if this alert should be sent now, otherwise None."""
    row = db.query(NotificationLog).filter_by(user_id=user_id, channel=channel, dedupe_key=key).first()
    if row:
        retry = (row.status == "failed" and row.attempts < MAX_ATTEMPTS
                 and now - row.updated_at >= timedelta(minutes=2))
        if not retry:
            return None
        row.attempts += 1
        row.status, row.updated_at = "sending", now
    else:
        row = NotificationLog(user_id=user_id, channel=channel, dedupe_key=key, subject=subject,
                              status="sending", updated_at=now)
        db.add(row)
    try:
        db.commit()
    except IntegrityError:       # another server process took it
        db.rollback()
        return None
    return row


def deliver(db, user, key, subject, body, sms_text, now):
    pref = preferences(db, user.id)
    jobs = []
    if pref.email_enabled and notifications.email_configured():
        jobs.append(("email", lambda: notifications.send_email(user.email, subject, body)))
    phone = phone_of(db, user, pref)
    if pref.sms_enabled and phone and notifications.sms_configured():
        jobs.append(("sms", lambda: notifications.send_sms(phone, sms_text)))
    for channel, send in jobs:
        row = claim(db, user.id, channel, key, subject, now)
        if not row:
            continue
        try:
            send()
            row.status, row.error = "sent", None
        except Exception as error:
            row.status, row.error = "failed", str(error)[:300]
            log.warning("%s to user %s failed: %s", channel, user.id, error)
        db.commit()


def run_checks(db, now):
    today = now.date()

    # 1. Dose reminders and missed-dose alerts (yesterday too, for late-night doses)
    for day in (today - timedelta(days=1), today):
        for dose in list(doses_on(db, day)):
            if dose["status"] == "Taken" or (dose["status"] == "Missed" and not dose["planned"] <= now):
                continue
            med, schedule = dose["med"], dose["schedule"]
            patient = db.get(models.User, med.user_id)
            if not patient:
                continue
            late = (now - dose["due_at"]).total_seconds() / 60
            prefix = f"dose:{schedule.id}:{day}"
            label = f"{med.name} ({med.dosage})"

            if dose["status"] == "Pending" and day == today and 0 <= late <= SEND_WINDOW:
                key = f"{prefix}:{dose['snooze'].count if dose['snooze'] else 0}"
                marker = claim(db, patient.id, "app", key, f"Reminder: {label}", now)
                if marker:
                    marker.status = "sent"
                    db.commit()
                deliver(
                    db, patient, key, f"PillSync reminder: take {med.name}",
                    f"Hello {patient.full_name},\n\nIt's time to take {label}.\n"
                    f"Scheduled: {schedule.scheduledTime}\nTablets: {schedule.tablets_per_dose}\n"
                    f"Instructions: {med.instructions or 'As prescribed'}\n\n"
                    "Open PillSync to mark it Taken or snooze it.\n",
                    f"PillSync: time to take {label}, {schedule.tablets_per_dose} tab, {schedule.scheduledTime}.",
                    now,
                )

            missed = dose["status"] == "Missed" or MISSED_AFTER < late <= MISSED_UNTIL
            # Only alert about doses that were actually reminded (not ones added after their time)
            reminded = db.query(NotificationLog).filter(
                NotificationLog.user_id == patient.id, NotificationLog.channel == "app",
                NotificationLog.dedupe_key.like(prefix + ":%")).first()
            if missed and reminded:
                for carer in caregivers_of(db, patient.id):
                    deliver(
                        db, carer, f"missed:{schedule.id}:{day}",
                        f"PillSync: {patient.full_name} missed {med.name}",
                        f"Hello {carer.full_name},\n\n{patient.full_name} has not taken {label}, "
                        f"scheduled at {schedule.scheduledTime} on {day.strftime('%d %b')}.\n",
                        f"PillSync: {patient.full_name} missed {label} at {schedule.scheduledTime}.",
                        now,
                    )

    # 2. Refill alerts
    if now.hour < REFILL_HOUR:
        return
    for med in db.query(models.Medication).all():
        info = prediction_for(db, med, today)
        patient = db.get(models.User, med.user_id)
        if not info["refill_needed"] or not patient:
            continue
        label = f"{med.name} ({med.dosage})"
        for person in [patient, *caregivers_of(db, patient.id)]:
            recent = db.query(NotificationLog).filter(
                NotificationLog.user_id == person.id,
                NotificationLog.dedupe_key.like(f"refill:{med.id}:%"),
                NotificationLog.status == "sent",
                NotificationLog.updated_at > now - timedelta(days=REFILL_REPEAT_DAYS),
                NotificationLog.dedupe_key != f"refill:{med.id}:{today}",
            ).first()
            if recent:
                continue
            whose = "your" if person.id == patient.id else f"{patient.full_name}'s"
            deliver(
                db, person, f"refill:{med.id}:{today}", f"PillSync: refill {whose} {med.name}",
                f"Hello {person.full_name},\n\nRefill needed for {whose} {label}.\n{info['message']}\n",
                f"PillSync: refill {whose} {label}. {info['message']}",
                now,
            )


_stop = threading.Event()


def start_scheduler(engine):
    if os.getenv("REMINDERS_ENABLED", "1") == "0":
        return

    def loop():
        while not _stop.is_set():
            try:
                with Session(engine) as db:
                    run_checks(db, now_local())
            except Exception:
                log.exception("Reminder check failed")
            _stop.wait(CHECK_EVERY)

    _stop.clear()
    threading.Thread(target=loop, daemon=True, name="pillsync-reminders").start()
    log.info("Reminders running. Email: %s. SMS: %s",
             "ready" if notifications.email_configured() else "NOT set up",
             notifications.sms_provider() if notifications.sms_configured() else "NOT set up")


def stop_scheduler():
    _stop.set()


def add_cascades(engine):
    """Without this, PostgreSQL refuses to delete a medicine that has schedules or history."""
    if engine.dialect.name != "postgresql":
        return
    for table in ("medication_schedules", "dose_history"):
        for key in inspect(engine).get_foreign_keys(table):
            if key["referred_table"] not in ("medications", "medication_schedules"):
                continue
            if (key.get("options") or {}).get("ondelete", "").upper() == "CASCADE":
                continue
            column, target = key["constrained_columns"][0], key["referred_table"]
            with engine.begin() as connection:
                connection.execute(text(f'ALTER TABLE {table} DROP CONSTRAINT "{key["name"]}"'))
                connection.execute(text(
                    f'ALTER TABLE {table} ADD CONSTRAINT "{key["name"]}" FOREIGN KEY ({column}) '
                    f"REFERENCES {target}(id) ON DELETE CASCADE"))


# ---------------------------------------------------------------- API
class SnoozeRequest(BaseModel):
    medication_id: int
    schedule_id: int
    minutes: int = 10


class PreferenceUpdate(BaseModel):
    email_enabled: bool
    sms_enabled: bool
    phone: str = ""


class TestRequest(BaseModel):
    channel: str


def dose_json(dose):
    med, schedule, snooze = dose["med"], dose["schedule"], dose["snooze"]
    return {
        "medication_id": med.id, "schedule_id": schedule.id, "name": med.name, "dosage": med.dosage,
        "instructions": med.instructions, "scheduled_time": schedule.scheduledTime,
        "tablets_per_dose": schedule.tablets_per_dose,
        "snooze_count": snooze.count if snooze else 0,
        "snoozes_left": MAX_SNOOZES - (snooze.count if snooze else 0),
        "snoozed_until": snooze.until.strftime("%I:%M %p") if snooze else None,
        "key": f"{schedule.id}:{dose['planned'].date()}:{snooze.count if snooze else 0}",
    }


@router.get("/reminders/due")
def due_reminders(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    now = now_local()
    due, snoozed = [], []
    for dose in doses_on(db, now.date(), [user.id]):
        if dose["status"] != "Pending":
            continue
        late = (now - dose["due_at"]).total_seconds() / 60
        if 0 <= late <= POPUP_WINDOW:
            due.append(dose_json(dose))
        elif late < 0 and dose["snooze"]:
            snoozed.append(dose_json(dose))
    return {"due": due, "snoozed": snoozed}


@router.post("/reminders/snooze")
def snooze_reminder(body: SnoozeRequest, db: Session = Depends(get_db),
                    user: models.User = Depends(auth.get_current_user)):
    med = db.get(models.Medication, body.medication_id)
    if not med:
        raise HTTPException(404, "Medication not found")
    linked = user.role == "caregiver" and any(c.id == user.id for c in caregivers_of(db, med.user_id))
    if not (med.user_id == user.id or user.role == "admin" or linked):
        raise HTTPException(403, "Not authorized")
    if not 1 <= body.minutes <= 60:
        raise HTTPException(400, "Snooze between 1 and 60 minutes")

    now = now_local()
    dose = next((d for d in doses_on(db, now.date(), [med.user_id])
                 if d["schedule"].id == body.schedule_id and d["med"].id == med.id), None)
    if not dose or dose["status"] != "Pending" or now < dose["planned"]:
        raise HTTPException(400, "Only a pending dose that is already due can be snoozed")

    until = min(now + timedelta(minutes=body.minutes), now.replace(hour=23, minute=59, second=0))
    snooze = dose["snooze"]
    if snooze:
        if snooze.count >= MAX_SNOOZES:
            raise HTTPException(400, f"You can snooze a dose {MAX_SNOOZES} times")
        snooze.count += 1
        snooze.until = until
    else:
        db.add(DoseSnooze(schedule_id=body.schedule_id, dose_date=now.date(), until=until, count=1))
    db.commit()
    return {"success": True, "until": until.strftime("%I:%M %p")}


def preference_json(db, user):
    pref = preferences(db, user.id)
    return {
        "email_enabled": pref.email_enabled, "sms_enabled": pref.sms_enabled,
        "phone": pref.phone or "", "email": user.email,
        "phone_in_use": phone_of(db, user, pref),
        "email_configured": notifications.email_configured(),
        "sms_configured": notifications.sms_configured(),
    }


@router.get("/notifications/preferences")
def get_preferences(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    return preference_json(db, user)


@router.put("/notifications/preferences")
def save_preferences(body: PreferenceUpdate, db: Session = Depends(get_db),
                     user: models.User = Depends(auth.get_current_user)):
    phone = body.phone.strip()
    if phone and not notifications.normalise_phone(phone):
        raise HTTPException(400, "Enter a valid phone number, e.g. 98765 43210")
    pref = preferences(db, user.id)
    pref.email_enabled, pref.sms_enabled, pref.phone = body.email_enabled, body.sms_enabled, phone or None
    if body.sms_enabled and not phone_of(db, user, pref):
        db.rollback()
        raise HTTPException(400, "Add a phone number to receive SMS")
    db.commit()
    return preference_json(db, user)


@router.post("/notifications/test")
def send_test(body: TestRequest, db: Session = Depends(get_db),
              user: models.User = Depends(auth.get_current_user)):
    """Sends only to the logged-in user's own email / phone, at most 5 times an hour."""
    if body.channel not in ("email", "sms"):
        raise HTTPException(400, "channel must be email or sms")
    now = now_local()
    used = db.query(NotificationLog).filter(
        NotificationLog.user_id == user.id, NotificationLog.dedupe_key.like("test:%"),
        NotificationLog.updated_at > now - timedelta(hours=1)).count()
    if used >= 5:
        raise HTTPException(429, "Too many test messages. Try again in an hour.")
    pref = preferences(db, user.id)
    phone = phone_of(db, user, pref)
    if body.channel == "sms" and not phone:
        raise HTTPException(400, "Add a phone number first, then Save")

    row = claim(db, user.id, body.channel, f"test:{uuid.uuid4().hex}", "Test message", now)
    try:
        if body.channel == "email":
            notifications.send_email(user.email, "PillSync test", "Email reminders from PillSync are working.")
        else:
            notifications.send_sms(phone, "PillSync: SMS reminders are working.")
        row.status = "sent"
        db.commit()
    except Exception as error:
        row.status, row.error = "failed", str(error)[:300]
        db.commit()
        raise HTTPException(502, str(error)[:300])
    return {"success": True, "to": user.email if body.channel == "email" else phone}


@router.get("/notifications/log")
def delivery_log(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    rows = db.query(NotificationLog).filter(
        NotificationLog.user_id == user.id, NotificationLog.channel != "app"
    ).order_by(NotificationLog.updated_at.desc()).limit(10).all()
    return [{"channel": r.channel, "subject": r.subject, "status": r.status, "error": r.error,
             "at": r.updated_at.isoformat()} for r in rows]
