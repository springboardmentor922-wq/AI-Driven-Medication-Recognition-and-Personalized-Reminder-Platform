from datetime import datetime, timedelta, timezone

from sqlalchemy import exists, update
from sqlalchemy.orm import Session

from app.models import Medication, MedicationSchedule, Reminder
from app.services.dose_history_service import record_reminder_event


MISSED_GRACE_PERIOD = timedelta(hours=2)


def validate_now(now_utc):
    if now_utc is None:
        now_utc = datetime.now(timezone.utc)

    if now_utc.tzinfo is None or now_utc.utcoffset() is None:
        raise ValueError("now_utc must be timezone-aware.")

    return now_utc.astimezone(timezone.utc)


def active_reminder_conditions():
    """
    Restrict automatic reminder processing to reminders whose
    medication and schedule are both active and correctly linked.
    """

    active_medication = exists().where(
        Medication.id == Reminder.medication_id,
        Medication.patient_id == Reminder.patient_id,
        Medication.is_active.is_(True),
    )

    active_schedule = exists().where(
        MedicationSchedule.id == Reminder.schedule_id,
        MedicationSchedule.medication_id == Reminder.medication_id,
        MedicationSchedule.patient_id == Reminder.patient_id,
        MedicationSchedule.is_active.is_(True),
    )

    return active_medication, active_schedule


def process_missed_reminders(
    db: Session,
    now_utc: datetime | None = None,
    dry_run: bool = False,
) -> dict:
    """
    Mark active pending or snoozed reminders as missed after
    two hours from their original scheduled time.

    Archived medication and schedule reminders are preserved
    without automatic status changes.

    Snoozing does not extend the original grace period.
    The caller controls transaction commit and rollback.
    """

    now_utc = validate_now(now_utc)
    cutoff = now_utc - MISSED_GRACE_PERIOD
    active_conditions = active_reminder_conditions()

    eligible_query = db.query(Reminder).filter(
        Reminder.status.in_(("pending", "snoozed")),
        Reminder.scheduled_for <= cutoff,
        *active_conditions,
    )

    eligible_count = eligible_query.count()

    if dry_run:
        return {
            "dry_run": True,
            "eligible": eligible_count,
            "marked": 0,
            "marked_ids": [],
        }

    statement = (
        update(Reminder)
        .where(
            Reminder.status.in_(("pending", "snoozed")),
            Reminder.scheduled_for <= cutoff,
            *active_conditions,
        )
        .values(
            status="missed",
            snooze_until=None,
            updated_at=now_utc,
        )
        .returning(Reminder.id)
    )

    result = db.execute(statement)
    marked_ids = result.scalars().all()

    if marked_ids:
        changed_reminders = (
            db.query(Reminder)
            .filter(Reminder.id.in_(marked_ids))
            .all()
        )

        for reminder in changed_reminders:
            record_reminder_event(
                db=db,
                reminder=reminder,
                event_type="missed",
                occurred_at=now_utc,
                metadata={"source": "automatic_missed_reminder_processor"},
            )

    return {
        "dry_run": False,
        "eligible": eligible_count,
        "marked": len(marked_ids),
        "marked_ids": list(marked_ids),
    }


def process_expired_snoozes(
    db: Session,
    now_utc: datetime | None = None,
    dry_run: bool = False,
) -> dict:
    """
    Reopen expired snoozes only when the original dose remains
    inside its two-hour missed-reminder grace period.

    Archived medication and schedule reminders are preserved.
    The caller controls transaction commit and rollback.
    """

    now_utc = validate_now(now_utc)
    missed_cutoff = now_utc - MISSED_GRACE_PERIOD
    active_conditions = active_reminder_conditions()

    eligible_query = db.query(Reminder).filter(
        Reminder.status == "snoozed",
        Reminder.snooze_until.is_not(None),
        Reminder.snooze_until <= now_utc,
        Reminder.scheduled_for > missed_cutoff,
        *active_conditions,
    )

    eligible_count = eligible_query.count()

    if dry_run:
        return {
            "dry_run": True,
            "eligible": eligible_count,
            "reopened": 0,
            "reopened_ids": [],
        }

    statement = (
        update(Reminder)
        .where(
            Reminder.status == "snoozed",
            Reminder.snooze_until.is_not(None),
            Reminder.snooze_until <= now_utc,
            Reminder.scheduled_for > missed_cutoff,
            *active_conditions,
        )
        .values(
            status="pending",
            snooze_until=None,
            updated_at=now_utc,
        )
        .returning(Reminder.id)
    )

    result = db.execute(statement)
    reopened_ids = result.scalars().all()

    if reopened_ids:
        changed_reminders = (
            db.query(Reminder)
            .filter(Reminder.id.in_(reopened_ids))
            .all()
        )

        for reminder in changed_reminders:
            record_reminder_event(
                db=db,
                reminder=reminder,
                event_type="reopened",
                occurred_at=now_utc,
                metadata={"source": "automatic_expired_snooze_processor"},
            )

    return {
        "dry_run": False,
        "eligible": eligible_count,
        "reopened": len(reopened_ids),
        "reopened_ids": list(reopened_ids),
    }
