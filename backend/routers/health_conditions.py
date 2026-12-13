from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import User, HealthCondition, UserRole, PatientCaregiverAssignment
from backend.schemas import HealthConditionCreate, HealthConditionResponse
from backend.routers.dependencies import require_role


router = APIRouter(
    prefix="/health-conditions",
    tags=["Health Conditions"]
)


# Patient: Add a health condition
@router.post(
    "/",
    response_model=HealthConditionResponse,
    status_code=status.HTTP_201_CREATED
)
def add_health_condition(
    condition_data: HealthConditionCreate,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    condition = HealthCondition(
        patient_id=current_user.id,
        condition_name=condition_data.condition_name,
        diagnosis_date=condition_data.diagnosis_date,
        description=condition_data.description
    )

    db.add(condition)
    db.commit()
    db.refresh(condition)

    return condition


# Patient: View own health conditions
@router.get(
    "/",
    response_model=list[HealthConditionResponse]
)
def get_my_health_conditions(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    return (
        db.query(HealthCondition)
        .filter(HealthCondition.patient_id == current_user.id)
        .order_by(HealthCondition.created_at.desc())
        .all()
    )


# Patient: Update own health condition
@router.put(
    "/{condition_id}",
    response_model=HealthConditionResponse
)
def update_health_condition(
    condition_id: int,
    condition_data: HealthConditionCreate,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    condition = (
        db.query(HealthCondition)
        .filter(
            HealthCondition.id == condition_id,
            HealthCondition.patient_id == current_user.id
        )
        .first()
    )

    if not condition:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Health condition not found."
        )

    condition.condition_name = condition_data.condition_name
    condition.diagnosis_date = condition_data.diagnosis_date
    condition.description = condition_data.description

    db.commit()
    db.refresh(condition)

    return condition


# Patient: Delete own health condition
@router.delete("/{condition_id}")
def delete_health_condition(
    condition_id: int,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    condition = (
        db.query(HealthCondition)
        .filter(
            HealthCondition.id == condition_id,
            HealthCondition.patient_id == current_user.id
        )
        .first()
    )

    if not condition:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Health condition not found."
        )

    db.delete(condition)
    db.commit()

    return {"message": "Health condition deleted successfully."}


# Caregiver: View health conditions of an assigned patient
@router.get(
    "/patient/{patient_id}",
    response_model=list[HealthConditionResponse]
)
def get_assigned_patient_health_conditions(
    patient_id: int,
    current_user: User = Depends(require_role(UserRole.CAREGIVER)),
    db: Session = Depends(get_db)
):
    assignment = (
        db.query(PatientCaregiverAssignment)
        .filter(
            PatientCaregiverAssignment.patient_id == patient_id,
            PatientCaregiverAssignment.caregiver_id == current_user.id,
            PatientCaregiverAssignment.is_active == True
        )
        .first()
    )

    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this patient."
        )

    return (
        db.query(HealthCondition)
        .filter(HealthCondition.patient_id == patient_id)
        .order_by(HealthCondition.created_at.desc())
        .all()
    )