from collections import defaultdict
from datetime import date, timedelta
from django.utils import timezone

from apps.schedules.models import DoseRecord


def calculate_adherence_report(
    *,
    patient_ids: list[int],
    start_date: date,
    end_date: date,
    group_by: str = "daily",
) -> dict:
    """
    Calculate adherence summary and breakdown for the selected period.
    Adherence percentage = (Doses taken / Total doses scheduled) * 100
    Pending doses are tracked separately and not treated as missed before cutoff.
    """
    records = (
        DoseRecord.objects.filter(
            schedule__medicine__patient_id__in=patient_ids,
            scheduled_for__gte=start_date,
            scheduled_for__lte=end_date,
        )
        .select_related("schedule__medicine", "schedule__medicine__patient__user")
        .order_by("scheduled_for", "scheduled_datetime")
    )

    total_scheduled = records.count()
    taken_count = records.filter(status=DoseRecord.TAKEN).count()
    missed_count = records.filter(status=DoseRecord.MISSED).count()
    pending_count = records.filter(status=DoseRecord.PENDING).count()

    adherence_pct = round((taken_count / total_scheduled) * 100, 1) if total_scheduled > 0 else 0.0

    buckets = defaultdict(lambda: {"scheduled": 0, "taken": 0, "missed": 0, "pending": 0})
    for rec in records:
        if group_by == "weekly":
            week_start = rec.scheduled_for - timedelta(days=rec.scheduled_for.weekday())
            key = week_start.isoformat()
        elif group_by == "monthly":
            key = rec.scheduled_for.strftime("%Y-%m")
        else:
            key = rec.scheduled_for.isoformat()

        buckets[key]["scheduled"] += 1
        buckets[key][rec.status] += 1

    trends = []
    for period_key in sorted(buckets.keys()):
        b = buckets[period_key]
        pct = round((b["taken"] / b["scheduled"]) * 100, 1) if b["scheduled"] > 0 else 0.0
        trends.append(
            {
                "period": period_key,
                "scheduled": b["scheduled"],
                "taken": b["taken"],
                "missed": b["missed"],
                "pending": b["pending"],
                "adherence_percentage": pct,
            }
        )

    return {
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "group_by": group_by,
        "summary": {
            "total_scheduled": total_scheduled,
            "doses_taken": taken_count,
            "doses_missed": missed_count,
            "doses_pending": pending_count,
            "adherence_percentage": adherence_pct,
        },
        "trends": trends,
    }


def default_date_range(days: int = 7) -> tuple[date, date]:
    today = timezone.localdate()
    return today - timedelta(days=days - 1), today
