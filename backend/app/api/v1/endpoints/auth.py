import secrets
import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.core.security import hash_password, verify_password, create_access_token
from backend.app.api.deps import get_current_user
from backend.app.models.user import User
from backend.app.models.role import Role
from backend.app.models.patient import PatientProfile, HealthCondition
from backend.app.models.caregiver import CaregiverProfile
from backend.app.models.admin_ops import add_audit_log
from backend.app.schemas.auth import (
    UserRegister,
    UserLogin,
    Token,
    UserSummary,
    GoogleOAuthRequest,
    OAuthConfigResponse,
)

router = APIRouter()


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED, summary="Register a new user")
def register(user_in: UserRegister, db: Session = Depends(get_db)):
    """
    Register a new user (Patient, Caregiver, or Admin), initialize their profile, and issue a JWT token.
    """
    # 1. Check if email already registered
    existing_user = db.query(User).filter(User.email == user_in.email.lower()).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists.",
        )

    # 2. Resolve Role
    role_name = user_in.role.upper()
    role = db.query(Role).filter(Role.name == role_name).first()
    if not role:
        # Default to PATIENT if not recognized
        role = db.query(Role).filter(Role.name == "PATIENT").first()

    # 3. Create User
    hashed_pwd = hash_password(user_in.password)
    new_user = User(
        email=user_in.email.lower(),
        hashed_password=hashed_pwd,
        role_id=role.id,
        is_active=True,
    )
    db.add(new_user)
    db.flush()  # Populates new_user.id

    # 4. Create Role-Specific Profile
    if role.name == "PATIENT":
        patient_profile = PatientProfile(
            user_id=new_user.id,
            full_name=user_in.full_name,
            contact_number=user_in.contact_number,
            emergency_contact=user_in.emergency_contact,
        )
        db.add(patient_profile)
        db.flush()

        # Add optional initial health condition
        if user_in.initial_condition and user_in.initial_condition.strip():
            condition = HealthCondition(
                patient_id=patient_profile.id,
                condition_name=user_in.initial_condition.strip(),
                severity="Moderate",
                notes="Registered during account creation",
            )
            db.add(condition)

    elif role.name == "CAREGIVER":
        caregiver_profile = CaregiverProfile(
            user_id=new_user.id,
            full_name=user_in.full_name,
            contact_number=user_in.contact_number,
            qualification="Registered Caregiver",
        )
        db.add(caregiver_profile)

    add_audit_log(
        db,
        action="USER_REGISTER",
        target_type="USER",
        target_id=new_user.id,
        details=f"Registered {role.name} account ({new_user.email})",
        actor=new_user,
        actor_email=new_user.email,
        actor_role=role.name,
    )
    db.commit()
    db.refresh(new_user)

    # 5. Issue JWT Token
    access_token = create_access_token(subject=new_user.email, role=role.name)

    return Token(
        access_token=access_token,
        token_type="bearer",
        role=role.name,
        user_id=new_user.id,
        email=new_user.email,
        full_name=user_in.full_name,
    )


@router.post("/login", response_model=Token, summary="User Login & Token Generation")
def login(login_data: UserLogin, db: Session = Depends(get_db)):
    """
    Authenticate user credentials and return a signed JWT token.
    """
    user = db.query(User).filter(User.email == login_data.email.lower()).first()
    if not user or not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is currently inactive. Contact your administrator.",
        )

    # Determine full name
    full_name = user.email.split("@")[0].title()
    if user.patient_profile and user.patient_profile.full_name:
        full_name = user.patient_profile.full_name
    elif user.caregiver_profile and user.caregiver_profile.full_name:
        full_name = user.caregiver_profile.full_name

    role_name = user.role.name if user.role else "PATIENT"
    add_audit_log(
        db,
        action="USER_LOGIN",
        target_type="USER",
        target_id=user.id,
        details=f"Authenticated {role_name} session",
        actor=user,
        actor_email=user.email,
        actor_role=role_name,
    )
    db.commit()
    access_token = create_access_token(subject=user.email, role=role_name)

    return Token(
        access_token=access_token,
        token_type="bearer",
        role=role_name,
        user_id=user.id,
        email=user.email,
        full_name=full_name,
    )


