import hashlib
import json
import logging
from datetime import datetime, time, timedelta
from typing import Any
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from cryptography.fernet import Fernet, InvalidToken
from google.auth.exceptions import RefreshError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
import requests
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.google_calendar import GoogleCalendarConnection, GoogleCalendarEvent
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine

logger = logging.getLogger(__name__)

SCOPES = ["https://www.googleapis.com/auth/calendar.events"]
OAUTH_CALLBACK_PATH = "/api/v1/google-calendar/oauth/callback"


class CalendarNotConfiguredError(RuntimeError):
    pass


class CalendarConnectionExpiredError(RuntimeError):
    pass


def is_configured() -> bool:
    return not configuration_errors()


def configuration_errors() -> list[str]:
    errors = []
    if not (settings.google_oauth_client_id or "").strip():
        errors.append("PILLSYNC_GOOGLE_OAUTH_CLIENT_ID is missing.")
    client_secret = settings.google_oauth_client_secret
    if client_secret is None or not client_secret.get_secret_value().strip():
        errors.append("PILLSYNC_GOOGLE_OAUTH_CLIENT_SECRET is missing.")

    redirect_uri = (settings.google_oauth_redirect_uri or "").strip()
    if not redirect_uri:
        errors.append("PILLSYNC_GOOGLE_OAUTH_REDIRECT_URI is missing.")
    else:
        try:
            parsed_redirect = urlsplit(redirect_uri)
            parsed_redirect.port
            redirect_uri_invalid = (
                parsed_redirect.scheme not in {"http", "https"}
                or not parsed_redirect.netloc
                or not parsed_redirect.hostname
                or parsed_redirect.path != OAUTH_CALLBACK_PATH
                or parsed_redirect.query
                or parsed_redirect.fragment
            )
        except ValueError:
            redirect_uri_invalid = True
        if redirect_uri_invalid:
            errors.append(
                "PILLSYNC_GOOGLE_OAUTH_REDIRECT_URI must be the full "
                "Google Calendar callback URL ending in "
                f"{OAUTH_CALLBACK_PATH}."
            )
        elif settings.environment == "production" and parsed_redirect.scheme != "https":
            errors.append(
                "PILLSYNC_GOOGLE_OAUTH_REDIRECT_URI must use HTTPS in production."
            )

    encryption_key = settings.google_calendar_token_encryption_key
    if encryption_key is None or not encryption_key.get_secret_value().strip():
        errors.append(
            "PILLSYNC_GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY is missing."
        )
    else:
        try:
            Fernet(encryption_key.get_secret_value().encode("ascii"))
        except (ValueError, UnicodeEncodeError):
            errors.append(
                "PILLSYNC_GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY is invalid; "
                "generate a Fernet key."
            )
    return errors


def _fernet() -> Fernet:
    key = settings.google_calendar_token_encryption_key
    if key is None:
        raise CalendarNotConfiguredError(
            "Google Calendar token encryption is not configured."
        )
    try:
        return Fernet(key.get_secret_value().encode("ascii"))
    except (ValueError, UnicodeEncodeError) as error:
        raise CalendarNotConfiguredError(
            "Google Calendar token encryption key is invalid."
        ) from error


def _client_config() -> dict[str, Any]:
    errors = configuration_errors()
    if errors:
        raise CalendarNotConfiguredError(
            "Google Calendar configuration error: " + " ".join(errors)
        )
    return {
        "web": {
            "client_id": settings.google_oauth_client_id,
            "client_secret": settings.google_oauth_client_secret.get_secret_value(),
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "redirect_uris": [settings.google_oauth_redirect_uri],
        }
    }


def encrypt_credentials(credentials_json: str) -> str:
    return _fernet().encrypt(credentials_json.encode("utf-8")).decode("ascii")


def decrypt_credentials(encrypted_credentials: str) -> str:
    try:
        return _fernet().decrypt(encrypted_credentials.encode("ascii")).decode("utf-8")
    except (InvalidToken, UnicodeEncodeError, UnicodeDecodeError) as error:
        raise CalendarConnectionExpiredError(
            "Stored Google Calendar credentials could not be decrypted."
        ) from error


def create_oauth_flow(state: str | None = None):
    from google_auth_oauthlib.flow import Flow

    flow = Flow.from_client_config(_client_config(), scopes=SCOPES, state=state)
    flow.redirect_uri = settings.google_oauth_redirect_uri
    return flow


