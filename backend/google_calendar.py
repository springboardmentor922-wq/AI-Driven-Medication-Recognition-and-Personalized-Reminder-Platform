"""
PillSync - Google Calendar Reminder Sync (For Local VS Code Setup)

Prerequisites (run once in your VS Code terminal):
    pip install google-api-python-client google-auth-httplib2 google-auth-oauthlib

Setup:
    1. Go to Google Cloud Console (https://console.cloud.google.com/).
    2. Create a project -> Enable "Google Calendar API".
    3. Configure OAuth Consent Screen (External -> add your Gmail under Test users).
    4. Go to Credentials -> Create Credentials -> OAuth Client ID -> Desktop app.
    5. Download the JSON file, rename it to `credentials.json`, and place it in `backend/`.
    6. Run:
           python backend/google_calendar.py
       A browser tab opens once to grant permission and saves `backend/token.json`.
"""

import os
from datetime import datetime, timedelta
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

SCOPES = ["https://www.googleapis.com/auth/calendar.events"]

BACKEND_DIR = Path(__file__).resolve().parent
CREDENTIALS_FILE = BACKEND_DIR / "credentials.json"
TOKEN_FILE = BACKEND_DIR / "token.json"
DEFAULT_TIMEZONE = os.environ.get("PILLSYNC_TIMEZONE", "Asia/Kolkata")

DAY_TO_RRULE = {
    "mon": "MO",
    "tue": "TU",
    "wed": "WE",
    "thu": "TH",
    "fri": "FR",
    "sat": "SA",
    "sun": "SU",
}


def has_saved_token():
    """Return True if Google Calendar OAuth token.json is already saved locally."""
    return TOKEN_FILE.exists()


def get_calendar_service(allow_interactive=True):
    """Authenticate with Google Calendar API using local credentials.json & token.json."""
    if not CREDENTIALS_FILE.exists():
        raise FileNotFoundError(
            f"Missing {CREDENTIALS_FILE}. Download your Desktop OAuth client JSON "
            "from Google Cloud Console and save it as backend/credentials.json."
        )

    creds = None
    if TOKEN_FILE.exists():
        creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)

    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        elif allow_interactive:
            flow = InstalledAppFlow.from_client_secrets_file(str(CREDENTIALS_FILE), SCOPES)
            creds = flow.run_local_server(port=0)
        else:
            raise FileNotFoundError(
                "Google Calendar is not linked yet. Run `python backend/google_calendar.py` "
                "once in your terminal to sign in and create backend/token.json."
            )
        TOKEN_FILE.write_text(creds.to_json(), encoding="utf-8")

    return build("calendar", "v3", credentials=creds)


def _build_rrule(repeat_days="Daily", end_date=None):
    """Build an RFC 5545 RRULE string matching the medication schedule."""
    raw = str(repeat_days or "Daily").strip()
    if raw.lower() == "alternate days":
        rule = "RRULE:FREQ=DAILY;INTERVAL=2"
    elif raw.lower() != "daily" and raw:
        codes = [DAY_TO_RRULE[p.strip().lower()[:3]] for p in raw.split(",") if p.strip().lower()[:3] in DAY_TO_RRULE]
        if codes:
            rule = f"RRULE:FREQ=WEEKLY;BYDAY={','.join(codes)}"
        else:
            rule = "RRULE:FREQ=DAILY"
    else:
        rule = "RRULE:FREQ=DAILY"

    if end_date:
        clean_end = str(end_date).strip()[:10].replace("-", "")
        if len(clean_end) == 8 and clean_end.isdigit():
            rule += f";UNTIL={clean_end}T235959Z"
    return rule


def _delete_existing_med_events(service, med_name):
    """Remove previously synced PillSync events for this medicine to prevent duplicates."""
    summary_prefix = f"PillSync: Take {med_name}"
    resp = (
        service.events()
        .list(calendarId="primary", q=summary_prefix, singleEvents=False, maxResults=50)
        .execute()
    )
    removed = 0
    for ev in resp.get("items", []):
        if str(ev.get("summary", "")).startswith(summary_prefix):
            service.events().delete(calendarId="primary", eventId=ev["id"]).execute()
            removed += 1
    return removed


def create_medication_event(
    service,
    med_name,
    dosage,
    hhmm,
    instructions="",
    timezone_str=DEFAULT_TIMEZONE,
    start_date=None,
    end_date=None,
    repeat_days="Daily",
):
    """Create a recurring Google Calendar reminder event for one medication slot."""
    if start_date:
        try:
            base_date = datetime.strptime(str(start_date).strip()[:10], "%Y-%m-%d").date()
        except ValueError:
            base_date = datetime.now().date()
    else:
        base_date = datetime.now().date()

    hour_str, min_str = (hhmm or "08:00").split(":")[:2]
    start_dt = datetime(base_date.year, base_date.month, base_date.day, int(hour_str), int(min_str), 0)
    end_dt = start_dt + timedelta(minutes=15)

    event_body = {
        "summary": f"PillSync: Take {med_name} ({dosage})",
        "description": instructions or "Scheduled medication reminder synced from PillSync.",
        "start": {"dateTime": start_dt.isoformat(), "timeZone": timezone_str},
        "end": {"dateTime": end_dt.isoformat(), "timeZone": timezone_str},
        "recurrence": [_build_rrule(repeat_days=repeat_days, end_date=end_date)],
        "reminders": {
            "useDefault": False,
            "overrides": [
                {"method": "popup", "minutes": 5},
                {"method": "email", "minutes": 15},
            ],
        },
    }

    created = service.events().insert(calendarId="primary", body=event_body).execute()
    return {"id": created.get("id"), "htmlLink": created.get("htmlLink")}


def sync_medication_reminders(medications, timezone_str=DEFAULT_TIMEZONE, allow_interactive=True):
    """Replace and sync all active medication slots to the user's primary Google Calendar."""
    service = get_calendar_service(allow_interactive=allow_interactive)
    created_events = []

    for med in medications:
        _delete_existing_med_events(service, med["name"])
        if med.get("is_active") is False:
            continue

        slots_raw = med.get("schedule_slots") or ["morning"]
        if isinstance(slots_raw, str):
            slots = [s.strip() for s in slots_raw.split(",") if s.strip()]
        else:
            slots = list(slots_raw)

        for slot in slots:
            hhmm = med.get(f"{slot}_time") or (
                "08:00" if slot == "morning" else "13:30" if slot == "afternoon" else "21:00"
            )
            ev = create_medication_event(
                service=service,
                med_name=med["name"],
                dosage=med.get("dosage", ""),
                hhmm=hhmm,
                instructions=med.get("instructions", ""),
                timezone_str=timezone_str,
                start_date=med.get("start_date"),
                end_date=med.get("end_date"),
                repeat_days=med.get("repeat_days", "Daily"),
            )
            created_events.append(
                {
                    "medication": med["name"],
                    "slot": slot,
                    "time": hhmm,
                    "event_id": ev["id"],
                    "link": ev["htmlLink"],
                }
            )

    return created_events


if __name__ == "__main__":
    sample = [
        {
            "name": "Lisinopril",
            "dosage": "10 mg",
            "schedule_slots": ["morning", "night"],
            "morning_time": "08:00",
            "night_time": "21:00",
            "repeat_days": "Daily",
            "instructions": "Take 1 tablet with water.",
        }
    ]
    print("Syncing sample PillSync reminders to Google Calendar...")
    results = sync_medication_reminders(sample, allow_interactive=True)
    for item in results:
        print(f"Created: {item['medication']} ({item['slot']} {item['time']}) -> {item['link']}")
