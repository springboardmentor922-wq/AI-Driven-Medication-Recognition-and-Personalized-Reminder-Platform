from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.dependencies import require_roles

from app.models.user import User
from app.models.patient import PatientProfile
from app.models.health_condition import HealthCondition

from app.schemas.profile import (
    PatientProfileUpdate,
    PatientProfileResponse
)

from app.schemas.health_condition import (
    HealthConditionCreate,
    HealthConditionUpdate,
    HealthConditionResponse
)


router = APIRouter(
    prefix="/patient",
    tags=["Patient"]
)


def get_patient_profile(db, user_id):
    profile = db.scalar(
        select(PatientProfile).where(
            PatientProfile.user_id == user_id
        )
    )

    if profile is None:
        raise HTTPException(
            status_code=404,
            detail="Patient profile not found"
        )

    return profile


def build_profile_response(user, profile):
    return PatientProfileResponse(
        profile_id=profile.id,
        user_id=user.id,
        full_name=user.full_name,
        email=user.email,
        contact_number=profile.contact_number,
        date_of_birth=profile.date_of_birth
    )


# View patient profile

@router.get(
    "/profile",
    response_model=PatientProfileResponse
)
def view_profile(
    current_user: User = Depends(
        require_roles("patient")
    ),
    db: Session = Depends(get_db)
):
    profile = get_patient_profile(
        db, current_user.id
    )

    return build_profile_response(
        current_user, profile
    )


# Update patient profile

@router.put(
    "/profile",
    response_model=PatientProfileResponse
)
def update_profile(
    data: PatientProfileUpdate,
    current_user: User = Depends(
        require_roles("patient")
    ),
    db: Session = Depends(get_db)
):
    profile = get_patient_profile(
        db, current_user.id
    )

    current_user.full_name = data.full_name
    profile.contact_number = data.contact_number
    profile.date_of_birth = data.date_of_birth

    db.commit()
    db.refresh(current_user)
    db.refresh(profile)

    return build_profile_response(
        current_user, profile
    )


# Add health condition

@router.post(
    "/health-conditions",
    response_model=HealthConditionResponse,
    status_code=201
)
def add_health_condition(
    data: HealthConditionCreate,
    current_user: User = Depends(
        require_roles("patient")
    ),
    db: Session = Depends(get_db)
):
    profile = get_patient_profile(
        db, current_user.id
    )

    condition = HealthCondition(
        patient_id=profile.id,
        condition_name=data.condition_name,
        description=data.description
    )

    db.add(condition)
    db.commit()
    db.refresh(condition)

    return condition


# View health conditions

@router.get(
    "/health-conditions",
    response_model=list[HealthConditionResponse]
)
def view_health_conditions(
    current_user: User = Depends(
        require_roles("patient")
    ),
    db: Session = Depends(get_db)
):
    profile = get_patient_profile(
        db, current_user.id
    )

    conditions = db.scalars(
        select(HealthCondition)
        .where(
            HealthCondition.patient_id == profile.id
        )
        .order_by(HealthCondition.id)
    ).all()

    return conditions


# Find a health condition belonging to the patient

def get_owned_condition(db, patient_id, condition_id):
    condition = db.scalar(
        select(HealthCondition).where(
            HealthCondition.id == condition_id,
            HealthCondition.patient_id == patient_id
        )
    )

    if condition is None:
        raise HTTPException(
            status_code=404,
            detail="Health condition not found"
        )

    return condition


# Update health condition

@router.put(
    "/health-conditions/{condition_id}",
    response_model=HealthConditionResponse
)
def update_health_condition(
    condition_id: int,
    data: HealthConditionUpdate,
    current_user: User = Depends(
        require_roles("patient")
    ),
    db: Session = Depends(get_db)
):
    profile = get_patient_profile(
        db, current_user.id
    )

    condition = get_owned_condition(
        db, profile.id, condition_id
    )

    condition.condition_name = data.condition_name
    condition.description = data.description

    db.commit()
    db.refresh(condition)

    return condition


# Delete health condition

@router.delete(
    "/health-conditions/{condition_id}"
)
def delete_health_condition(
    condition_id: int,
    current_user: User = Depends(
        require_roles("patient")
    ),
    db: Session = Depends(get_db)
):
    profile = get_patient_profile(
        db, current_user.id
    )

    condition = get_owned_condition(
        db, profile.id, condition_id
    )

    db.delete(condition)
    db.commit()

    return {
        "message": "Health condition deleted successfully"
    }