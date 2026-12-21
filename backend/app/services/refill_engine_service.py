from datetime import date, datetime, timedelta, timezone
import json
from sqlalchemy.orm import Session

from app.models import AdherenceRecord, DosageSchedule, Medicine, Notification, PatientProfile, User
from app.services.notification_service import notify_caregivers, send_notification


def compute_medicine_refill_prediction(db: Session, medicine: Medicine) -> dict:
    active_schedules = (
        db.query(DosageSchedule)
        .filter(DosageSchedule.medicine_id == medicine.id, DosageSchedule.is_active.is_(True))
        .all()
    )

    scheduled_doses_per_day = 0.0
    for sched in active_schedules:
        try:
            days = json.loads(sched.days_of_week_json or "[]")
        except Exception:
            days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
        fraction = max(len(days), 1) / 7.0
        scheduled_doses_per_day += fraction

    if scheduled_doses_per_day <= 0:
        scheduled_doses_per_day = 1.0

    scheduled_daily_consumption = round(scheduled_doses_per_day * medicine.quantity_per_dose, 3)

    # Factor in actual consumption & missed-dose history over last 14 days
    cutoff = datetime.now(timezone.utc) - timedelta(days=14)
    recent_records = (
        db.query(AdherenceRecord)
        .filter(
            AdherenceRecord.medicine_id == medicine.id,
            AdherenceRecord.recorded_at >= cutoff,
        )
        .all()
    )

    taken_count = sum(1 for r in recent_records if r.status == "taken")
    missed_count = sum(1 for r in recent_records if r.status == "missed")
    total_tracked = taken_count + missed_count

    if total_tracked >= 3:
        adherence_ratio = taken_count / total_tracked
        # Blend 70% scheduled + 30% adherence-adjusted rate (bounded so it never drops below 0.25x schedule)
        effective_factor = max(0.25, 0.7 + 0.3 * adherence_ratio) if missed_count > 0 else 1.0
        if adherence_ratio < 1.0:
            effective_factor = max(0.35, round(adherence_ratio, 3))
        avg_daily_consumption = round(scheduled_daily_consumption * effective_factor, 2)
    else:
        adherence_ratio = 1.0
        avg_daily_consumption = round(scheduled_daily_consumption, 2)

    avg_daily_consumption = max(avg_daily_consumption, 0.1)
    remaining_stock = round(max(medicine.current_stock, 0.0), 2)
    days_remaining = int(round(remaining_stock / avg_daily_consumption))
    if remaining_stock > 0 and days_remaining == 0 and (remaining_stock / avg_daily_consumption) > 0:
        days_remaining = 1

    today = date.today()
    estimated_depletion_date = today + timedelta(days=days_remaining)
    lead_days = max(medicine.low_stock_threshold_days, 1)
    recommended_refill_date = max(today, estimated_depletion_date - timedelta(days=lead_days))

    if remaining_stock <= 0:
        risk_level = "depleted"
        alert_message = (
            f"Your {medicine.disease_category} medicine ({medicine.name} {medicine.dosage}) is out of stock. "
            "Please arrange a refill immediately."
        )
    elif days_remaining <= 2:
        risk_level = "critical"
        alert_message = (
            f"Your {medicine.disease_category} medicine ({medicine.name} {medicine.dosage}) is expected "
            f"to finish in {days_remaining} day{'s' if days_remaining != 1 else ''}. Please arrange a refill."
        )
    elif days_remaining <= lead_days:
        risk_level = "low"
        alert_message = (
            f"Your {medicine.disease_category} medicine ({medicine.name} {medicine.dosage}) is expected "
            f"to finish in {days_remaining} days. Please arrange a refill."
        )
    else:
        risk_level = "healthy"
        alert_message = None

    return {
        "medicine_id": medicine.id,
        "medicine_name": medicine.name,
        "dosage": medicine.dosage,
        "disease_category": medicine.disease_category,
        "patient_profile_id": medicine.patient_profile_id,
        "initial_quantity": medicine.initial_quantity,
        "remaining_stock": remaining_stock,
        "quantity_per_dose": medicine.quantity_per_dose,
        "scheduled_daily_consumption": round(scheduled_daily_consumption, 2),
        "avg_daily_consumption": avg_daily_consumption,
        "recent_adherence_rate": round(adherence_ratio * 100, 1),
        "missed_doses_last_14d": missed_count,
        "days_remaining": days_remaining,
        "estimated_depletion_date": estimated_depletion_date.isoformat(),
        "recommended_refill_date": recommended_refill_date.isoformat(),
        "low_stock_threshold_days": lead_days,
        "needs_refill": risk_level in {"depleted", "critical", "low"},
        "risk_level": risk_level,
        "alert_message": alert_message,
    }


def evaluate_and_notify_low_stock(db: Session, medicine: Medicine) -> dict:
    prediction = compute_medicine_refill_prediction(db, medicine)
    if not prediction["needs_refill"]:
        return prediction

    # Avoid duplicate refill notifications for the same medicine within 12 hours
    recent_cutoff = datetime.now(timezone.utc) - timedelta(hours=12)
    existing = (
        db.query(Notification)
        .filter(
            Notification.medicine_id == medicine.id,
            Notification.category == "refill",
            Notification.created_at >= recent_cutoff,
        )
        .first()
    )
    if existing:
        return prediction

    profile = db.query(PatientProfile).filter(PatientProfile.id == medicine.patient_profile_id).first()
    if not profile:
        return prediction

    owner = db.query(User).filter(User.id == profile.owner_user_id).first()
    title = f"Low Stock Refill Alert: {medicine.name}"
    message = prediction["alert_message"] or f"{medicine.name} is running low."

    if owner:
        send_notification(
            db=db,
            user=owner,
            category="refill",
            title=title,
            message=message,
            patient_profile_id=profile.id,
            medicine_id=medicine.id,
            metadata={"days_remaining": prediction["days_remaining"], "risk_level": prediction["risk_level"]},
        )
    notify_caregivers(
        db=db,
        patient_profile=profile,
        category="refill",
        title=f"Caregiver Refill Alert ({profile.full_name}): {medicine.name}",
        message=message,
        medicine_id=medicine.id,
    )
    db.flush()
    return prediction
