from datetime import date, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import CaregiverAssignment, CaregiverProfile, DoseRecord, Medicine, PatientProfile, User
from backend.schemas.api import CaregiverUpdate
from backend.services.medications import (
    get_schedule_for_day,
    get_schedule_for_patients,
    medicine_payload,
    summarize_medicine_adherence,
)
from backend.services.refills import refill_prediction
from backend.utils.dependencies import require_roles

router = APIRouter(prefix="/caregivers", tags=["caregivers"])


def caregiver_profile(database: Session, user_id) -> CaregiverProfile:
    profile = database.query(CaregiverProfile).options(
        joinedload(CaregiverProfile.user),
        joinedload(CaregiverProfile.assignments).joinedload(CaregiverAssignment.patient).joinedload(PatientProfile.user),
        joinedload(CaregiverProfile.assignments).joinedload(CaregiverAssignment.patient).joinedload(PatientProfile.health_conditions),
    ).join(CaregiverProfile.user).filter(CaregiverProfile.user_id == user_id, User.is_active.is_(True)).first()
    if profile is None:
        raise HTTPException(status_code=404, detail="Caregiver profile not found")
    return profile


def assigned_patient_summary(profile: PatientProfile) -> dict:
    return {
        "patient_id": str(profile.patient_id),
        "full_name": profile.user.full_name,
        "email": profile.user.email,
        "date_of_birth": profile.date_of_birth.isoformat() if profile.date_of_birth else None,
        "contact_number": profile.contact_number,
    }


def active_assigned_patients(profile: CaregiverProfile) -> list[PatientProfile]:
    return [assignment.patient for assignment in profile.assignments if assignment.patient.user.is_active]


def get_assigned_patient(database: Session, caregiver_id: UUID, patient_id: UUID) -> PatientProfile:
    assignment = database.query(CaregiverAssignment).join(
        CaregiverAssignment.patient
    ).join(
        PatientProfile.user
    ).filter(
        CaregiverAssignment.caregiver_id == caregiver_id,
        CaregiverAssignment.patient_id == patient_id,
        User.is_active.is_(True),
    ).first()
    if assignment is None:
        raise HTTPException(status_code=404, detail="Patient profile not found")
    return assignment.patient


def dashboard_patient_summary(profile: PatientProfile, today: date, database: Session) -> dict:
    age = None
    if profile.date_of_birth:
        age = today.year - profile.date_of_birth.year - (
            (today.month, today.day) < (profile.date_of_birth.month, profile.date_of_birth.day)
        )
    medicines = database.query(Medicine).filter(
        Medicine.patient_id == profile.patient_id,
        Medicine.archived_at.is_(None),
    ).all()
    today_schedule = get_schedule_for_day(database, profile.patient_id, today)
    scheduled_count = len(today_schedule)
    taken_count = sum(1 for s in today_schedule if s["status"] == "taken")
    missed_count = sum(1 for s in today_schedule if s["status"] == "missed")
    low_stock_count = sum(
        1 for medicine in medicines
        if medicine.status == "active" and refill_prediction(medicine, today)["stock_status"] != "sufficient"
    )
    pending_count = sum(1 for slot in today_schedule if slot["status"] in {"upcoming", "snoozed"})
    total_due = taken_count + missed_count
    adherence = round((taken_count / total_due) * 100) if total_due > 0 else 0

    return {
        **assigned_patient_summary(profile),
        "age": age,
        "health_conditions": [item.condition_name for item in profile.health_conditions],
        "active_medicines_count": len([m for m in medicines if m.status == "active" and m.end_date >= today]),
        "today_scheduled": scheduled_count,
        "today_taken": taken_count,
        "today_missed": missed_count,
        "today_pending": pending_count,
        "today_adherence": adherence,
        "low_stock_count": low_stock_count,
    }


