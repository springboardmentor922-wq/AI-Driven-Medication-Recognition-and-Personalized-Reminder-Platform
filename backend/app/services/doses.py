from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import DoseLog, Medicine, PatientProfile, Schedule
from ..schemas import DayCount, DoseOut, HistoryOut, HistorySummary
from ..timeutil import TZ, as_utc, day_bounds, local_date, local_time_str, period_of, utcnow
from .reminders import planned_times


def dose_out(d: DoseLog, now: datetime | None = None) -> DoseOut:
    now = now or utcnow()
    snoozed = d.status == "pending" and d.snooze_until is not None and as_utc(d.snooze_until) > now
    local = as_utc(d.scheduled_at).astimezone(TZ)
    return DoseOut(
        id=d.id, schedule_id=d.schedule_id, medicine_id=d.medicine_id, medicine_name=d.medicine_name,
        dose_amount=d.dose_amount, scheduled_at=as_utc(d.scheduled_at), date=local.date(), time=local_time_str(d.scheduled_at),
        period=period_of(local.time()), status="snoozed" if snoozed else d.status,
        reminder_sent_at=as_utc(d.reminder_sent_at), action_at=as_utc(d.action_at),
        snooze_until=as_utc(d.snooze_until), snooze_count=d.snooze_count, auto_missed=d.auto_missed,
    )


def today_rows(db: Session, patient: PatientProfile, now: datetime | None = None) -> list[DoseOut]:
    """Every dose planned for today: real dose logs plus 'upcoming' placeholders for doses not yet due."""
    now = now or utcnow()
    today = now.astimezone(TZ).date()
    start, end = day_bounds(today)
    logs = db.scalars(
        select(DoseLog).where(DoseLog.patient_id == patient.id, DoseLog.scheduled_at >= start, DoseLog.scheduled_at < end)
    ).all()
    by_key = {(d.schedule_id, as_utc(d.scheduled_at)): d for d in logs}
    rows = [dose_out(d, now) for d in logs]
    schedules = db.scalars(
        select(Schedule).join(Medicine).where(Schedule.patient_id == patient.id, Schedule.is_active.is_(True), Medicine.status == "active")
    ).all()
    for s in schedules:
        for t in planned_times(s, today):
            if (s.id, t) in by_key or t <= as_utc(s.effective_from):
                continue
            local = t.astimezone(TZ)
            rows.append(DoseOut(
                id=None, schedule_id=s.id, medicine_id=s.medicine_id, medicine_name=s.medicine.name, dose_amount=s.dose_amount,
                scheduled_at=t, date=local.date(), time=local.strftime("%H:%M"), period=period_of(local.time()),
                status="upcoming" if t > now else "pending",
            ))
    rows.sort(key=lambda r: (r.scheduled_at, r.medicine_name))
    return rows


def _range_for(kind: str, anchor: date) -> tuple[date, date]:
    if kind == "day":
        return anchor, anchor
    if kind == "week":
        mon = anchor - timedelta(days=anchor.weekday())
        return mon, mon + timedelta(days=6)
    first = anchor.replace(day=1)
    nxt = (first.replace(day=28) + timedelta(days=4)).replace(day=1)
    return first, nxt - timedelta(days=1)


def day_counts(logs: list[DoseLog], start: date, end: date) -> list[DayCount]:
    buckets = {start + timedelta(days=i): [0, 0, 0] for i in range((end - start).days + 1)}
    for d in logs:
        b = buckets.get(local_date(d.scheduled_at))
        if b is not None:
            b[{"taken": 0, "missed": 1, "pending": 2}[d.status]] += 1
    return [DayCount(date=k, taken=v[0], missed=v[1], pending=v[2]) for k, v in buckets.items()]


def adherence(taken: int, missed: int) -> int | None:
    return round(100 * taken / (taken + missed)) if taken + missed else None


def history(db: Session, patient: PatientProfile, kind: str, anchor: date, status: str | None) -> HistoryOut:
    start, end = _range_for(kind, anchor)
    lo, _ = day_bounds(start)
    _, hi = day_bounds(end)
    logs = db.scalars(
        select(DoseLog).where(DoseLog.patient_id == patient.id, DoseLog.scheduled_at >= lo, DoseLog.scheduled_at < hi)
        .order_by(DoseLog.scheduled_at.desc())
    ).all()
    taken = sum(d.status == "taken" for d in logs)
    missed = sum(d.status == "missed" for d in logs)
    shown = [d for d in logs if not status or d.status == status]
    return HistoryOut(
        range=kind, start=start, end=end,
        summary=HistorySummary(taken=taken, missed=missed, pending=len(logs) - taken - missed, adherence=adherence(taken, missed)),
        days=day_counts(logs, start, end), items=[dose_out(d) for d in shown],
    )


def streak(days: list[DayCount]) -> int:
    """Consecutive days, counting back from today, with at least one taken dose and no misses."""
    count = 0
    for i, d in enumerate(reversed(days)):
        if d.missed:
            break
        if d.taken:
            count += 1
        elif i == 0:
            continue  # today, nothing finished yet: does not break the streak
        else:
            break
    return count
