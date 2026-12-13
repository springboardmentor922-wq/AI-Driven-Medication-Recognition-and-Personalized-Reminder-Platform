from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from . import models
from .database import get_db
from .admin import require_role

router = APIRouter(tags=["Caregiver Dashboard"])

LOW_STOCK_LIMIT = 10  # medicine with this many (or fewer) left = refill alert


def calc_age(dob):
    if not dob:
        return None
    t = date.today()
    return t.year - dob.year - ((t.month, t.day) < (dob.month, dob.day))


def get_assigned_patients(db: Session, caregiver_id: int):
    return (
        db.query(models.User)
        .join(models.CaregiverAssignment, models.CaregiverAssignment.patient_id == models.User.id)
        .filter(models.CaregiverAssignment.caregiver_id == caregiver_id)
        .all()
    )


@router.get("/caregiver/dashboard")
def caregiver_dashboard(
    db: Session = Depends(get_db),
    caregiver: models.User = Depends(require_role("caregiver")),
):
    today = date.today()
    today_str = today.strftime("%Y-%m-%d")
    week_ago = (today - timedelta(days=7)).strftime("%Y-%m-%d")

    patients = get_assigned_patients(db, caregiver.id)

    cards = []
    missed_alerts = []
    refill_alerts = []
    active_today = 0
    missed_today_total = 0

    for p in patients:
        doses = db.query(models.DoseHistory).filter(models.DoseHistory.patient_id == p.id).all()

        taken = sum(1 for d in doses if d.status == "Taken")
        missed = sum(1 for d in doses if d.status == "Missed")
        decided = taken + missed
        adherence = round(taken / decided * 100) if decided else None

        today_doses = [d for d in doses if d.scheduled_date == today_str]
        missed_today = sum(1 for d in today_doses if d.status == "Missed")
        if today_doses:
            active_today += 1
        missed_today_total += missed_today

        low_meds = (
            db.query(models.Medicine)
            .filter(
                models.Medicine.patient_id == p.id,
                models.Medicine.status == "Active",
                models.Medicine.total_quantity <= LOW_STOCK_LIMIT,
            )
            .all()
        )

        profile = db.query(models.PatientProfile).filter(models.PatientProfile.user_id == p.id).first()
        conditions = [
            c.condition_name
            for c in db.query(models.HealthCondition).filter(models.HealthCondition.patient_id == p.id).all()
        ]

        needs_attention = (
            missed_today > 0
            or len(low_meds) > 0
            or (adherence is not None and adherence < 70)
        )

        cards.append({
            "id": p.id,
            "full_name": p.full_name,
            "email": p.email,
            "age": calc_age(profile.date_of_birth) if profile else None,
            "conditions": conditions,
            "adherence_pct": adherence,
            "missed_today": missed_today,
            "low_stock_count": len(low_meds),
            "status": "Needs Attention" if needs_attention else "Stable",
        })

        for d in doses:
            if d.status == "Missed" and d.scheduled_date >= week_ago:
                missed_alerts.append({
                    "type": "missed",
                    "patient_name": p.full_name,
                    "message": f"Missed dose: {d.medicine.name if d.medicine else 'Medicine'}",
                    "when": f"{d.scheduled_date} {d.scheduled_time}",
                })

        for m in low_meds:
            refill_alerts.append({
                "type": "refill",
                "patient_name": p.full_name,
                "message": f"Refill needed: {m.name} ({m.total_quantity} left)",
                "when": "Now",
            })

    missed_alerts.sort(key=lambda a: a["when"], reverse=True)

    return {
        "stats": {
            "assigned_patients": len(patients),
            "active_today": active_today,
            "missed_today": missed_today_total,
            "refill_alerts": len(refill_alerts),
        },
        "patients": cards,
        "alerts": missed_alerts[:8] + refill_alerts,
    }


@router.get("/caregiver/patient/{patient_id}")
def caregiver_patient_detail(
    patient_id: int,
    db: Session = Depends(get_db),
    caregiver: models.User = Depends(require_role("caregiver")),
):
    # SECURITY: caregiver can only see patients assigned to them
    assigned = (
        db.query(models.CaregiverAssignment)
        .filter(
            models.CaregiverAssignment.caregiver_id == caregiver.id,
            models.CaregiverAssignment.patient_id == patient_id,
        )
        .first()
    )
    if not assigned:
        raise HTTPException(status_code=403, detail="This patient is not assigned to you")

    patient = db.query(models.User).filter(models.User.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    profile = db.query(models.PatientProfile).filter(models.PatientProfile.user_id == patient_id).first()

    conditions = [
        c.condition_name
        for c in db.query(models.HealthCondition).filter(models.HealthCondition.patient_id == patient_id).all()
    ]

    medicines = db.query(models.Medicine).filter(models.Medicine.patient_id == patient_id).all()
    schedules = db.query(models.MedicationSchedule).filter(models.MedicationSchedule.patient_id == patient_id).all()

    month_ago = (date.today() - timedelta(days=30)).strftime("%Y-%m-%d")
    history = (
        db.query(models.DoseHistory)
        .filter(models.DoseHistory.patient_id == patient_id, models.DoseHistory.scheduled_date >= month_ago)
        .order_by(models.DoseHistory.id.desc())
        .limit(50)
        .all()
    )

    return {
        "id": patient.id,
        "full_name": patient.full_name,
        "email": patient.email,
        "age": calc_age(profile.date_of_birth) if profile else None,
        "gender": profile.gender if profile else None,
        "phone": profile.phone if profile else None,
        "conditions": conditions,
        "medicines": [
            {
                "id": m.id, "name": m.name, "medicine_type": m.medicine_type,
                "dosage": m.dosage, "total_quantity": m.total_quantity,
                "frequency": m.frequency, "status": m.status,
            }
            for m in medicines
        ],
        "schedules": [
            {
                "id": s.id,
                "medicine_name": s.medicine.name if s.medicine else "Medicine",
                "dosage": s.dosage, "time_slot": s.time_slot,
                "exact_time": s.exact_time, "repeat_days": s.repeat_days,
            }
            for s in schedules
        ],
        "history": [
            {
                "id": h.id,
                "medicine_name": h.medicine.name if h.medicine else "Medicine",
                "scheduled_date": h.scheduled_date,
                "scheduled_time": h.scheduled_time,
                "actual_action_time": h.actual_action_time or "-",
                "status": h.status,
            }
            for h in history
        ],
    }