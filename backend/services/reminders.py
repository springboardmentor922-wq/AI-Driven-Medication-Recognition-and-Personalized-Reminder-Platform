import asyncio
import logging
from datetime import date, datetime, time, timedelta
from typing import Callable
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.database import SessionLocal
from backend.models import DoseRecord, Medicine, PatientDevice, ReminderDelivery
from backend.services.push_notifications import send_firebase_push

logger = logging.getLogger(__name__)
REMINDER_GRACE_PERIOD = timedelta(minutes=120)
DELIVERY_RETRY_DELAY = timedelta(minutes=1)
SCHEDULER_INTERVAL_SECONDS = 30


def _get_or_create_dose(
    database: Session,
    medicine_id: UUID,
    scheduled_for: datetime,
) -> DoseRecord:
    record = database.query(DoseRecord).filter(
        DoseRecord.medicine_id == medicine_id,
        DoseRecord.scheduled_for == scheduled_for,
    ).first()
    if record is not None:
        return record

    record = DoseRecord(medicine_id=medicine_id, scheduled_for=scheduled_for, status="upcoming")
    database.add(record)
    try:
        database.commit()
        database.refresh(record)
        return record
    except IntegrityError:
        database.rollback()
        record = database.query(DoseRecord).filter(
            DoseRecord.medicine_id == medicine_id,
            DoseRecord.scheduled_for == scheduled_for,
        ).first()
        if record is None:
            raise
        return record


def _claim_delivery(
    database: Session,
    dose_id: UUID,
    device_id: UUID,
    trigger_for: datetime,
    now: datetime,
) -> ReminderDelivery | None:
    delivery = database.query(ReminderDelivery).filter(
        ReminderDelivery.dose_id == dose_id,
        ReminderDelivery.device_id == device_id,
        ReminderDelivery.trigger_for == trigger_for,
    ).first()
    if delivery is not None:
        if delivery.status in {"sent", "cancelled"} or now - delivery.attempted_at < DELIVERY_RETRY_DELAY:
            return None
        delivery.status = "sending"
        delivery.attempted_at = now
        database.commit()
        return delivery

    delivery = ReminderDelivery(
        dose_id=dose_id,
        device_id=device_id,
        trigger_for=trigger_for,
        status="sending",
        attempted_at=now,
    )
    database.add(delivery)
    try:
        database.commit()
        database.refresh(delivery)
        return delivery
    except IntegrityError:
        database.rollback()
        return None


def send_due_reminders(
    database: Session,
    now: datetime | None = None,
    sender: Callable[[str, dict[str, str]], str] = send_firebase_push,
) -> int:
    current_time = now or datetime.now()
    today = current_time.date()
    medicines = database.query(Medicine).filter(
        Medicine.status == "active",
        Medicine.archived_at.is_(None),
        Medicine.reminders_enabled.is_(True),
        Medicine.notification_preference == "browser",
        Medicine.start_date <= today,
        Medicine.end_date >= today - timedelta(days=1),
    ).all()
    delivered = 0

    for medicine in medicines:
        devices = database.query(PatientDevice).filter(
            PatientDevice.patient_id == medicine.patient_id,
        ).all()
        if not devices:
            continue

        for day_offset in (1, 0):
            scheduled_day = today - timedelta(days=day_offset)
            if not medicine.start_date <= scheduled_day <= medicine.end_date:
                continue

            for slot in medicine.timing_slots:
                scheduled_for = datetime.combine(scheduled_day, time.fromisoformat(slot["time"]))
                if scheduled_for > current_time:
                    continue
                record = database.query(DoseRecord).filter(
                    DoseRecord.medicine_id == medicine.medicine_id,
                    DoseRecord.scheduled_for == scheduled_for,
                ).first()
                if record is None:
                    if current_time - scheduled_for > REMINDER_GRACE_PERIOD:
                        continue
                    record = _get_or_create_dose(database, medicine.medicine_id, scheduled_for)

                if record.status == "taken":
                    continue
                trigger_for = record.snoozed_until or scheduled_for
                if trigger_for > current_time or current_time - trigger_for > REMINDER_GRACE_PERIOD:
                    continue

                data = {
                    "title": "PillSync medication reminder",
                    "body": "You have a medicine scheduled now. Open PillSync to view it.",
                    "url": "/patient/schedule",
                    "notification_id": f"{record.dose_id}:{trigger_for.isoformat(timespec='minutes')}",
                }
                for device in devices:
                    delivery = _claim_delivery(
                        database,
                        record.dose_id,
                        device.device_id,
                        trigger_for,
                        current_time,
                    )
                    if delivery is None:
                        continue
                    try:
                        sender(device.token, data)
                    except Exception:
                        delivery.status = "failed"
                        database.commit()
                        logger.exception(
                            "Firebase reminder delivery failed for dose %s and device %s.",
                            record.dose_id,
                            device.device_id,
                        )
                    else:
                        delivery.status = "sent"
                        delivery.sent_at = current_time
                        database.commit()
                        delivered += 1
    return delivered


async def run_reminder_scheduler() -> None:
    while True:
        try:
            await asyncio.to_thread(_send_due_reminders_once)
        except Exception:
            logger.exception("Could not run the Firebase medication reminder scheduler.")
        await asyncio.sleep(SCHEDULER_INTERVAL_SECONDS)


def _send_due_reminders_once() -> None:
    with SessionLocal() as database:
        send_due_reminders(database)
