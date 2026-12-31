from decimal import Decimal
from sqlalchemy.orm import Session

from app.models.medication import Medication
from app.models.dose import Dose


def deduct_stock_for_taken_dose(
    db: Session,
    dose: Dose
) -> dict:

    # Only Taken doses consume inventory.
    if dose.status != "Taken":
        return {
            "deducted": 0,
            "reason": "DOSE_NOT_TAKEN"
        }

    # Protect against repeated deduction.
    if dose.stock_deducted_quantity is not None:
        return {
            "deducted": 0,
            "reason": "ALREADY_PROCESSED"
        }

    medication = (
        db.query(Medication)
        .filter(
            Medication.medication_id == dose.medication_id,
            Medication.patient_id == dose.patient_id
        )
        .with_for_update()
        .populate_existing()
        .first()
    )

    if medication is None:
        raise RuntimeError("Medication not found.")

    # Recheck after acquiring the medication lock.
    if dose.stock_deducted_quantity is not None:
        return {
            "deducted": 0,
            "reason": "ALREADY_PROCESSED"
        }

    if (
        medication.remaining_quantity is None
        or medication.units_per_dose is None
    ):
        return {
            "deducted": 0,
            "reason": "STOCK_NOT_CONFIGURED"
        }

    units = int(medication.units_per_dose)

    if units <= 0:
        raise RuntimeError("Invalid units per dose.")

    # Record the actual Taken action even if stock
    # information is insufficient. Do not go negative.
    if medication.remaining_quantity < units:
        dose.stock_deducted_quantity = Decimal(0)

        return {
            "deducted": 0,
            "reason": "INSUFFICIENT_STOCK",
            "remaining_quantity": medication.remaining_quantity
        }

    medication.remaining_quantity -= units

    dose.stock_deducted_quantity = Decimal(units)

    return {
        "deducted": units,
        "reason": "DEDUCTED",
        "remaining_quantity": medication.remaining_quantity
    }