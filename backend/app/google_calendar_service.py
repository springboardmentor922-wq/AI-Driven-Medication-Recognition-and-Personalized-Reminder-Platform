import base64
import json
import hashlib
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from google.auth.transport.requests import Request

from app.models.google_calendar_token import GoogleCalendarToken
from app.google_calendar import decrypt_token, encrypt_token

def create_medication_calendar_event(
    db,
    user_id,
    reminder_id,
    medication_name,
    dosage,
    reminder_date,
    reminder_time
):
    token_record = db.query(GoogleCalendarToken).filter(
        GoogleCalendarToken.user_id == user_id
    ).first()

    if not token_record or not token_record.refresh_token:
        raise ValueError("Google Calendar is not connected.")

    credentials = Credentials(
        token=None,
        refresh_token=decrypt_token(token_record.refresh_token),
        token_uri=decrypt_token(token_record.token_uri),
        client_id=decrypt_token(token_record.client_id),
        client_secret=decrypt_token(token_record.client_secret),
        scopes=json.loads(token_record.scopes)
    )

    credentials.refresh(Request())

    token_record.access_token = encrypt_token(credentials.token)
    db.commit()

    service = build(
        "calendar",
        "v3",
        credentials=credentials
    )

    timezone_name = "Asia/Kolkata"
    start_time = datetime.combine(
        reminder_date,
        reminder_time,
        tzinfo=ZoneInfo(timezone_name)
    )
    end_time = start_time + timedelta(minutes=15)

    event_id = base64.b32hexencode(
        hashlib.sha256(
            f"{user_id}-{reminder_id}".encode()
            ).digest()
        ).decode("ascii").lower().rstrip("=")
    event = {
        "id": event_id,
        "summary": f"Medication Reminder: {medication_name}",
        "description": (
            f"Medication: {medication_name}\n"
            f"Dosage: {dosage}\n"
            "Please follow your prescribed medication instructions."
        ),
        "start": {
            "dateTime": start_time.isoformat(),
            "timeZone": timezone_name
        },
        "end": {
            "dateTime": end_time.isoformat(),
            "timeZone": timezone_name
        },
        "reminders": {
            "useDefault": False,
            "overrides": [
                {"method": "popup", "minutes": 10}
            ]
        }
    }

    return service.events().insert(
        calendarId="primary",
        body=event
    ).execute()
