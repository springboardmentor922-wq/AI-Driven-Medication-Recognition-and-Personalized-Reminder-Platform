from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
import csv
from io import StringIO
from sqlalchemy.orm import Session

from app.models import AdherenceRecord, DosageSchedule, Medicine, ReminderLog


def compute_adherence_summary(db: Session, patient_profile_ids: list[int], days: int = 30) -> dict:
    if not patient_profile_ids:
        return {
            "days": days,
            "total_doses": 0,
            "taken_doses": 0,
            "missed_doses": 0,
            "skipped_doses": 0,
            "adherence_percentage": 100.0,
            "consistency_streak_days": 0,
            "daily_trend": [],
            "by_disease_category": [],
            "missed_by_time_slot": [],
        }

    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    records = (
        db.query(AdherenceRecord)
        .filter(
            AdherenceRecord.patient_profile_id.in_(patient_profile_ids),
            AdherenceRecord.recorded_at >= cutoff,
        )
        .order_by(AdherenceRecord.recorded_at.asc())
        .all()
    )

    meds = {
        m.id: m
        for m in db.query(Medicine)
        .filter(Medicine.patient_profile_id.in_(patient_profile_ids))
        .all()
    }

    taken = sum(1 for r in records if r.status == "taken")
    missed = sum(1 for r in records if r.status == "missed")
    skipped = sum(1 for r in records if r.status == "skipped")
    evaluated = taken + missed
    adherence_pct = round((taken / evaluated) * 100, 1) if evaluated > 0 else 100.0

    # Daily breakdown for charts
    by_day: dict[str, dict[str, int]] = defaultdict(lambda: {"taken": 0, "missed": 0})
    by_disease: dict[str, dict[str, int]] = defaultdict(lambda: {"taken": 0, "missed": 0})

    for rec in records:
        day_str = rec.recorded_at.date().isoformat()
        med = meds.get(rec.medicine_id)
        cat = med.disease_category if med else "Other"
        if rec.status == "taken":
            by_day[day_str]["taken"] += 1
            by_disease[cat]["taken"] += 1
        elif rec.status == "missed":
            by_day[day_str]["missed"] += 1
            by_disease[cat]["missed"] += 1

    today = date.today()
    daily_trend = []
    for offset in range(days - 1, -1, -1):
        d = (today - timedelta(days=offset)).isoformat()
        counts = by_day[d]
        total_day = counts["taken"] + counts["missed"]
        pct = round((counts["taken"] / total_day) * 100, 1) if total_day > 0 else None
        daily_trend.append(
            {
                "date": d,
                "taken": counts["taken"],
                "missed": counts["missed"],
                "adherence_percentage": pct,
            }
        )

    # Consistency streak (consecutive recent days with at least one dose and >= 75% adherence)
    streak = 0
    for item in reversed(daily_trend):
        if item["adherence_percentage"] is None:
            continue
        if item["adherence_percentage"] >= 75.0:
            streak += 1
        else:
            break

    disease_breakdown = []
    for cat, counts in sorted(by_disease.items()):
        tot = counts["taken"] + counts["missed"]
        disease_breakdown.append(
            {
                "disease_category": cat,
                "taken": counts["taken"],
                "missed": counts["missed"],
                "adherence_percentage": round((counts["taken"] / tot) * 100, 1) if tot > 0 else 100.0,
            }
        )

    # Missed dose analysis by time slot via ReminderLog -> DosageSchedule
    missed_logs = (
        db.query(ReminderLog)
        .filter(
            ReminderLog.patient_profile_id.in_(patient_profile_ids),
            ReminderLog.status == "missed",
            ReminderLog.scheduled_for >= cutoff,
        )
        .all()
    )
    sched_ids = {l.schedule_id for l in missed_logs}
    schedules = (
        {s.id: s for s in db.query(DosageSchedule).filter(DosageSchedule.id.in_(sched_ids)).all()}
        if sched_ids
        else {}
    )
    slot_counts: dict[str, int] = defaultdict(int)
    for l in missed_logs:
        slot = schedules[l.schedule_id].time_slot if l.schedule_id in schedules else "morning"
        slot_counts[slot] += 1

    missed_by_slot = [
        {"time_slot": slot, "missed_count": slot_counts.get(slot, 0)}
        for slot in ["morning", "afternoon", "night", "custom"]
    ]

    return {
        "days": days,
        "total_doses": len(records),
        "taken_doses": taken,
        "missed_doses": missed,
        "skipped_doses": skipped,
        "adherence_percentage": adherence_pct,
        "consistency_streak_days": streak,
        "daily_trend": daily_trend,
        "by_disease_category": disease_breakdown,
        "missed_by_time_slot": missed_by_slot,
    }


def get_medication_history(db: Session, patient_profile_ids: list[int], limit: int = 100) -> list[dict]:
    if not patient_profile_ids:
        return []
    records = (
        db.query(AdherenceRecord)
        .filter(AdherenceRecord.patient_profile_id.in_(patient_profile_ids))
        .order_by(AdherenceRecord.recorded_at.desc())
        .limit(limit)
        .all()
    )
    meds = {
        m.id: m
        for m in db.query(Medicine)
        .filter(Medicine.patient_profile_id.in_(patient_profile_ids))
        .all()
    }
    history = []
    for rec in records:
        med = meds.get(rec.medicine_id)
        history.append(
            {
                "id": rec.id,
                "patient_profile_id": rec.patient_profile_id,
                "medicine_id": rec.medicine_id,
                "medicine_name": med.name if med else "Unknown",
                "dosage": med.dosage if med else "",
                "disease_category": med.disease_category if med else "Other",
                "status": rec.status,
                "quantity_consumed": rec.quantity_consumed,
                "recorded_at": rec.recorded_at.isoformat(),
                "notes": rec.notes,
            }
        )
    return history


def export_history_csv(db: Session, patient_profile_ids: list[int]) -> str:
    rows = get_medication_history(db, patient_profile_ids, limit=500)
    buf = StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Record ID", "Date/Time", "Medicine", "Dosage", "Disease Category", "Status", "Qty Consumed", "Notes"]
    )
    for row in rows:
        writer.writerow(
            [
                row["id"],
                row["recorded_at"],
                row["medicine_name"],
                row["dosage"],
                row["disease_category"],
                row["status"],
                row["quantity_consumed"],
                row["notes"] or "",
            ]
        )
    return buf.getvalue()
