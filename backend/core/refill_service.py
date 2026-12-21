
import math
from datetime import timedelta

from django.db.models import Sum
from django.utils import timezone

from .models import Medicine, DosageSchedule, StockTransaction


def get_medicine_refill_prediction(medicine, today=None):
    """
    Calculate stock consumption and refill prediction for one medicine.

    Actual consumption is calculated from taken-dose stock transactions
    in the recent 30-day period.

    If no recent consumption exists, prescribed daily consumption
    from active dosage schedules is used as a fallback.
    """

    if today is None:
        today = timezone.localdate()

    # -------------------------------------------------
    # 1. Find currently active dosage schedules
    # -------------------------------------------------

    schedules = DosageSchedule.objects.filter(
        medicine=medicine,
        is_active=True,
        start_date__lte=today
    ).filter(
        end_date__isnull=True
    ) | DosageSchedule.objects.filter(
        medicine=medicine,
        is_active=True,
        start_date__lte=today,
        end_date__gte=today
    )

    prescribed_daily_consumption = 0

    for schedule in schedules:
        times = schedule.times or []

        # Count unique scheduled times.
        daily_doses = len(set(times))

        prescribed_daily_consumption += (
            daily_doses * schedule.quantity_per_dose
        )

    # -------------------------------------------------
    # 2. Calculate actual consumption over recent days
    # -------------------------------------------------

    window_start = today - timedelta(days=29)

    consumption_transactions = StockTransaction.objects.filter(
        medicine=medicine,
        transaction_type="consumption",
        created_at__date__gte=window_start,
        created_at__date__lte=today
    )

    total_consumed = (
        consumption_transactions.aggregate(
            total=Sum("quantity")
        )["total"] or 0
    )

    first_transaction = consumption_transactions.order_by(
        "created_at"
    ).first()

    if first_transaction:
        first_consumption_date = timezone.localtime(
            first_transaction.created_at
        ).date()

        observation_days = max(
            1,
            (today - first_consumption_date).days + 1
        )

        observation_days = min(observation_days, 30)

        actual_daily_consumption = (
            total_consumed / observation_days
        )
    else:
        actual_daily_consumption = 0

    # -------------------------------------------------
    # 3. Select consumption rate
    # -------------------------------------------------

    if actual_daily_consumption > 0:
        average_daily_consumption = actual_daily_consumption
        consumption_basis = "actual"
    elif prescribed_daily_consumption > 0:
        average_daily_consumption = prescribed_daily_consumption
        consumption_basis = "prescribed"
    else:
        average_daily_consumption = 0
        consumption_basis = "unavailable"

    # -------------------------------------------------
    # 4. Calculate depletion and refill dates
    # -------------------------------------------------

    remaining_stock = medicine.stock_quantity

    if average_daily_consumption > 0:

        days_remaining = math.ceil(
            remaining_stock / average_daily_consumption
        )

        estimated_depletion_date = (
            today + timedelta(days=days_remaining)
        )

        recommended_refill_date = (
            estimated_depletion_date
            - timedelta(days=medicine.refill_reminder_days)
        )

        prediction_available = True

    else:
        days_remaining = None
        estimated_depletion_date = None
        recommended_refill_date = None
        prediction_available = False

    # -------------------------------------------------
    # 5. Low-stock status
    # -------------------------------------------------

    low_stock = (
        remaining_stock <= medicine.low_stock_threshold
    )

    return {
        "medicine_id": medicine.id,
        "medicine_name": medicine.name,
        "strength": medicine.strength,
        "form": medicine.form,

        "remaining_stock": remaining_stock,
        "low_stock_threshold": medicine.low_stock_threshold,

        "prescribed_daily_consumption": prescribed_daily_consumption,
        "actual_daily_consumption": round(
            actual_daily_consumption, 2
        ),

        "average_daily_consumption": round(
            average_daily_consumption, 2
        ),

        "consumption_basis": consumption_basis,

        "days_remaining": days_remaining,
        "estimated_depletion_date": estimated_depletion_date,
        "recommended_refill_date": recommended_refill_date,

        "refill_reminder_days": medicine.refill_reminder_days,

        "low_stock": low_stock,
        "prediction_available": prediction_available,
    }


def get_user_refill_predictions(user):
    """
    Return refill predictions for all active medicines
    belonging to the authenticated user.
    """

    today = timezone.localdate()

    medicines = Medicine.objects.filter(
        owner=user,
        is_active=True
    ).order_by("name")

    predictions = []

    for medicine in medicines:
        predictions.append(
            get_medicine_refill_prediction(
                medicine=medicine,
                today=today
            )
        )

    return predictions
