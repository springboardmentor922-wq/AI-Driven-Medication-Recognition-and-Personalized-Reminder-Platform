from datetime import date, datetime, timedelta, timezone
from math import ceil, floor
from uuid import UUID

from sqlalchemy.orm import Session

from backend.models import Medicine, RefillNotification

REFILL_NOTICE_WINDOW_DAYS = 3


def refill_prediction(medicine: Medicine, on_date: date | None = None) -> dict:
    today = on_date or date.today()
    current_stock = medicine.current_stock
    daily_consumption = medicine.units_per_dose * len(medicine.timing_slots or [])

    if daily_consumption <= 0:
        remaining_days = None
        days_to_depletion = None
        days_until_refill = None
        depletion_date = None
        refill_date = None
    else:
        remaining_days = floor(current_stock / daily_consumption)
        days_to_depletion = ceil(current_stock / daily_consumption)
        active_from = max(today, medicine.start_date)
        depletion_date = active_from + timedelta(days=days_to_depletion)
        days_until_refill = (
            0
            if current_stock <= medicine.low_stock_threshold
            else ceil((current_stock - medicine.low_stock_threshold) / daily_consumption)
        )
        refill_date = active_from + timedelta(days=days_until_refill)

    if current_stock <= 0 or current_stock <= medicine.low_stock_threshold:
        stock_status = "refill_required"
    elif days_until_refill is not None and days_until_refill <= REFILL_NOTICE_WINDOW_DAYS:
        stock_status = "low_stock"
    else:
        stock_status = "sufficient"

    return {
        "daily_consumption": daily_consumption,
        "estimated_remaining_days": remaining_days,
        "expected_depletion_date": depletion_date.isoformat() if depletion_date else None,
        "days_until_refill": days_until_refill,
        "expected_refill_date": refill_date.isoformat() if refill_date else None,
        "stock_status": stock_status,
    }


def _active_events(medicine: Medicine, prediction: dict) -> dict[str, str]:
    events = {}
    current_stock = medicine.current_stock
    daily_consumption = prediction["daily_consumption"]
    if current_stock <= 0:
        events["stock_zero"] = f"{medicine.name} is out of stock."
    elif current_stock <= medicine.low_stock_threshold:
        events["low_stock"] = f"{medicine.name} has {current_stock:g} {medicine.quantity_unit} remaining."

    days_remaining = prediction["estimated_remaining_days"]
    if current_stock > 0 and days_remaining is not None and days_remaining <= REFILL_NOTICE_WINDOW_DAYS:
        events["run_out_soon"] = (
            f"{medicine.name} is estimated to run out in about {days_remaining} days "
            f"({current_stock:g} {medicine.quantity_unit} remaining)."
        )

    days_until_refill = prediction["days_until_refill"]
    if (
        current_stock > medicine.low_stock_threshold
        and daily_consumption > 0
        and days_until_refill is not None
        and days_until_refill <= REFILL_NOTICE_WINDOW_DAYS
    ):
        events["refill_approaching"] = (
            f"Refill {medicine.name} soon; the stock threshold is expected in "
            f"about {days_until_refill} days."
        )
    return events


def sync_refill_notifications(database: Session, patient_id: UUID, on_date: date | None = None) -> None:
    today = on_date or date.today()
    medicines = database.query(Medicine).filter(Medicine.patient_id == patient_id).all()
    now = datetime.now(timezone.utc)

    for medicine in medicines:
        eligible = (
            medicine.archived_at is None
            and medicine.status == "active"
            and medicine.start_date <= today <= medicine.end_date
        )
        prediction = refill_prediction(medicine, today)
        events = _active_events(medicine, prediction) if eligible else {}
        active_keys = {f"{medicine.refill_cycle}:{event_type}" for event_type in events}
        notifications = database.query(RefillNotification).filter(
            RefillNotification.medicine_id == medicine.medicine_id,
        ).all()

        for notification in notifications:
            if notification.resolved_at is None and notification.event_key not in active_keys:
                notification.resolved_at = now

        for event_type, message in events.items():
            event_key = f"{medicine.refill_cycle}:{event_type}"
            notification = next(
                (item for item in notifications if item.event_key == event_key),
                None,
            )
            if notification is None:
                notification = RefillNotification(
                    patient_id=patient_id,
                    medicine_id=medicine.medicine_id,
                    event_type=event_type,
                    event_key=event_key,
                    message=message,
                    remaining_quantity=medicine.current_stock,
                    quantity_unit=medicine.quantity_unit,
                    expected_refill_date=date.fromisoformat(prediction["expected_refill_date"])
                    if prediction["expected_refill_date"]
                    else None,
                )
                database.add(notification)
                notifications.append(notification)
            else:
                if notification.resolved_at is not None:
                    notification.resolved_at = None
                    notification.is_read = False
                notification.message = message
                notification.remaining_quantity = medicine.current_stock
                notification.quantity_unit = medicine.quantity_unit
                notification.expected_refill_date = (
                    date.fromisoformat(prediction["expected_refill_date"])
                    if prediction["expected_refill_date"]
                    else None
                )

    database.commit()
