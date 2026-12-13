import argparse
import logging
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.core.database import SessionLocal
from app.models import Medication, MedicationSchedule, Reminder
from app.services.dose_history_service import record_reminder_event
from app.services.missed_reminder_processor import (
    MISSED_GRACE_PERIOD,
    process_expired_snoozes,
    process_missed_reminders,
)
from app.services.notification_dispatcher import (
    dispatch_due_reminders,
    dispatch_missed_reminders,
)
from app.services.refill_alert_service import (
    process_refill_stock_alerts,
)


UTC = timezone.utc
UNIQUE_CONSTRAINT = "uq_reminder_schedule_occurrence"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
)

logger = logging.getLogger("pillsync.reminder_worker")


def resolve_local_datetime(local_date, reminder_time, zone):
    """
    Convert a local wall-clock date/time into an aware datetime.

    Nonexistent DST times are skipped.
    Ambiguous DST times use fold=0 (the first occurrence).
    """

    wall_time = datetime.combine(
        local_date,
        reminder_time.replace(tzinfo=None),
    )

    first = wall_time.replace(tzinfo=zone, fold=0)

    first_round_trip = (
        first.astimezone(UTC)
        .astimezone(zone)
        .replace(tzinfo=None)
    )

    if first_round_trip == wall_time:
        return first

    second = wall_time.replace(tzinfo=zone, fold=1)

    second_round_trip = (
        second.astimezone(UTC)
        .astimezone(zone)
        .replace(tzinfo=None)
    )

    if second_round_trip == wall_time:
        return second

    return None


def get_effective_date_range(schedule, medication):
    """
    A schedule must fall within both its own and its
    medication's prescribed date range.
    """

    effective_start = max(
        schedule.start_date,
        medication.start_date,
    )

    end_dates = [
        value
        for value in (
            schedule.end_date,
            medication.end_date,
        )
        if value is not None
    ]

    effective_end = min(end_dates) if end_dates else None

    return effective_start, effective_end


