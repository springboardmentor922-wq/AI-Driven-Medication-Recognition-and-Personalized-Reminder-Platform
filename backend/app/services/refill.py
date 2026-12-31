"""Refill prediction engine (Milestone 3, module 6).

For every medicine it works out:  remaining stock -> average daily consumption -> estimated depletion date
-> recommended refill date, and raises low-stock alerts to the patient and the caregivers.

remaining stock = counted stock - units taken since the count
average daily   = what the patient really took over the last 14 days (so missed doses stretch the stock),
                  never more than the schedule plans; before 3 days of history it uses the schedule
Example from the guide: 60 tablets at 2 per day -> 30 days.
"""
import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import DoseLog, Medicine, MedicineStock, PatientProfile, Prescription, StockEvent
from ..timeutil import TZ, as_utc, day_bounds, local_date, utcnow
from . import runtime
from .notifier import already_sent, notify, notify_caregivers

_UNIT = re.compile(r"^\s*(\d+\s*/\s*\d+|\d+(?:\.\d+)?)\s*(?:x\s*)?(tab(?:let)?s?|cap(?:sule)?s?|pills?|units?|puffs?|drops?|sachets?|ml)\b", re.I)
OBSERVE_DAYS = 14


def units_from_dose(dose_amount: str | None, fallback: float = 1.0) -> float:
    """'2 tablets' -> 2, '1/2 tablet' -> 0.5, '500 mg' -> 1 (one tablet of 500 mg)."""
    m = _UNIT.match(dose_amount or "")
    if not m:
        return fallback
    raw = m.group(1).replace(" ", "")
    if "/" in raw:
        a, b = raw.split("/")
        return float(a) / float(b) if float(b) else fallback
    return float(raw)


@dataclass
class StockParams:
    base: float
    set_at: datetime
    units_per_dose: float | None
    lead_days: int


def stock_params(m: Medicine) -> StockParams:
    st = m.stock
    if st is None:  # medicines created before Milestone 3: the quantity entered in the form is the starting stock
        return StockParams(float(m.total_quantity), as_utc(m.created_at), None, runtime.get("refill_lead_days"))
    return StockParams(st.stock_base, as_utc(st.stock_set_at), st.units_per_dose, st.refill_lead_days or runtime.get("refill_lead_days"))


def ensure_stock(db: Session, m: Medicine) -> MedicineStock:
    """Create the stock row (and an 'initial' event) the first time a medicine's stock is touched."""
    if m.stock is None:
        p = stock_params(m)
        m.stock = MedicineStock(medicine_id=m.id, stock_base=p.base, stock_set_at=p.set_at)
        db.add(m.stock)
        db.add(StockEvent(medicine_id=m.id, kind="initial", quantity=p.base, remaining_after=p.base, note="Quantity when the medicine was added", created_at=p.set_at))
        db.flush()
    return m.stock


def _dose_units(p: StockParams, dose_amount: str) -> float:
    return p.units_per_dose if p.units_per_dose else units_from_dose(dose_amount)


def consumed_since(db: Session, m: Medicine, p: StockParams, upto: datetime | None = None) -> float:
    q = select(DoseLog.dose_amount, DoseLog.action_at, DoseLog.scheduled_at).where(DoseLog.medicine_id == m.id, DoseLog.status == "taken")
    total = 0.0
    for amount, action_at, scheduled_at in db.execute(q):
        when = as_utc(action_at or scheduled_at)
        if when >= p.set_at and (upto is None or when <= upto):
            total += _dose_units(p, amount)
    return total


def remaining_stock(db: Session, m: Medicine) -> float:
    p = stock_params(m)
    return max(0.0, round(p.base - consumed_since(db, m, p), 2))


def planned_daily(m: Medicine, p: StockParams, today: date) -> float:
    total = 0.0
    for s in m.schedules:
        if not s.is_active or (s.end_date and s.end_date < today):
            continue
        per_dose = p.units_per_dose or units_from_dose(s.dose_amount)
        factor = (len({int(x) for x in (s.repeat_days or "").split(",") if x != ""}) / 7) if s.repeat_type == "weekly" else 1
        total += per_dose * len(s.times) * factor
    return total


