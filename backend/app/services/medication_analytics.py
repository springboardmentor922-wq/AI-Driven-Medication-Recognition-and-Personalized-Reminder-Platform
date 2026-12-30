from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.medication_dose_reminder import MedicationDoseReminder
from app.models.medication_history import MedicationHistory
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine

_WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
_TIME_BUCKETS = ("morning", "afternoon", "evening", "night")


def _utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _occurrence_key(schedule_id: int, scheduled_at: datetime) -> tuple[int, datetime]:
    return schedule_id, _utc(scheduled_at)


def _state(history_status: str, reminder: MedicationDoseReminder | None) -> str:
    if history_status in {"taken", "missed"}:
        return history_status
    if reminder is not None and reminder.status in {"taken", "missed"}:
        return reminder.status
    if reminder is not None and (reminder.status == "snoozed" or reminder.snooze_count > 0):
        return "postponed"
    return "pending"


def _time_bucket(hour: int) -> str:
    if hour < 6 or hour >= 21:
        return "night"
    if hour < 12:
        return "morning"
    if hour < 17:
        return "afternoon"
    return "evening"


def _counts(occurrences: list[dict[str, Any]]) -> dict[str, int | float | None]:
    total = len(occurrences)
    taken = sum(item["status"] == "taken" for item in occurrences)
    missed = sum(item["status"] == "missed" for item in occurrences)
    postponed = sum(item["status"] == "postponed" for item in occurrences)
    pending = sum(item["status"] == "pending" for item in occurrences)
    postponed_events = sum(item["postponed_event"] for item in occurrences)
    return {
        "total_scheduled_doses": total,
        "taken_doses": taken,
        "missed_doses": missed,
        "postponed_doses": postponed,
        "pending_doses": pending,
        "postponed_events": postponed_events,
        "adherence_percentage": round(taken * 100 / total, 1) if total else None,
    }