def caregiver_dashboard_data(database: Session, profile: CaregiverProfile, today: date) -> dict:
    patients = active_assigned_patients(profile)
    patient_ids = [p.patient_id for p in patients]

    all_today_slots = get_schedule_for_patients(database, patient_ids, today) if patient_ids else []
    doses_taken = sum(1 for s in all_today_slots if s["status"] == "taken")
    doses_missed = sum(1 for s in all_today_slots if s["status"] == "missed")
    doses_pending = sum(1 for s in all_today_slots if s["status"] in {"upcoming", "snoozed"})
    patient_names = {str(patient.patient_id): patient.user.full_name for patient in patients}
    upcoming_doses = [{
        **slot,
        "patient_name": patient_names.get(slot["patient_id"], "Patient"),
    } for slot in all_today_slots if slot["status"] in {"upcoming", "snoozed"}][:8]
    recent_records = database.query(DoseRecord).join(DoseRecord.medicine).options(
        joinedload(DoseRecord.medicine)
    ).filter(
        Medicine.patient_id.in_(patient_ids),
    ).order_by(DoseRecord.updated_at.desc()).limit(8).all() if patient_ids else []

    all_active_meds = database.query(Medicine).filter(
        Medicine.patient_id.in_(patient_ids),
        Medicine.archived_at.is_(None),
        Medicine.status == "active",
        Medicine.end_date >= today,
    ).all() if patient_ids else []

    low_stock_meds = [
        medicine for medicine in all_active_meds
        if refill_prediction(medicine, today)["stock_status"] != "sufficient"
    ]

    # Create real alerts list
    alerts = []
    for slot in all_today_slots:
        if slot["status"] == "missed":
            p = next((pt for pt in patients if str(pt.patient_id) == slot.get("patient_id")), None)
            alerts.append({
                "type": "missed_dose",
                "patient_name": p.user.full_name if p else "Patient",
                "medicine_name": slot["name"],
                "strength": slot["strength"],
                "scheduled_for": slot["scheduled_for"],
                "message": f"Missed {slot['name']} ({slot['dosage_amount']}) scheduled for {slot['scheduled_for'][-5:]}",
            })
    for med in low_stock_meds:
        p = next((pt for pt in patients if pt.patient_id == med.patient_id), None)
        alerts.append({
            "type": "low_stock",
            "patient_name": p.user.full_name if p else "Patient",
            "medicine_name": med.name,
            "strength": med.strength,
            "dosage_amount": med.dosage_amount,
            "dosage_unit": med.dosage_unit,
            "current_stock": med.current_stock,
            "threshold": med.low_stock_threshold,
            "quantity_unit": med.quantity_unit,
            "expected_refill_date": refill_prediction(med, today)["expected_refill_date"],
            "estimated_remaining_days": refill_prediction(med, today)["estimated_remaining_days"],
            "stock_status": refill_prediction(med, today)["stock_status"],
            "message": f"{med.name} has {med.current_stock:g} {med.quantity_unit} remaining; estimated refill date {refill_prediction(med, today)['expected_refill_date'] or 'unavailable'}.",
        })

    return {
        "patients": [dashboard_patient_summary(patient, today, database) for patient in patients],
        "summary": {
            "assigned_patients": len(patients),
            "total_health_conditions": sum(len(p.health_conditions) for p in patients),
            "doses_taken_today": doses_taken,
            "doses_pending_today": doses_pending,
            "doses_missed_today": doses_missed,
            "refill_alerts": len(low_stock_meds),
            "total_scheduled_today": len(all_today_slots),
        },
        "alerts": alerts[:20],
        "upcoming_doses": upcoming_doses,
        "recent_activity": [{
            "dose_id": str(record.dose_id),
            "patient_id": str(record.medicine.patient_id),
            "patient_name": patient_names.get(str(record.medicine.patient_id), "Patient"),
            "medicine_name": record.medicine.name,
            "strength": record.medicine.strength,
            "dosage_amount": record.medicine.dosage_amount,
            "dosage_unit": record.medicine.dosage_unit,
            "status": record.status,
            "scheduled_for": record.scheduled_for.isoformat(timespec="minutes"),
            "taken_at": record.taken_at.isoformat(timespec="minutes") if record.taken_at else None,
        } for record in recent_records],
    }


@router.get("/dashboard")
def read_dashboard(user: User = Depends(require_roles("caregiver")), database: Session = Depends(get_db)) -> dict:
    profile = caregiver_profile(database, user.user_id)
    return caregiver_dashboard_data(database, profile, date.today())


