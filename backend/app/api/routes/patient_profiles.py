from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, require_roles
from app.db.session import get_db
from app.models.patient_profile import PatientProfile
from app.models.user import User, UserRole
from app.schemas.patient_profiles import PatientProfileRead, PatientProfileUpdate
from app.services.access import get_patient_for_access
from app.services.profile_management import apply_account_identity_updates

router = APIRouter(prefix="/patients", tags=["patient profiles"])


def _read_patient_profile(profile: PatientProfile, patient: User) -> PatientProfileRead:
    return PatientProfileRead(
        patient_id=patient.id,
        email=patient.email,
        full_name=patient.full_name,
        date_of_birth=profile.date_of_birth,
        phone_number=profile.phone_number,
    )


@router.get("/me/profile", response_model=PatientProfileRead)
def read_my_patient_profile(
    current_user: Annotated[
        User,
        Depends(require_roles(UserRole.PATIENT)),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> PatientProfileRead:
    profile = db.get(PatientProfile, current_user.id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile was not found.",
        )
    return _read_patient_profile(profile, current_user)


@router.post(
    "/me/profile",
    response_model=PatientProfileRead,
    status_code=status.HTTP_201_CREATED,
)
def create_my_patient_profile(
    profile_data: PatientProfileUpdate,
    current_user: Annotated[
        User,
        Depends(require_roles(UserRole.PATIENT)),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> PatientProfileRead:
    if db.get(PatientProfile, current_user.id) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A patient profile already exists.",
        )

    updates = profile_data.model_dump(exclude_unset=True)
    apply_account_identity_updates(db, current_user, updates)
    profile = PatientProfile(patient_id=current_user.id)
    for field, value in updates.items():
        setattr(profile, field, value)
    db.add(profile)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A patient profile already exists or the email is already in use.",
        ) from None
    db.refresh(profile)
    db.refresh(current_user)
    return _read_patient_profile(profile, current_user)


@router.patch("/me/profile", response_model=PatientProfileRead)
def update_my_patient_profile(
    profile_data: PatientProfileUpdate,
    current_user: Annotated[
        User,
        Depends(require_roles(UserRole.PATIENT)),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> PatientProfileRead:
    updates = profile_data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide at least one profile field to update.",
        )
    profile = db.get(PatientProfile, current_user.id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile was not found.",
        )
    apply_account_identity_updates(db, current_user, updates)
    for field, value in updates.items():
        setattr(profile, field, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from None
    db.refresh(profile)
    db.refresh(current_user)
    return _read_patient_profile(profile, current_user)


@router.get("/{patient_id}/profile", response_model=PatientProfileRead)
def read_patient_profile(
    patient_id: int,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> PatientProfileRead:
    patient = get_patient_for_access(db, current_user, patient_id)
    profile = db.get(PatientProfile, patient_id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile was not found.",
        )
    return _read_patient_profile(profile, patient)