def iter_schedule_occurrences(
    schedule,
    medication,
    now_utc,
    horizon_hours=48,
):
    """
    Generate reminder occurrences from the beginning of the
    existing missed-dose grace window through the future horizon.

    Occurrences older than the grace window are not recreated.
    They are handled only when an existing reminder record is present.
    """

    if now_utc.tzinfo is None or now_utc.utcoffset() is None:
        raise ValueError("now_utc must be timezone-aware.")

    now_utc = now_utc.astimezone(UTC)

    if horizon_hours <= 0:
        raise ValueError("horizon_hours must be greater than zero.")

    if schedule.patient_id != medication.patient_id:
        logger.warning(
            "Skipping schedule %s: patient ownership mismatch.",
            schedule.id,
        )
        return

    try:
        zone = ZoneInfo(schedule.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        logger.warning(
            "Skipping schedule %s: invalid timezone %r.",
            schedule.id,
            schedule.timezone,
        )
        return

    frequency = schedule.frequency_type
    weekdays = schedule.weekdays or []

    if frequency == "daily":
        if weekdays:
            logger.warning(
                "Skipping schedule %s: daily schedule has weekdays.",
                schedule.id,
            )
            return

    elif frequency == "selected_days":
        if (
            not weekdays
            or any(day not in range(7) for day in weekdays)
        ):
            logger.warning(
                "Skipping schedule %s: invalid selected weekdays.",
                schedule.id,
            )
            return

    else:
        logger.warning(
            "Skipping schedule %s: unsupported frequency %r.",
            schedule.id,
            frequency,
        )
        return

    effective_start, effective_end = get_effective_date_range(
        schedule,
        medication,
    )

    recovery_start = now_utc - MISSED_GRACE_PERIOD
    horizon_end = now_utc + timedelta(hours=horizon_hours)

    local_start_date = recovery_start.astimezone(zone).date()
    local_end_date = horizon_end.astimezone(zone).date()

    first_date = max(local_start_date, effective_start)
    last_date = local_end_date

    if effective_end is not None:
        last_date = min(last_date, effective_end)

    if first_date > last_date:
        return

    current_date = first_date

    while current_date <= last_date:

        if (
            frequency == "selected_days"
            and current_date.weekday() not in weekdays
        ):
            current_date += timedelta(days=1)
            continue

        local_occurrence = resolve_local_datetime(
            current_date,
            schedule.reminder_time,
            zone,
        )

        if local_occurrence is not None:
            scheduled_utc = local_occurrence.astimezone(UTC)

            # Recover only occurrences still inside the existing
            # two-hour grace window. Future occurrences remain included.
            if recovery_start < scheduled_utc <= horizon_end:
                yield scheduled_utc

        else:
            logger.warning(
                "Skipping nonexistent local time for schedule %s "
                "on %s in %s.",
                schedule.id,
                current_date,
                schedule.timezone,
            )

        current_date += timedelta(days=1)


def generate_reminders(horizon_hours=48, dry_run=False):
    if horizon_hours <= 0:
        raise ValueError("horizon_hours must be greater than zero.")

    now_utc = datetime.now(UTC)

    logger.info("Starting reminder generation.")
    logger.info("Current UTC time: %s", now_utc.isoformat())
    logger.info("Generation horizon: %s hours", horizon_hours)
    logger.info(
        "Past-occurrence recovery window: %s",
        MISSED_GRACE_PERIOD,
    )
    logger.info("Dry-run mode: %s", dry_run)

    candidate_rows = []

    with SessionLocal() as db:

        schedules = (
            db.query(MedicationSchedule, Medication)
            .join(
                Medication,
                Medication.id == MedicationSchedule.medication_id,
            )
            .filter(
                MedicationSchedule.is_active.is_(True),
                Medication.is_active.is_(True),
                MedicationSchedule.patient_id == Medication.patient_id,
            )
            .order_by(MedicationSchedule.id.asc())
            .all()
        )

        logger.info(
            "Active schedule/medication pairs found: %s",
            len(schedules),
        )

        for schedule, medication in schedules:

            occurrences = iter_schedule_occurrences(
                schedule=schedule,
                medication=medication,
                now_utc=now_utc,
                horizon_hours=horizon_hours,
            )

            for scheduled_utc in occurrences:
                candidate_rows.append(
                    {
                        "patient_id": medication.patient_id,
                        "medication_id": medication.id,
                        "schedule_id": schedule.id,
                        "scheduled_for": scheduled_utc,
                        "status": "pending",
                        "snooze_count": 0,
                    }
                )

        logger.info(
            "Eligible reminder occurrences: %s",
            len(candidate_rows),
        )

        missed_result = process_missed_reminders(
            db=db,
            now_utc=now_utc,
            dry_run=dry_run,
        )

        snooze_result = process_expired_snoozes(
            db=db,
            now_utc=now_utc,
            dry_run=dry_run,
        )

        logger.info(
            "Missed-reminder processing: eligible=%s, marked=%s",
            missed_result["eligible"],
            missed_result["marked"],
        )

        logger.info(
            "Expired-snooze processing: eligible=%s, reopened=%s",
            snooze_result["eligible"],
            snooze_result["reopened"],
        )

        if dry_run:
            refill_result = process_refill_stock_alerts(
                db=db,
                dry_run=True,
                now_utc=now_utc,
            )

            logger.info(
                "Refill stock alert dry-run: %s",
                refill_result,
            )

            logger.info(
                "DRY RUN: no reminder records, alert records, "
                "or delivery statuses were changed."
            )
            db.rollback()

            return {
                "dry_run": True,
                "active_pairs": len(schedules),
                "candidates": len(candidate_rows),
                "inserted": 0,
                "missed_eligible": missed_result["eligible"],
                "missed_marked": 0,
                "expired_snoozes": snooze_result["eligible"],
                "snoozes_reopened": 0,
            }

        if not candidate_rows:
            logger.info("No reminder occurrences need generation.")

            db.commit()

            dispatch_missed_reminders(
                db,
                missed_result.get("marked_ids", []),
                now_utc=now_utc,
            )
            dispatch_due_reminders(db, now_utc=now_utc)

            refill_result = process_refill_stock_alerts(
                db=db,
                now_utc=now_utc,
            )

            logger.info(
                "Refill stock alert processing: %s",
                refill_result,
            )

            return {
                "dry_run": False,
                "refill_alerts": refill_result,
                "active_pairs": len(schedules),
                "candidates": 0,
                "inserted": 0,
                "missed_eligible": missed_result["eligible"],
                "missed_marked": missed_result["marked"],
                "expired_snoozes": snooze_result["eligible"],
                "snoozes_reopened": snooze_result["reopened"],
            }

        statement = (
            pg_insert(Reminder)
            .values(candidate_rows)
            .on_conflict_do_nothing(
                constraint=UNIQUE_CONSTRAINT
            )
            .returning(Reminder.id)
        )

        result = db.execute(statement)
        inserted_ids = result.scalars().all()
        inserted_count = len(inserted_ids)

        if inserted_ids:
            inserted_reminders = (
                db.query(Reminder)
                .filter(Reminder.id.in_(inserted_ids))
                .all()
            )

            for reminder in inserted_reminders:
                record_reminder_event(
                    db=db,
                    reminder=reminder,
                    event_type="generated",
                    occurred_at=reminder.created_at or now_utc,
                    metadata={"source": "reminder_worker"},
                )

        db.commit()

        dispatch_missed_reminders(
            db,
            missed_result.get("marked_ids", []),
            now_utc=now_utc,
        )
        dispatch_due_reminders(db, now_utc=now_utc)

        refill_result = process_refill_stock_alerts(
            db=db,
            now_utc=now_utc,
        )

        logger.info(
            "Refill stock alert processing: %s",
            refill_result,
        )

        logger.info(
            "Reminder generation completed. Inserted: %s",
            inserted_count,
        )

        return {
            "dry_run": False,
            "refill_alerts": refill_result,
            "active_pairs": len(schedules),
            "candidates": len(candidate_rows),
            "inserted": inserted_count,
            "missed_eligible": missed_result["eligible"],
            "missed_marked": missed_result["marked"],
            "expired_snoozes": snooze_result["eligible"],
            "snoozes_reopened": snooze_result["reopened"],
        }


def main():
    parser = argparse.ArgumentParser(
        description="PillSync automatic reminder generation worker."
    )

    parser.add_argument(
        "--once",
        action="store_true",
        help="Run one generation pass. One pass is the default.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Calculate candidates without changing database records.",
    )

    parser.add_argument(
        "--hours",
        type=int,
        default=48,
        help="Future generation horizon in hours. Default: 48.",
    )

    args = parser.parse_args()

    try:
        result = generate_reminders(
            horizon_hours=args.hours,
            dry_run=args.dry_run,
        )

        logger.info("Worker result: %s", result)

    except Exception:
        logger.exception("Reminder generation failed.")
        raise


if __name__ == "__main__":
    main()