def _calendar_service(
    db: Session,
    connection: GoogleCalendarConnection,
):
    try:
        info = json.loads(decrypt_credentials(connection.encrypted_credentials))
        credentials = Credentials.from_authorized_user_info(info, SCOPES)
    except (ValueError, TypeError, CalendarConnectionExpiredError) as error:
        db.delete(connection)
        db.commit()
        raise CalendarConnectionExpiredError(
            "Google Calendar connection expired. Connect your account again."
        ) from error

    if credentials.expired or not credentials.valid:
        if not credentials.refresh_token:
            db.delete(connection)
            db.commit()
            raise CalendarConnectionExpiredError(
                "Google Calendar connection expired. Connect your account again."
            )
        try:
            credentials.refresh(Request())
        except RefreshError as error:
            db.delete(connection)
            db.commit()
            raise CalendarConnectionExpiredError(
                "Google Calendar authorization expired. Connect your account again."
            ) from error
        connection.encrypted_credentials = encrypt_credentials(credentials.to_json())
        db.commit()

    return build("calendar", "v3", credentials=credentials, cache_discovery=False)


def get_connection(db: Session, patient_id: int) -> GoogleCalendarConnection | None:
    return db.get(GoogleCalendarConnection, patient_id)


def _event_identifier(patient_id: int, schedule_id: int, slot: str) -> str:
    return hashlib.sha256(
        f"pillsync:{patient_id}:{schedule_id}:{slot}".encode("utf-8")
    ).hexdigest()


def _http_status(error: HttpError) -> int | None:
    return getattr(getattr(error, "resp", None), "status", None)


def _recurrence(schedule: MedicationSchedule) -> list[str]:
    rule = "RRULE:FREQ=DAILY"
    if schedule.repeat_type == "selected_days":
        weekdays = {
            "monday": "MO",
            "tuesday": "TU",
            "wednesday": "WE",
            "thursday": "TH",
            "friday": "FR",
            "saturday": "SA",
            "sunday": "SU",
        }
        byday = ",".join(weekdays[day] for day in schedule.repeat_days)
        rule = f"RRULE:FREQ=WEEKLY;BYDAY={byday}"
    if schedule.end_date:
        rule += f";UNTIL={schedule.end_date.strftime('%Y%m%d')}T235959Z"
    return [rule]


def _event_body(
    schedule: MedicationSchedule,
    medicine: Medicine,
    slot: str,
) -> dict[str, Any]:
    try:
        timezone_name = ZoneInfo(settings.google_calendar_timezone)
    except ZoneInfoNotFoundError as error:
        raise CalendarNotConfiguredError(
            "PILLSYNC_GOOGLE_CALENDAR_TIMEZONE is not a valid IANA timezone."
        ) from error
    scheduled_time = time.fromisoformat(slot)
    start = datetime.combine(schedule.start_date, scheduled_time, timezone_name)
    end = start + timedelta(minutes=1)

    instructions = [
        f"Medicine: {medicine.medicine_name}",
        f"Dose: {schedule.dosage_per_dose}",
        f"Frequency: {schedule.frequency.replace('_', ' ')}",
        f"Scheduled time: {slot}",
        f"Start date: {schedule.start_date.isoformat()}",
        f"End date: {schedule.end_date.isoformat() if schedule.end_date else 'No end date'}",
        "PillSync reminder: 10 minutes before the scheduled time.",
    ]
    if schedule.food_instructions:
        instructions.append(f"Food instructions: {schedule.food_instructions}")
    if medicine.instructions:
        instructions.append(f"Medication instructions: {medicine.instructions}")

    return {
        "id": _event_identifier(schedule.patient_id, schedule.id, slot),
        "summary": f"Medication: {medicine.medicine_name}",
        "description": "\n".join(instructions),
        "start": {
            "dateTime": start.isoformat(),
            "timeZone": settings.google_calendar_timezone,
        },
        "end": {
            "dateTime": end.isoformat(),
            "timeZone": settings.google_calendar_timezone,
        },
        "recurrence": _recurrence(schedule),
        "reminders": {
            "useDefault": False,
            "overrides": [{"method": "popup", "minutes": 10}],
        },
        "extendedProperties": {
            "private": {
                "pillsyncScheduleId": str(schedule.id),
                "pillsyncTimeSlot": slot,
            }
        },
    }


