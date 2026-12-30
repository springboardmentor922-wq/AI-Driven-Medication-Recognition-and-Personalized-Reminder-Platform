from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.medication_history import MedicationHistory
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.models.user import User, UserRole
from app.schemas.refill_predictions import RefillPredictionResponse
from app.services.dosage_analysis import add_schedule_review_warnings, analyze_dosage
from app.services.refill_prediction import predict_medicine_refill


router = APIRouter(
    prefix="/patients/me/refill-predictions",
    tags=["refill predictions"],
)


@router.get("", response_model=list[RefillPredictionResponse])
def get_my_refill_predictions(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> list[dict[str, object]]:
    medicines = list(
        db.scalars(
            select(Medicine)
            .where(Medicine.patient_id == current_user.id)
            .order_by(Medicine.medicine_name)
        )
    )
    if not medicines:
        return []

    medicine_ids = [medicine.id for medicine in medicines]
    schedules = list(
        db.scalars(
            select(MedicationSchedule).where(
                MedicationSchedule.patient_id == current_user.id,
                MedicationSchedule.medicine_id.in_(medicine_ids),
            )
        )
    )
    earliest_anchor = min(medicine.quantity_updated_at for medicine in medicines)
    now = datetime.now(timezone.utc)
    histories = list(
        db.scalars(
            select(MedicationHistory).where(
                MedicationHistory.patient_id == current_user.id,
                MedicationHistory.medicine_id.in_(medicine_ids),
                MedicationHistory.action_at > earliest_anchor,
                MedicationHistory.action_at <= now,
            )
        )
    )
    schedules_by_medicine: dict[int, list[MedicationSchedule]] = {}
    histories_by_medicine: dict[int, list[MedicationHistory]] = {}
    for schedule in schedules:
        schedules_by_medicine.setdefault(schedule.medicine_id, []).append(schedule)
    for history in histories:
        histories_by_medicine.setdefault(history.medicine_id, []).append(history)

    predictions = [
        predict_medicine_refill(
            medicine,
            schedules_by_medicine.get(medicine.id, []),
            histories_by_medicine.get(medicine.id, []),
            now=now,
        )
        for medicine in medicines
    ]
    analyses = {
        medicine.id: analyze_dosage(
            medicine,
            schedules_by_medicine.get(medicine.id, []),
            available_quantity=prediction["available_quantity"],
            now=now,
        )
        for medicine, prediction in zip(medicines, predictions)
    }
    add_schedule_review_warnings(medicines, schedules, analyses)
    return [
        {
            **prediction,
            "prescribed_dosage": analyses[medicine.id]["prescribed_dosage"],
            "dosage_schedules": analyses[medicine.id]["schedules"],
            "expected_daily_consumption": analyses[medicine.id]["expected_daily_consumption"],
            "consumption_unit": analyses[medicine.id]["consumption_unit"],
            "stock_comparison": analyses[medicine.id]["stock_comparison"],
            "dosage_warnings": analyses[medicine.id]["warnings"],
            "potential_conflicts": analyses[medicine.id]["potential_conflicts"],
        }
        for medicine, prediction in zip(medicines, predictions)
    ]
