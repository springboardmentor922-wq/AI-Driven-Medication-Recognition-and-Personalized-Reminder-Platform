"""
Refill prediction: ONE calculation used by the API, the dashboards and the alerts.

It walks forward through the real dose calendar (every schedule time, tablets per
dose, daily / alternate / weekday frequency, course end date) and finds the first
day on which the tablets in hand cannot cover a dose.
"""
from datetime import date, timedelta

LOW_DAYS = 7        # "Low" when stock runs out within this many days
CRITICAL_DAYS = 3   # "Critical" when it runs out within this many days
LEAD_DAYS = 5       # recommend buying this many days before running out
HORIZON = 366


def start_of(med):
    try:
        return date.fromisoformat(med.startDate) if med.startDate else None
    except ValueError:
        return None


def is_due_on(med, day):
    """Same rules as the frontend's isDueOn()."""
    start = start_of(med)
    if start:
        number = (day - start).days + 1
        if number < 1 or (med.durationDays and number > med.durationDays):
            return False
    freq = med.frequency or "daily"
    if freq == "alternate":
        return (day - start).days % 2 == 0 if start else True
    if freq.startswith("days:"):
        wanted = [int(x) for x in freq[5:].split(",") if x.strip()]
        return (day.weekday() + 1) % 7 in wanted   # PillSync: 0 = Sunday
    return True


def predict(med, schedules, today, recorded_today=(), records=()):
    """
    schedules       : MedicationSchedule rows of this medicine
    recorded_today  : ids of schedules already marked Taken/Missed today
    records         : DoseHistory rows of the last 30 days (for the adherence pace)
    """
    form = getattr(med, "form", None) or "Tablet"
    one = {"Syrup": "ml", "Drops": "drop", "Injection": "unit", "Inhaler": "puff", "Capsule": "capsule"}.get(form, "tablet")
    stock = max(med.stock or 0, 0)
    doses = [(s.id, max(1, s.tablets_per_dose or 1)) for s in schedules]
    per_day = sum(t for _, t in doses)
    freq = med.frequency or "daily"
    if freq == "alternate":
        rate = 0.5
    elif freq.startswith("days:"):
        rate = len([x for x in freq[5:].split(",") if x.strip()]) / 7
    else:
        rate = 1
    average = round(per_day * rate, 2)

    start = start_of(med)
    course_end = (
        start + timedelta(days=med.durationDays - 1)
        if start and med.durationDays else None
    )
    completed = bool(course_end and course_end < today)

    remaining, needed, stockout = stock, 0, None
    for offset in range(HORIZON):
        day = today + timedelta(days=offset)
        if course_end and day > course_end:
            break
        if not is_due_on(med, day):
            continue
        for schedule_id, tablets in doses:
            if offset == 0 and schedule_id in recorded_today:
                continue
            needed += tablets
            if stockout is None:
                if remaining < tablets:
                    stockout = day
                else:
                    remaining -= tablets

    days = (stockout - today).days if stockout else None
    shortfall = max(0, needed - stock) if course_end else None

    if completed:
        level = "Completed"
    elif stockout is None:
        level = "Normal"      # enough for the whole course (or over a year)
    elif stock < min((t for _, t in doses), default=1):
        level = "Out"
    elif days <= CRITICAL_DAYS:
        level = "Critical"
    elif days <= LOW_DAYS:
        level = "Low"
    else:
        level = "Normal"

    refill_by = max(today, stockout - timedelta(days=LEAD_DAYS)) if stockout and not completed else None

    # If some doses are usually missed, the tablets last longer than the schedule says.
    taken = sum(1 for r in records if r.status == "Taken")
    missed = sum(1 for r in records if r.status == "Missed")
    pace = taken / (taken + missed) if taken + missed >= 5 else None
    likely = None
    if stockout and pace and pace < 1 and not completed:
        likely = today + timedelta(days=min(HORIZON, round(days / pace)))

    unit = one if one == "ml" or stock == 1 else one + "s"
    if level == "Completed":
        message = "Course completed."
    elif level == "Out":
        message = f"Not enough for the next dose ({stock} {unit} left). Refill now."
    elif stockout is None:
        message = "Enough to finish the course." if course_end else "Stock lasts more than a year."
    elif days == 0:
        message = f"{stock} {unit} left: you run short today. Refill now."
    else:
        message = (
            f"{stock} {unit} left: enough for {days} day{'s' if days != 1 else ''}. "
            f"Runs short on {stockout.strftime('%d %b')}"
            + (f" ({shortfall} more needed to finish the course)." if shortfall else ".")
        )

    if form == "Ointment":
        level, stockout, days, shortfall, refill_by, likely = "Normal", None, None, None, None, None
        message = "Stock is not counted for ointments and creams."

    iso = lambda d: d.isoformat() if d else None
    return {
        "current_stock": stock,
        "stock": stock,
        "tablets_per_dose": doses[0][1] if doses else 1,
        "doses_per_day": len(doses),
        "frequency": freq,
        "average_daily_consumption": average,
        "estimated_daily_usage": average,
        "estimated_runout_date": iso(stockout),
        "days_remaining": days,
        "estimated_days_remaining": days,
        "recommended_refill_date": iso(refill_by),
        "estimated_refill_date": iso(refill_by),
        "likely_runout_date": iso(likely),
        "tablets_needed_for_course": needed if course_end else None,
        "shortfall": shortfall,
        "taken_doses_last_30_days": taken,
        "missed_doses_last_30_days": missed,
        "alert_level": level,
        "refill_needed": level in ("Out", "Critical", "Low"),
        "message": message,
    }