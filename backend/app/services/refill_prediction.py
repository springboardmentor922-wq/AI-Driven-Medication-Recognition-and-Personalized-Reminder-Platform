import math
import re
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Iterable

from app.models.medication_history import MedicationHistory
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine


LOW_STOCK_DAYS = Decimal("7")
REFILL_REQUIRED_DAYS = Decimal("3")
_ZERO = Decimal("0")

_UNIT_ALIASES = {
    "tablet": "tablet", "tablets": "tablet", "tab": "tablet", "tabs": "tablet",
    "capsule": "capsule", "capsules": "capsule", "cap": "capsule", "caps": "capsule",
    "ml": "ml", "milliliter": "ml", "milliliters": "ml", "millilitre": "ml", "millilitres": "ml",
    "mg": "mg", "milligram": "mg", "milligrams": "mg",
    "mcg": "mcg", "microgram": "mcg", "micrograms": "mcg",
    "iu": "iu", "g": "g", "gram": "g", "grams": "g",
    "dose": "dose", "doses": "dose",
    "patch": "patch", "patches": "patch",
    "puff": "puff", "puffs": "puff",
    "drop": "drop", "drops": "drop",
    "sachet": "sachet", "sachets": "sachet",
    "unit": "unit", "units": "unit",
}
_DOSE_RE = re.compile(r"^\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)\s*$")


def normalize_unit(value: str | None) -> str | None:
    if not value:
        return None
    return _UNIT_ALIASES.get(value.strip().lower())


def parse_dose(value: str) -> tuple[Decimal, str] | None:
    match = _DOSE_RE.match(value or "")
    if not match:
        return None
    try:
        amount = Decimal(match.group(1).replace(",", "."))
    except Exception:
        return None
    unit = normalize_unit(match.group(2))
    if amount <= _ZERO or unit is None:
        return None
    return amount, unit


def _schedule_days_per_week(schedule: MedicationSchedule) -> int:
    if schedule.repeat_type == "daily":
        return 7
    if schedule.repeat_type == "selected_days":
        return len(set(schedule.repeat_days or []))
    return 0


def _is_active_today(schedule: MedicationSchedule, today: date) -> bool:
    return (
        schedule.is_active
        and schedule.start_date <= today
        and (schedule.end_date is None or schedule.end_date >= today)
        and _schedule_days_per_week(schedule) > 0
    )


def predict_medicine_refill(
    medicine: Medicine,
    schedules: Iterable[MedicationSchedule],
    histories: Iterable[MedicationHistory],
    *,
    now: datetime | None = None,
) -> dict[str, object]:
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None or current.utcoffset() is None:
        raise ValueError("Refill prediction time must be timezone-aware.")
    today = current.astimezone().date()
    stock_unit = normalize_unit(medicine.quantity_unit)
    starting_quantity = Decimal(medicine.total_quantity)
    quantity_anchor = medicine.quantity_updated_at
    if quantity_anchor.tzinfo is None or quantity_anchor.utcoffset() is None:
        quantity_anchor = quantity_anchor.replace(tzinfo=timezone.utc)

    taken_total = _ZERO
    taken_recent = _ZERO
    missed_count = 0
    recent_start = current - timedelta(days=30)
    data_complete = True
    for history in histories:
        event_at = history.action_at
        if event_at is None:
            continue
        if event_at.tzinfo is None or event_at.utcoffset() is None:
            event_at = event_at.replace(tzinfo=timezone.utc)
        if event_at <= quantity_anchor or event_at > current:
            continue
        if history.status == "missed":
            missed_count += 1
        if history.status != "taken":
            continue
        parsed = parse_dose(history.dosage_snapshot)
        if parsed is None or stock_unit is None or parsed[1] != stock_unit:
            data_complete = False
            continue
        taken_total += parsed[0]
        if event_at >= recent_start:
            taken_recent += parsed[0]

    available = max(_ZERO, starting_quantity - taken_total)
    relevant_schedules = [
        schedule for schedule in schedules
        if schedule.medicine_id == medicine.id and _is_active_today(schedule, today)
    ]
    daily_consumption = _ZERO
    schedule_data_complete = True
    for schedule in relevant_schedules:
        parsed = parse_dose(schedule.dosage_per_dose)
        if parsed is None or stock_unit is None or parsed[1] != stock_unit:
            schedule_data_complete = False
            continue
        daily_consumption += (
            parsed[0]
            * Decimal(len(schedule.scheduled_times))
            * Decimal(_schedule_days_per_week(schedule))
            / Decimal(7)
        )

    base: dict[str, object] = {
        "medicine_id": medicine.id,
        "medicine_name": medicine.medicine_name,
        "is_active": medicine.is_active,
        "quantity_as_of": quantity_anchor,
        "starting_quantity": starting_quantity,
        "quantity_unit": stock_unit,
        "available_quantity": available if stock_unit and data_complete else None,
        "confirmed_consumed_quantity": taken_total,
        "confirmed_consumption_last_30_days": taken_recent,
        "missed_doses_since_quantity_update": missed_count,
        "estimated_daily_consumption": None,
        "remaining_days": None,
        "estimated_depletion_date": None,
        "refill_status": "unavailable",
        "prediction_note": None,
    }

    if not medicine.is_active:
        base["refill_status"] = "discontinued"
        base["prediction_note"] = "Discontinued medicine; no future use is projected."
        return base
    if stock_unit is None:
        base["prediction_note"] = "Set the stock unit to calculate available supply."
        return base
    if not data_complete:
        base["available_quantity"] = None
        base["prediction_note"] = "Some confirmed doses have an unreadable or incompatible unit."
        return base
    if available <= _ZERO:
        base["remaining_days"] = 0.0
        base["estimated_depletion_date"] = today
        base["refill_status"] = "out_of_stock"
        base["prediction_note"] = "No estimated stock remains. Refill is needed now."
        return base
    if not relevant_schedules:
        base["prediction_note"] = "No active schedule applies today."
        return base
    if not schedule_data_complete or daily_consumption <= _ZERO:
        base["prediction_note"] = "An active schedule has a missing or incompatible dose unit."
        return base

    remaining_days = available / daily_consumption
    base["estimated_daily_consumption"] = daily_consumption
    base["remaining_days"] = float(remaining_days)
    base["estimated_depletion_date"] = today + timedelta(days=math.ceil(float(remaining_days)))
    if remaining_days <= REFILL_REQUIRED_DAYS:
        base["refill_status"] = "refill_required"
    elif remaining_days <= LOW_STOCK_DAYS:
        base["refill_status"] = "running_low"
    else:
        base["refill_status"] = "sufficient_stock"
    base["prediction_note"] = (
        "Future use is estimated from the active prescribed schedule. "
        "Only confirmed taken doses reduce available stock; missed, pending, "
        "and snoozed doses do not."
    )
    return base
