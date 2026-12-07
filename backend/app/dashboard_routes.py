"""
PillSync: Caregiver + Admin dashboard endpoints.

Put this file next to main.py (inside the same package as models.py / auth.py), then in main.py add:

    from .dashboard_routes import router as dashboard_router
    app.include_router(dashboard_router)

Every route here is protected with auth.require_role(...).
"""
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from . import models, auth
from .database import get_db

router = APIRouter(tags=["dashboards"])

WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]


# ---------------------------------------------------------------------------
# Helpers (same rules the patient screen uses in App.jsx)
# ---------------------------------------------------------------------------
def parse_freq(freq):
    if freq == "alternate":
        return "alternate", []
    if freq and freq.startswith("days:"):
        return "days", [int(x) for x in freq[5:].split(",") if x.strip().isdigit()]
    return "daily", []


def parse_start(med):
    try:
        return date.fromisoformat(med.startDate) if med.startDate else None
    except ValueError:
        return None


def is_due_on(med, d: date) -> bool:
    start = parse_start(med)
    if start:
        day = (d - start).days + 1
        if day < 1:
            return False
        if med.durationDays and day > med.durationDays:
            return False
    kind, days = parse_freq(med.frequency)
    if kind == "alternate":
        return (d - start).days % 2 == 0 if start else True
    if kind == "days":
        return ((d.weekday() + 1) % 7) in days  # JS style: 0 = Sunday
    return True


def course_state(med, today: date) -> dict:
    start = parse_start(med)
    if not med.durationDays or not start:
        return {"ongoing": True, "completed": False, "day": None, "total": None, "left": None}
    day = (today - start).days + 1
    total = med.durationDays
    return {"ongoing": False, "completed": day > total, "day": day, "total": total, "left": total - day}


def freq_label(med) -> str:
    kind, days = parse_freq(med.frequency)
    if kind == "alternate":
        return "Alternate days"
    if kind == "days":
        return ", ".join(WEEKDAYS[d] for d in days if 0 <= d <= 6) or "Selected days"
    return "Every day"


def count_doses(med, from_d: date, to_d: date) -> int:
    n, d = 0, from_d
    while d <= to_d:
        if is_due_on(med, d):
            n += 1
        d += timedelta(days=1)
    return n


def refill_info(med, today: date):
    """None when the tablets in hand cover what is still needed, otherwise a dict with level + text.

    - Course medicine: stock must cover every dose left until the course ends.
    - Ongoing medicine: stock must cover the next 7 days of doses.
    """
    course = course_state(med, today)
    if course["completed"]:
        return None
    stock = med.stock if med.stock is not None else 0
    status_today = med.status if (med.statusDate == today.isoformat() and med.status) else "Pending"
    # If today's dose is already taken, count from tomorrow
    start = today + timedelta(days=1) if (is_due_on(med, today) and status_today == "Taken") else today
    plural = "" if stock == 1 else "s"

    if course["ongoing"]:
        if stock <= 0:
            return {"level": "high", "text": "Out of tablets. Time to refill."}
        need = count_doses(med, start, start + timedelta(days=6))
        if stock < need:
            return {"level": "high" if stock <= 3 else "medium",
                    "text": f"{stock} tablet{plural} left, not enough for the next 7 days ({need} needed)."}
        return None

    end = parse_start(med) + timedelta(days=med.durationDays - 1)
    need = count_doses(med, start, end)
    if stock < need:
        return {"level": "high" if stock <= 3 else "medium",
                "text": f"{stock} tablet{plural} left, but {need} needed to finish the course."}
    return None


def raw_med(m) -> dict:
    """Plain medicine fields, used by the frontend for edit forms and Google Calendar links."""
    return {
        "id": m.id,
        "name": m.name,
        "dosage": m.dosage,
        "category": m.category,
        "timeSlot": m.timeSlot,
        "scheduledTime": m.scheduledTime,
        "instructions": m.instructions,
        "stock": m.stock if m.stock is not None else 0,
        "frequency": m.frequency or "daily",
        "startDate": m.startDate,
        "durationDays": m.durationDays,
    }


def parse_mins(t):
    try:
        d = datetime.strptime((t or "").strip().upper(), "%I:%M %p")
        return d.hour * 60 + d.minute
    except ValueError:
        return None


