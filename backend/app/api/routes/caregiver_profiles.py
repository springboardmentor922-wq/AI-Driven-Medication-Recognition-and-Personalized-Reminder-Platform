from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, require_roles
from app.db.session import get_db
from app.models.caregiver_assignment import CaregiverAssignment
from app.models.caregiver_profile import CaregiverProfile
from app.models.user import User, UserRole
from app.schemas.caregiver_profiles import (
    AssignedPatientRead,
    CaregiverProfileRead,
    CaregiverProfileUpdate,
)
from app.services.access import get_caregiver_for_access
from app.services.profile_management import apply_account_identity_updates

router = APIRouter(prefix="/caregivers", tags=["caregiver profiles"])


def _read_caregiver_profile(
    profile: CaregiverProfile,
    caregiver: User,
    assigned_patients: list[AssignedPatientRead] | None = None,
) -> CaregiverProfileRead:
    return CaregiverProfileRead(
        caregiver_id=caregiver.id,
        email=caregiver.email,
        full_name=caregiver.full_name,
        phone_number=profile.phone_number,
        assigned_patients=assigned_patients or [],
    )


def _assigned_patient_summaries(
    db: Session,
    caregiver_id: int,
) -> list[AssignedPatientRead]:
    records = db.execute(
        select(User)
        .join(CaregiverAssignment, CaregiverAssignment.patient_id == User.id)
        .where(
            CaregiverAssignment.caregiver_id == caregiver_id,
            User.role == UserRole.PATIENT,
        )
        .order_by(User.full_name)
    )
    return [
        AssignedPatientRead(
            patient_id=patient.id,
            full_name=patient.full_name,
            email=patient.email,
        )
        for (patient,) in records
    ]


@router.get("/me/profile", response_model=CaregiverProfileRead)
def read_my_caregiver_profile(
    current_user: Annotated[
        User,
        Depends(require_roles(UserRole.CAREGIVER)),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> CaregiverProfileRead:
    profile = db.get(CaregiverProfile, current_user.id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver profile was not found.",
        )
    return _read_caregiver_profile(
        profile,
        current_user,
        _assigned_patient_summaries(db, current_user.id),
    )


@router.post(
    "/me/profile",
    response_model=CaregiverProfileRead,
    status_code=status.HTTP_201_CREATED,
)
def create_my_caregiver_profile(
    profile_data: CaregiverProfileUpdate,
    current_user: Annotated[
        User,
        Depends(require_roles(UserRole.CAREGIVER)),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> CaregiverProfileRead:
    if db.get(CaregiverProfile, current_user.id) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A caregiver profile already exists.",
        )

    updates = profile_data.model_dump(exclude_unset=True)
    apply_account_identity_updates(db, current_user, updates)
    profile = CaregiverProfile(caregiver_id=current_user.id)
    for field, value in updates.items():
        setattr(profile, field, value)
    db.add(profile)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A caregiver profile already exists or the email is already in use.",
        ) from None
    db.refresh(profile)
    db.refresh(current_user)
    return _read_caregiver_profile(
        profile,
        current_user,
        _assigned_patient_summaries(db, current_user.id),
    )


@router.patch("/me/profile", response_model=CaregiverProfileRead)
def update_my_caregiver_profile(
    profile_data: CaregiverProfileUpdate,
    current_user: Annotated[
        User,
        Depends(require_roles(UserRole.CAREGIVER)),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> CaregiverProfileRead:
    updates = profile_data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide at least one profile field to update.",
        )
    profile = db.get(CaregiverProfile, current_user.id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver profile was not found.",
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
    return _read_caregiver_profile(
        profile,
        current_user,
        _assigned_patient_summaries(db, current_user.id),
    )


@router.get("/{caregiver_id}/profile", response_model=CaregiverProfileRead)
def read_caregiver_profile(
    caregiver_id: int,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> CaregiverProfileRead:
    caregiver = get_caregiver_for_access(db, current_user, caregiver_id)
    profile = db.get(CaregiverProfile, caregiver_id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver profile was not found.",
        )
    return _read_caregiver_profile(profile, caregiver)
