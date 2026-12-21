import secrets
import logging
from datetime import datetime, timedelta, time as dt_time, timezone as dt_timezone
from zoneinfo import ZoneInfo

from cryptography.fernet import Fernet

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured

from google_auth_oauthlib.flow import Flow
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request

from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from .models import GoogleCalendarConnection, GoogleCalendarEvent


logger = logging.getLogger(__name__)

APP_TZ = ZoneInfo("Asia/Kolkata")


# =====================================================
# 1. TOKEN ENCRYPTION
# =====================================================

def get_fernet():
    key = settings.GOOGLE_CALENDAR_ENCRYPTION_KEY

    if not key:
        raise ImproperlyConfigured(
            "GOOGLE_CALENDAR_ENCRYPTION_KEY is missing from .env"
        )

    try:
        return Fernet(key.encode())
    except Exception as exc:
        raise ImproperlyConfigured(
            "Invalid GOOGLE_CALENDAR_ENCRYPTION_KEY"
        ) from exc


def encrypt_refresh_token(refresh_token):
    if not refresh_token:
        raise ValueError("Refresh token cannot be empty.")

    return get_fernet().encrypt(
        refresh_token.encode()
    ).decode()


def decrypt_refresh_token(encrypted_token):
    if not encrypted_token:
        raise ValueError("Encrypted refresh token is missing.")

    return get_fernet().decrypt(
        encrypted_token.encode()
    ).decode()


# =====================================================
# 2. GOOGLE OAUTH FLOW
# =====================================================

def get_google_client_config():
    client_id = settings.GOOGLE_CALENDAR_CLIENT_ID
    client_secret = settings.GOOGLE_CALENDAR_CLIENT_SECRET

    if not client_id or not client_secret:
        raise ImproperlyConfigured(
            "Google Calendar Client ID or Client Secret is missing."
        )

    return {
        "web": {
            "client_id": client_id,
            "client_secret": client_secret,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "redirect_uris": [
                settings.GOOGLE_CALENDAR_REDIRECT_URI
            ],
        }
    }


def create_google_oauth_flow(state=None, code_verifier=None):
    flow = Flow.from_client_config(
        get_google_client_config(),
        scopes=settings.GOOGLE_CALENDAR_SCOPES,
        state=state,
    )

    flow.redirect_uri = settings.GOOGLE_CALENDAR_REDIRECT_URI

    # Preserve the PKCE verifier generated during the Connect request.
    if code_verifier:
        flow.code_verifier = code_verifier

    return flow


def get_google_authorization_url(state, code_verifier):
    flow = create_google_oauth_flow(
        state=state,
        code_verifier=code_verifier,
    )

    authorization_url, returned_state = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="consent",
    )

    return authorization_url, returned_state


# =====================================================
# 3. EXCHANGE AUTHORIZATION CODE FOR TOKENS
# =====================================================

def exchange_google_authorization_code(code, state, code_verifier):
    flow = create_google_oauth_flow(
        state=state,
        code_verifier=code_verifier,
    )

    flow.fetch_token(code=code)

    credentials = flow.credentials

    if not credentials.refresh_token:
        raise ValueError(
            "Google did not return a refresh token. "
            "Please reconnect and grant consent."
        )

    return credentials


# =====================================================
# 4. CREATE GOOGLE API CREDENTIALS
# =====================================================

def get_google_credentials(connection):
    refresh_token = decrypt_refresh_token(
        connection.refresh_token_encrypted
    )

    credentials = Credentials(
        token=None,
        refresh_token=refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.GOOGLE_CALENDAR_CLIENT_ID,
        client_secret=settings.GOOGLE_CALENDAR_CLIENT_SECRET,
        scopes=settings.GOOGLE_CALENDAR_SCOPES,
    )

    if not credentials.valid:
        credentials.refresh(Request())

        # Keep the stored refresh token current if Google
        # supplies a replacement during token refresh.
        if (
            credentials.refresh_token
            and credentials.refresh_token != refresh_token
        ):
            connection.refresh_token_encrypted = encrypt_refresh_token(
                credentials.refresh_token
            )
            connection.save(
                update_fields=["refresh_token_encrypted"]
            )

    return credentials


# =====================================================
# 5. GOOGLE CALENDAR API SERVICE
# =====================================================

def get_calendar_service(connection):
    credentials = get_google_credentials(connection)

    return build(
        "calendar",
        "v3",
        credentials=credentials,
        cache_discovery=False,
    )


# =====================================================
# 6. BUILD MEDICATION CALENDAR EVENT
# =====================================================

