import json
import logging
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from cryptography.fernet import Fernet
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (
    GoogleCalendarConnection,
    GoogleCalendarEvent,
    Medication,
    MedicationSchedule,
    NotificationPreference,
)

logger = logging.getLogger("pillsync.google_calendar")
SCOPES = ["https://www.googleapis.com/auth/calendar.events"]
WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]


def _fernet():
    key = settings.GOOGLE_TOKEN_ENCRYPTION_KEY
    if not key:
        raise RuntimeError("Google token encryption is not configured.")
    return Fernet(key.encode("utf-8"))


def encrypt_credentials(credentials):
    raw = credentials.to_json().encode("utf-8")
    return _fernet().encrypt(raw).decode("utf-8")


def decrypt_credentials(value):
    raw = _fernet().decrypt(value.encode("utf-8")).decode("utf-8")
    return Credentials.from_authorized_user_info(json.loads(raw), SCOPES)


def save_connection(db: Session, user_id: int, credentials):
    connection = db.query(GoogleCalendarConnection).filter(
        GoogleCalendarConnection.user_id == user_id
    ).first()

    encrypted = encrypt_credentials(credentials)

    if connection is None:
        connection = GoogleCalendarConnection(
            user_id=user_id,
            encrypted_credentials=encrypted,
            calendar_id="primary",
        )
        db.add(connection)
    else:
        connection.encrypted_credentials = encrypted

    db.flush()
    return connection


def _calendar(db: Session, user_id: int):
    connection = db.query(GoogleCalendarConnection).filter(
        GoogleCalendarConnection.user_id == user_id
    ).first()

    if connection is None:
        raise RuntimeError("Google Calendar is not connected.")

    credentials = decrypt_credentials(connection.encrypted_credentials)

    if credentials.expired and credentials.refresh_token:
        credentials.refresh(Request())
        connection.encrypted_credentials = encrypt_credentials(credentials)
        db.flush()

    if not credentials.valid:
        raise RuntimeError("Google Calendar authorization has expired. Reconnect your account.")

    return build("calendar", "v3", credentials=credentials, cache_discovery=False), connection


def _event_body(db: Session, schedule: MedicationSchedule):
    medication = db.query(Medication).filter(
        Medication.id == schedule.medication_id,
        Medication.patient_id == schedule.patient_id,
    ).first()

    if medication is None:
        raise RuntimeError("Medication for this schedule was not found.")

    zone = ZoneInfo(schedule.timezone or "Asia/Kolkata")
    start = datetime.combine(schedule.start_date, schedule.reminder_time).replace(tzinfo=zone)
    end = start + timedelta(minutes=15)

    recurrence = "RRULE:FREQ=DAILY"
    if schedule.frequency_type == "selected_days":
        days = sorted(set(schedule.weekdays or []))
        if not days:
            raise RuntimeError("Selected-day schedule has no weekdays.")
        recurrence = "RRULE:FREQ=WEEKLY;BYDAY=" + ",".join(WEEKDAYS[day] for day in days)

    if schedule.end_date:
        until = datetime.combine(schedule.end_date, datetime.max.time()).replace(tzinfo=zone)
        recurrence += ";UNTIL=" + until.astimezone(ZoneInfo("UTC")).strftime("%Y%m%dT%H%M%SZ")

    return {
        "summary": "Medication: " + medication.name,
        "description": (
            "PillSync medication reminder\n"
            "Dosage: " + str(schedule.dosage) + "\n"
            "Instructions: " + str(schedule.instructions or "Follow your prescribed instructions.")
        ),
        "start": {"dateTime": start.isoformat(), "timeZone": schedule.timezone or "Asia/Kolkata"},
        "end": {"dateTime": end.isoformat(), "timeZone": schedule.timezone or "Asia/Kolkata"},
        "recurrence": [recurrence],
        "reminders": {
            "useDefault": False,
            "overrides": [{"method": "popup", "minutes": 10}],
        },
    }


def sync_schedule(db: Session, schedule: MedicationSchedule):
    preference = db.query(NotificationPreference).filter(
        NotificationPreference.user_id == schedule.patient_id
    ).first()

    if preference is None or not preference.google_calendar_enabled:
        return False

    connection = db.query(GoogleCalendarConnection).filter(
        GoogleCalendarConnection.user_id == schedule.patient_id
    ).first()

    if connection is None:
        return False

    mapping = db.query(GoogleCalendarEvent).filter(
        GoogleCalendarEvent.schedule_id == schedule.id
    ).first()

    service, connection = _calendar(db, schedule.patient_id)
    calendar_id = connection.calendar_id or "primary"

    if not schedule.is_active:
        if mapping and mapping.is_active:
            try:
                service.events().delete(
                    calendarId=mapping.calendar_id,
                    eventId=mapping.event_id,
                ).execute()
            except Exception as exc:
                if getattr(getattr(exc, "resp", None), "status", None) != 404:
                    raise
            mapping.is_active = False
            db.commit()
        return True

    body = _event_body(db, schedule)

    if mapping and mapping.is_active:
        result = service.events().update(
            calendarId=mapping.calendar_id,
            eventId=mapping.event_id,
            body=body,
        ).execute()
        mapping.calendar_id = calendar_id
        mapping.event_id = result["id"]
        mapping.synced_at = datetime.now().astimezone()
    else:
        result = service.events().insert(
            calendarId=calendar_id,
            body=body,
        ).execute()

        if mapping is None:
            mapping = GoogleCalendarEvent(
                schedule_id=schedule.id,
                patient_id=schedule.patient_id,
                calendar_id=calendar_id,
                event_id=result["id"],
                is_active=True,
            )
            db.add(mapping)
        else:
            mapping.calendar_id = calendar_id
            mapping.event_id = result["id"]
            mapping.is_active = True
            mapping.synced_at = datetime.now().astimezone()

    db.commit()
    return True


def sync_all_schedules(db: Session, user_id: int):
    schedules = db.query(MedicationSchedule).filter(
        MedicationSchedule.patient_id == user_id,
        MedicationSchedule.is_active.is_(True),
    ).all()

    synced = 0
    for schedule in schedules:
        sync_schedule(db, schedule)
        synced += 1
    return synced


def remove_all_events(db: Session, user_id: int):
    mappings = db.query(GoogleCalendarEvent).filter(
        GoogleCalendarEvent.patient_id == user_id,
        GoogleCalendarEvent.is_active.is_(True),
    ).all()

    connection = db.query(GoogleCalendarConnection).filter(
        GoogleCalendarConnection.user_id == user_id
    ).first()

    if connection is not None and mappings:
        service, _ = _calendar(db, user_id)
        for mapping in mappings:
            try:
                service.events().delete(
                    calendarId=mapping.calendar_id,
                    eventId=mapping.event_id,
                ).execute()
            except Exception as exc:
                if getattr(getattr(exc, "resp", None), "status", None) != 404:
                    logger.exception("Could not remove a PillSync Calendar event.")

    for mapping in mappings:
        mapping.is_active = False
    db.commit()
