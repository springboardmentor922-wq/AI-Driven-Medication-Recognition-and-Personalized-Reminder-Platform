from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, require_roles
from ..models import (
    ROLE_ADMIN,
    ROLE_CAREGIVER,
    ROLE_PATIENT,
    CaregiverAssignment,
    HealthCondition,
    PatientProfile,
    User,
)
from ..schemas import (
    CaregiverProfileIn,
    CaregiverProfileOut,
    PatientProfileIn,
    PatientProfileOut,
)
from ..serializers import caregiver_out, patient_out

router = APIRouter(tags=["profiles"])


@router.get("/patients/me", response_model=PatientProfileOut)
def get_my_patient_profile(user: User = Depends(require_roles(ROLE_PATIENT))):
    return patient_out(user.patient_profile)


@router.put("/patients/me", response_model=PatientProfileOut)
def update_my_patient_profile(
    data: PatientProfileIn,
    user: User = Depends(require_roles(ROLE_PATIENT)),
    db: Session = Depends(get_db),
):
    profile = user.patient_profile
    if data.full_name is not None:
        user.full_name = data.full_name.strip()
    if "date_of_birth" in data.model_fields_set:
        profile.date_of_birth = data.date_of_birth
    if "contact_number" in data.model_fields_set:
        profile.contact_number = data.contact_number
    if data.conditions is not None:
        names = list(dict.fromkeys(n.strip() for n in data.conditions if n.strip()))
        profile.conditions = [HealthCondition(name=n) for n in names]
    db.commit()
    db.refresh(profile)
    return patient_out(profile)


@router.get("/patients/{patient_id}", response_model=PatientProfileOut)
def get_patient(
    patient_id: int,
    user: User = Depends(require_roles(ROLE_CAREGIVER, ROLE_ADMIN)),
    db: Session = Depends(get_db),
):
    patient = db.get(PatientProfile, patient_id)
    if patient is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found")
    if user.role.name == ROLE_CAREGIVER:
        assigned = db.scalar(
            select(CaregiverAssignment).where(
                CaregiverAssignment.caregiver_id == user.caregiver_profile.id,
                CaregiverAssignment.patient_id == patient_id,
            )
        )
        if assigned is None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "This patient is not assigned to you")
    return patient_out(patient)


@router.get("/caregivers/me", response_model=CaregiverProfileOut)
def get_my_caregiver_profile(user: User = Depends(require_roles(ROLE_CAREGIVER))):
    return caregiver_out(user.caregiver_profile)


@router.put("/caregivers/me", response_model=CaregiverProfileOut)
def update_my_caregiver_profile(
    data: CaregiverProfileIn,
    user: User = Depends(require_roles(ROLE_CAREGIVER)),
    db: Session = Depends(get_db),
):
    profile = user.caregiver_profile
    if data.full_name is not None:
        user.full_name = data.full_name.strip()
    if "contact_number" in data.model_fields_set:
        profile.contact_number = data.contact_number
    db.commit()
    db.refresh(profile)
    return caregiver_out(profile)


@router.get("/patients/me/caregivers", response_model=list[str])
def my_caregivers(user: User = Depends(require_roles(ROLE_PATIENT))):
    return [a.caregiver.user.full_name for a in user.patient_profile.assignments]
