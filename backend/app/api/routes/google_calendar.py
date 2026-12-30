import base64
import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated, Any

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from google.auth.exceptions import OAuthError
from oauthlib.oauth2.rfc6749.errors import OAuth2Error
import requests
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.config import settings
from app.db.session import get_db
from app.models.google_calendar import GoogleCalendarConnection, GoogleCalendarEvent
from app.models.user import User, UserRole
from app.services import google_calendar

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/google-calendar", tags=["Google Calendar"])
OAUTH_STATE_COOKIE = "pillsync_google_oauth_state"
OAUTH_STATE_COOKIE_PATH = "/api/v1/google-calendar/oauth/"
OAUTH_VERIFIER_COOKIE = "pillsync_google_oauth_verifier"


def _create_oauth_state(patient_id: int) -> str:
    return jwt.encode(
        {
            "patient_id": patient_id,
            "nonce": secrets.token_urlsafe(24),
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        settings.jwt_secret_key,
        algorithm="HS256",
    )


def _create_pkce_pair() -> tuple[str, str]:
    """Return (code_verifier, code_challenge) using S256 method."""
    code_verifier = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode("ascii")
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    code_challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return code_verifier, code_challenge

def _frontend_redirect(result: str) -> RedirectResponse:
    redirect = RedirectResponse(
        f"{settings.google_calendar_frontend_url}?calendar_sync={result}",
        status_code=status.HTTP_303_SEE_OTHER,
    )
    redirect.delete_cookie(
        OAUTH_STATE_COOKIE,
        path=OAUTH_STATE_COOKIE_PATH,
        secure=settings.environment == "production",
        httponly=True,
        samesite="lax",
    )
    redirect.delete_cookie(
        OAUTH_VERIFIER_COOKIE,
        path=OAUTH_STATE_COOKIE_PATH,
        secure=settings.environment == "production",
        httponly=True,
        samesite="lax",
    )
    return redirect


@router.get("/status")
def calendar_sync_status(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    configuration_errors = google_calendar.configuration_errors()
    connection = google_calendar.get_connection(db, current_user.id)
    mappings = list(
        db.scalars(
            select(GoogleCalendarEvent).where(
                GoogleCalendarEvent.patient_id == current_user.id
            ).order_by(GoogleCalendarEvent.updated_at.desc())
        )
    )
    failures = [item for item in mappings if item.sync_status == "failed"]
    return {
        "configured": not configuration_errors,
        "configuration_errors": configuration_errors,
        "connected": connection is not None,
        "connected_at": connection.connected_at.isoformat()
        if connection
        else None,
        "synced_events": sum(item.sync_status == "synced" for item in mappings),
        "failed_events": len(failures),
        "last_error": failures[0].last_error if failures else None,
        "status": (
            "configuration_error"
            if configuration_errors
            else "connected_with_errors"
            if connection and failures
            else "connected"
            if connection
            else "not_connected"
        ),
    }


@router.post("/oauth/authorize")
def start_google_oauth(
    response: Response,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
) -> dict[str, str]:
    configuration_errors = google_calendar.configuration_errors()
    if configuration_errors:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Google Calendar configuration error: "
                + " ".join(configuration_errors)
            ),
        )
    state = _create_oauth_state(current_user.id)
    code_verifier, code_challenge = _create_pkce_pair()
    try:
        flow = google_calendar.create_oauth_flow(state)
        authorization_url, _ = flow.authorization_url(
            access_type="offline",
            include_granted_scopes="true",
            prompt="consent",
            code_challenge=code_challenge,
            code_challenge_method="S256",
        )
    except google_calendar.CalendarNotConfiguredError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error
    response.set_cookie(
        OAUTH_STATE_COOKIE,
        state,
        max_age=600,
        path=OAUTH_STATE_COOKIE_PATH,
        secure=settings.environment == "production",
        httponly=True,
        samesite="lax",
    )
    response.set_cookie(
        OAUTH_VERIFIER_COOKIE,
        code_verifier,
        max_age=600,
        path=OAUTH_STATE_COOKIE_PATH,
        secure=settings.environment == "production",
        httponly=True,
        samesite="lax",
    )
    return {"authorization_url": authorization_url}


@router.post("/sync")
def retry_calendar_sync(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    if not google_calendar.get_connection(db, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Connect a Google Calendar account before retrying synchronization.",
        )
    google_calendar.sync_all_active_schedules(db, current_user.id)
    return calendar_sync_status(current_user, db)


@router.get("/oauth/callback")
def google_oauth_callback(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
) -> RedirectResponse:
    if error:
        logger.info("Google OAuth consent was not completed.")
        return _frontend_redirect("denied")
    cookie_state = request.cookies.get(OAUTH_STATE_COOKIE)
    code_verifier = request.cookies.get(OAUTH_VERIFIER_COOKIE)
    if not state:
        logger.warning("Google OAuth callback rejected: state parameter is missing.")
        return _frontend_redirect("failed")
    if not cookie_state:
        logger.warning("Google OAuth callback rejected: state cookie is missing.")
        return _frontend_redirect("failed")
    if not secrets.compare_digest(state, cookie_state):
        logger.warning("Google OAuth callback rejected: state values do not match.")
        return _frontend_redirect("failed")
    if not code:
        logger.warning("Google OAuth callback rejected: authorization code is missing.")
        return _frontend_redirect("failed")
    if not code_verifier:
        logger.warning("Google OAuth callback rejected: PKCE verifier cookie is missing.")
        return _frontend_redirect("failed")

    try:
        state_data = jwt.decode(
            state,
            settings.jwt_secret_key,
            algorithms=["HS256"],
        )
        patient_id = int(state_data["patient_id"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        logger.warning("Google OAuth callback rejected: state token is invalid or expired.")
        return _frontend_redirect("failed")

    try:
        flow = google_calendar.create_oauth_flow(state)
        flow.fetch_token(code=code, code_verifier=code_verifier)
        credentials_json = flow.credentials.to_json()
        encrypted_credentials = google_calendar.encrypt_credentials(credentials_json)
    except (
        OAuthError,
        OAuth2Error,
        TypeError,
        ValueError,
        requests.RequestException,
        google_calendar.CalendarNotConfiguredError,
    ) as error:
        logger.warning(
            "Google OAuth token exchange failed (%s).",
            type(error).__name__,
        )
        return _frontend_redirect("failed")

    connection = db.get(GoogleCalendarConnection, patient_id)
    if connection is None:
        connection = GoogleCalendarConnection(
            patient_id=patient_id,
            encrypted_credentials=encrypted_credentials,
        )
        db.add(connection)
    else:
        connection.encrypted_credentials = encrypted_credentials
        connection.updated_at = datetime.now(timezone.utc)
    db.commit()

    google_calendar.sync_all_active_schedules(db, patient_id)
    return _frontend_redirect("connected")


@router.delete("/connection", status_code=status.HTTP_204_NO_CONTENT)
def disconnect_google_calendar(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    google_calendar.disconnect_calendar(db, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