def build_medication_event(schedule, scheduled_time):

    medicine = schedule.medicine

    parsed_time = datetime.strptime(
        scheduled_time,
        "%H:%M"
    ).time()

    start_at = datetime.combine(
        schedule.start_date,
        parsed_time,
        tzinfo=APP_TZ,
    )

    end_at = start_at + timedelta(minutes=30)

    description_parts = [
        "PillSync Medication Reminder",
        "",
        f"Medicine: {medicine.name}",
    ]

    if medicine.strength:
        description_parts.append(
            f"Strength: {medicine.strength}"
        )

    if medicine.form:
        description_parts.append(
            f"Form: {medicine.form}"
        )

    if medicine.instructions:
        description_parts.append(
            f"Instructions: {medicine.instructions}"
        )

    description_parts.extend([
        "",
        "Manage your medication using the PillSync application."
    ])

    event = {
        "summary": f"Medicine Reminder: {medicine.name}",
        "description": "\n".join(description_parts),
        "start": {
            "dateTime": start_at.isoformat(),
            "timeZone": "Asia/Kolkata",
        },
        "end": {
            "dateTime": end_at.isoformat(),
            "timeZone": "Asia/Kolkata",
        },
    }

    # Create a daily recurring event.
    recurrence = ["RRULE:FREQ=DAILY"]

    if schedule.end_date:
        end_of_last_day = datetime.combine(
            schedule.end_date,
            dt_time.max,
            tzinfo=APP_TZ,
        )

        until_utc = end_of_last_day.astimezone(
            dt_timezone.utc
        )

        recurrence[0] += (
            ";UNTIL="
            + until_utc.strftime("%Y%m%dT%H%M%SZ")
        )

    event["recurrence"] = recurrence

    return event


# =====================================================
# 7. DELETE A GOOGLE CALENDAR EVENT
# =====================================================

def delete_google_calendar_event(connection, mapping):
    service = get_calendar_service(connection)

    try:
        service.events().delete(
            calendarId=connection.calendar_id,
            eventId=mapping.google_event_id,
        ).execute()

    except HttpError as exc:
        # 404 means the event has already been deleted.
        # 410 means the event is no longer available.
        if exc.resp.status not in (404, 410):
            raise

    mapping.delete()


# =====================================================
# 8. SYNC ONE DOSAGE SCHEDULE
# =====================================================

def sync_schedule_to_google_calendar(schedule, connection):

    if schedule.medicine.owner_id != connection.user_id:
        raise PermissionError(
            "This dosage schedule does not belong to this user."
        )

    service = get_calendar_service(connection)

    existing_events = {
        mapping.scheduled_time: mapping
        for mapping in GoogleCalendarEvent.objects.filter(
            connection=connection,
            schedule=schedule,
        )
    }

    # Inactive schedules should no longer appear in Calendar.
    if not schedule.is_active or not schedule.medicine.is_active:
        for mapping in existing_events.values():
            delete_google_calendar_event(connection, mapping)

        return {
            "created": 0,
            "updated": 0,
            "deleted": len(existing_events),
        }

    created = 0
    updated = 0
    deleted = 0

    scheduled_times = list(dict.fromkeys(schedule.times or []))

    # Remove events for dosage times that were removed.
    for old_time, mapping in existing_events.items():
        if old_time not in scheduled_times:
            delete_google_calendar_event(connection, mapping)
            deleted += 1

    # Create or update one recurring event per dosage time.
    for scheduled_time in scheduled_times:

        event_body = build_medication_event(
            schedule,
            scheduled_time,
        )

        mapping = existing_events.get(scheduled_time)

        if mapping:
            try:
                service.events().update(
                    calendarId=connection.calendar_id,
                    eventId=mapping.google_event_id,
                    body=event_body,
                ).execute()

                updated += 1

            except HttpError as exc:
                if exc.resp.status not in (404, 410):
                    raise

                # The event was removed directly from Google Calendar.
                # Create a replacement.
                response = service.events().insert(
                    calendarId=connection.calendar_id,
                    body=event_body,
                ).execute()

                mapping.google_event_id = response["id"]
                mapping.html_link = response.get("htmlLink")
                mapping.save()

                created += 1

        else:
            response = service.events().insert(
                calendarId=connection.calendar_id,
                body=event_body,
            ).execute()

            GoogleCalendarEvent.objects.create(
                connection=connection,
                schedule=schedule,
                scheduled_time=scheduled_time,
                google_event_id=response["id"],
                html_link=response.get("htmlLink"),
            )

            created += 1

    return {
        "created": created,
        "updated": updated,
        "deleted": deleted,
    }


# =====================================================
# 9. DELETE ALL EVENTS FOR A SCHEDULE
# =====================================================

def delete_schedule_calendar_events(schedule, connection):

    mappings = GoogleCalendarEvent.objects.filter(
        connection=connection,
        schedule=schedule,
    )

    deleted = 0

    for mapping in mappings:
        delete_google_calendar_event(connection, mapping)
        deleted += 1

    return deleted
