from datetime import datetime, timezone

from app.models import (
    Medication,
    MedicationDoseEvent,
    MedicationDoseHistory,
)


def record_reminder_event(
    db,
    reminder,
    event_type,
    occurred_at=None,
    snooze_minutes=None,
    metadata=None,
):
    """
    Synchronize one scheduled dose's history snapshot and append
    the event in the caller's existing database transaction.

    This function never commits or rolls back.
    """

    if event_type not in (
        "generated",
        "taken",
        "snoozed",
        "missed",
        "reopened",
    ):
        raise ValueError(f"Unsupported dose event type: {event_type}")

    occurred_at = occurred_at or datetime.now(timezone.utc)

    history = (
        db.query(MedicationDoseHistory)
        .filter(MedicationDoseHistory.reminder_id == reminder.id)
        .with_for_update()
        .first()
    )

    medication = None

    if history is None:
        medication = (
            db.query(Medication)
            .filter(Medication.id == reminder.medication_id)
            .first()
        )

        history = MedicationDoseHistory(
            reminder_id=reminder.id,
            patient_id=reminder.patient_id,
            medication_id=reminder.medication_id,
            schedule_id=reminder.schedule_id,
            medication_name=(
                medication.name if medication else "Unknown medication"
            ),
            dosage=medication.dosage if medication else None,
            scheduled_for=reminder.scheduled_for,
            status=reminder.status,
            actual_action_at=reminder.actual_action_at,
            snooze_until=reminder.snooze_until,
            snooze_count=reminder.snooze_count,
        )
        db.add(history)
        db.flush()

    # Keep the current summary synchronized with the reminder.
    history.status = reminder.status
    history.actual_action_at = reminder.actual_action_at
    history.snooze_until = reminder.snooze_until
    history.snooze_count = reminder.snooze_count
    history.updated_at = occurred_at

    # Generation is unique per history record. This also protects
    # against accidentally repeating a generation event.
    if event_type == "generated":
        existing = (
            db.query(MedicationDoseEvent.id)
            .filter(
                MedicationDoseEvent.history_id == history.id,
                MedicationDoseEvent.event_type == "generated",
            )
            .first()
        )
        if existing is not None:
            db.flush()
            return history

    event = MedicationDoseEvent(
        history_id=history.id,
        patient_id=reminder.patient_id,
        event_type=event_type,
        occurred_at=occurred_at,
        snooze_until=reminder.snooze_until,
        snooze_minutes=snooze_minutes,
        event_metadata=dict(metadata or {}),
    )

    db.add(event)
    db.flush()

    return history
