import asyncio
import logging
from datetime import datetime, time, timezone

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.db.session import SessionLocal
from app.models.medication_dose_reminder import MedicationDoseReminder
from app.models.user_device_token import UserDeviceToken
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.services.medication_history import sync_medication_history
from app.services.push_notifications import (
    send_medication_reminder_notifications,
)
from app.services.refill_reminders import run_refill_reminder_cycle

logger = logging.getLogger(__name__)

REMINDER_POLL_INTERVAL_SECONDS = 30


def generate_due_reminders(
    db: Session,
    now: datetime | None = None,
) -> int:
    current_time = now or datetime.now().astimezone()
    if current_time.tzinfo is None or current_time.utcoffset() is None:
        raise ValueError("The scheduler clock must be timezone-aware.")

    local_now = current_time.astimezone()
    utc_now = local_now.astimezone(timezone.utc)
    today = local_now.date()
    weekday = today.strftime("%A").lower()
    start_of_today_utc = datetime.combine(
        today,
        time.min,
        tzinfo=local_now.tzinfo,
    ).astimezone(timezone.utc)

    overdue_pending = db.scalars(
        select(MedicationDoseReminder).where(
            MedicationDoseReminder.status == "pending",
            MedicationDoseReminder.scheduled_at < start_of_today_utc,
        )
    ).all()
    for reminder in overdue_pending:
        reminder.status = "missed"
        reminder.action_at = utc_now
        sync_medication_history(db, reminder)

    notification_batches: list[tuple[int, tuple[str, ...]]] = []
    snoozed_reminders = db.scalars(
        select(MedicationDoseReminder)
        .where(
            MedicationDoseReminder.status == "snoozed",
            MedicationDoseReminder.snoozed_until <= utc_now,
        )
    ).all()
    for reminder in snoozed_reminders:
        reminder.status = "pending"
        reminder.snoozed_until = None
        sync_medication_history(db, reminder)
        device_records = tuple(
            db.execute(
                select(UserDeviceToken.fcm_token, UserDeviceToken.user_id).where(
                    UserDeviceToken.user_id == reminder.patient_id,
                )
            ).all()
        )
        if device_records:
            notification_batches.append((reminder.id, device_records))

    schedules = db.scalars(
        select(MedicationSchedule)
        .join(Medicine, Medicine.id == MedicationSchedule.medicine_id)
        .where(
            MedicationSchedule.is_active.is_(True),
            Medicine.is_active.is_(True),
            MedicationSchedule.start_date <= today,
            or_(
                MedicationSchedule.end_date.is_(None),
                MedicationSchedule.end_date >= today,
            ),
        )
    ).all()

    created_count = 0
    for schedule in schedules:
        if (
            schedule.repeat_type == "selected_days"
            and weekday not in schedule.repeat_days
        ):
            continue

        for stored_time in schedule.scheduled_times:
            try:
                scheduled_time = time.fromisoformat(stored_time)
            except (TypeError, ValueError):
                logger.error(
                    "Skipping invalid scheduled time %r for schedule %s.",
                    stored_time,
                    schedule.id,
                )
                continue
            if scheduled_time.tzinfo is not None:
                logger.error(
                    "Skipping timezone-aware scheduled time %r for schedule %s.",
                    stored_time,
                    schedule.id,
                )
                continue

            scheduled_local = datetime.combine(
                today,
                scheduled_time,
                tzinfo=local_now.tzinfo,
            )
            if scheduled_local > local_now:
                continue

            reminder = MedicationDoseReminder(
                patient_id=schedule.patient_id,
                medicine_id=schedule.medicine_id,
                schedule_id=schedule.id,
                scheduled_at=scheduled_local.astimezone(timezone.utc),
                generated_at=utc_now,
                status="pending",
            )
            try:
                with db.begin_nested():
                    db.add(reminder)
                    db.flush()
                    sync_medication_history(db, reminder)
                created_count += 1
                device_records = tuple(
                    db.execute(
                        select(UserDeviceToken.fcm_token, UserDeviceToken.user_id).where(
                            UserDeviceToken.user_id == reminder.patient_id,
                        )
                    ).all()
                )
                if device_records:
                    notification_batches.append((reminder.id, device_records))
            except IntegrityError:
                existing_id = db.scalar(
                    select(MedicationDoseReminder.id).where(
                        MedicationDoseReminder.schedule_id == schedule.id,
                        MedicationDoseReminder.scheduled_at
                        == scheduled_local.astimezone(timezone.utc),
                    )
                )
                if existing_id is None:
                    raise
                existing_reminder = db.get(MedicationDoseReminder, existing_id)
                if existing_reminder is not None:
                    sync_medication_history(db, existing_reminder)
                logger.debug(
                    "Dose reminder already exists for schedule %s at %s.",
                    schedule.id,
                    scheduled_local.isoformat(),
                )

    db.commit()
    for reminder_id, device_records in notification_batches:
        send_medication_reminder_notifications(db, device_records, reminder_id)
    return created_count


def _generate_reminders_once() -> None:
    with SessionLocal() as db:
        created_count = generate_due_reminders(db)
    if created_count:
        logger.info("Generated %s medication dose reminder(s).", created_count)


def _generate_refill_reminders_once() -> None:
    with SessionLocal() as db:
        created_count = run_refill_reminder_cycle(db)
    if created_count:
        logger.info("Generated %s refill reminder(s).", created_count)


async def run_reminder_scheduler(stop_event: asyncio.Event) -> None:
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(
                stop_event.wait(),
                timeout=REMINDER_POLL_INTERVAL_SECONDS,
            )
        except asyncio.TimeoutError:
            pass
        if stop_event.is_set():
            return

        try:
            await run_in_threadpool(_generate_reminders_once)
        except Exception as error:
            logger.error(
                "Medication reminder generation failed (%s).",
                type(error).__name__,
            )

        try:
            await run_in_threadpool(_generate_refill_reminders_once)
        except Exception as error:
            logger.error(
                "Refill reminder processing failed (%s); dose reminders remain available.",
                type(error).__name__,
            )
