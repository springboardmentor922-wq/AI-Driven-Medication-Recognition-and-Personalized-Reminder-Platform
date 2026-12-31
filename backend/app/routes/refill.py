from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.models.medication import Medication
from app.routes.medication import get_patient
from app.refill_service import calculate_refill


router = APIRouter(
    prefix="/patient/refill",
    tags=["Refill Prediction"]
)


class StockUpdate(BaseModel):
    remaining_quantity: int = Field(
        ge=0,
        le=2147483647,
        strict=True
    )

    daily_consumption: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    units_per_dose: int | None = Field(
        default=None,
        gt=0,
        le=2147483647,
        strict=True
    )


def get_owned_medication(
    medication_id: int,
    current_user: User,
    db: Session,
    lock: bool = False
):
    patient = get_patient(current_user, db)

    query = db.query(Medication).filter(
        Medication.medication_id == medication_id,
        Medication.patient_id == patient.patient_id
    )

    if lock:
        query = query.with_for_update()

    medication = query.first()

    if not medication:
        raise HTTPException(
            status_code=404,
            detail="Medication not found."
        )

    return medication


@router.put("/{medication_id}/stock")
def update_stock(
    medication_id: int,
    stock: StockUpdate,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    medication = get_owned_medication(
        medication_id,
        current_user,
        db,
        lock=True
    )

    medication.remaining_quantity = stock.remaining_quantity
    medication.daily_consumption = stock.daily_consumption

    if "units_per_dose" in stock.model_fields_set:
        medication.units_per_dose = (
            Decimal(stock.units_per_dose)
            if stock.units_per_dose is not None
            else None
        )

    db.commit()
    db.refresh(medication)

    return {
        "success": True,
        "message": "Medication stock updated successfully.",
        "data": {
            "medication_id": medication.medication_id,
            "medication_name": medication.medication_name,
            "remaining_quantity": medication.remaining_quantity,
            "daily_consumption": medication.daily_consumption,
            "units_per_dose": (
                int(medication.units_per_dose)
                if medication.units_per_dose is not None
                else None
            )
        }
    }


@router.get("/{medication_id}/prediction")
def get_refill_prediction(
    medication_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    medication = get_owned_medication(
        medication_id,
        current_user,
        db
    )

    units_per_dose = (
        int(medication.units_per_dose)
        if medication.units_per_dose is not None
        else None
    )

    if (
        medication.remaining_quantity is None
        or medication.daily_consumption is None
    ):
        return {
            "success": True,
            "message": "Medication stock has not been configured.",
            "data": {
                "medication_id": medication.medication_id,
                "medication_name": medication.medication_name,
                "remaining_quantity": medication.remaining_quantity,
                "daily_consumption": medication.daily_consumption,
                "units_per_dose": units_per_dose,
                "status": "NOT_CONFIGURED"
            }
        }

    prediction = calculate_refill(
        remaining_quantity=medication.remaining_quantity,
        daily_consumption=medication.daily_consumption,
        reminder_days=3
    )

    return {
        "success": True,
        "message": "Refill prediction calculated successfully.",
        "data": {
            "medication_id": medication.medication_id,
            "medication_name": medication.medication_name,
            "units_per_dose": units_per_dose,
            **prediction
        }
    }