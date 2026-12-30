import logging
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.medication_history import MedicationHistory
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.models.refill_reminder import RefillReminder
from app.models.user_device_token import UserDeviceToken
from app.services.push_notifications import send_refill_reminder_notifications
from app.services.refill_prediction import predict_medicine_refill

logger = logging.getLogger(__name__)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _event_key(medicine: Medicine) -> str:
    quantity_as_of = _as_utc(medicine.quantity_updated_at).isoformat(timespec="microseconds")
    return f"medicine:{medicine.id}:stock:{quantity_as_of}"


def generate_refill_reminders(db: Session, now: datetime | None = None) -> int:
    """Create one in-app refill event per stock cycle and configured lead window."""
    current = _as_utc(now or datetime.now(timezone.utc))
    medicines = list(
        db.scalars(
            select(Medicine).order_by(Medicine.patient_id, Medicine.id)
        )
    )
    if not medicines:
        return 0

    medicine_ids = [item.id for item in medicines]
    schedules = list(
        db.scalars(
            select(MedicationSchedule).where(
                MedicationSchedule.medicine_id.in_(medicine_ids),
                MedicationSchedule.patient_id.in_([item.patient_id for item in medicines]),
            )
        )
    )
    earliest_anchor = min(_as_utc(item.quantity_updated_at) for item in medicines)
    histories = list(
        db.scalars(
            select(MedicationHistory).where(
                MedicationHistory.medicine_id.in_(medicine_ids),
                MedicationHistory.action_at > earliest_anchor,
                MedicationHistory.action_at <= current,
            )
        )
    )
    schedules_by_medicine: dict[int, list[MedicationSchedule]] = {}
    histories_by_medicine: dict[int, list[MedicationHistory]] = {}
    for schedule in schedules:
        schedules_by_medicine.setdefault(schedule.medicine_id, []).append(schedule)
    for history in histories:
        histories_by_medicine.setdefault(history.medicine_id, []).append(history)

    existing = list(
        db.scalars(
            select(RefillReminder).where(
                RefillReminder.medicine_id.in_(medicine_ids),
                RefillReminder.status == "pending",
            )
        )
    )
    medicine_by_id = {item.id: item for item in medicines}
    prediction_by_id: dict[int, dict[str, object]] = {}
    for medicine in medicines:
        prediction_by_id[medicine.id] = predict_medicine_refill(
            medicine,
            schedules_by_medicine.get(medicine.id, []),
            histories_by_medicine.get(medicine.id, []),
            now=current,
        )

    created_count = 0
    for medicine in medicines:
        lead_days = (
            medicine.refill_reminder_lead_days
            if medicine.refill_reminder_lead_days is not None
            else settings.refill_reminder_lead_days
        )
        prediction = prediction_by_id[medicine.id]
        remaining_days = prediction["remaining_days"]
        available_quantity = prediction["available_quantity"]
        due = (
            remaining_days is not None
            and Decimal(str(remaining_days)) >= 0
            and Decimal(str(remaining_days)) <= Decimal(lead_days)
            and available_quantity is not None
            and prediction["estimated_depletion_date"] is not None
            and prediction["quantity_unit"] is not None
        )
        key = _event_key(medicine)
        if not due:
            continue
        record = db.scalar(select(RefillReminder).where(RefillReminder.event_key == key))
        if record is None:
            record = RefillReminder(
                patient_id=medicine.patient_id,
                medicine_id=medicine.id,
                event_key=key,
                lead_days=lead_days,
                quantity_as_of=_as_utc(medicine.quantity_updated_at),
                medicine_name=medicine.medicine_name,
                estimated_depletion_date=prediction["estimated_depletion_date"],
                remaining_days=Decimal(str(remaining_days)),
                available_quantity=Decimal(str(available_quantity)),
                quantity_unit=str(prediction["quantity_unit"]),
                status="pending",
                delivery_status="pending",
            )
            try:
                with db.begin_nested():
                    db.add(record)
                    db.flush()
                created_count += 1
            except IntegrityError:
                record = db.scalar(select(RefillReminder).where(RefillReminder.event_key == key))
        if record is not None and record.status == "pending":
            record.lead_days = lead_days
            record.medicine_name = medicine.medicine_name
            record.estimated_depletion_date = prediction["estimated_depletion_date"]
            record.remaining_days = Decimal(str(remaining_days))
            record.available_quantity = Decimal(str(available_quantity))
            record.quantity_unit = str(prediction["quantity_unit"])
        elif record is not None and record.status == "resolved":
            record.status = "pending"
            record.delivery_status = "pending"
            record.delivery_attempts = 0
            record.delivery_note = None
            record.next_delivery_attempt_at = None
            record.acknowledged_at = None
            record.lead_days = lead_days
            record.medicine_name = medicine.medicine_name
            record.estimated_depletion_date = prediction["estimated_depletion_date"]
            record.remaining_days = Decimal(str(remaining_days))
            record.available_quantity = Decimal(str(available_quantity))
            record.quantity_unit = str(prediction["quantity_unit"])

    for record in existing:
        medicine = medicine_by_id.get(record.medicine_id)
        lead_days = (
            medicine.refill_reminder_lead_days
            if medicine is not None
            and medicine.refill_reminder_lead_days is not None
            else settings.refill_reminder_lead_days
        )
        same_stock_cycle = (
            medicine is not None
            and _as_utc(record.quantity_as_of) == _as_utc(medicine.quantity_updated_at)
        )
        prediction = prediction_by_id.get(record.medicine_id)
        remaining_days = prediction.get("remaining_days") if prediction else None
        due_with_current_preference = (
            remaining_days is not None
            and Decimal(str(remaining_days)) >= 0
            and Decimal(str(remaining_days)) <= Decimal(lead_days)
        )
        if not same_stock_cycle or not due_with_current_preference:
            record.status = "resolved"

    db.commit()
    return created_count


