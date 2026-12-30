from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    AccessTokenClaims,
    get_current_active_user,
    get_current_token_claims,
)
from app.core.security import create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.models.caregiver_profile import CaregiverProfile
from app.models.patient_profile import PatientProfile
from app.models.revoked_token import RevokedToken
from app.models.user import Role, User, UserRole
from app.schemas.auth import TokenRead, UserCreate, UserRead

router = APIRouter(prefix="/auth", tags=["authentication"])


@router.post(
    "/register",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
)
def register(
    user_data: UserCreate,
    db: Annotated[Session, Depends(get_db)],
) -> User:
    email = str(user_data.email)
    role = db.scalar(
        select(Role).where(func.lower(Role.role_name) == user_data.role)
    )
    if role is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"The {user_data.role} role is not configured in the database.",
        )

    existing_user = db.scalar(select(User).where(User.email == email))
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=email,
        full_name=user_data.full_name,
        hashed_password=hash_password(user_data.password),
        role_record=role,
    )
    db.add(user)
    try:
        db.flush()
        if user.role == UserRole.PATIENT:
            db.add(PatientProfile(patient_id=user.id))
        elif user.role == UserRole.CAREGIVER:
            db.add(CaregiverProfile(caregiver_id=user.id))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from None
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenRead)
def login(
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: Annotated[Session, Depends(get_db)],
) -> TokenRead:
    email = form_data.username.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return TokenRead(access_token=create_access_token(str(user.id)))


@router.get("/me", response_model=UserRead)
def read_current_user(
    current_user: Annotated[User, Depends(get_current_active_user)],
) -> User:
    return current_user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    current_user: Annotated[User, Depends(get_current_active_user)],
    claims: Annotated[AccessTokenClaims, Depends(get_current_token_claims)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    del current_user
    if db.get(RevokedToken, claims.token_id) is None:
        db.add(
            RevokedToken(
                token_id=claims.token_id,
                expires_at=claims.expires_at,
            )
        )
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            if db.get(RevokedToken, claims.token_id) is None:
                raise
    return Response(status_code=status.HTTP_204_NO_CONTENT)
