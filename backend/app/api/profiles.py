from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User, PatientProfile, CaregiverProfile
from app.schemas.profile import (
    PatientProfileUpdate,
    PatientProfileResponse,
    CaregiverProfileUpdate,
    CaregiverProfileResponse,
)

router = APIRouter(prefix="/api/profiles", tags=["Profiles"])


@router.get("/patient/me", response_model=PatientProfileResponse)
def get_patient_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "patient":
        raise HTTPException(status_code=403, detail="Patient access required")

    profile = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.id
    ).first()

    if not profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    return profile


@router.put("/patient/me", response_model=PatientProfileResponse)
def update_patient_profile(
    data: PatientProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "patient":
        raise HTTPException(status_code=403, detail="Patient access required")

    profile = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.id
    ).first()

    if not profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(profile, key, value)

    db.commit()
    db.refresh(profile)
    return profile


@router.get("/caregiver/me", response_model=CaregiverProfileResponse)
def get_caregiver_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "caregiver":
        raise HTTPException(status_code=403, detail="Caregiver access required")

    profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.id
    ).first()

    if not profile:
        raise HTTPException(status_code=404, detail="Caregiver profile not found")

    return profile


@router.put("/caregiver/me", response_model=CaregiverProfileResponse)
def update_caregiver_profile(
    data: CaregiverProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "caregiver":
        raise HTTPException(status_code=403, detail="Caregiver access required")

    profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.id
    ).first()

    if not profile:
        raise HTTPException(status_code=404, detail="Caregiver profile not found")

    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(profile, key, value)

    db.commit()
    db.refresh(profile)
    return profile
