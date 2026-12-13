import logging
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from google_auth_oauthlib.flow import Flow
from jose import JWTError, jwt
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.models import (
    GoogleCalendarConnection,
    NotificationPreference,
    User,
)
from app.services.google_calendar_service import (
    remove_all_events,
    save_connection,
    sync_all_schedules,
)

router = APIRouter(prefix="/api/notification-settings", tags=["Notification Settings"])
logger = logging.getLogger("pillsync.notification_settings")
FRONTEND_URL = settings.FRONTEND_URL.rstrip("/") + "/patient"


class PreferenceUpdate(BaseModel):
    firebase_enabled: bool | None = None
    google_calendar_enabled: bool | None = None


def _patient(user: User):
    if user.role != "patient":
        raise HTTPException(status_code=403, detail="Patient account required.")


def _preference(db: Session, user_id: int):
    preference = db.query(NotificationPreference).filter(
        NotificationPreference.user_id == user_id
    ).first()

    if preference is None:
        preference = NotificationPreference(
            user_id=user_id,
            firebase_enabled=settings.FIREBASE_ENABLED,
            google_calendar_enabled=False,
        )
        db.add(preference)
        db.commit()
        db.refresh(preference)

    return preference


def _flow():
    if not all([
        settings.GOOGLE_CLIENT_ID,
        settings.GOOGLE_CLIENT_SECRET,
        settings.GOOGLE_REDIRECT_URI,
    ]):
        raise HTTPException(status_code=503, detail="Google Calendar OAuth is not configured.")

    return Flow.from_client_config(
        {
            "web": {
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token",
                "redirect_uris": [settings.GOOGLE_REDIRECT_URI],
            }
        },
        scopes=["https://www.googleapis.com/auth/calendar.events"],
        redirect_uri=settings.GOOGLE_REDIRECT_URI,
    )


@router.get("/")
def get_notification_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _patient(current_user)
    preference = _preference(db, current_user.id)
    connected = db.query(GoogleCalendarConnection).filter(
        GoogleCalendarConnection.user_id == current_user.id
    ).first() is not None

    return {
        "firebase_enabled": preference.firebase_enabled,
        "google_calendar_enabled": preference.google_calendar_enabled,
        "calendar_connected": connected,
    }


@router.put("/")
def update_notification_settings(
    data: PreferenceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _patient(current_user)
    preference = _preference(db, current_user.id)

    if data.firebase_enabled is not None:
        preference.firebase_enabled = data.firebase_enabled

    if data.google_calendar_enabled is not None:
        connected = db.query(GoogleCalendarConnection).filter(
            GoogleCalendarConnection.user_id == current_user.id
        ).first() is not None

        if data.google_calendar_enabled and not connected:
            raise HTTPException(
                status_code=409,
                detail="Connect your Google Calendar account before enabling Calendar sync.",
            )

        preference.google_calendar_enabled = data.google_calendar_enabled
        db.commit()

        if data.google_calendar_enabled:
            try:
                sync_all_schedules(db, current_user.id)
            except Exception:
                logger.exception("Calendar sync failed while enabling Calendar notifications.")
        else:
            try:
                remove_all_events(db, current_user.id)
            except Exception:
                logger.exception("Calendar event cleanup failed while disabling Calendar notifications.")

    db.commit()
    db.refresh(preference)

    return {
        "firebase_enabled": preference.firebase_enabled,
        "google_calendar_enabled": preference.google_calendar_enabled,
        "calendar_connected": db.query(GoogleCalendarConnection).filter(
            GoogleCalendarConnection.user_id == current_user.id
        ).first() is not None,
    }


@router.post("/google-calendar/connect")
def connect_google_calendar(
    current_user: User = Depends(get_current_user),
):
    _patient(current_user)
    flow = _flow()

    # Preserve the PKCE verifier across the Google OAuth redirect.
    code_verifier = secrets.token_urlsafe(64)
    flow.code_verifier = code_verifier

    state = jwt.encode(
        {
            "sub": str(current_user.id),
            "purpose": "google_calendar_oauth",
            "code_verifier": code_verifier,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )

    authorization_url, _ = flow.authorization_url(
        state=state,
        access_type="offline",
        prompt="consent",
        include_granted_scopes="true",
    )

    return {"authorization_url": authorization_url}


@router.get("/google-calendar/callback")
def google_calendar_callback(
    request: Request,
    state: str,
    db: Session = Depends(get_db),
):
    try:
        payload = jwt.decode(
            state,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        if payload.get("purpose") != "google_calendar_oauth":
            raise ValueError("Invalid OAuth state.")

        user_id = int(payload["sub"])
        user = db.query(User).filter(
            User.id == user_id,
            User.is_active.is_(True),
            User.role == "patient",
        ).first()

        if user is None:
            raise ValueError("Patient account is unavailable.")

        flow = _flow()

        # Restore the verifier generated before the authorization redirect.
        code_verifier = payload.get("code_verifier")
        if not code_verifier:
            raise ValueError("OAuth PKCE verifier is missing or expired.")

        flow.code_verifier = code_verifier
        flow.fetch_token(authorization_response=str(request.url))
        save_connection(db, user_id, flow.credentials)

        preference = _preference(db, user_id)
        preference.google_calendar_enabled = True
        db.commit()

        try:
            sync_all_schedules(db, user_id)
        except Exception:
            logger.exception("Initial Google Calendar synchronization failed.")

        return RedirectResponse(FRONTEND_URL + "?calendar=connected", status_code=303)

    except Exception:
        logger.exception("Google Calendar OAuth callback failed.")
        return RedirectResponse(FRONTEND_URL + "?calendar=error", status_code=303)


@router.delete("/google-calendar/disconnect")
def disconnect_google_calendar(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _patient(current_user)

    try:
        remove_all_events(db, current_user.id)
    except Exception:
        logger.exception("Calendar event cleanup failed during disconnect.")

    connection = db.query(GoogleCalendarConnection).filter(
        GoogleCalendarConnection.user_id == current_user.id
    ).first()

    if connection:
        db.delete(connection)

    preference = _preference(db, current_user.id)
    preference.google_calendar_enabled = False
    db.commit()

    return {"calendar_connected": False, "google_calendar_enabled": False}
