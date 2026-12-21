import logging
from datetime import timedelta
from celery import shared_task
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from .models import ScheduledDose
from .services import generate_today_and_tomorrow
from .notification_service import (
    notify_dose_reminder,
    notify_dose_missed,
    notify_snoozed_dose,
)
from .models import Medicine, StockTransaction

from .refill_service import get_medicine_refill_prediction

from .notification_service import (
    notify_patient_and_active_caregivers_about_medicine,
)

logger = logging.getLogger(__name__)

@shared_task
def generate_upcoming_doses():
    return generate_today_and_tomorrow()


@shared_task
def process_dose_notifications():
    now = timezone.now()
    reminder_cutoff = now - timedelta(minutes=30)
    missed_cutoff = now - timedelta(hours=24)

    eligible_doses = (
        Q(
            due_at__lte=now,
            due_at__gt=reminder_cutoff,
            reminder_sent_at__isnull=True,
        )
        | Q(
            due_at__lte=reminder_cutoff,
            due_at__gte=missed_cutoff,
            missed_notified_at__isnull=True,
        )
        | Q(
            snoozed_until__lte=now,
            snoozed_until__isnull=False,
        )
    )

    dose_ids = list(
        ScheduledDose.objects.filter(
            status="pending"
        )
        .filter(eligible_doses)
        .order_by("due_at")
        .values_list("id", flat=True)[:500]
    )

    processed = 0

    for dose_id in dose_ids:
        with transaction.atomic():
            dose = (
                ScheduledDose.objects
                .select_for_update()
                .select_related("schedule__medicine")
                .filter(pk=dose_id, status="pending")
                .first()
            )

            if dose is None:
                continue

            current_time = timezone.now()

            # Send an expired snoozed reminder.
            if (
                dose.snoozed_until
                and dose.snoozed_until <= current_time
            ):
                notify_snoozed_dose(dose)
                dose.snoozed_until = None
                dose.save(update_fields=["snoozed_until"])

            # Send original reminder only within its 30-minute window.
            if (
                dose.due_at <= current_time
                and dose.due_at > current_time - timedelta(minutes=30)
                and dose.reminder_sent_at is None
            ):
                notify_dose_reminder(dose)
                dose.reminder_sent_at = current_time
                dose.save(update_fields=["reminder_sent_at"])

            # Send missed-dose notification after 30 minutes,
            # but do not generate a backlog older than 24 hours.
            if (
                dose.due_at <= current_time - timedelta(minutes=30)
                and dose.due_at >= current_time - timedelta(hours=24)
                and dose.missed_notified_at is None
            ):
                notify_dose_missed(dose)
                dose.missed_notified_at = current_time
                dose.save(update_fields=["missed_notified_at"])

            processed += 1

    return {"processed_doses": processed}

@shared_task
def process_refill_notifications():
    """
    Monitor active medicines and notify patients/caregivers
    about low stock and upcoming medicine depletion.
    """

    medicines = Medicine.objects.filter(
        is_active=True
    ).select_related("owner").order_by("id")

    processed = 0
    low_stock_alerts = 0
    refill_alerts = 0
    errors = 0

    today = timezone.localdate()

    for medicine in medicines:
        try:
            prediction = get_medicine_refill_prediction(
                medicine=medicine,
                today=today,
            )

            # -----------------------------------------
            # 1. LOW STOCK ALERT
            # -----------------------------------------

            if medicine.stock_quantity <= medicine.low_stock_threshold:

                # A new refill or manual adjustment starts
                # a new low-stock notification episode.
                episode_transaction_id = (
                    StockTransaction.objects.filter(
                        medicine=medicine,
                        transaction_type__in=[
                            "initial",
                            "refill",
                            "adjustment",
                        ],
                    )
                    .order_by("-created_at")
                    .values_list("id", flat=True)
                    .first()
                )

                episode_reference = (
                    f"episode:{episode_transaction_id}"
                    if episode_transaction_id
                    else "episode:baseline"
                )

                notify_patient_and_active_caregivers_about_medicine(
                    medicine=medicine,
                    notification_type="low_stock",
                    title="Low Medicine Stock",
                    message=(
                        f"Your {medicine.name} stock is running low. "
                        f"Only {medicine.stock_quantity} units remain. "
                        f"Please arrange a refill."
                    ),
                    dedupe_reference=episode_reference,
                    data={
                        "alert_type": "low_stock",
                        "remaining_stock": medicine.stock_quantity,
                        "low_stock_threshold": medicine.low_stock_threshold,
                    },
                )

                low_stock_alerts += 1

            # -----------------------------------------
            # 2. UPCOMING REFILL REMINDER
            # -----------------------------------------

            if (
                prediction["prediction_available"]
                and prediction["days_remaining"] is not None
                and prediction["days_remaining"]
                <= medicine.refill_reminder_days
            ):

                depletion_date = prediction[
                    "estimated_depletion_date"
                ]

                depletion_reference = (
                    depletion_date.isoformat()
                    if depletion_date
                    else "unknown"
                )

                notify_patient_and_active_caregivers_about_medicine(
                    medicine=medicine,
                    notification_type="refill_reminder",
                    title="Medicine Refill Reminder",
                    message=(
                        f"Your {medicine.name} stock is estimated "
                        f"to last approximately "
                        f"{prediction['days_remaining']} more days. "
                        f"Please refill it in advance."
                    ),
                    dedupe_reference=(
                        f"depletion:{depletion_reference}"
                    ),
                    data={
                        "alert_type": "refill_reminder",
                        "days_remaining": prediction["days_remaining"],
                        "estimated_depletion_date": depletion_reference,
                        "recommended_refill_date": (
                            prediction["recommended_refill_date"].isoformat()
                            if prediction["recommended_refill_date"]
                            else None
                        ),
                        "average_daily_consumption": (
                            prediction["average_daily_consumption"]
                        ),
                    },
                )

                refill_alerts += 1

            processed += 1

        except Exception:
            errors += 1
            logger.exception(
                "Refill notification processing failed for medicine %s",
                medicine.id,
            )

    return {
        "processed_medicines": processed,
        "low_stock_alerts_checked": low_stock_alerts,
        "refill_alerts_checked": refill_alerts,
        "errors": errors,
    }
