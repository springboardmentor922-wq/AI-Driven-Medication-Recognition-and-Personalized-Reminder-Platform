import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from backend.config import settings
from backend.database import get_db
from backend.models import (
    CaregiverAssignment,
    CaregiverProfile,
    Medicine,
    PatientProfile,
    RevokedToken,
    Role,
    User,
)
from backend.schemas.api import LoginRequest, RegisterRequest
from backend.utils.dependencies import bearer_scheme, get_current_user
from backend.utils.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["authentication"])

SHOWCASE_ACCOUNTS = {
    "patient": ("showcase.patient@pillsync.example", "Taylor Morgan"),
    "caregiver": ("showcase.caregiver@pillsync.example", "Jordan Lee"),
    "admin": ("showcase.admin@pillsync.example", "Morgan Admin"),
}


def user_payload(user: User) -> dict:
    return {"user_id": str(user.user_id), "full_name": user.full_name, "email": user.email, "role": user.role.role_name}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, database: Session = Depends(get_db)) -> dict:
    email = str(payload.email).strip().lower()
    role = database.query(Role).filter(Role.role_name == payload.role).first()
    if role is None:
        raise HTTPException(status_code=500, detail="Account role configuration is unavailable")
    user = User(full_name=payload.full_name, email=email, password_hash=hash_password(payload.password), role=role)
    if payload.role == "patient":
        user.patient_profile = PatientProfile()
    else:
        user.caregiver_profile = CaregiverProfile()
    database.add(user)
    try:
        database.commit()
    except IntegrityError:
        database.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists") from None
    database.refresh(user)
    return user_payload(user)


@router.post("/login")
def login(payload: LoginRequest, database: Session = Depends(get_db)) -> dict:
    email = str(payload.email).strip().lower()
    user = database.query(User).options(joinedload(User.role)).filter(User.email == email).first()
    invalid_credentials = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Email or password is incorrect.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if user is None or not user.is_active:
        raise invalid_credentials
    if not verify_password(payload.password, user.password_hash):
        raise invalid_credentials
    token, _, _ = create_access_token(user.user_id, user.role.role_name)
    return {"access_token": token, "token_type": "bearer", "user": user_payload(user)}


def get_or_create_showcase_account(database: Session, role_name: str) -> User:
    email, expected_name = SHOWCASE_ACCOUNTS[role_name]
    user = database.query(User).options(
        joinedload(User.role),
        joinedload(User.patient_profile),
        joinedload(User.caregiver_profile),
    ).filter(User.email == email).first()
    if user is not None:
        has_expected_profile = (
            role_name == "admin"
            or role_name == "patient" and user.patient_profile is not None
            or role_name == "caregiver" and user.caregiver_profile is not None
        )
        if (
            user.full_name != expected_name
            or user.role.role_name != role_name
            or not user.is_active
            or not has_expected_profile
        ):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Showcase account is unavailable")
        return user

    role = database.query(Role).filter(Role.role_name == role_name).first()
    if role is None:
        raise HTTPException(status_code=500, detail="Account role configuration is unavailable")
    profile = PatientProfile() if role_name == "patient" else CaregiverProfile() if role_name == "caregiver" else None
    user = User(
        full_name=expected_name,
        email=email,
        password_hash=hash_password(secrets.token_urlsafe(32)),
        role=role,
        patient_profile=profile if role_name == "patient" else None,
        caregiver_profile=profile if role_name == "caregiver" else None,
    )
    database.add(user)
    database.flush()
    return user


def ensure_showcase_medicines(database: Session, patient: PatientProfile) -> None:
    if patient.medicines:
        return
    start_date = date.today()
    end_date = start_date + timedelta(days=89)
    shared_details = {
        "patient_id": patient.patient_id,
        "strength": "As prescribed",
        "category": "Prescription",
        "units_per_dose": 1,
        "duration_days": 90,
        "start_date": start_date,
        "end_date": end_date,
        "food_instruction": "none",
        "notes": "Illustrative schedule for exploring the app; follow your own prescription.",
        "initial_quantity": 30,
        "current_stock": 22,
        "quantity_unit": "tablets",
        "low_stock_threshold": 5,
        "reminders_enabled": True,
        "notification_preference": "in_app",
        "snooze_minutes": 10,
        "status": "active",
    }
    database.add_all([
        Medicine(
            **shared_details,
            name="Morning medicine",
            medicine_type="Tablet",
            dosage_amount="1 tablet",
            frequency="once_daily",
            timing_slots=[{"period": "morning", "time": "08:00"}],
        ),
        Medicine(
            **shared_details,
            name="Evening medicine",
            medicine_type="Tablet",
            dosage_amount="1 tablet",
            frequency="once_daily",
            timing_slots=[{"period": "evening", "time": "20:00"}],
        ),
    ])


@router.post("/showcase-login")
def showcase_login(
    role: Literal["patient", "caregiver", "admin"],
    database: Session = Depends(get_db),
) -> dict:
    if settings.app_environment.strip().lower() != "development":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    accounts = {
        role: get_or_create_showcase_account(database, role)
        for role in ("patient", "caregiver", "admin")
    }
    patient = accounts["patient"].patient_profile
    caregiver = accounts["caregiver"].caregiver_profile
    ensure_showcase_medicines(database, patient)

    assignment_exists = database.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver.caregiver_id,
        CaregiverAssignment.patient_id == patient.patient_id,
    ).first()
    if assignment_exists is None:
        database.add(CaregiverAssignment(
            caregiver_id=caregiver.caregiver_id,
            patient_id=patient.patient_id,
        ))

    database.commit()
    user = accounts[role]
    token, _, _ = create_access_token(user.user_id, user.role.role_name)
    return {"access_token": token, "token_type": "bearer", "user": user_payload(user)}


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    response: Response,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    user: User = Depends(get_current_user),
    database: Session = Depends(get_db),
) -> Response:
    from backend.utils.security import decode_access_token

    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    claims = decode_access_token(credentials.credentials)
    token_id = UUID(claims["jti"])
    if database.get(RevokedToken, token_id) is None:
        expires_at = datetime.fromtimestamp(claims["exp"], timezone.utc)
        database.add(RevokedToken(jti=token_id, user_id=user.user_id, expires_at=expires_at))
        database.commit()
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me")
def current_account(user: User = Depends(get_current_user)) -> dict:
    return user_payload(user)