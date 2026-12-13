from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db

from app.models.user import User
from app.models.role import Role
from app.models.patient import PatientProfile
from app.models.caregiver import CaregiverProfile

from app.schemas.auth import (
    UserRegister,
    UserResponse,
    TokenResponse
)

from app.core.security import (
    hash_password,
    verify_password,
    create_access_token
)

from app.core.dependencies import (
    get_current_user,
    require_roles
)


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=201
)
def register(
    data: UserRegister,
    db: Session = Depends(get_db)
):
    email = data.email.lower()
    full_name = data.full_name.strip()

    if len(full_name) < 2:
        raise HTTPException(
            status_code=422,
            detail="Please enter a valid name"
        )

    existing_user = db.scalar(
        select(User).where(User.email == email)
    )

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email already registered"
        )

    role = db.scalar(
        select(Role).where(Role.name == data.role)
    )

    if role is None:
        raise HTTPException(
            status_code=500,
            detail="Role configuration missing"
        )

    new_user = User(
        full_name=full_name,
        email=email,
        password_hash=hash_password(data.password),
        role_id=role.id,
        is_active=True
    )

    try:
        db.add(new_user)
        db.flush()

        if data.role == "patient":
            profile = PatientProfile(
                user_id=new_user.id
            )

        else:
            profile = CaregiverProfile(
                user_id=new_user.id
            )

        db.add(profile)
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Account could not be created"
        )

    db.refresh(new_user)

    return UserResponse(
        id=new_user.id,
        full_name=new_user.full_name,
        email=new_user.email,
        role=role.name,
        is_active=new_user.is_active
    )


@router.post(
    "/login",
    response_model=TokenResponse
)
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    email = form_data.username.strip().lower()

    user = db.scalar(
        select(User).where(
            func.lower(User.email) == email
        )
    )

    if (
        user is None
        or not verify_password(
            form_data.password,
            user.password_hash
        )
        or not user.is_active
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"}
        )

    access_token = create_access_token(user.id)

    return TokenResponse(
        access_token=access_token
    )


@router.get(
    "/me",
    response_model=UserResponse
)
def get_my_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    role = db.get(Role, current_user.role_id)

    return UserResponse(
        id=current_user.id,
        full_name=current_user.full_name,
        email=current_user.email,
        role=role.name,
        is_active=current_user.is_active
    )


@router.get("/patient-check")
def patient_check(
    current_user: User = Depends(
        require_roles("patient")
    )
):
    return {
        "message": "Patient access granted"
    }


@router.get("/caregiver-check")
def caregiver_check(
    current_user: User = Depends(
        require_roles("caregiver")
    )
):
    return {
        "message": "Caregiver access granted"
    }


@router.get("/admin-check")
def admin_check(
    current_user: User = Depends(
        require_roles("admin")
    )
):
    return {
        "message": "Admin access granted"
    }