def linked_patients(db: Session, caregiver_id: int):
    ids = [
        l.patient_id
        for l in db.query(models.CaregiverPatient)
        .filter(models.CaregiverPatient.caregiver_id == caregiver_id)
        .all()
    ]
    if not ids:
        return []
    return db.query(models.User).filter(models.User.id.in_(ids)).order_by(models.User.full_name).all()


def history_series(records, today: date, days: int = 7):
    """Daily taken / missed counts, oldest first."""
    series = {(today - timedelta(days=i)).isoformat(): {"taken": 0, "missed": 0} for i in range(days - 1, -1, -1)}
    for r in records:
        key = r.dose_date.isoformat()
        if key in series and r.status in ("Taken", "Missed"):
            series[key]["taken" if r.status == "Taken" else "missed"] += 1
    return [{"date": k, **v} for k, v in series.items()]


def adherence(taken: int, missed: int):
    return round(taken / (taken + missed) * 100) if taken + missed else None


# ---------------------------------------------------------------------------
# CAREGIVER: one call that powers the whole caregiver dashboard
# ---------------------------------------------------------------------------
@router.get("/caregiver/overview")
def caregiver_overview(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db),
):
    now = datetime.now()
    now_mins = now.hour * 60 + now.minute
    today = date.today()
    today_iso = today.isoformat()
    result = []

    for patient in linked_patients(db, current_user.id):
        meds = db.query(models.Medication).filter(models.Medication.user_id == patient.id).all()
        profile = db.query(models.PatientProfile).filter(models.PatientProfile.user_id == patient.id).first()

        today_doses, med_list, alerts = [], [], []

        for m in meds:
            course = course_state(m, today)
            stock = m.stock if m.stock is not None else 0
            status = m.status if (m.statusDate == today_iso and m.status) else "Pending"

            entry = {
                "medication_id": m.id,
                "medicine_name": m.name,
                "dosage": m.dosage,
                "category": m.category,
                "time_slot": m.timeSlot,
                "scheduled_time": m.scheduledTime,
                "instructions": m.instructions,
                "frequency": freq_label(m),
                "stock": stock,
                "course": course,
                "raw": raw_med(m),
            }

            if course["completed"]:
                med_list.append(entry)
                continue

            if is_due_on(m, today):
                mins = parse_mins(m.scheduledTime)
                overdue = status == "Pending" and mins is not None and mins < now_mins
                today_doses.append({**entry, "status": status, "overdue": overdue, "mins": mins or 0})
                if status == "Missed":
                    alerts.append({"level": "high", "title": f"Missed dose: {m.name}",
                                   "text": f"{m.scheduledTime} · {m.dosage}"})
                elif overdue:
                    alerts.append({"level": "medium", "title": f"Overdue dose: {m.name}",
                                   "text": f"Was due at {m.scheduledTime} · {m.dosage}"})

            refill = refill_info(m, today)
            entry["needs_refill"] = refill is not None
            if refill:
                alerts.append({"level": refill["level"], "title": f"Low stock: {m.name}",
                               "text": refill["text"]})

            if not course["ongoing"] and course["left"] is not None and course["left"] <= 2:
                text = "Last day of the course today." if course["left"] == 0 else f"{course['left']} day(s) left in the course."
                alerts.append({"level": "low", "title": f"Course ending: {m.name}", "text": text})

            med_list.append(entry)

        today_doses.sort(key=lambda d: d["mins"])

        records = (
            db.query(models.DoseHistory)
            .filter(
                models.DoseHistory.patient_id == patient.id,
                models.DoseHistory.dose_date >= today - timedelta(days=6),
                models.DoseHistory.dose_date <= today,
            )
            .all()
        )
        taken = sum(1 for r in records if r.status == "Taken")
        missed = sum(1 for r in records if r.status == "Missed")

        alerts.sort(key=lambda a: {"high": 0, "medium": 1, "low": 2}[a["level"]])

        result.append({
            "patient_id": patient.id,
            "full_name": patient.full_name,
            "email": patient.email,
            "age": getattr(profile, "age", None),
            "medical_conditions": getattr(profile, "medical_conditions", None),
            "emergency_contact": getattr(profile, "emergency_contact", None),
            "adherence_7d": adherence(taken, missed),
            "taken_7d": taken,
            "missed_7d": missed,
            "history": history_series(records, today),
            "today": today_doses,
            "medications": med_list,
            "alerts": alerts,
        })

    return {"success": True, "patients": result}


