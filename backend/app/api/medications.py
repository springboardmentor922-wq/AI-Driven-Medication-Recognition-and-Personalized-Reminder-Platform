from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Medication, MedicationSchedule, User
from app.schemas.medication import (
    MedicationCreate,
    MedicationUpdate,
    MedicationResponse,
)

router = APIRouter(
    prefix="/api/medications",
    tags=["Medications"],
)


def require_patient(current_user: User):
    if current_user.role != "patient":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patient accounts can manage medications.",
        )


def get_patient_medication(
    medication_id: int,
    patient_id: int,
    db: Session,
):
    medication = (
        db.query(Medication)
        .filter(
            Medication.id == medication_id,
            Medication.patient_id == patient_id,
        )
        .first()
    )

    if medication is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication not found.",
        )

    return medication


def deactivate_medication_schedules(
    medication_id: int,
    patient_id: int,
    db: Session,
):
    schedules = (
        db.query(MedicationSchedule)
        .filter(
            MedicationSchedule.medication_id == medication_id,
            MedicationSchedule.patient_id == patient_id,
            MedicationSchedule.is_active.is_(True),
        )
        .all()
    )

    for schedule in schedules:
        schedule.is_active = False


@router.get("/", response_model=list[MedicationResponse])
def list_medications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    return (
        db.query(Medication)
        .filter(Medication.patient_id == current_user.id)
        .order_by(Medication.created_at.desc())
        .all()
    )


@router.post(
    "/",
    response_model=MedicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_medication(
    data: MedicationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    if data.end_date is not None and data.end_date < data.start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="End date cannot be earlier than start date.",
        )

    medication = Medication(
        **data.model_dump(),
        patient_id=current_user.id,
    )

    db.add(medication)
    db.commit()
    db.refresh(medication)

    return medication


@router.get("/{medication_id}", response_model=MedicationResponse)
def get_medication(
    medication_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    return get_patient_medication(
        medication_id,
        current_user.id,
        db,
    )


@router.put("/{medication_id}", response_model=MedicationResponse)
def update_medication(
    medication_id: int,
    data: MedicationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db,
    )

    update_data = data.model_dump(exclude_unset=True)

    new_start_date = update_data.get(
        "start_date",
        medication.start_date,
    )
    new_end_date = update_data.get(
        "end_date",
        medication.end_date,
    )

    if new_start_date is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Start date is required.",
        )

    if new_end_date is not None and new_end_date < new_start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="End date cannot be earlier than start date.",
        )

    for field, value in update_data.items():
        setattr(medication, field, value)

    if update_data.get("is_active") is False:
        deactivate_medication_schedules(
            medication.id,
            current_user.id,
            db,
        )

    db.commit()
    db.refresh(medication)

    return medication


@router.delete(
    "/{medication_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def archive_medication(
    medication_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db,
    )

    # Safe archive: retain medicine, schedule and reminder records.
    medication.is_active = False

    deactivate_medication_schedules(
        medication.id,
        current_user.id,
        db,
    )

    db.commit()

    return None
