from datetime import date, timedelta
from math import ceil


def calculate_refill(
    remaining_quantity: int,
    daily_consumption: float,
    reminder_days: int = 3,
    today: date | None = None
) -> dict:

    if isinstance(remaining_quantity, bool) or not isinstance(remaining_quantity, int):
        raise ValueError("Remaining quantity must be an integer.")

    if remaining_quantity < 0:
        raise ValueError("Remaining quantity cannot be negative.")

    if isinstance(daily_consumption, bool) or not isinstance(
        daily_consumption, (int, float)
    ):
        raise ValueError("Daily consumption must be numeric.")

    if not 0 < daily_consumption < float("inf"):
        raise ValueError("Daily consumption must be positive and finite.")

    if isinstance(reminder_days, bool) or not isinstance(reminder_days, int):
        raise ValueError("Reminder days must be an integer.")

    if reminder_days < 0:
        raise ValueError("Reminder days cannot be negative.")

    today = today or date.today()

    days_remaining = ceil(
        remaining_quantity / daily_consumption
    )

    estimated_runout_date = today + timedelta(
        days=days_remaining
    )

    recommended_refill_date = estimated_runout_date - timedelta(
        days=reminder_days
    )

    return {
        "remaining_quantity": remaining_quantity,
        "daily_consumption": daily_consumption,
        "days_remaining": days_remaining,
        "estimated_runout_date": estimated_runout_date.isoformat(),
        "recommended_refill_date": recommended_refill_date.isoformat(),
        "refill_alert": days_remaining <= reminder_days,
        "status": (
            "OUT_OF_STOCK"
            if remaining_quantity == 0
            else "REFILL_SOON"
            if days_remaining <= reminder_days
            else "SUFFICIENT_STOCK"
        )
    }
