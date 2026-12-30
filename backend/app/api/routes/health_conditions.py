from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user
from app.db.session import get_db
from app.models.health_condition import HealthCondition
from app.models.medicine import Medicine
from app.models.user import User, UserRole
from app.schemas.health_conditions import (
    HealthConditionCreate,
    HealthConditionRead,
    HealthConditionUpdate,
)
from app.services.access import get_patient_for_access

router = APIRouter(prefix="/patients", tags=["health conditions"])


@router.get(
    "/{patient_id}/health-conditions",
    response_model=list[HealthConditionRead],
)
def list_health_conditions(
    patient_id: int,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[HealthCondition]:
    get_patient_for_access(db, current_user, patient_id)
    return list(
        db.scalars(
            select(HealthCondition)
            .where(HealthCondition.patient_id == patient_id)
            .order_by(HealthCondition.id.desc())
        )
    )


@router.post(
    "/{patient_id}/health-conditions",
    response_model=HealthConditionRead,
    status_code=status.HTTP_201_CREATED,
)
def create_health_condition(
    patient_id: int,
    condition_data: HealthConditionCreate,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> HealthCondition:
    if current_user.role != UserRole.PATIENT or current_user.id != patient_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Patients can only add health conditions to their own record.",
        )

    condition = HealthCondition(patient_id=patient_id, **condition_data.model_dump())
    db.add(condition)
    db.commit()
    db.refresh(condition)
    return condition


@router.patch(
    "/{patient_id}/health-conditions/{condition_id}",
    response_model=HealthConditionRead,
)
def update_health_condition(
    patient_id: int,
    condition_id: int,
    condition_data: HealthConditionUpdate,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> HealthCondition:
    if current_user.role != UserRole.PATIENT or current_user.id != patient_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Patients can only update their own health conditions.",
        )
    updates = condition_data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide at least one health condition field to update.",
        )

    condition = db.scalar(
        select(HealthCondition).where(
            HealthCondition.id == condition_id,
            HealthCondition.patient_id == patient_id,
        )
    )
    if condition is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Health condition was not found.",
        )
    for field, value in updates.items():
        setattr(condition, field, value)
    db.commit()
    db.refresh(condition)
    return condition


@router.delete(
    "/{patient_id}/health-conditions/{condition_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_health_condition(
    patient_id: int,
    condition_id: int,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    if current_user.role != UserRole.PATIENT or current_user.id != patient_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Patients can only delete their own health conditions.",
        )
    condition = db.scalar(
        select(HealthCondition).where(
            HealthCondition.id == condition_id,
            HealthCondition.patient_id == patient_id,
        )
    )
    if condition is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Health condition was not found.",
        )
    db.execute(
        update(Medicine)
        .where(
            Medicine.health_condition == condition_id,
            Medicine.patient_id == patient_id,
        )
        .values(health_condition=None)
    )
    db.delete(condition)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