@router.get("/me")
def read_my_profile(user: User = Depends(require_roles("caregiver")), database: Session = Depends(get_db)) -> dict:
    profile = caregiver_profile(database, user.user_id)
    return {
        "user": {"user_id": str(user.user_id), "full_name": user.full_name, "email": user.email},
        "caregiver_id": str(profile.caregiver_id),
        "contact_number": profile.contact_number,
        "assigned_patients": [assigned_patient_summary(item.patient) for item in profile.assignments if item.patient.user.is_active],
    }


@router.put("/me")
def update_my_profile(
    payload: CaregiverUpdate,
    user: User = Depends(require_roles("caregiver")),
    database: Session = Depends(get_db),
) -> dict:
    profile = caregiver_profile(database, user.user_id)
    values = payload.model_dump(exclude_unset=True)
    if "full_name" in values:
        user.full_name = values["full_name"]
    if "email" in values:
        user.email = str(values["email"]).strip().lower()
    if "contact_number" in values:
        profile.contact_number = values["contact_number"]
    try:
        database.commit()
    except IntegrityError:
        database.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists") from None
    return read_my_profile(user, database)


@router.get("/assigned-patients")
def list_assigned_patients(user: User = Depends(require_roles("caregiver")), database: Session = Depends(get_db)) -> dict:
    profile = caregiver_profile(database, user.user_id)
    today = date.today()
    return {"items": [dashboard_patient_summary(item.patient, today, database) for item in profile.assignments if item.patient.user.is_active]}


@router.get("/assigned-patients/{patient_id}")
def read_assigned_patient(
    patient_id: UUID,
    user: User = Depends(require_roles("caregiver")),
    database: Session = Depends(get_db),
) -> dict:
    profile = caregiver_profile(database, user.user_id)
    patient = get_assigned_patient(database, profile.caregiver_id, patient_id)
    today = date.today()

    # Active medicines
    medicines = database.query(Medicine).filter(
        Medicine.patient_id == patient_id,
        Medicine.archived_at.is_(None),
    ).order_by(Medicine.name).all()

    # Today's schedule
    schedule = get_schedule_for_day(database, patient_id, today)

    # Weekly adherence (last 7 days)
    weekly = []
    tot_sched = 0
    tot_taken = 0
    tot_missed = 0
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        slots = get_schedule_for_day(database, patient_id, day)
        s_count = len(slots)
        t_count = sum(1 for s in slots if s["status"] == "taken")
        m_count = sum(1 for s in slots if s["status"] == "missed")
        p_count = sum(1 for s in slots if s["status"] in {"upcoming", "snoozed"})
        tot_sched += s_count
        tot_taken += t_count
        tot_missed += m_count
        weekly.append({
            "date": day.isoformat(),
            "label": day.strftime("%a"),
            "scheduled": s_count,
            "taken": t_count,
            "missed": m_count,
            "pending": p_count,
        })
    total_due = tot_taken + tot_missed
    overall_adherence = round((tot_taken / total_due) * 100) if total_due > 0 else 0

    # Low stock
    low_stock = [
        medicine for medicine in medicines
        if medicine.status == "active" and refill_prediction(medicine, today)["stock_status"] != "sufficient"
    ]

    age = None
    if patient.date_of_birth:
        age = today.year - patient.date_of_birth.year - (
            (today.month, today.day) < (patient.date_of_birth.month, patient.date_of_birth.day)
        )

    return {
        **assigned_patient_summary(patient),
        "age": age,
        "user": {"full_name": patient.user.full_name, "email": patient.user.email},
        "health_conditions": [{
            "condition_id": str(item.condition_id),
            "condition_name": item.condition_name,
            "description": item.description,
        } for item in patient.health_conditions],
        "medicines": [medicine_payload(m) for m in medicines],
        "schedule": schedule,
        "weekly_adherence": weekly,
        "adherence_percentage": overall_adherence,
        "refill_alerts": [{
            "medicine_id": str(m.medicine_id),
            "name": m.name,
            "strength": m.strength,
            "dosage_amount": m.dosage_amount,
            "current_stock": m.current_stock,
            "threshold": m.low_stock_threshold,
            "quantity_unit": m.quantity_unit,
            "refill_status": "refill_needed" if m.current_stock <= m.low_stock_threshold else "in_stock",
            **refill_prediction(m, today),
        } for m in low_stock],
    }