def _event_mapping(
    db: Session,
    patient_id: int,
    schedule_id: int,
    slot: str,
) -> GoogleCalendarEvent:
    mapping = db.scalar(
        select(GoogleCalendarEvent).where(
            GoogleCalendarEvent.patient_id == patient_id,
            GoogleCalendarEvent.schedule_id == schedule_id,
            GoogleCalendarEvent.time_slot == slot,
        )
    )
    if mapping is None:
        mapping = GoogleCalendarEvent(
            patient_id=patient_id,
            schedule_id=schedule_id,
            time_slot=slot,
            google_event_id=_event_identifier(patient_id, schedule_id, slot),
            sync_status="pending",
        )
        db.add(mapping)
        db.flush()
    return mapping


def mark_schedule_failed(
    db: Session,
    schedule: MedicationSchedule,
    message: str = "Google Calendar sync failed. Retry synchronization.",
) -> None:
    for slot in {value[:5] for value in schedule.scheduled_times}:
        mapping = _event_mapping(
            db,
            schedule.patient_id,
            schedule.id,
            slot,
        )
        mapping.sync_status = "failed"
        mapping.last_error = message
    db.commit()


def sync_schedule(
    db: Session,
    schedule: MedicationSchedule,
    medicine: Medicine,
) -> dict[str, Any]:
    if not schedule.is_active or not medicine.is_active:
        return cancel_schedule(db, schedule.patient_id, schedule.id)
    connection = get_connection(db, schedule.patient_id)
    if connection is None:
        return {"status": "not_connected", "synced": 0, "failed": 0}
    service = _calendar_service(db, connection)
    expected_slots = {slot[:5] for slot in schedule.scheduled_times}
    mappings = list(
        db.scalars(
            select(GoogleCalendarEvent).where(
                GoogleCalendarEvent.schedule_id == schedule.id,
                GoogleCalendarEvent.patient_id == schedule.patient_id,
            )
        )
    )
    for mapping in mappings:
        if mapping.time_slot not in expected_slots and mapping.sync_status != "cancelled":
            try:
                service.events().delete(
                    calendarId="primary",
                    eventId=mapping.google_event_id,
                ).execute()
                mapping.sync_status = "cancelled"
                mapping.last_error = None
            except HttpError as error:
                if _http_status(error) != 404:
                    mapping.sync_status = "failed"
                    mapping.last_error = "Google Calendar could not remove an outdated event."

    synced = 0
    failed = 0
    for slot in sorted(expected_slots):
        mapping = _event_mapping(db, schedule.patient_id, schedule.id, slot)
        body = _event_body(schedule, medicine, slot)
        try:
            service.events().update(
                calendarId="primary",
                eventId=mapping.google_event_id,
                body=body,
            ).execute()
        except HttpError as error:
            if _http_status(error) != 404:
                mapping.sync_status = "failed"
                mapping.last_error = "Google Calendar rejected the medication event."
                failed += 1
                continue
            try:
                service.events().insert(
                    calendarId="primary",
                    body=body,
                ).execute()
            except HttpError as insert_error:
                mapping.sync_status = "failed"
                mapping.last_error = "Google Calendar could not create the medication event."
                failed += 1
                logger.warning(
                    "Calendar event sync failed for schedule %s (HTTP %s).",
                    schedule.id,
                    _http_status(insert_error) or "unknown",
                )
                continue
        mapping.sync_status = "synced"
        mapping.last_error = None
        synced += 1
    db.commit()
    return {
        "status": "synced" if failed == 0 else "partial",
        "synced": synced,
        "failed": failed,
    }


def cancel_schedule(
    db: Session,
    patient_id: int,
    schedule_id: int,
) -> dict[str, Any]:
    mappings = list(
        db.scalars(
            select(GoogleCalendarEvent).where(
                GoogleCalendarEvent.patient_id == patient_id,
                GoogleCalendarEvent.schedule_id == schedule_id,
                GoogleCalendarEvent.sync_status != "cancelled",
            )
        )
    )
    if not mappings:
        return {"status": "not_connected", "synced": 0, "failed": 0}
    connection = get_connection(db, patient_id)
    if connection is None:
        for mapping in mappings:
            mapping.sync_status = "disconnected"
            mapping.last_error = None
        db.commit()
        return {"status": "disconnected", "synced": 0, "failed": 0}

    service = _calendar_service(db, connection)
    failed = 0
    for mapping in mappings:
        try:
            service.events().delete(
                calendarId="primary",
                eventId=mapping.google_event_id,
            ).execute()
            mapping.sync_status = "cancelled"
            mapping.last_error = None
        except HttpError as error:
            if _http_status(error) == 404:
                mapping.sync_status = "cancelled"
                mapping.last_error = None
            else:
                mapping.sync_status = "failed"
                mapping.last_error = "Google Calendar could not cancel this event."
                failed += 1
    db.commit()
    return {
        "status": "failed" if failed else "cancelled",
        "synced": 0,
        "failed": failed,
    }


