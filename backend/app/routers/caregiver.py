from app.models.patient import PatientProfile
from app.models.assignment import CaregiverAssignment
from app.models.health_condition import HealthCondition

from app.schemas.admin import ProfileSummary
from app.schemas.profile import PatientProfileResponse
from app.schemas.health_condition import HealthConditionResponse

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.dependencies import require_roles

from app.models.user import User
from app.models.caregiver import CaregiverProfile

from app.schemas.profile import (
    CaregiverProfileUpdate,
    CaregiverProfileResponse
)


router = APIRouter(
    prefix="/caregiver",
    tags=["Caregiver"]
)


def get_caregiver_profile(db, user_id):
    profile = db.scalar(
        select(CaregiverProfile).where(
            CaregiverProfile.user_id == user_id
        )
    )

    if profile is None:
        raise HTTPException(
            status_code=404,
            detail="Caregiver profile not found"
        )

    return profile


def build_profile_response(user, profile):
    return CaregiverProfileResponse(
        profile_id=profile.id,
        user_id=user.id,
        full_name=user.full_name,
        email=user.email,
        contact_number=profile.contact_number
    )


# View caregiver profile

@router.get(
    "/profile",
    response_model=CaregiverProfileResponse
)
def view_profile(
    current_user: User = Depends(
        require_roles("caregiver")
    ),
    db: Session = Depends(get_db)
):
    profile = get_caregiver_profile(
        db, current_user.id
    )

    return build_profile_response(
        current_user, profile
    )


# Update caregiver profile

@router.put(
    "/profile",
    response_model=CaregiverProfileResponse
)
def update_profile(
    data: CaregiverProfileUpdate,
    current_user: User = Depends(
        require_roles("caregiver")
    ),
    db: Session = Depends(get_db)
):
    profile = get_caregiver_profile(
        db, current_user.id
    )

    current_user.full_name = data.full_name
    profile.contact_number = data.contact_number

    db.commit()
    db.refresh(current_user)
    db.refresh(profile)

    return build_profile_response(
        current_user, profile
    )
# View assigned patients

@router.get(
    "/patients",
    response_model=list[ProfileSummary]
)
def view_assigned_patients(
    current_user: User = Depends(
        require_roles("caregiver")
    ),
    db: Session = Depends(get_db)
):
    caregiver = get_caregiver_profile(
        db, current_user.id
    )

    rows = db.execute(
        select(PatientProfile, User)
        .join(
            CaregiverAssignment,
            CaregiverAssignment.patient_id == PatientProfile.id
        )
        .join(User, PatientProfile.user_id == User.id)
        .where(
            CaregiverAssignment.caregiver_id == caregiver.id,
            User.is_active.is_(True)
        )
        .order_by(PatientProfile.id)
    ).all()

    return [
        ProfileSummary(
            profile_id=profile.id,
            user_id=user.id,
            full_name=user.full_name,
            email=user.email,
            is_active=user.is_active
        )
        for profile, user in rows
    ]


# Verify caregiver assignment

def get_assigned_patient(db, caregiver_id, patient_id):

    row = db.execute(
        select(PatientProfile, User)
        .join(
            CaregiverAssignment,
            CaregiverAssignment.patient_id == PatientProfile.id
        )
        .join(User, PatientProfile.user_id == User.id)
        .where(
            PatientProfile.id == patient_id,
            CaregiverAssignment.caregiver_id == caregiver_id,
            User.is_active.is_(True)
        )
    ).first()

    if row is None:
        raise HTTPException(
            status_code=404,
            detail="Assigned patient not found"
        )

    return row


# View an assigned patient's profile

@router.get(
    "/patients/{patient_id}",
    response_model=PatientProfileResponse
)
def view_assigned_patient(
    patient_id: int,
    current_user: User = Depends(
        require_roles("caregiver")
    ),
    db: Session = Depends(get_db)
):
    caregiver = get_caregiver_profile(
        db, current_user.id
    )

    patient, patient_user = get_assigned_patient(
        db, caregiver.id, patient_id
    )

    return PatientProfileResponse(
        profile_id=patient.id,
        user_id=patient_user.id,
        full_name=patient_user.full_name,
        email=patient_user.email,
        contact_number=patient.contact_number,
        date_of_birth=patient.date_of_birth
    )


# View assigned patient's health conditions

@router.get(
    "/patients/{patient_id}/health-conditions",
    response_model=list[HealthConditionResponse]
)
def view_patient_health_conditions(
    patient_id: int,
    current_user: User = Depends(
        require_roles("caregiver")
    ),
    db: Session = Depends(get_db)
):
    caregiver = get_caregiver_profile(
        db, current_user.id
    )

    patient, patient_user = get_assigned_patient(
        db, caregiver.id, patient_id
    )

    conditions = db.scalars(
        select(HealthCondition)
        .where(
            HealthCondition.patient_id == patient.id
        )
        .order_by(HealthCondition.id)
    ).all()

    return conditions