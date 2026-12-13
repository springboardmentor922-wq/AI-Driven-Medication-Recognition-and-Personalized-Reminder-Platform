import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password, verify_password, create_access_token
from app.models import User, PatientProfile, CaregiverProfile
from app.schemas import UserRegister, UserLogin, Token, UserResponse
from app.schemas.auth import GoogleLoginRequest
from app.api.deps import get_current_user


router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register(data: UserRegister, db: Session = Depends(get_db)):
    existing_user = db.query(User).filter(
        User.email == data.email.lower()
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    user = User(
        email=data.email.lower(),
        hashed_password=hash_password(data.password),
        role=data.role,
    )

    db.add(user)
    db.flush()

    if data.role == "patient":
        db.add(PatientProfile(user_id=user.id, full_name=data.full_name))
    elif data.role == "caregiver":
        db.add(CaregiverProfile(user_id=user.id, full_name=data.full_name))

    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id), user.role)

    return Token(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.post("/login", response_model=Token)
def login(data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(
        User.email == data.email.lower()
    ).first()

    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is inactive",
        )

    token = create_access_token(str(user.id), user.role)

    return Token(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.post("/google", response_model=Token)
def login_with_google(data: GoogleLoginRequest, db: Session = Depends(get_db)):
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google sign-in is not configured on this server.",
        )

    try:
        claims = google_id_token.verify_oauth2_token(
            data.credential,
            google_requests.Request(),
            settings.GOOGLE_CLIENT_ID,
        )
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google credential is invalid or expired. Please try again.",
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to verify your Google account. Please try again.",
        )

    email = claims.get("email")
    if not email or claims.get("email_verified") is not True:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A Google account with a verified email address is required.",
        )

    email = email.strip().lower()
    full_name = (claims.get("name") or "").strip()
    if not full_name:
        full_name = email.split("@")[0].replace(".", " ").title()

    user = db.query(User).filter(User.email == email).first()

    if user:
        # Existing account role is authoritative; never overwrite it
        # with the role selected on the login screen.
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account is inactive.",
            )
    else:
        user = User(
            email=email,
            hashed_password=hash_password(secrets.token_urlsafe(48)),
            role=data.role,
        )
        db.add(user)

        try:
            db.flush()

            if data.role == "patient":
                db.add(PatientProfile(user_id=user.id, full_name=full_name))
            else:
                db.add(CaregiverProfile(user_id=user.id, full_name=full_name))

            db.commit()
            db.refresh(user)
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email was created concurrently. Please try signing in again.",
            )
        except Exception:
            db.rollback()
            raise

    token = create_access_token(str(user.id), user.role)

    return Token(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.get("/me", response_model=UserResponse)
def get_my_account(current_user: User = Depends(get_current_user)):
    return current_user
