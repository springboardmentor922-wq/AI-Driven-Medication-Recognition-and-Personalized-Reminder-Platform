from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user
from app.db.session import get_db
from app.models.medication import Medication
from app.models.medication_reminder import MedicationReminder
from app.models.user import User, UserRole
from app.schemas.medications import (
    MedicationCreate,
    MedicationRead,
    MedicationReminderCreate,
    MedicationReminderRead,
    MedicationReminderUpdate,
    MedicationUpdate,
)
from app.services.access import get_patient_for_access

def medication_schema_unavailable() -> None:
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Medication and reminder endpoints are unavailable because this database has no medication tables.",
    )


router = APIRouter(
    prefix="/patients",
    tags=["medications"],
    dependencies=[Depends(medication_schema_unavailable)],
)


def _require_patient_owner(current_user: User, patient_id: int) -> None:
    if current_user.role != UserRole.PATIENT or current_user.id != patient_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Patients can only manage their own medications.",
        )


@router.get("/{patient_id}/medications", response_model=list[MedicationRead])
def list_medications(
    patient_id: int,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[Medication]:
    get_patient_for_access(db, current_user, patient_id)
    return list(
        db.scalars(
            select(Medication)
            .where(Medication.patient_id == patient_id)
            .order_by(Medication.start_date.desc(), Medication.created_at.desc())
        )
    )


@router.post(
    "/{patient_id}/medications",
    response_model=MedicationRead,
    status_code=status.HTTP_201_CREATED,
)
def create_medication(
    patient_id: int,
    medication_data: MedicationCreate,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Medication:
    _require_patient_owner(current_user, patient_id)
    medication = Medication(patient_id=patient_id, **medication_data.model_dump())
    db.add(medication)
    db.commit()
    db.refresh(medication)
    return medication


@router.patch("/{patient_id}/medications/{medication_id}", response_model=MedicationRead)
def update_medication(
    patient_id: int,
    medication_id: int,
    medication_data: MedicationUpdate,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Medication:
    _require_patient_owner(current_user, patient_id)
    updates = medication_data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Provide at least one medication field to update.")

    medication = db.scalar(
        select(Medication).where(
            Medication.id == medication_id,
            Medication.patient_id == patient_id,
        )
    )
    if medication is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medication was not found.")
    if "start_date" in updates or "end_date" in updates:
        start_date = updates.get("start_date", medication.start_date)
        end_date = updates.get("end_date", medication.end_date)
        if end_date is not None and end_date < start_date:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "End date cannot be before start date.")
    for field, value in updates.items():
        setattr(medication, field, value)
    db.commit()
    db.refresh(medication)
    return medication


@router.delete("/{patient_id}/medications/{medication_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_medication(
    patient_id: int,
    medication_id: int,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    _require_patient_owner(current_user, patient_id)
    medication = db.scalar(
        select(Medication).where(
            Medication.id == medication_id,
            Medication.patient_id == patient_id,
        )
    )
    if medication is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medication was not found.")
    db.delete(medication)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/{patient_id}/medications/{medication_id}/reminders",
    response_model=list[MedicationReminderRead],
)
def list_reminders(
    patient_id: int,
    medication_id: int,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[MedicationReminder]:
    get_patient_for_access(db, current_user, patient_id)
    medication = db.scalar(
        select(Medication).where(
            Medication.id == medication_id,
            Medication.patient_id == patient_id,
        )
    )
    if medication is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medication was not found.")
    return list(
        db.scalars(
            select(MedicationReminder)
            .where(MedicationReminder.medication_id == medication_id)
            .order_by(MedicationReminder.scheduled_time.asc())
        )
    )


@router.post(
    "/{patient_id}/medications/{medication_id}/reminders",
    response_model=MedicationReminderRead,
    status_code=status.HTTP_201_CREATED,
)
def create_reminder(
    patient_id: int,
    medication_id: int,
    reminder_data: MedicationReminderCreate,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> MedicationReminder:
    _require_patient_owner(current_user, patient_id)
    medication = db.scalar(
        select(Medication).where(
            Medication.id == medication_id,
            Medication.patient_id == patient_id,
        )
    )
    if medication is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medication was not found.")
    reminder = MedicationReminder(
        medication_id=medication_id,
        patient_id=patient_id,
        **reminder_data.model_dump(),
    )
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder


@router.patch(
    "/{patient_id}/medications/{medication_id}/reminders/{reminder_id}",
    response_model=MedicationReminderRead,
)
def update_reminder(
    patient_id: int,
    medication_id: int,
    reminder_id: int,
    reminder_data: MedicationReminderUpdate,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> MedicationReminder:
    _require_patient_owner(current_user, patient_id)
    updates = reminder_data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Provide at least one reminder field to update.")
    reminder = db.scalar(
        select(MedicationReminder).where(
            MedicationReminder.id == reminder_id,
            MedicationReminder.medication_id == medication_id,
            MedicationReminder.patient_id == patient_id,
        )
    )
    if reminder is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medication reminder was not found.")
    for field, value in updates.items():
        setattr(reminder, field, value)
    db.commit()
    db.refresh(reminder)
    return reminder


@router.delete(
    "/{patient_id}/medications/{medication_id}/reminders/{reminder_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_reminder(
    patient_id: int,
    medication_id: int,
    reminder_id: int,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    _require_patient_owner(current_user, patient_id)
    reminder = db.scalar(
        select(MedicationReminder).where(
            MedicationReminder.id == reminder_id,
            MedicationReminder.medication_id == medication_id,
            MedicationReminder.patient_id == patient_id,
        )
    )
    if reminder is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medication reminder was not found.")
    db.delete(reminder)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