def observed_daily(db: Session, m: Medicine, p: StockParams, today: date) -> float | None:
    """Units really taken per day over the last two weeks (None until there are 3 days of history)."""
    lo, _ = day_bounds(today - timedelta(days=OBSERVE_DAYS - 1))
    rows = db.execute(
        select(DoseLog.dose_amount, DoseLog.scheduled_at, DoseLog.status).where(
            DoseLog.medicine_id == m.id, DoseLog.scheduled_at >= lo, DoseLog.status.in_(("taken", "missed"))
        )
    ).all()
    if not rows:
        return None
    first = min(local_date(r[1]) for r in rows)
    window = (today - first).days + 1
    if window < 3:
        return None
    taken = sum(_dose_units(p, r[0]) for r in rows if r[2] == "taken")
    return taken / window


def refill_info(db: Session, m: Medicine, now: datetime | None = None) -> dict:
    now = now or utcnow()
    today = now.astimezone(TZ).date()
    p = stock_params(m)
    remaining = max(0.0, p.base - consumed_since(db, m, p))
    planned = planned_daily(m, p, today)
    observed = observed_daily(db, m, p, today)
    avg = min(observed, planned) if (observed and planned) else planned
    info = {
        "medicine_id": m.id, "medicine_name": m.name, "medicine_type": m.medicine_type, "health_condition": m.health_condition,
        "dosage": m.dosage, "remaining": round(remaining, 1), "units_per_dose": p.units_per_dose, "lead_days": p.lead_days,
        "planned_daily": round(planned, 2), "observed_daily": round(observed, 2) if observed is not None else None,
        "avg_daily": round(avg, 2), "days_left": None, "depletion_date": None, "refill_date": None, "course_covered": None,
    }
    if m.status != "active":
        info.update(status="discontinued", message=f"{m.name} is discontinued.")
        return info
    if remaining <= 0:
        info.update(status="out", days_left=0, depletion_date=today, refill_date=today, message=f"{m.name} has run out. Please refill it now.")
        return info
    if avg <= 0:
        info.update(status="no_schedule", message=f"Add a schedule for {m.name} to get a refill prediction.")
        return info
    days_left = int(remaining // avg)
    depletion = today + timedelta(days=days_left)
    info.update(days_left=days_left, depletion_date=depletion, refill_date=max(today, depletion - timedelta(days=p.lead_days)))
    if m.end_date:
        info["course_covered"] = depletion >= m.end_date
    if info["course_covered"]:
        info.update(status="ok", message=f"{m.name} will last until the end of the course.")
    elif days_left <= 2:
        info.update(status="critical", message=f"Your {m.name} is expected to finish in {days_left} day{'s' if days_left != 1 else ''}. Please arrange a refill.")
    elif days_left <= p.lead_days:
        info.update(status="low", message=f"Your {m.name} is expected to finish in {days_left} days. Please arrange a refill.")
    else:
        info.update(status="ok", message=f"{m.name} should last about {days_left} more days.")
    return info


def patient_refills(db: Session, patient_id: int, now: datetime | None = None) -> list[dict]:
    meds = db.scalars(select(Medicine).where(Medicine.patient_id == patient_id, Medicine.status == "active").order_by(Medicine.name)).all()
    order = {"out": 0, "critical": 1, "low": 2, "ok": 3, "no_schedule": 4}
    items = [refill_info(db, m, now) for m in meds]
    return sorted(items, key=lambda i: (order.get(i["status"], 9), i["days_left"] if i["days_left"] is not None else 9999))


def set_count(db: Session, m: Medicine, quantity: float, kind: str, note: str | None = None) -> StockEvent:
    """kind 'count': the patient counted `quantity` units. kind 'refill': `quantity` units were added to what is left."""
    st = ensure_stock(db, m)
    now = utcnow()
    current = max(0.0, st.stock_base - consumed_since(db, m, stock_params(m)))
    new_base = quantity if kind == "count" else current + quantity
    st.stock_base, st.stock_set_at = float(new_base), now
    ev = StockEvent(medicine_id=m.id, kind=kind, quantity=float(quantity), remaining_after=float(new_base), note=(note or None), created_at=now)
    db.add(ev)
    m.total_quantity = int(round(new_base))
    db.flush()
    return ev


def daily_consumption(db: Session, patient_id: int, days: int = OBSERVE_DAYS, now: datetime | None = None) -> list[dict]:
    """Units taken per day across all medicines (for the refill analytics chart)."""
    now = now or utcnow()
    today = now.astimezone(TZ).date()
    start = today - timedelta(days=days - 1)
    lo, _ = day_bounds(start)
    meds = {m.id: m for m in db.scalars(select(Medicine).where(Medicine.patient_id == patient_id))}
    buckets = {start + timedelta(days=i): 0.0 for i in range(days)}
    for d in db.scalars(select(DoseLog).where(DoseLog.patient_id == patient_id, DoseLog.status == "taken", DoseLog.scheduled_at >= lo)):
        m = meds.get(d.medicine_id)
        per = (m and stock_params(m).units_per_dose) or units_from_dose(d.dose_amount)
        day = local_date(d.scheduled_at)
        if day in buckets:
            buckets[day] += per
    return [{"date": k, "units": round(v, 1)} for k, v in buckets.items()]


# ---------------------------------------------------------------------------
# Alerts (run every few minutes by the background loop)
# ---------------------------------------------------------------------------
def process_refill_alerts(db: Session, now: datetime | None = None) -> int:
    """Low-stock alerts to the patient and their caregivers, at most once per medicine per day."""
    now = now or utcnow()
    today_start, _ = day_bounds(now.astimezone(TZ).date())
    sent = 0
    for patient in db.scalars(select(PatientProfile)):
        for info in patient_refills(db, patient.id, now):
            if info["status"] not in ("low", "critical", "out"):
                continue
            title = f"Refill needed: {info['medicine_name']}"
            if not already_sent(db, patient.user_id, "refill_alert", title, today_start):
                notify(db, patient, "refill_alert", title, info["message"])
                sent += 1
            cg_title = f"Refill needed for {patient.user.full_name}: {info['medicine_name']}"
            for a in patient.assignments:
                if not already_sent(db, a.caregiver.user_id, "refill_alert", cg_title, today_start):
                    notify_caregivers(db, patient, "refill_alert", cg_title, f"{patient.user.full_name}: {info['message']}")
                    break  # notify_caregivers already covers every caregiver
    db.commit()
    return sent


def prescription_state(p: Prescription, today: date) -> tuple[str, int | None]:
    """('none' | 'valid' | 'expiring' | 'expired', days until expiry)."""
    if not p.valid_until:
        return "none", None
    left = (p.valid_until - today).days
    return ("expired" if left < 0 else "expiring" if left <= 7 else "valid"), left


def process_prescription_expiry(db: Session, now: datetime | None = None) -> int:
    """Remind 7, 3 and 1 days before a prescription expires, and on the day it does."""
    now = now or utcnow()
    today = now.astimezone(TZ).date()
    sent = 0
    for pr in db.scalars(select(Prescription).where(Prescription.valid_until.is_not(None))):
        left = (pr.valid_until - today).days
        if left not in (7, 3, 1, 0):
            continue
        patient = db.get(PatientProfile, pr.patient_id)
        label = pr.doctor_name or (f"issued {pr.issued_date:%d %b %Y}" if pr.issued_date else f"#{pr.id}")
        when = "expires today" if left == 0 else f"expires in {left} day{'s' if left != 1 else ''}"
        title = f"Prescription {when}: {label}"
        if already_sent(db, patient.user_id, "prescription_expiry", title, day_bounds(today)[0]):
            continue
        body = f"Your prescription ({label}) {when} (valid until {pr.valid_until:%d %b %Y}). Please arrange a new one if you still need these medicines."
        notify(db, patient, "prescription_expiry", title, body)
        notify_caregivers(db, patient, "prescription_expiry", f"{patient.user.full_name}'s prescription {when}", body)
        sent += 1
    db.commit()
    return sent


_last_run: datetime | None = None


def run_periodic(db: Session, now: datetime | None = None, every_minutes: int = 10, force: bool = False) -> dict:
    """Called from the background loop: runs the refill and expiry checks at most every `every_minutes`."""
    global _last_run
    now = now or utcnow()
    if not force and _last_run and now - _last_run < timedelta(minutes=every_minutes):
        return {"refill_alerts": 0, "prescription_alerts": 0, "skipped": True}
    _last_run = now
    return {"refill_alerts": process_refill_alerts(db, now), "prescription_alerts": process_prescription_expiry(db, now)}
