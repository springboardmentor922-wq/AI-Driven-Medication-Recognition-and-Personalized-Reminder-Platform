from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.medication_dose_reminder import MedicationDoseReminder
from app.models.medication_history import MedicationHistory
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine


def sync_medication_history(
    db: Session,
    reminder: MedicationDoseReminder,
) -> MedicationHistory:
    history = db.scalar(
        select(MedicationHistory).where(
            MedicationHistory.reminder_id == reminder.id,
        )
    )
    history_status = "pending" if reminder.status == "snoozed" else reminder.status
    if history is None:
        medicine = db.get(Medicine, reminder.medicine_id)
        schedule = db.get(MedicationSchedule, reminder.schedule_id)
        if medicine is None or schedule is None:
            raise RuntimeError(
                f"Reminder {reminder.id} references missing medicine or schedule."
            )
        history = MedicationHistory(
            patient_id=reminder.patient_id,
            medicine_id=reminder.medicine_id,
            schedule_id=reminder.schedule_id,
            reminder_id=reminder.id,
            scheduled_at=reminder.scheduled_at,
            medicine_name=medicine.medicine_name,
            dosage_snapshot=schedule.dosage_per_dose,
            status=history_status,
            action_at=reminder.action_at,
        )
        db.add(history)
    else:
        history.status = history_status
        history.action_at = reminder.action_at
    return history
