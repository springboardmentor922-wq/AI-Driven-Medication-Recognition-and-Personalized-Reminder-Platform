from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Medication, MedicationRefill, User
from app.schemas.medication_refill import (
    MedicationRefillCreate,
    MedicationRefillResponse,
    MedicationStockStatus,
)

router = APIRouter(
    prefix="/api/medications",
    tags=["Medication Refills"],
)

LOW_STOCK_THRESHOLD = 5


def require_patient(current_user: User):
    if current_user.role != "patient":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patient accounts can manage medication refills.",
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


@router.get(
    "/{medication_id}/refills",
    response_model=list[MedicationRefillResponse],
)
def list_refills(
    medication_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    get_patient_medication(
        medication_id,
        current_user.id,
        db,
    )

    return (
        db.query(MedicationRefill)
        .filter(
            MedicationRefill.medication_id == medication_id,
            MedicationRefill.patient_id == current_user.id,
        )
        .order_by(
            MedicationRefill.recorded_at.desc(),
            MedicationRefill.id.desc(),
        )
        .all()
    )


@router.post(
    "/{medication_id}/refills",
    response_model=MedicationRefillResponse,
    status_code=status.HTTP_201_CREATED,
)
def record_refill(
    medication_id: int,
    data: MedicationRefillCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    # Lock the medication row so concurrent refill requests
    # cannot overwrite one another's stock updates.
    medication = (
        db.query(Medication)
        .filter(
            Medication.id == medication_id,
            Medication.patient_id == current_user.id,
        )
        .with_for_update()
        .first()
    )

    if medication is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication not found.",
        )

    if medication.quantity is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Current stock is not recorded. "
                "Please set the opening stock in medication details "
                "before recording a refill."
            ),
        )

    quantity_before = medication.quantity
    quantity_after = quantity_before + data.quantity_added

    refill = MedicationRefill(
        medication_id=medication.id,
        patient_id=current_user.id,
        quantity_before=quantity_before,
        quantity_added=data.quantity_added,
        quantity_after=quantity_after,
        notes=data.notes,
    )

    try:
        medication.quantity = quantity_after
        db.add(refill)
        db.commit()
        db.refresh(refill)

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to record refill. No stock change was saved.",
        )

    return refill


@router.get(
    "/{medication_id}/stock-status",
    response_model=MedicationStockStatus,
)
def get_stock_status(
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

    quantity = medication.quantity

    return MedicationStockStatus(
        medication_id=medication.id,
        medication_name=medication.name,
        quantity=quantity,
        quantity_recorded=quantity is not None,
        low_stock=(
            quantity is not None
            and quantity <= LOW_STOCK_THRESHOLD
        ),
        warning_threshold=LOW_STOCK_THRESHOLD,
    )
