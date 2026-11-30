from decimal import Decimal
import math
from django.db import transaction

from apps.caregivers.models import CaregiverAssignment
from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.stock.models import MedicineStock, StockAdjustment

FREQUENCY_DAILY_MULTIPLIER = {
    "daily": Decimal("1"),
    "alternate_days": Decimal("0.5"),
    "weekly": Decimal("1") / Decimal("7"),
    "as_needed": Decimal("0"),
}

REFILL_THRESHOLD_DAYS = 2


def compute_daily_consumption(medicine) -> Decimal:
    """Calculate expected daily units consumed based on active schedules."""
    if medicine.status != "active":
        return Decimal("0")
    total = Decimal("0")
    for sched in medicine.schedules.filter(is_active=True):
        multiplier = FREQUENCY_DAILY_MULTIPLIER.get(sched.frequency, Decimal("1"))
        total += Decimal(sched.units_per_dose) * multiplier
    return total


def compute_stock_metrics(stock: MedicineStock) -> dict:
    """Return daily consumption, estimated days remaining, and two-day refill flag."""
    daily_consumption = compute_daily_consumption(stock.medicine)
    qty = Decimal(stock.quantity_remaining)
    if daily_consumption > 0:
        days_exact = float(qty / daily_consumption)
        estimated_days = round(days_exact, 1)
        estimated_days_floor = math.floor(days_exact)
        needs_refill = days_exact <= REFILL_THRESHOLD_DAYS
    else:
        estimated_days = None
        estimated_days_floor = None
        needs_refill = qty <= 0

    if qty <= 0:
        refill_status = "Out of Stock"
    elif needs_refill:
        refill_status = "Refill Needed"
    else:
        refill_status = "Adequate"

    return {
        "daily_consumption": float(round(daily_consumption, 2)),
        "estimated_days_remaining": estimated_days,
        "estimated_days_floor": estimated_days_floor,
        "needs_refill": needs_refill,
        "refill_status": refill_status,
    }


def notify_if_low_stock(stock: MedicineStock) -> None:
    """Send refill alerts to the patient and assigned caregivers when <= 2 days remain."""
    metrics = compute_stock_metrics(stock)
    if not metrics["needs_refill"]:
        return

    med = stock.medicine
    patient = med.patient
    days_label = (
        f"{metrics['estimated_days_remaining']} days"
        if metrics["estimated_days_remaining"] is not None
        else "0 days"
    )
    if getattr(patient, "low_stock_alerts", True):
        create_notification(
            user=patient.user,
            notification_type=Notification.LOW_STOCK,
            message=(
                f"Low stock alert: {med.medicine_name} ({med.strength}) has "
                f"{float(stock.quantity_remaining):g} {stock.unit} remaining (~{days_label} left)."
            ),
            related_url="/patient/stock",
            dedupe_key=f"low_stock_med_{med.id}",
        )

    assignments = CaregiverAssignment.objects.filter(
        patient=patient,
        status=CaregiverAssignment.ACTIVE,
    ).select_related("caregiver__user")
    for assignment in assignments:
        if getattr(assignment.caregiver, "low_stock_alerts", True):
            create_notification(
                user=assignment.caregiver.user,
                notification_type=Notification.LOW_STOCK,
                message=(
                    f"Refill needed for {patient.user.name}: {med.medicine_name} ({med.strength}) "
                    f"has {float(stock.quantity_remaining):g} {stock.unit} remaining (~{days_label} left)."
                ),
                related_url="/caregiver/stock",
                dedupe_key=f"low_stock_med_{med.id}_cg_{assignment.caregiver_id}",
            )


@transaction.atomic
def consume_stock_for_dose(medicine, units_per_dose: Decimal, user=None) -> MedicineStock:
    """Subtract stock only when a dose is recorded as taken."""
    stock, _ = MedicineStock.objects.select_for_update().get_or_create(
        medicine=medicine,
        defaults={"quantity_remaining": Decimal("0"), "unit": "tablets"},
    )
    deduct = min(Decimal(stock.quantity_remaining), Decimal(units_per_dose))
    if deduct > 0:
        stock.quantity_remaining = Decimal(stock.quantity_remaining) - deduct
        stock.save(update_fields=["quantity_remaining", "updated_at"])
        StockAdjustment.objects.create(
            stock=stock,
            delta=-deduct,
            reason="Dose recorded as taken",
            adjusted_by=user,
        )
    notify_if_low_stock(stock)
    return stock