def disconnect_calendar(db: Session, patient_id: int) -> None:
    connection = get_connection(db, patient_id)
    if connection is not None:
        try:
            service = _calendar_service(db, connection)
            active_mappings = list(
                db.scalars(
                    select(GoogleCalendarEvent).where(
                        GoogleCalendarEvent.patient_id == patient_id,
                        GoogleCalendarEvent.sync_status != "cancelled",
                    )
                )
            )
            for mapping in active_mappings:
                try:
                    service.events().delete(
                        calendarId="primary",
                        eventId=mapping.google_event_id,
                    ).execute()
                    mapping.sync_status = "cancelled"
                    mapping.last_error = None
                except HttpError as error:
                    if _http_status(error) == 404:
                        mapping.sync_status = "cancelled"
                        mapping.last_error = None
                    else:
                        mapping.sync_status = "failed"
                        mapping.last_error = (
                            "Google Calendar could not remove this event during disconnect."
                        )
            refresh_token = json.loads(
                decrypt_credentials(connection.encrypted_credentials)
            ).get("refresh_token")
            if refresh_token:
                try:
                    requests.post(
                        "https://oauth2.googleapis.com/revoke",
                        data={"token": refresh_token},
                        timeout=10,
                    ).raise_for_status()
                except requests.RequestException:
                    logger.warning(
                        "Google OAuth token revocation failed during disconnect "
                        "for patient %s.",
                        patient_id,
                    )
        except CalendarConnectionExpiredError:
            logger.info(
                "Google Calendar credentials had expired during disconnect for patient %s.",
                patient_id,
            )
            # _calendar_service may have already deleted the connection row
            # when it detected the expiry.  Re-fetch to avoid a double-delete
            # error, then remove it if it still exists.
            connection = get_connection(db, patient_id)
            if connection is not None:
                db.delete(connection)
                db.flush()
            connection = None
        if connection is not None:
            db.delete(connection)
    mappings = list(
        db.scalars(
            select(GoogleCalendarEvent).where(
                GoogleCalendarEvent.patient_id == patient_id,
            )
        )
    )
    for mapping in mappings:
        if mapping.sync_status not in {"cancelled", "failed"}:
            mapping.sync_status = "disconnected"
    db.commit()


def sync_all_active_schedules(db: Session, patient_id: int) -> None:
    # Materialise all rows before entering the loop so that a db.rollback()
    # inside the loop body does not invalidate the cursor mid-iteration and
    # does not leave schedule/medicine objects in an expired state.
    records = db.execute(
        select(MedicationSchedule, Medicine)
        .join(Medicine, Medicine.id == MedicationSchedule.medicine_id)
        .where(
            MedicationSchedule.patient_id == patient_id,
            MedicationSchedule.is_active.is_(True),
            Medicine.is_active.is_(True),
        )
    ).all()
    for schedule, medicine in records:
        try:
            sync_schedule(db, schedule, medicine)
        except (CalendarConnectionExpiredError, CalendarNotConfiguredError):
            logger.info("Google Calendar sync is unavailable for patient %s.", patient_id)
            return
        except (HttpError, requests.RequestException, ValueError) as error:
            db.rollback()
            logger.warning(
                "Google Calendar sync failed for schedule %s (%s).",
                schedule.id,
                type(error).__name__,
            )
            mark_schedule_failed(db, schedule)


def sync_medicine_schedules(db: Session, medicine: Medicine) -> None:
    schedules = list(
        db.scalars(
            select(MedicationSchedule).where(
                MedicationSchedule.patient_id == medicine.patient_id,
                MedicationSchedule.medicine_id == medicine.id,
            )
        )
    )
    for schedule in schedules:
        try:
            sync_schedule(db, schedule, medicine)
        except (CalendarConnectionExpiredError, CalendarNotConfiguredError):
            logger.info(
                "Google Calendar sync is unavailable for medicine %s.",
                medicine.id,
            )
            return
        except (HttpError, requests.RequestException, ValueError) as error:
            db.rollback()
            logger.warning(
                "Google Calendar sync failed for schedule %s (%s).",
                schedule.id,
                type(error).__name__,
            )
            mark_schedule_failed(db, schedule)