def build_medication_adherence_report(
    db: Session,
    patient_id: int,
    start_date: date,
    end_date: date,
    *,
    period: str,
    now: datetime | None = None,
    medicine_id: int | None = None,
) -> dict[str, Any]:
    current = _utc(now or datetime.now(timezone.utc))
    local_now = current.astimezone()
    local_timezone = local_now.tzinfo
    if local_timezone is None:
        raise ValueError("The adherence report clock must be timezone-aware.")
    eligible_through = local_now.date()
    report_start = datetime.combine(start_date, time.min, tzinfo=local_timezone).astimezone(timezone.utc)
    report_end = datetime.combine(end_date + timedelta(days=1), time.min, tzinfo=local_timezone).astimezone(timezone.utc)

    history_filters = [
        MedicationHistory.patient_id == patient_id,
        MedicationHistory.scheduled_at >= report_start,
        MedicationHistory.scheduled_at < report_end,
        MedicationHistory.scheduled_at <= current,
    ]
    if medicine_id is not None:
        history_filters.append(MedicationHistory.medicine_id == medicine_id)
    history_rows = list(
        db.scalars(
            select(MedicationHistory)
            .where(*history_filters)
            .order_by(MedicationHistory.scheduled_at, MedicationHistory.id)
        )
    )
    reminder_ids = [item.reminder_id for item in history_rows]
    reminders_by_id: dict[int, MedicationDoseReminder] = {}
    if reminder_ids:
        reminders_by_id = {
            item.id: item
            for item in db.scalars(
                select(MedicationDoseReminder).where(
                    MedicationDoseReminder.id.in_(reminder_ids),
                    MedicationDoseReminder.patient_id == patient_id,
                )
            )
        }

    occurrences: dict[tuple[int, datetime], dict[str, Any]] = {}
    for history in history_rows:
        reminder = reminders_by_id.get(history.reminder_id)
        scheduled_at = _utc(history.scheduled_at)
        occurrences[_occurrence_key(history.schedule_id, scheduled_at)] = {
            "schedule_id": history.schedule_id,
            "medicine_id": history.medicine_id,
            "medicine_name": history.medicine_name,
            "scheduled_at": scheduled_at,
            "status": _state(history.status, reminder),
            "postponed_event": bool(reminder and reminder.snooze_count > 0),
        }

    schedule_filters = [
        MedicationSchedule.patient_id == patient_id,
        MedicationSchedule.is_active.is_(True),
        Medicine.is_active.is_(True),
        MedicationSchedule.start_date <= min(end_date, eligible_through),
    ]
    if medicine_id is not None:
        schedule_filters.append(MedicationSchedule.medicine_id == medicine_id)
    schedules = list(
        db.execute(
            select(MedicationSchedule, Medicine)
            .join(Medicine, Medicine.id == MedicationSchedule.medicine_id)
            .where(*schedule_filters)
        )
    )
    last_date = min(end_date, eligible_through)
    for schedule, medicine in schedules:
        first_date = max(start_date, schedule.start_date)
        final_date = min(last_date, schedule.end_date or last_date)
        if final_date < first_date:
            continue
        selected_days = set(schedule.repeat_days or [])
        day = first_date
        while day <= final_date:
            weekday = day.strftime("%A").lower()
            applies = schedule.repeat_type == "daily" or weekday in selected_days
            if applies:
                for stored_time in schedule.scheduled_times or []:
                    try:
                        scheduled_time = time.fromisoformat(stored_time)
                    except (TypeError, ValueError):
                        continue
                    if scheduled_time.tzinfo is not None:
                        continue
                    scheduled_at = datetime.combine(day, scheduled_time, tzinfo=local_timezone).astimezone(timezone.utc)
                    if scheduled_at > current:
                        continue
                    key = _occurrence_key(schedule.id, scheduled_at)
                    if key not in occurrences:
                        occurrences[key] = {
                            "schedule_id": schedule.id,
                            "medicine_id": medicine.id,
                            "medicine_name": medicine.medicine_name,
                            "scheduled_at": scheduled_at,
                            "status": "pending",
                            "postponed_event": False,
                        }
            day += timedelta(days=1)

    report_occurrences = list(occurrences.values())
    summary = _counts(report_occurrences)

    local_start = report_start.astimezone(local_timezone).date()
    local_end = report_end.astimezone(local_timezone).date() - timedelta(days=1)
    trend_end = min(local_end, eligible_through)
    trend: list[dict[str, Any]] = []
    day = local_start
    while day <= trend_end:
        day_occurrences = [
            item for item in report_occurrences
            if item["scheduled_at"].astimezone(local_timezone).date() == day
        ]
        trend.append({"date": day, **_counts(day_occurrences)})
        day += timedelta(days=1)

    by_medicine: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for item in report_occurrences:
        by_medicine[item["medicine_id"]].append(item)
    medicine_analysis = []
    for current_medicine_id, medicine_occurrences in by_medicine.items():
        item = _counts(medicine_occurrences)
        medicine_analysis.append({
            "medicine_id": current_medicine_id,
            "medicine_name": medicine_occurrences[0]["medicine_name"],
            **item,
        })
    medicine_analysis.sort(key=lambda item: item["medicine_name"].casefold())

    missed_by_weekday = {day_name: 0 for day_name in _WEEKDAYS}
    missed_by_time = {bucket: 0 for bucket in _TIME_BUCKETS}
    for item in report_occurrences:
        if item["status"] != "missed":
            continue
        local_scheduled = item["scheduled_at"].astimezone(local_timezone)
        missed_by_weekday[local_scheduled.strftime("%A").lower()] += 1
        missed_by_time[_time_bucket(local_scheduled.hour)] += 1

    return {
        "period": period,
        "start_date": start_date,
        "end_date": end_date,
        "eligible_through": eligible_through,
        "summary": summary,
        "trend": trend,
        "medicine_analysis": medicine_analysis,
        "missed_by_weekday": [
            {"label": label.title(), "count": count}
            for label, count in missed_by_weekday.items()
        ],
        "missed_by_time_of_day": [
            {"label": label.title(), "count": count}
            for label, count in missed_by_time.items()
        ],
        "adherence_definition": (
            "Confirmed taken doses divided by eligible scheduled doses. Eligible means the scheduled time has passed. "
            "Missed, pending, and postponed occurrences remain in the denominator."
        ),
        "postponed_definition": (
            "A postponed dose has been snoozed and is still awaiting a final taken or missed response. "
            "If later marked taken, it counts as taken; postponed_events separately counts occurrences snoozed at least once."
        ),
    }
