from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models import NotificationPreference, PatientProfile, User, UserSession
from app.schemas import (
    ChangePasswordRequest,
    GoogleCallbackRequest,
    OAuthLoginRequest,
    RefreshTokenRequest,
    SessionResponse,
    TokenResponse,
    UserLogin,
    UserRegister,
    UserResponse,
)
from app.services.access_service import record_audit_log
from app.services.google_auth_service import (
    build_google_authorize_url,
    exchange_google_code_and_verify,
    get_google_oauth_missing_config,
    verify_google_state,
)

router = APIRouter(prefix="/auth", tags=["Authentication & Sessions"])
settings = get_settings()


def _issue_session_tokens(db: Session, user: User, request: Request) -> TokenResponse:
    refresh_token, jti, expires_at = create_refresh_token(user.id, user.role)
    access_token = create_access_token(user.id, user.email, user.role, session_jti=jti)

    session = UserSession(
        user_id=user.id,
        refresh_token_jti=jti,
        user_agent=request.headers.get("user-agent", "PillSync Client")[:255],
        ip_address=request.client.host if request.client else "127.0.0.1",
        expires_at=expires_at,
    )
    db.add(session)
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserResponse.model_validate(user),
    )


def _create_default_user_resources(db: Session, user: User) -> None:
    pref = NotificationPreference(user_id=user.id)
    db.add(pref)
    if user.role == "patient":
        profile = PatientProfile(
            owner_user_id=user.id,
            full_name=user.full_name,
            relationship_label="Self",
            emergency_contact=user.emergency_contact_phone,
        )
        db.add(profile)
    db.flush()


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, request: Request, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    existing = db.query(User).filter(func.lower(User.email) == email).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")

    user = User(
        email=email,
        full_name=payload.full_name,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role=payload.role,
        emergency_contact_name=payload.emergency_contact_name,
        emergency_contact_phone=payload.emergency_contact_phone,
    )
    db.add(user)
    db.flush()
    _create_default_user_resources(db, user)
    record_audit_log(db, user.id, "USER_REGISTER", "user", user.id, {"role": user.role})
    db.commit()
    db.refresh(user)
    return _issue_session_tokens(db, user, request)


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, request: Request, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    record_audit_log(db, user.id, "USER_LOGIN", "user", user.id)
    return _issue_session_tokens(db, user, request)


@router.post("/token", response_model=TokenResponse)
def oauth2_password_token(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """Standard OAuth2 Password Flow endpoint for OpenAPI / Swagger / OAuth2 clients."""
    email = form_data.username.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _issue_session_tokens(db, user, request)


@router.post("/oauth", response_model=TokenResponse)
def oauth_social_login(payload: OAuthLoginRequest, request: Request, db: Session = Depends(get_db)):
    """OAuth2 social login (Google / GitHub) with auto-provisioning on first sign-in."""
    email = payload.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user:
        user = User(
            email=email,
            full_name=payload.full_name,
            password_hash=hash_password(f"oauth-{payload.oauth_sub}-{email}"),
            role=payload.role,
            oauth_provider=payload.provider,
            oauth_sub=payload.oauth_sub,
        )
        db.add(user)
        db.flush()
        _create_default_user_resources(db, user)
        record_audit_log(
            db, user.id, "OAUTH_REGISTER", "user", user.id, {"provider": payload.provider}
        )
        db.commit()
        db.refresh(user)
    else:
        user.oauth_provider = user.oauth_provider or payload.provider
        user.oauth_sub = user.oauth_sub or payload.oauth_sub
        record_audit_log(db, user.id, "OAUTH_LOGIN", "user", user.id, {"provider": payload.provider})

    return _issue_session_tokens(db, user, request)


@router.get("/google/status")
def google_oauth_status():
    missing = get_google_oauth_missing_config()
    return {
        "configured": len(missing) == 0,
        "missing": missing,
    }


@router.get("/google/login")
def google_oauth_login(
    portal_role: str = Query(default="patient"),
    redirect_uri: str | None = Query(default=None),
):
    return build_google_authorize_url(portal_role=portal_role, requested_redirect_uri=redirect_uri)


@router.post("/google/callback", response_model=TokenResponse)
def google_oauth_callback(
    payload: GoogleCallbackRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    state_payload = verify_google_state(payload.state)
    portal_role = state_payload["portal_role"]
    google_user = exchange_google_code_and_verify(payload.code, state_payload)

    user = db.query(User).filter(User.oauth_sub == google_user["sub"]).first()
    if not user:
        g_email = google_user["email"].strip().lower()
        user = db.query(User).filter(func.lower(User.email) == g_email).first()

    if not user:
        record_audit_log(
            db,
            None,
            "GOOGLE_OAUTH_UNREGISTERED",
            "user",
            google_user["email"],
            {"portal_role": portal_role},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"No registered PillSync account found for {google_user['email']}. "
                "Please register first or contact an Administrator."
            ),
        )

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    if user.oauth_sub and user.oauth_sub != google_user["sub"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google identity mismatch for this account.",
        )

    if user.role != portal_role:
        record_audit_log(
            db,
            user.id,
            "GOOGLE_OAUTH_ROLE_DENIED",
            "user",
            user.id,
            {"assigned_role": user.role, "attempted_portal": portal_role},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Access denied: your account has the '{user.role}' role in PillSync and "
                f"cannot sign in via the {portal_role} portal."
            ),
        )

    if not user.oauth_sub:
        user.oauth_sub = google_user["sub"]
    if not user.oauth_provider:
        user.oauth_provider = "google"

    record_audit_log(
        db,
        user.id,
        "GOOGLE_OAUTH_LOGIN",
        "user",
        user.id,
        {"role": user.role},
    )
    return _issue_session_tokens(db, user, request)


@router.post("/refresh", response_model=TokenResponse)
def refresh_access_token(
    payload: RefreshTokenRequest, request: Request, db: Session = Depends(get_db)
):
    decoded = decode_token(payload.refresh_token)
    if decoded.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    jti = decoded.get("jti")
    session = db.query(UserSession).filter(UserSession.refresh_token_jti == jti).first()
    if not session or session.revoked:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or revoked")

    user = db.query(User).filter(User.id == int(decoded["sub"]), User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    session.last_active_at = datetime.now(timezone.utc)
    access_token = create_access_token(user.id, user.email, user.role, session_jti=jti)
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=payload.refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserResponse.model_validate(user),
    )


@router.post("/logout")
def logout(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    auth_header = request.headers.get("authorization", "")
    token = auth_header.replace("Bearer ", "").strip()
    if token:
        decoded = decode_token(token)
        jti = decoded.get("jti")
        session = (
            db.query(UserSession)
            .filter(UserSession.refresh_token_jti == jti, UserSession.user_id == current_user.id)
            .first()
        )
        if session:
            session.revoked = True
    record_audit_log(db, current_user.id, "USER_LOGOUT", "user", current_user.id)
    db.commit()
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    current_user.password_hash = hash_password(payload.new_password)
    record_audit_log(db, current_user.id, "PASSWORD_CHANGED", "user", current_user.id)
    db.commit()
    return {"message": "Password updated successfully"}


@router.get("/sessions", response_model=list[SessionResponse])
def list_sessions(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return (
        db.query(UserSession)
        .filter(UserSession.user_id == current_user.id)
        .order_by(UserSession.created_at.desc())
        .all()
    )


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = (
        db.query(UserSession)
        .filter(UserSession.id == session_id, UserSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    session.revoked = True
    record_audit_log(db, current_user.id, "SESSION_REVOKED", "session", session_id)
    db.commit()
    return {"message": "Session revoked"}
