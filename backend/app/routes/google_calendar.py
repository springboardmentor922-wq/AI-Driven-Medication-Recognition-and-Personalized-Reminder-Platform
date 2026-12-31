
import json
import os
import logging
import secrets
from itsdangerous import URLSafeTimedSerializer
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse

from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.google_calendar import create_google_oauth_flow
from fastapi import Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.google_calendar_token import GoogleCalendarToken
from app.google_calendar import encrypt_token, decrypt_token

router = APIRouter(
    prefix="/auth/google",
    tags=["Google Calendar Integration"]
)
state_serializer = URLSafeTimedSerializer(
    os.getenv("JWT_SECRET_KEY"),
    salt="google-calendar-oauth"
)


@router.get("/connect")
def connect_google_calendar(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient"))
):
    try:
        code_verifier = secrets.token_urlsafe(64)

        signed_state = state_serializer.dumps({
            "user_id": current_user.user_id,
            "code_verifier": encrypt_token(code_verifier)
        })

        flow = create_google_oauth_flow(
            state=signed_state,
            code_verifier=code_verifier
        )

        authorization_url, _ = flow.authorization_url(
            access_type="offline",
            include_granted_scopes="true",
            prompt="consent"
        )

        return {
            "authorization_url": authorization_url,
            "message": "Open the authorization URL to connect Google Calendar."
        }

    except Exception as error:
        logging.exception("Google Calendar OAuth connection failed")
        raise HTTPException(
            status_code=500,
            detail="Unable to start Google Calendar authorization. Check OAuth configuration."
        ) from error

@router.get("/callback")
def google_calendar_callback(
    request: Request,
    db: Session = Depends(get_db)
):
    state = request.query_params.get("state")

    if not state:
        raise HTTPException(status_code=400, detail="Missing OAuth state.")

    try:
        state_data = state_serializer.loads(state, max_age=600)
        user_id = state_data["user_id"]
        code_verifier = decrypt_token(state_data["code_verifier"])
        user = db.query(User).filter(
            User.user_id == user_id,
            User.is_active == True
        ).first()

        if not user:
            raise HTTPException(
                status_code=404,
                detail="Patient account not found or inactive."
            )

        flow = create_google_oauth_flow(
            state=state,
            code_verifier=code_verifier
            )
        flow.fetch_token(authorization_response=str(request.url))

        credentials = flow.credentials

        token_record = db.query(GoogleCalendarToken).filter(
            GoogleCalendarToken.user_id == user_id
        ).first()

        token_values = {
            "access_token": encrypt_token(credentials.token),
            "refresh_token": (
                encrypt_token(credentials.refresh_token)
                if credentials.refresh_token else None
            ),
            "token_uri": encrypt_token(credentials.token_uri),
            "client_id": encrypt_token(credentials.client_id),
            "client_secret": encrypt_token(credentials.client_secret),
            "scopes": json.dumps(credentials.scopes or [])
        }

        if token_record:
            for key, value in token_values.items():
                setattr(token_record, key, value)
        else:
            token_record = GoogleCalendarToken(
                user_id=user_id,
                **token_values
            )
            db.add(token_record)

        db.commit()

        return {
            "message": "Google Calendar connected successfully."
        }

    except Exception as error:
        db.rollback()
        logging.exception("Google Calendar callback failed")
        raise HTTPException(
            status_code=400,
            detail="Google Calendar authorization failed. Please try connecting again."
            ) from error