def deliver_pending_refill_notifications(
    db: Session,
    now: datetime | None = None,
) -> int:
    current = _as_utc(now or datetime.now(timezone.utc))
    reminders = list(
        db.scalars(
            select(RefillReminder)
            .where(
                RefillReminder.status == "pending",
                RefillReminder.delivery_status.in_(["pending", "failed", "not_configured", "no_devices"]),
                or_(
                    RefillReminder.next_delivery_attempt_at.is_(None),
                    RefillReminder.next_delivery_attempt_at <= current,
                ),
                RefillReminder.delivery_attempts < settings.refill_notification_max_attempts,
            )
            .order_by(RefillReminder.created_at, RefillReminder.id)
        )
    )
    delivered_count = 0
    for reminder in reminders:
        device_records = tuple(
            db.execute(
                select(UserDeviceToken.fcm_token, UserDeviceToken.user_id).where(
                    UserDeviceToken.user_id == reminder.patient_id,
                )
            ).all()
        )
        reminder.delivery_attempts += 1
        try:
            result, note = send_refill_reminder_notifications(
                db,
                device_records,
                reminder.id,
                reminder.medicine_name,
                float(reminder.remaining_days),
            )
        except Exception as error:  # keep delivery errors from taking down reminder generation
            logger.error(
                "Unexpected Firebase failure for refill reminder %s (%s).",
                reminder.id,
                type(error).__name__,
            )
            result, note = "failed", str(error)[:500]
        reminder.delivery_status = result
        reminder.delivery_note = note
        if result == "sent":
            delivered_count += 1
            reminder.next_delivery_attempt_at = None
        elif reminder.delivery_attempts < settings.refill_notification_max_attempts:
            reminder.next_delivery_attempt_at = current + timedelta(
                minutes=settings.refill_notification_retry_minutes
            )
        else:
            reminder.next_delivery_attempt_at = None
    db.commit()
    return delivered_count


def run_refill_reminder_cycle(db: Session, now: datetime | None = None) -> int:
    created = generate_refill_reminders(db, now=now)
    deliver_pending_refill_notifications(db, now=now)
    return created