@router.get("/assigned-patients/{patient_id}/schedule")
def get_assigned_patient_schedule(
    patient_id: UUID,
    target_date: date = Query(default_factory=date.today, alias="date"),
    user: User = Depends(require_roles("caregiver")),
    database: Session = Depends(get_db),
) -> dict:
    profile = caregiver_profile(database, user.user_id)
    get_assigned_patient(database, profile.caregiver_id, patient_id)
    return {"date": target_date.isoformat(), "items": get_schedule_for_day(database, patient_id, target_date)}


@router.get("/assigned-patients/{patient_id}/history")
def get_assigned_patient_history(
    patient_id: UUID,
    limit: int = Query(default=100, ge=1, le=200),
    user: User = Depends(require_roles("caregiver")),
    database: Session = Depends(get_db),
) -> dict:
    profile = caregiver_profile(database, user.user_id)
    get_assigned_patient(database, profile.caregiver_id, patient_id)
    rows = database.query(DoseRecord).join(DoseRecord.medicine).options(
        joinedload(DoseRecord.medicine)
    ).filter(
        Medicine.patient_id == patient_id,
    ).order_by(DoseRecord.scheduled_for.desc()).limit(limit).all()
    return {"items": [{
        "dose_id": str(row.dose_id),
        "medicine_id": str(row.medicine_id),
        "medicine_name": row.medicine.name,
        "brand_name": row.medicine.brand_name,
        "generic_name": row.medicine.generic_name,
        "medicine_type": row.medicine.medicine_type,
        "strength": row.medicine.strength,
        "dosage_amount": row.medicine.dosage_amount,
        "dosage_unit": row.medicine.dosage_unit,
        "timing_slots": row.medicine.timing_slots,
        "current_stock": row.medicine.current_stock,
        "quantity_unit": row.medicine.quantity_unit,
        "low_stock_threshold": row.medicine.low_stock_threshold,
        "refill_status": "refill_needed" if row.medicine.current_stock <= row.medicine.low_stock_threshold else "in_stock",
        "scheduled_for": row.scheduled_for.isoformat(timespec="minutes"),
        "status": row.status,
        "taken_at": row.taken_at.isoformat(timespec="minutes") if row.taken_at else None,
        "snoozed_until": row.snoozed_until.isoformat(timespec="minutes") if row.snoozed_until else None,
    } for row in rows]}


@router.get("/assigned-patients/{patient_id}/reports/adherence")
def get_assigned_patient_adherence(
    patient_id: UUID,
    period: str = Query(default="weekly"),
    user: User = Depends(require_roles("caregiver")),
    database: Session = Depends(get_db),
) -> dict:
    profile = caregiver_profile(database, user.user_id)
    get_assigned_patient(database, profile.caregiver_id, patient_id)
    days_by_period = {"daily": 1, "weekly": 7, "monthly": 30}
    if period not in days_by_period:
        raise HTTPException(status_code=422, detail="Period must be daily, weekly, or monthly")

    today = date.today()
    day_count = days_by_period[period]
    days = []
    period_slots = []
    for offset in range(day_count - 1, -1, -1):
        selected_day = today - timedelta(days=offset)
        slots = get_schedule_for_day(database, patient_id, selected_day)
        period_slots.extend(slots)
        days.append({
            "date": selected_day.isoformat(),
            "label": selected_day.strftime("%a" if period != "monthly" else "%b %d"),
            "scheduled": len(slots),
            "taken": sum(slot["status"] == "taken" for slot in slots),
            "missed": sum(slot["status"] == "missed" for slot in slots),
            "pending": sum(slot["status"] in {"upcoming", "snoozed"} for slot in slots),
        })
    scheduled = sum(day["scheduled"] for day in days)
    taken = sum(day["taken"] for day in days)
    missed = sum(day["missed"] for day in days)
    pending = sum(day["pending"] for day in days)
    total_due = taken + missed
    return {
        "period": period,
        "days": days,
        "medicines": summarize_medicine_adherence(period_slots),
        "total_scheduled": scheduled,
        "total_due": total_due,
        "total_taken": taken,
        "total_missed": missed,
        "total_pending": pending,
        "adherence_percentage": round(taken / total_due * 100) if total_due else 0,
    }