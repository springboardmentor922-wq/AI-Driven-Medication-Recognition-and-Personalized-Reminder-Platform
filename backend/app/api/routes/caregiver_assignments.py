from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, require_roles
from app.db.session import get_db
from app.models.caregiver_assignment import CaregiverAssignment
from app.models.user import User, UserRole
from app.schemas.caregiver_assignments import (
    CaregiverAssignmentCreate,
    CaregiverAssignmentRead,
)

router = APIRouter(prefix="/caregiver-assignments", tags=["caregiver assignments"])


@router.get("/me", response_model=list[CaregiverAssignmentRead])
def list_my_assignments(
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[CaregiverAssignment]:
    statement = select(CaregiverAssignment)
    if current_user.role == UserRole.PATIENT:
        statement = statement.where(
            CaregiverAssignment.patient_id == current_user.id
        )
    elif current_user.role == UserRole.CAREGIVER:
        statement = statement.where(
            CaregiverAssignment.caregiver_id == current_user.id
        )
    elif current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view caregiver assignments.",
        )

    return list(
        db.scalars(
            statement.order_by(CaregiverAssignment.assigned_at.desc())
            .offset(offset)
            .limit(limit)
        )
    )


@router.post(
    "",
    response_model=CaregiverAssignmentRead,
    status_code=status.HTTP_201_CREATED,
)
def create_assignment(
    assignment_data: CaregiverAssignmentCreate,
    current_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
) -> CaregiverAssignment:
    patient_id = assignment_data.patient_id
    caregiver_id = assignment_data.caregiver_id
    patient = db.get(User, patient_id)
    caregiver = db.get(User, caregiver_id)
    if patient is None or patient.role != UserRole.PATIENT:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient was not found.",
        )
    if caregiver is None or caregiver.role != UserRole.CAREGIVER:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver was not found.",
        )

    existing = db.scalar(
        select(CaregiverAssignment).where(
            CaregiverAssignment.patient_id == patient_id,
            CaregiverAssignment.caregiver_id == caregiver_id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This caregiver is already assigned to the patient.",
        )

    assignment = CaregiverAssignment(
        patient_id=patient_id,
        caregiver_id=caregiver_id,
    )
    db.add(assignment)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The patient and caregiver must have profiles before assignment.",
        ) from None
    db.refresh(assignment)
    return assignment


@router.delete("/{assignment_id}", status_code=status.HTTP_501_NOT_IMPLEMENTED)
def remove_assignment(
    assignment_id: int,
    current_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
) -> None:
    del assignment_id, current_user
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Assignment revocation is unavailable because the existing schema has no active-status or revocation field.",
    )