# ---------------------------------------------------------------------------
# CAREGIVER: edit patient info + manage medicines (only for linked patients)
# ---------------------------------------------------------------------------
class PatientInfoUpdate(BaseModel):
    full_name: Optional[str] = None
    age: Optional[int] = None
    medical_conditions: Optional[str] = None
    emergency_contact: Optional[str] = None


class CaregiverMedication(BaseModel):
    name: str
    dosage: str
    category: str = "General"
    timeSlot: str
    scheduledTime: str
    instructions: str = "As prescribed"
    stock: int = 30
    durationDays: Optional[int] = None
    startDate: Optional[str] = None
    frequency: str = "daily"


def ensure_linked(db: Session, caregiver_id: int, patient_id: int):
    link = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == caregiver_id,
        models.CaregiverPatient.patient_id == patient_id,
    ).first()
    if not link:
        raise HTTPException(status_code=403, detail="This patient is not linked to you")


@router.put("/caregiver/patients/{patient_id}/info")
def caregiver_update_patient_info(
    patient_id: int,
    data: PatientInfoUpdate,
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db),
):
    ensure_linked(db, current_user.id, patient_id)
    patient = db.query(models.User).filter(models.User.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    changes = data.dict(exclude_unset=True)
    if "full_name" in changes:
        name = (changes["full_name"] or "").strip()
        if not name:
            raise HTTPException(status_code=400, detail="Name cannot be empty")
        patient.full_name = name

    profile = db.query(models.PatientProfile).filter(models.PatientProfile.user_id == patient_id).first()
    if not profile:
        profile = models.PatientProfile(user_id=patient_id)
        db.add(profile)
    for field in ("age", "medical_conditions", "emergency_contact"):
        if field in changes:
            setattr(profile, field, changes[field])

    db.commit()
    return {"success": True}


@router.post("/caregiver/patients/{patient_id}/medications")
def caregiver_add_medication(
    patient_id: int,
    med: CaregiverMedication,
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db),
):
    ensure_linked(db, current_user.id, patient_id)
    db_med = models.Medication(
        user_id=patient_id,
        name=med.name,
        dosage=med.dosage,
        category=med.category,
        timeSlot=med.timeSlot,
        scheduledTime=med.scheduledTime,
        instructions=med.instructions,
        stock=med.stock,
        durationDays=med.durationDays,
        startDate=med.startDate,
        frequency=med.frequency,
    )
    db.add(db_med)
    db.commit()
    db.refresh(db_med)
    return raw_med(db_med)


@router.put("/caregiver/medications/{med_id}")
def caregiver_update_medication(
    med_id: int,
    med: CaregiverMedication,
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db),
):
    db_med = db.query(models.Medication).filter(models.Medication.id == med_id).first()
    if not db_med:
        raise HTTPException(status_code=404, detail="Medication not found")
    ensure_linked(db, current_user.id, db_med.user_id)

    db_med.name = med.name
    db_med.dosage = med.dosage
    db_med.category = med.category
    db_med.timeSlot = med.timeSlot
    db_med.scheduledTime = med.scheduledTime
    db_med.instructions = med.instructions
    db_med.stock = med.stock
    db_med.durationDays = med.durationDays
    db_med.startDate = med.startDate
    db_med.frequency = med.frequency
    db.commit()
    db.refresh(db_med)
    return raw_med(db_med)


@router.delete("/caregiver/medications/{med_id}")
def caregiver_delete_medication(
    med_id: int,
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db),
):
    db_med = db.query(models.Medication).filter(models.Medication.id == med_id).first()
    if not db_med:
        raise HTTPException(status_code=404, detail="Medication not found")
    ensure_linked(db, current_user.id, db_med.user_id)
    db.delete(db_med)
    db.commit()
    return {"success": True}


# ---------------------------------------------------------------------------
# ADMIN
# ---------------------------------------------------------------------------
admin_only = auth.require_role(["admin"])


