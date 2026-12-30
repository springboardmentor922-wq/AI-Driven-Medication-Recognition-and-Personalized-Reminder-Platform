from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.caregiver_assignment import CaregiverAssignment
from app.models.user import User, UserRole


def get_patient_for_access(
    db: Session,
    current_user: User,
    patient_id: int,
) -> User:
    patient = db.get(User, patient_id)
    if patient is None or patient.role != UserRole.PATIENT:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient was not found.",
        )

    if current_user.role == UserRole.ADMIN:
        return patient
    if current_user.id == patient_id:
        return patient

    assignment = db.scalar(
        select(CaregiverAssignment.id).where(
            CaregiverAssignment.patient_id == patient_id,
            CaregiverAssignment.caregiver_id == current_user.id,
        )
    )
    if current_user.role == UserRole.CAREGIVER and assignment is not None:
        return patient

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Patient was not found.",
    )


def get_caregiver_for_access(
    db: Session,
    current_user: User,
    caregiver_id: int,
) -> User:
    caregiver = db.get(User, caregiver_id)
    if caregiver is None or caregiver.role != UserRole.CAREGIVER:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver was not found.",
        )

    if current_user.role == UserRole.ADMIN:
        return caregiver
    if current_user.id == caregiver_id:
        return caregiver

    assignment = db.scalar(
        select(CaregiverAssignment.id)
        .where(
            CaregiverAssignment.caregiver_id == caregiver_id,
            CaregiverAssignment.patient_id == current_user.id,
        )
    )
    if current_user.role == UserRole.PATIENT and assignment is not None:
        return caregiver

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Caregiver was not found.",
    )
