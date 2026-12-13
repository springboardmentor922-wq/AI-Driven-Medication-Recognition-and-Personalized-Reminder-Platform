from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.models.medication_dose_history import MedicationDoseHistory


router = APIRouter(
    prefix="/api/analytics",
    tags=["Medication Analytics"],
)


def _bucket_key(value, period):
    if period == "daily":
        return value.strftime("%Y-%m-%d")

    if period == "weekly":
        monday = value.date() - timedelta(days=value.weekday())
        return monday.isoformat()

    return value.strftime("%Y-%m")


def _bucket_label(key, period):
    if period == "daily":
        return datetime.strptime(key, "%Y-%m-%d").strftime("%d %b")

    if period == "weekly":
        return "Week of " + datetime.strptime(key, "%Y-%m-%d").strftime("%d %b")

    return datetime.strptime(key, "%Y-%m").strftime("%b %Y")


def _time_period(value):
    hour = value.hour

    if 5 <= hour < 12:
        return "Morning"

    if 12 <= hour < 17:
        return "Afternoon"

    if 17 <= hour < 21:
        return "Evening"

    return "Night"


def _percentage(numerator, denominator):
    if denominator <= 0:
        return 0

    return round((numerator / denominator) * 100, 1)


def _build_analytics_response(
    db: Session,
    patient_user_id: int,
    days: int,
    period: str,
    subject_name: str = "You",
):
    """Build analytics for one patient user using recorded dose history."""

    now = datetime.now(timezone.utc)
    start_at = now - timedelta(days=days - 1)

    records = (
        db.query(MedicationDoseHistory)
        .filter(
            MedicationDoseHistory.patient_id == patient_user_id,
            MedicationDoseHistory.scheduled_for >= start_at,
            MedicationDoseHistory.scheduled_for <= now,
        )
        .order_by(MedicationDoseHistory.scheduled_for.asc())
        .all()
    )

    counts = {
        "taken": 0,
        "missed": 0,
        "pending": 0,
        "snoozed": 0,
    }

    for record in records:
        if record.status in counts:
            counts[record.status] += 1

    taken = counts["taken"]
    missed = counts["missed"]
    completed = taken + missed

    on_time = 0
    for record in records:
        if record.status != "taken" or not record.actual_action_at:
            continue

        if record.actual_action_at <= (
            record.scheduled_for + timedelta(minutes=30)
        ):
            on_time += 1

    # Trend buckets
    bucket_data = defaultdict(
        lambda: {"taken": 0, "missed": 0, "pending": 0, "snoozed": 0}
    )

    for record in records:
        key = _bucket_key(record.scheduled_for, period)

        if record.status in bucket_data[key]:
            bucket_data[key][record.status] += 1

    trend = []
    for key in sorted(bucket_data):
        item = bucket_data[key]
        denominator = item["taken"] + item["missed"]

        trend.append({
            "period": key,
            "label": _bucket_label(key, period),
            "taken": item["taken"],
            "missed": item["missed"],
            "pending": item["pending"],
            "snoozed": item["snoozed"],
            "adherence": _percentage(item["taken"], denominator),
        })

    # Medication breakdown
    medication_data = defaultdict(
        lambda: {"taken": 0, "missed": 0, "snoozed": 0}
    )

    for record in records:
        name = record.medication_name or "Unknown medication"

        if record.status in medication_data[name]:
            medication_data[name][record.status] += 1

    medication_breakdown = []

    for name, item in medication_data.items():
        denominator = item["taken"] + item["missed"]

        medication_breakdown.append({
            "medication_name": name,
            "taken": item["taken"],
            "missed": item["missed"],
            "snoozed": item["snoozed"],
            "adherence": _percentage(item["taken"], denominator),
            "eligible": denominator,
        })

    medication_breakdown.sort(
        key=lambda item: (
            item["adherence"],
            item["eligible"],
            item["medication_name"],
        ),
        reverse=True,
    )

    # Time-of-day breakdown
    time_data = {
        name: {"taken": 0, "missed": 0, "snoozed": 0}
        for name in ("Morning", "Afternoon", "Evening", "Night")
    }

    for record in records:
        name = _time_period(record.scheduled_for)

        if record.status in time_data[name]:
            time_data[name][record.status] += 1

    time_breakdown = []

    for name, item in time_data.items():
        denominator = item["taken"] + item["missed"]

        time_breakdown.append({
            "period": name,
            "taken": item["taken"],
            "missed": item["missed"],
            "snoozed": item["snoozed"],
            "eligible": denominator,
            "adherence": _percentage(item["taken"], denominator),
        })

    # Data-backed insights
    insights = []

    ranked_medications = [
        item for item in medication_breakdown if item["eligible"] > 0
    ]

    if ranked_medications:
        best = max(
            ranked_medications,
            key=lambda item: (
                item["adherence"],
                item["eligible"],
            ),
        )

        worst = min(
            ranked_medications,
            key=lambda item: (
                item["adherence"],
                -item["eligible"],
            ),
        )

        insights.append({
            "type": "positive",
            "title": "Most consistent medication",
            "message": (
                f"{best['medication_name']} has "
                f"{best['adherence']}% adherence."
            ),
        })

        if worst["missed"] > 0:
            insights.append({
                "type": "attention",
                "title": "Medication needing attention",
                "message": (
                    f"{worst['medication_name']} has "
                    f"{worst['missed']} missed dose(s)."
                ),
            })

    if missed > 0:
        if subject_name == "You":
            missed_message = (
                f"You have {missed} missed dose(s) in this period. "
                "Consider reviewing your reminder routine."
            )
        else:
            missed_message = (
                f"{subject_name} has {missed} missed dose(s) in this period. "
                "Consider reviewing the reminder routine together."
            )

        insights.append({
            "type": "attention",
            "title": "Missed doses",
            "message": missed_message,
        })

    if not insights:
        if subject_name == "You":
            neutral_title = "Your progress will appear here"
            neutral_message = (
                "Record medication doses to receive personalized "
                "consistency insights."
            )
        else:
            neutral_title = "Patient progress will appear here"
            neutral_message = (
                "Recorded medication doses will generate consistency "
                "insights for this patient."
            )

        insights.append({
            "type": "neutral",
            "title": neutral_title,
            "message": neutral_message,
        })

    return {
        "period_type": period,
        "days": days,
        "start_date": start_at.date().isoformat(),
        "end_date": now.date().isoformat(),
        "kpis": {
            "adherence_rate": _percentage(taken, completed),
            "total_taken": taken,
            "total_missed": missed,
            "on_time_rate": _percentage(on_time, taken),
            "on_time_taken": on_time,
            "completed_doses": completed,
            "pending_doses": counts["pending"],
            "snoozed_doses": counts["snoozed"],
            "total_records": len(records),
        },
        "status_breakdown": counts,
        "trend": trend,
        "medication_breakdown": medication_breakdown,
        "time_breakdown": time_breakdown,
        "insights": insights,
    }


@router.get("/")
def get_patient_analytics(
    days: int = Query(default=30, ge=7, le=365),
    period: str = Query(default="daily", pattern="^(daily|weekly|monthly)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "patient":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patient accounts can access medication analytics.",
        )

    return _build_analytics_response(
        db=db,
        patient_user_id=current_user.id,
        days=days,
        period=period,
        subject_name="You",
    )