@router.get("/admin/stats")
def admin_stats(current_user: models.User = Depends(admin_only), db: Session = Depends(get_db)):
    today = date.today()
    users = db.query(models.User).all()
    names = {u.id: u.full_name for u in users}
    meds = db.query(models.Medication).all()

    active = [m for m in meds if not course_state(m, today)["completed"]]
    low_stock = []
    for m in active:
        refill = refill_info(m, today)
        if refill:
            low_stock.append({
                "patient_name": names.get(m.user_id, "Unknown"),
                "medicine_name": m.name,
                "stock": m.stock if m.stock is not None else 0,
                "level": "Critical" if refill["level"] == "high" else "Low",
                "note": refill["text"],
            })
    low_stock.sort(key=lambda x: x["stock"])

    records = (
        db.query(models.DoseHistory)
        .filter(models.DoseHistory.dose_date >= today - timedelta(days=6),
                models.DoseHistory.dose_date <= today)
        .all()
    )
    taken = sum(1 for r in records if r.status == "Taken")
    missed = sum(1 for r in records if r.status == "Missed")

    return {
        "users": {
            "total": len(users),
            "patient": sum(1 for u in users if u.role == "patient"),
            "caregiver": sum(1 for u in users if u.role == "caregiver"),
            "admin": sum(1 for u in users if u.role == "admin"),
        },
        "medications": {"total": len(meds), "active": len(active), "low_stock": len(low_stock)},
        "links": db.query(models.CaregiverPatient).count(),
        "adherence_7d": adherence(taken, missed),
        "taken_7d": taken,
        "missed_7d": missed,
        "series": history_series(records, today),
        "low_stock_list": low_stock[:10],
    }


@router.get("/admin/users/detail")
def admin_users_detail(current_user: models.User = Depends(admin_only), db: Session = Depends(get_db)):
    med_counts = dict(
        db.query(models.Medication.user_id, func.count(models.Medication.id))
        .group_by(models.Medication.user_id).all()
    )
    links = db.query(models.CaregiverPatient).all()
    patients_of, caregivers_of = {}, {}
    for l in links:
        patients_of[l.caregiver_id] = patients_of.get(l.caregiver_id, 0) + 1
        caregivers_of[l.patient_id] = caregivers_of.get(l.patient_id, 0) + 1

    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role,
            "medications": med_counts.get(u.id, 0),
            "linked": patients_of.get(u.id, 0) if u.role == "caregiver" else caregivers_of.get(u.id, 0),
        }
        for u in db.query(models.User).order_by(models.User.id).all()
    ]


class RoleUpdate(BaseModel):
    role: str