@router.get("/me", response_model=UserSummary, summary="Get current logged-in user details")
def get_me(current_user: User = Depends(get_current_user)):
    """Return basic information about the authenticated user."""
    full_name = current_user.email.split("@")[0].title()
    if current_user.patient_profile and current_user.patient_profile.full_name:
        full_name = current_user.patient_profile.full_name
    elif current_user.caregiver_profile and current_user.caregiver_profile.full_name:
        full_name = current_user.caregiver_profile.full_name

    return UserSummary(
        id=current_user.id,
        email=current_user.email,
        role=current_user.role.name if current_user.role else "UNKNOWN",
        is_active=current_user.is_active,
        full_name=full_name,
    )


def verify_google_id_token(id_token: str) -> dict:
    """Validate a Google OAuth2 ID token against Google's tokeninfo endpoint."""
    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": id_token})
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Unable to reach Google OAuth2 verification service: {exc}",
        )

    if resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google OAuth2 ID token.",
        )

    claims = resp.json()
    verified_flag = str(claims.get("email_verified", "")).lower() == "true"
    if not verified_flag or not claims.get("email"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account email is not verified.",
        )

    if settings.GOOGLE_CLIENT_ID and claims.get("aud") != settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token audience does not match configured GOOGLE_CLIENT_ID.",
        )
    return claims


@router.get("/oauth/config", response_model=OAuthConfigResponse, summary="Get public OAuth2 client configuration")
def get_oauth_config():
    """Return whether Google OAuth2 Sign-In is configured on this deployment."""
    cid = settings.GOOGLE_CLIENT_ID.strip()
    return OAuthConfigResponse(google_enabled=bool(cid), google_client_id=cid)


@router.post("/google", response_model=Token, summary="Sign in or auto-provision account with Google OAuth2 ID token")
def google_oauth_login(payload: GoogleOAuthRequest, db: Session = Depends(get_db)):
    """Verify Google OAuth2 ID token, provision Patient/Caregiver profile if new, and issue JWT."""
    claims = verify_google_id_token(payload.id_token)
    email = claims["email"].lower().strip()
    google_name = (claims.get("name") or email.split("@")[0]).strip()

    user = db.query(User).filter(User.email == email).first()
    if user:
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is currently inactive. Contact your administrator.",
            )
    else:
        # Restrict self-provisioned OAuth accounts to PATIENT or CAREGIVER
        requested_role = (payload.role or "PATIENT").upper().strip()
        if requested_role not in {"PATIENT", "CAREGIVER"}:
            requested_role = "PATIENT"
        role = db.query(Role).filter(Role.name == requested_role).first()
        if not role:
            role = db.query(Role).filter(Role.name == "PATIENT").first()

        user = User(
            email=email,
            hashed_password=hash_password(secrets.token_urlsafe(32)),
            role_id=role.id,
            is_active=True,
        )
        db.add(user)
        db.flush()

        if role.name == "CAREGIVER":
            db.add(
                CaregiverProfile(
                    user_id=user.id,
                    full_name=google_name,
                    qualification="Registered Caregiver (OAuth2)",
                )
            )
        else:
            db.add(PatientProfile(user_id=user.id, full_name=google_name))
        db.flush()

    full_name = google_name
    if user.patient_profile and user.patient_profile.full_name:
        full_name = user.patient_profile.full_name
    elif user.caregiver_profile and user.caregiver_profile.full_name:
        full_name = user.caregiver_profile.full_name

    role_name = user.role.name if user.role else "PATIENT"
    add_audit_log(
        db,
        action="USER_OAUTH2_LOGIN",
        target_type="USER",
        target_id=user.id,
        details=f"Google OAuth2 Sign-In ({role_name})",
        actor=user,
        actor_email=user.email,
        actor_role=role_name,
    )
    db.commit()

    access_token = create_access_token(subject=user.email, role=role_name)
    return Token(
        access_token=access_token,
        token_type="bearer",
        role=role_name,
        user_id=user.id,
        email=user.email,
        full_name=full_name,
    )

