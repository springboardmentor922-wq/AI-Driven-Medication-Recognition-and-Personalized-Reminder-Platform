from datetime import date, timedelta


def compute_refill_prediction(medication, dose_logs=None, threshold_days=5):
    """
    AI Refill Prediction Engine:
    Calculates remaining stock, scheduled vs. adherence-adjusted daily consumption,
    estimated depletion date, recommended refill date, and risk level.
    """
    qty_per_dose = max(float(medication.qty_per_dose or 1.0), 0.25)
    freq_per_day = max(int(medication.frequency_per_day or 1), 1)
    scheduled_daily = qty_per_dose * freq_per_day
    remaining = max(float(medication.remaining_stock or 0.0), 0.0)
    initial = max(float(medication.initial_quantity or remaining or 1.0), 1.0)

    # Calculate adherence factor over logged history (blended 70% schedule / 30% observed rate)
    adherence_factor = 1.0
    if dose_logs:
        relevant = [d for d in dose_logs if d.medication_id == medication.id and d.status in ("taken", "missed")]
        if len(relevant) >= 4:
            taken_count = sum(1 for d in relevant if d.status == "taken")
            observed_rate = taken_count / len(relevant)
            adherence_factor = 0.7 + 0.3 * max(0.4, min(observed_rate, 1.15))

    avg_daily_consumption = round(scheduled_daily * adherence_factor, 2)
    effective_daily = max(avg_daily_consumption, 0.1)

    days_remaining = round(remaining / effective_daily, 1)
    days_int = int(round(days_remaining))
    today = date.today()
    depletion_date = today + timedelta(days=max(days_int, 0))
    lead_days = int(medication.lead_time_days or threshold_days or 5)
    recommended_refill_date = depletion_date - timedelta(days=lead_days)
    if recommended_refill_date < today:
        recommended_refill_date = today

    if days_remaining <= lead_days:
        urgency = "critical"
        status_label = "Refill Now"
    elif days_remaining <= lead_days + 5:
        urgency = "warning"
        status_label = "Refill Soon"
    else:
        urgency = "nominal"
        status_label = "Stock Healthy"

    stock_percent = min(100, max(0, round((remaining / initial) * 100)))

    # Prescription expiry status check
    expiry_days_left = None
    expiry_status = "valid"
    if medication.prescription_expiry:
        try:
            exp_date = date.fromisoformat(str(medication.prescription_expiry).strip()[:10])
            expiry_days_left = (exp_date - today).days
            if expiry_days_left < 0:
                expiry_status = "expired"
            elif expiry_days_left <= 30:
                expiry_status = "expiring_soon"
        except ValueError:
            expiry_days_left = None
            expiry_status = "valid"

    return {
        "remaining_stock": round(remaining, 1),
        "initial_quantity": round(initial, 1),
        "scheduled_daily_consumption": round(scheduled_daily, 2),
        "avg_daily_consumption": avg_daily_consumption,
        "days_remaining": days_remaining,
        "estimated_depletion_date": depletion_date.isoformat(),
        "recommended_refill_date": recommended_refill_date.isoformat(),
        "lead_time_days": lead_days,
        "urgency": urgency,
        "status_label": status_label,
        "stock_percent": stock_percent,
        "expiry_days_left": expiry_days_left,
        "expiry_status": expiry_status,
    }