@router.put("/admin/users/{user_id}/role")
def admin_change_role(
    user_id: int,
    data: RoleUpdate,
    current_user: models.User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    if data.role not in ["patient", "caregiver", "admin"]:
        raise HTTPException(status_code=400, detail="Role must be patient, caregiver, or admin")
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot change your own role")
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.role = data.role
    if data.role == "patient":
        has_profile = db.query(models.PatientProfile).filter(models.PatientProfile.user_id == user.id).first()
        if not has_profile:
            db.add(models.PatientProfile(user_id=user.id))
    db.commit()
    return {"success": True, "id": user.id, "role": user.role}


@router.delete("/admin/users/{user_id}")
def admin_delete_user(
    user_id: int,
    current_user: models.User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account")
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    db.query(models.DoseHistory).filter(models.DoseHistory.recorded_by_user_id == user_id).update(
        {"recorded_by_user_id": None}, synchronize_session=False)
    db.query(models.DoseHistory).filter(models.DoseHistory.patient_id == user_id).delete(synchronize_session=False)
    db.query(models.Medication).filter(models.Medication.user_id == user_id).delete(synchronize_session=False)
    db.query(models.CaregiverPatient).filter(
        (models.CaregiverPatient.caregiver_id == user_id) | (models.CaregiverPatient.patient_id == user_id)
    ).delete(synchronize_session=False)
    db.query(models.PatientProfile).filter(models.PatientProfile.user_id == user_id).delete(synchronize_session=False)
    db.delete(user)
    db.commit()
    return {"success": True}


class LinkCreate(BaseModel):
    caregiver_id: int
    patient_id: int


@router.get("/admin/links")
def admin_list_links(current_user: models.User = Depends(admin_only), db: Session = Depends(get_db)):
    users = {u.id: u for u in db.query(models.User).all()}
    out = []
    for l in db.query(models.CaregiverPatient).all():
        c, p = users.get(l.caregiver_id), users.get(l.patient_id)
        if c and p:
            out.append({
                "caregiver_id": c.id, "caregiver_name": c.full_name, "caregiver_email": c.email,
                "patient_id": p.id, "patient_name": p.full_name, "patient_email": p.email,
            })
    return out


@router.post("/admin/links")
def admin_create_link(
    data: LinkCreate,
    current_user: models.User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    caregiver = db.query(models.User).filter(models.User.id == data.caregiver_id).first()
    patient = db.query(models.User).filter(models.User.id == data.patient_id).first()
    if not caregiver or caregiver.role != "caregiver":
        raise HTTPException(status_code=400, detail="Pick a valid caregiver")
    if not patient or patient.role != "patient":
        raise HTTPException(status_code=400, detail="Pick a valid patient")
    exists = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == data.caregiver_id,
        models.CaregiverPatient.patient_id == data.patient_id,
    ).first()
    if exists:
        raise HTTPException(status_code=400, detail="They are already linked")
    db.add(models.CaregiverPatient(caregiver_id=data.caregiver_id, patient_id=data.patient_id))
    db.commit()
    return {"success": True}


@router.delete("/admin/links/{caregiver_id}/{patient_id}")
def admin_delete_link(
    caregiver_id: int,
    patient_id: int,
    current_user: models.User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    n = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == caregiver_id,
        models.CaregiverPatient.patient_id == patient_id,
    ).delete(synchronize_session=False)
    db.commit()
    if not n:
        raise HTTPException(status_code=404, detail="Link not found")
    return {"success": True}


@router.get("/admin/activity")
def admin_activity(
    limit: int = 40,
    current_user: models.User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(models.DoseHistory)
        .order_by(models.DoseHistory.dose_date.desc(), models.DoseHistory.id.desc())
        .limit(min(limit, 200))
        .all()
    )
    users = {u.id: u.full_name for u in db.query(models.User).all()}
    meds = {m.id: m for m in db.query(models.Medication).all()}
    return [
        {
            "date": r.dose_date.isoformat(),
            "patient_name": users.get(r.patient_id, "Unknown"),
            "medicine_name": meds[r.medication_id].name if r.medication_id in meds else "Removed medicine",
            "dosage": meds[r.medication_id].dosage if r.medication_id in meds else "",
            "status": r.status,
        }
        for r in rows
    ]


@router.get("/admin/adherence")
def admin_adherence(
    days: int = 7,
    current_user: models.User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    """Adherence per patient, and per caregiver (= combined adherence of the patients linked to them)."""
    days = max(1, min(days, 90))
    today = date.today()
    records = (
        db.query(models.DoseHistory)
        .filter(models.DoseHistory.dose_date >= today - timedelta(days=days - 1),
                models.DoseHistory.dose_date <= today)
        .all()
    )
    counts = {}
    for r in records:
        if r.status in ("Taken", "Missed"):
            c = counts.setdefault(r.patient_id, {"taken": 0, "missed": 0})
            c["taken" if r.status == "Taken" else "missed"] += 1

    users = db.query(models.User).all()
    by_id = {u.id: u for u in users}
    caregivers_of, patients_of = {}, {}
    for l in db.query(models.CaregiverPatient).all():
        caregivers_of.setdefault(l.patient_id, []).append(l.caregiver_id)
        patients_of.setdefault(l.caregiver_id, []).append(l.patient_id)

    def tm(uid):
        c = counts.get(uid, {"taken": 0, "missed": 0})
        return c["taken"], c["missed"]

    patients = []
    for u in users:
        if u.role != "patient":
            continue
        t, m = tm(u.id)
        patients.append({
            "id": u.id, "full_name": u.full_name, "email": u.email,
            "taken": t, "missed": m, "adherence": adherence(t, m),
            "caregivers": [by_id[c].full_name for c in caregivers_of.get(u.id, []) if c in by_id],
        })

    caregivers = []
    for u in users:
        if u.role != "caregiver":
            continue
        pids = [p for p in patients_of.get(u.id, []) if p in by_id]
        t = sum(tm(p)[0] for p in pids)
        m = sum(tm(p)[1] for p in pids)
        caregivers.append({
            "id": u.id, "full_name": u.full_name, "email": u.email,
            "patient_count": len(pids), "taken": t, "missed": m, "adherence": adherence(t, m),
            "patients": [{"name": by_id[p].full_name, "adherence": adherence(*tm(p))} for p in pids],
        })

    # Lowest adherence first (people with no data go last) so problems are at the top
    order = lambda r: (r["adherence"] is None, r["adherence"] if r["adherence"] is not None else 0)
    patients.sort(key=order)
    caregivers.sort(key=order)

    pt_t = sum(p["taken"] for p in patients)
    pt_m = sum(p["missed"] for p in patients)
    return {
        "days": days,
        "patient_overall": adherence(pt_t, pt_m),
        "patients": patients,
        "caregivers": caregivers,
    }