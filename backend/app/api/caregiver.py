from datetime import datetime, date, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.analytics import _build_analytics_response
from app.core.database import get_db
from app.models import (
    Appointment,
    CaregiverPatientAssignment,
    CaregiverProfile,
    Medication,
    MedicationDoseHistory,
    MedicationSchedule,
    PatientProfile,
    Reminder,
    User,
)

router = APIRouter(
    prefix="/api/caregiver",
    tags=["Caregiver Dashboard"],
)

INDIA_TZ = timezone(timedelta(hours=5, minutes=30))


def require_caregiver(current_user: User):
    if current_user.role != "caregiver":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only caregiver accounts can access this resource.",
        )


@router.get("/dashboard")
def get_caregiver_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Read-only caregiver dashboard.

    Every patient record is scoped through:
    caregiver_profiles -> caregiver_patient_assignments
    -> patient_profiles -> users.
    """

    require_caregiver(current_user)

    caregiver = (
        db.query(CaregiverProfile)
        .filter(CaregiverProfile.user_id == current_user.id)
        .first()
    )

    if caregiver is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver profile not found.",
        )

    assignments = (
        db.query(CaregiverPatientAssignment, PatientProfile, User)
        .join(
            PatientProfile,
            PatientProfile.id ==
            CaregiverPatientAssignment.patient_profile_id,
        )
        .join(
            User,
            User.id == PatientProfile.user_id,
        )
        .filter(
            CaregiverPatientAssignment.caregiver_profile_id == caregiver.id,
            User.role == "patient",
            User.is_active.is_(True),
        )
        .order_by(PatientProfile.full_name.asc())
        .all()
    )

    patient_ids = [user.id for _, _, user in assignments]

    now_utc = datetime.now(timezone.utc)
    today_local = datetime.now(INDIA_TZ).date()

    today_start = datetime.combine(
        today_local, time.min, tzinfo=INDIA_TZ
    ).astimezone(timezone.utc)

    tomorrow_start = datetime.combine(
        today_local + timedelta(days=1),
        time.min,
        tzinfo=INDIA_TZ,
    ).astimezone(timezone.utc)

    history_start = now_utc - timedelta(days=7)

    medications = []
    schedules = []
    reminders = []
    history = []
    appointments = []

    if patient_ids:
        medications = (
            db.query(Medication)
            .filter(Medication.patient_id.in_(patient_ids))
            .order_by(Medication.name.asc())
            .all()
        )

        schedules = (
            db.query(MedicationSchedule)
            .filter(
                MedicationSchedule.patient_id.in_(patient_ids),
                MedicationSchedule.is_active.is_(True),
                MedicationSchedule.start_date <= today_local,
                (
                    MedicationSchedule.end_date.is_(None)
                    | (MedicationSchedule.end_date >= today_local)
                ),
            )
            .order_by(MedicationSchedule.reminder_time.asc())
            .all()
        )

        reminders = (
            db.query(Reminder)
            .filter(
                Reminder.patient_id.in_(patient_ids),
                Reminder.scheduled_for >= today_start,
                Reminder.scheduled_for < tomorrow_start,
            )
            .order_by(Reminder.scheduled_for.asc())
            .all()
        )

        history = (
            db.query(MedicationDoseHistory)
            .filter(
                MedicationDoseHistory.patient_id.in_(patient_ids),
                MedicationDoseHistory.scheduled_for >= history_start,
                MedicationDoseHistory.scheduled_for <= now_utc,
                MedicationDoseHistory.status.in_(("taken", "missed")),
            )
            .order_by(MedicationDoseHistory.scheduled_for.desc())
            .limit(300)
            .all()
        )

        appointments = (
            db.query(Appointment)
            .filter(
                Appointment.patient_id.in_(patient_ids),
                Appointment.status == "scheduled",
                Appointment.appointment_datetime >= now_utc,
            )
            .order_by(Appointment.appointment_datetime.asc())
            .limit(20)
            .all()
        )

    patient_names = {
        user.id: profile.full_name
        for _, profile, user in assignments
    }

    medication_map = {
        medication.id: medication
        for medication in medications
    }

    schedules_by_patient = {patient_id: [] for patient_id in patient_ids}
    reminders_by_patient = {patient_id: [] for patient_id in patient_ids}
    history_by_patient = {patient_id: [] for patient_id in patient_ids}
    appointments_by_patient = {patient_id: [] for patient_id in patient_ids}

    for schedule in schedules:
        medication = medication_map.get(schedule.medication_id)
        schedules_by_patient[schedule.patient_id].append({
            "id": schedule.id,
            "medication_id": schedule.medication_id,
            "medication_name": medication.name if medication else "Medication",
            "dosage": schedule.dosage,
            "reminder_time": schedule.reminder_time.isoformat(),
            "timezone": schedule.timezone,
            "frequency_type": schedule.frequency_type,
            "instructions": schedule.instructions,
        })

    for reminder in reminders:
        medication = medication_map.get(reminder.medication_id)
        reminders_by_patient[reminder.patient_id].append({
            "id": reminder.id,
            "medication_name": medication.name if medication else "Medication",
            "scheduled_for": reminder.scheduled_for.isoformat(),
            "status": reminder.status,
            "actual_action_at": (
                reminder.actual_action_at.isoformat()
                if reminder.actual_action_at else None
            ),
        })

    for item in history:
        history_by_patient[item.patient_id].append({
            "id": item.id,
            "medication_name": item.medication_name,
            "dosage": item.dosage,
            "scheduled_for": item.scheduled_for.isoformat(),
            "status": item.status,
            "actual_action_at": (
                item.actual_action_at.isoformat()
                if item.actual_action_at else None
            ),
        })

    for appointment in appointments:
        appointments_by_patient[appointment.patient_id].append({
            "id": appointment.id,
            "doctor_name": appointment.doctor_name,
            "specialty": appointment.specialty,
            "clinic_name": appointment.clinic_name,
            "appointment_datetime": appointment.appointment_datetime.isoformat(),
            "location": appointment.location,
            "status": appointment.status,
        })

    patient_results = []

    for assignment, profile, user in assignments:
        patient_medications = [
            medication for medication in medications
            if medication.patient_id == user.id
        ]

        patient_results.append({
            "id": user.id,
            "profile_id": profile.id,
            "name": profile.full_name,
            "relationship": assignment.relationship_label or
                            "Connected patient",
            "medications": [
                {
                    "id": medication.id,
                    "name": medication.name,
                    "dosage": medication.dosage,
                    "frequency": medication.frequency,
                    "quantity": medication.quantity,
                    "is_active": medication.is_active,
                    "health_condition": medication.health_condition,
                }
                for medication in patient_medications
            ],
            "schedules": schedules_by_patient[user.id],
            "reminders": reminders_by_patient[user.id],
            "history": history_by_patient[user.id],
            "appointments": appointments_by_patient[user.id],
        })

    taken_today = sum(1 for item in reminders if item.status == "taken")
    missed_today = sum(1 for item in reminders if item.status == "missed")
    pending_today = sum(
        1 for item in reminders
        if item.status in ("pending", "snoozed")
    )

    history_total = len(history)
    history_taken = sum(1 for item in history if item.status == "taken")

    adherence = (
        round((history_taken / history_total) * 100)
        if history_total else None
    )

    low_stock = [
        medication for medication in medications
        if medication.is_active
        and medication.quantity is not None
        and medication.quantity <= 5
    ]

    return {
        "caregiver": {
            "id": current_user.id,
            "name": caregiver.full_name,
        },
        "summary": {
            "assigned_patients": len(patient_results),
            "active_medications": sum(
                1 for item in medications if item.is_active
            ),
            "taken_today": taken_today,
            "missed_today": missed_today,
            "pending_today": pending_today,
            "refill_alerts": len(low_stock),
            "adherence_percent": adherence,
            "history_doses": history_total,
        },
        "refill_alerts": [
            {
                "patient_id": medication.patient_id,
                "patient_name": patient_names.get(
                    medication.patient_id, "Patient"
                ),
                "medication_name": medication.name,
                "quantity": medication.quantity,
            }
            for medication in low_stock
        ],
        "patients": patient_results,
        "appointments": [
            {
                **{
                    "id": item.id,
                    "patient_id": item.patient_id,
                    "patient_name": patient_names.get(
                        item.patient_id, "Patient"
                    ),
                },
                **appointments_by_patient[item.patient_id][
                    next(
                        (
                            i for i, value in enumerate(
                                appointments_by_patient[item.patient_id]
                            )
                            if value["id"] == item.id
                        ),
                        0,
                    )
                ],
            }
            for item in appointments
        ],
        "generated_at": now_utc.isoformat(),
    }


@router.get("/analytics/{patient_profile_id}")
def get_assigned_patient_analytics(
    patient_profile_id: int,
    days: int = Query(default=30, ge=7, le=365),
    period: str = Query(default="daily", pattern="^(daily|weekly|monthly)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return analytics only for a patient assigned to this caregiver."""

    require_caregiver(current_user)

    caregiver_profile = (
        db.query(CaregiverProfile)
        .filter(CaregiverProfile.user_id == current_user.id)
        .first()
    )

    if caregiver_profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver profile not found.",
        )

    # Check the assignment and patient account in one query.
    # An unassigned patient's existence is not disclosed.
    assignment = (
        db.query(CaregiverPatientAssignment)
        .join(
            PatientProfile,
            CaregiverPatientAssignment.patient_profile_id == PatientProfile.id,
        )
        .join(User, User.id == PatientProfile.user_id)
        .filter(
            CaregiverPatientAssignment.caregiver_profile_id == caregiver_profile.id,
            CaregiverPatientAssignment.patient_profile_id == patient_profile_id,
            User.role == "patient",
            User.is_active.is_(True),
        )
        .first()
    )

    if assignment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned patient not found.",
        )

    patient_profile = assignment.patient
    patient_user_id = patient_profile.user_id

    analytics = _build_analytics_response(
        db=db,
        patient_user_id=patient_user_id,
        days=days,
        period=period,
        subject_name=patient_profile.full_name,
    )

    analytics["patient"] = {
        "profile_id": patient_profile.id,
        "user_id": patient_user_id,
        "name": patient_profile.full_name,
    }

    return analytics
