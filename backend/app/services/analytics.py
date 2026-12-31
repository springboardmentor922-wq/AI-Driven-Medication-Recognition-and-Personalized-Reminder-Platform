"""Adherence analytics (Milestone 4): everything the charts and the weekly/monthly report need, from the dose log."""
from collections import defaultdict
from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import DoseLog, Medicine
from ..timeutil import TZ, as_utc, local_date, period_of, utcnow

WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
DUE_GRACE = timedelta(minutes=0)


def _pct(taken: int, total: int) -> float | None:
    return round(100 * taken / total, 1) if total else None


def _streaks(days: list[tuple[date, int, int]], today: date) -> tuple[int, int]:
    """(current, longest) run of days where every due dose was taken. Days without doses neither break nor extend a run."""
    longest = run = 0
    for _, taken, total in days:
        if total == 0:
            continue
        run = run + 1 if taken == total else 0
        longest = max(longest, run)
    current = 0
    for d, taken, total in reversed(days):
        if total == 0:
            continue
        if taken == total:
            current += 1
        else:
            if d == today:  # today is still in progress
                continue
            break
    return current, longest


def adherence_report(db: Session, patient_id: int, days: int = 30, now: datetime | None = None) -> dict:
    now = now or utcnow()
    today = now.astimezone(TZ).date()
    start = today - timedelta(days=days - 1)
    from ..timeutil import day_bounds

    lo, _ = day_bounds(start)
    rows = list(db.scalars(select(DoseLog).where(DoseLog.patient_id == patient_id, DoseLog.scheduled_at >= lo, DoseLog.status.in_(("taken", "missed"))).order_by(DoseLog.scheduled_at)))

    per_day: dict[date, list[int]] = {start + timedelta(days=i): [0, 0] for i in range(days)}  # [taken, total]
    by_med: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    by_period: dict[str, list[int]] = {"morning": [0, 0], "afternoon": [0, 0], "night": [0, 0]}
    by_wd: list[list[int]] = [[0, 0] for _ in range(7)]
    delays: list[float] = []
    on_time = 0
    snoozed_taken = snoozes = auto_missed = manual_missed = 0

    for r in rows:
        sched = as_utc(r.scheduled_at).astimezone(TZ)
        d = sched.date()
        taken = r.status == "taken"
        per_day[d][1] += 1
        by_med[r.medicine_name][1] += 1
        by_period[period_of(sched.time())][1] += 1
        by_wd[d.weekday()][1] += 1
        if taken:
            per_day[d][0] += 1
            by_med[r.medicine_name][0] += 1
            by_period[period_of(sched.time())][0] += 1
            by_wd[d.weekday()][0] += 1
            if r.action_at:
                delay = (as_utc(r.action_at) - as_utc(r.scheduled_at)).total_seconds() / 60
                delays.append(max(0.0, delay))
                if delay <= 30:
                    on_time += 1
            if r.snooze_count:
                snoozed_taken += 1
        else:
            auto_missed += 1 if r.auto_missed else 0
            manual_missed += 0 if r.auto_missed else 1
        snoozes += r.snooze_count or 0

    total = sum(v[1] for v in per_day.values())
    taken_n = sum(v[0] for v in per_day.values())
    series = [{"date": d, "taken": v[0], "missed": v[1] - v[0], "total": v[1], "adherence": _pct(*v)} for d, v in per_day.items()]
    cur, longest = _streaks([(x["date"], x["taken"], x["total"]) for x in series], today)

    def split(a, b):
        ta, tb = sum(x["taken"] for x in a), sum(x["total"] for x in a)
        ua, ub = sum(x["taken"] for x in b), sum(x["total"] for x in b)
        return _pct(ta, tb), _pct(ua, ub)

    last7, prev7 = series[-7:], series[-14:-7]
    now7, before7 = split(last7, prev7)
    trend = {"last_7": now7, "previous_7": before7, "change": round(now7 - before7, 1) if now7 is not None and before7 is not None else None}

    weeks = []
    for i in range(0, len(series), 7):
        chunk = series[i:i + 7]
        t, n = sum(x["taken"] for x in chunk), sum(x["total"] for x in chunk)
        weeks.append({"start": chunk[0]["date"], "taken": t, "missed": n - t, "adherence": _pct(t, n)})

    meds = [{"name": k, "taken": v[0], "missed": v[1] - v[0], "total": v[1], "adherence": _pct(*v)} for k, v in by_med.items()]
    meds.sort(key=lambda x: (x["adherence"] if x["adherence"] is not None else 101, -x["total"]))
    periods = [{"period": k, "taken": v[0], "missed": v[1] - v[0], "total": v[1], "adherence": _pct(*v)} for k, v in by_period.items()]
    weekdays = [{"weekday": WEEKDAYS[i], "taken": v[0], "missed": v[1] - v[0], "total": v[1], "adherence": _pct(*v)} for i, v in enumerate(by_wd)]

    with_data = [p for p in periods if p["total"] >= 3]
    worst_period = min(with_data, key=lambda p: p["adherence"]) if with_data else None
    wd_data = [w for w in weekdays if w["total"] >= 2]
    worst_wd = min(wd_data, key=lambda w: w["adherence"]) if wd_data else None
    top_missed = max((m for m in meds if m["missed"]), key=lambda m: m["missed"], default=None)

    summary = {
        "days": days, "total": total, "taken": taken_n, "missed": total - taken_n, "adherence": _pct(taken_n, total),
        "current_streak": cur, "longest_streak": longest,
        "perfect_days": sum(1 for x in series if x["total"] and x["taken"] == x["total"]),
        "active_days": sum(1 for x in series if x["total"]),
    }
    timing = {"on_time_rate": _pct(on_time, taken_n), "avg_delay_minutes": round(sum(delays) / len(delays), 1) if delays else None,
              "snoozed_doses": snoozed_taken, "total_snoozes": snoozes}
    missed_analysis = {"auto_missed": auto_missed, "manual_missed": manual_missed,
                       "top_missed_medicine": top_missed["name"] if top_missed else None,
                       "worst_period": worst_period["period"] if worst_period and worst_period["adherence"] < 100 else None,
                       "worst_weekday": worst_wd["weekday"] if worst_wd and worst_wd["adherence"] < 100 else None}

    insights = []
    if total == 0:
        insights.append("No doses were due in this period yet. Add a schedule and your insights will appear here.")
    else:
        a = summary["adherence"]
        insights.append(("Excellent: " if a >= 90 else "Good: " if a >= 75 else "Needs attention: ") + f"you took {taken_n} of {total} doses ({a}%).")
        if trend["change"] is not None and abs(trend["change"]) >= 5:
            insights.append(f"Your adherence {'improved' if trend['change'] > 0 else 'dropped'} by {abs(trend['change'])} points compared with the week before.")
        if cur >= 3:
            insights.append(f"You are on a {cur}-day streak of taking every dose. Keep going!")
        if missed_analysis["worst_period"]:
            insights.append(f"Most missed doses happen in the {missed_analysis['worst_period']}. A calmer routine or an extra alarm at that time could help.")
        if missed_analysis["worst_weekday"]:
            insights.append(f"{missed_analysis['worst_weekday']} is your hardest day.")
        if top_missed:
            insights.append(f"{top_missed['name']} is missed most often ({top_missed['missed']} times).")
        if auto_missed and auto_missed >= manual_missed:
            insights.append("Most missed doses were never answered, so they were marked missed automatically. Tap Taken or Snooze when the reminder appears.")
        if timing["avg_delay_minutes"] is not None and timing["avg_delay_minutes"] > 20:
            insights.append(f"You take doses about {int(timing['avg_delay_minutes'])} minutes late on average.")

    return {"summary": summary, "daily": series, "weekly": weeks, "by_medicine": meds, "by_period": periods, "by_weekday": weekdays,
            "trend": trend, "timing": timing, "missed_analysis": missed_analysis, "insights": insights, "generated_at": now}


def recent_missed(db: Session, patient_id: int, limit: int = 8) -> list[dict]:
    q = select(DoseLog).where(DoseLog.patient_id == patient_id, DoseLog.status == "missed").order_by(DoseLog.scheduled_at.desc()).limit(limit)
    return [{"id": d.id, "medicine_name": d.medicine_name, "dose_amount": d.dose_amount, "scheduled_at": d.scheduled_at, "auto_missed": d.auto_missed}
            for d in db.scalars(q)]
