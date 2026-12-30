from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import CaregiverAssignment, CaregiverProfile, HealthCondition, PatientProfile, User
from backend.schemas.api import PatientUpdate
from backend.utils.dependencies import require_roles

router = APIRouter(prefix="/patients", tags=["patients"])


def patient_payload(profile: PatientProfile) -> dict:
    caregivers = []
    for assignment in profile.assignments:
        caregiver = assignment.caregiver
        if not caregiver.user.is_active:
            continue
        caregivers.append({
            "caregiver_id": str(caregiver.caregiver_id),
            "full_name": caregiver.user.full_name,
            "email": caregiver.user.email,
            "contact_number": caregiver.contact_number,
        })
    return {
        "user": {"user_id": str(profile.user.user_id), "full_name": profile.user.full_name, "email": profile.user.email},
        "patient_id": str(profile.patient_id),
        "date_of_birth": profile.date_of_birth.isoformat() if profile.date_of_birth else None,
        "contact_number": profile.contact_number,
        "health_conditions": [{
            "condition_id": str(item.condition_id),
            "condition_name": item.condition_name,
            "description": item.description,
        } for item in profile.health_conditions],
        "caregivers": caregivers,
    }


def get_patient_profile(database: Session, user_id) -> PatientProfile:
    profile = database.query(PatientProfile).options(
        joinedload(PatientProfile.user),
        joinedload(PatientProfile.health_conditions),
        joinedload(PatientProfile.assignments).joinedload(CaregiverAssignment.caregiver).joinedload(CaregiverProfile.user),
    ).join(PatientProfile.user).filter(PatientProfile.user_id == user_id, User.is_active.is_(True)).first()
    if profile is None:
        raise HTTPException(status_code=404, detail="Patient profile not found")
    return profile


@router.get("/me")
def read_my_profile(user: User = Depends(require_roles("patient")), database: Session = Depends(get_db)) -> dict:
    return patient_payload(get_patient_profile(database, user.user_id))


@router.put("/me")
def update_my_profile(
    payload: PatientUpdate,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    profile = get_patient_profile(database, user.user_id)
    values = payload.model_dump(exclude_unset=True)
    conditions = values.pop("health_conditions", None)
    if "full_name" in values:
        user.full_name = values["full_name"]
    if "email" in values:
        user.email = str(values["email"]).strip().lower()
    if "date_of_birth" in values:
        profile.date_of_birth = values["date_of_birth"]
    if "contact_number" in values:
        profile.contact_number = values["contact_number"]
    if "health_conditions" in payload.model_fields_set:
        profile.health_conditions.clear()
        for condition in conditions or []:
            profile.health_conditions.append(HealthCondition(**condition))
    try:
        database.commit()
    except IntegrityError:
        database.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists") from None
    return patient_payload(get_patient_profile(database, user.user_id))