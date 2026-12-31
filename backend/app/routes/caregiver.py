
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime
from app.models.reminder import Reminder
from app.models.dose import Dose
from app.models.caregiver_assignment import CaregiverAssignment
from app.models.patient_profile import PatientProfile
from app.models.medication import Medication
from app.models.notification import Notification
from app.models.health_condition import HealthCondition
from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.models.caregiver_profile import CaregiverProfile
from app.schemas import CaregiverProfileUpdate, CaregiverProfileResponse


router = APIRouter(
    prefix="/caregiver",
    tags=["Caregiver Profile"]
)


@router.get("/profile", response_model=CaregiverProfileResponse)
def get_caregiver_profile(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Caregiver")),
    db: Session = Depends(get_db)
):
    profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.user_id
    ).first()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver profile not found. Please update your profile first."
        )

    return {
        "user_id": current_user.user_id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "contact_number": profile.contact_number
    }


@router.put("/profile", response_model=CaregiverProfileResponse)
def update_caregiver_profile(
    profile_data: CaregiverProfileUpdate,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Caregiver")),
    db: Session = Depends(get_db)
):
    profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.user_id
    ).first()

    if not profile:
        profile = CaregiverProfile(user_id=current_user.user_id)
        db.add(profile)

    profile.contact_number = profile_data.contact_number

    try:
        db.commit()
        db.refresh(profile)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update caregiver profile."
        )

    return {
        "user_id": current_user.user_id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "contact_number": profile.contact_number
    }

@router.get("/dashboard")
def get_caregiver_dashboard(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Caregiver")),
    db: Session = Depends(get_db)
):
    caregiver_profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.user_id
    ).first()

    if not caregiver_profile:
        raise HTTPException(
            status_code=404,
            detail="Caregiver profile not found."
        )

    assignments = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver_profile.caregiver_id,
        CaregiverAssignment.status == "Active"
    ).all()

    assigned_patients = []

    for assignment in assignments:
        patient = db.query(PatientProfile).filter(
            PatientProfile.patient_id == assignment.patient_id
        ).first()

        if not patient:
            continue

        patient_user = db.query(User).filter(
            User.user_id == patient.user_id
        ).first()

        if not patient_user:
            continue

        medications = db.query(Medication).filter(
            Medication.patient_id == patient.patient_id,
            Medication.is_active == True
        ).all()

        unread_count = db.query(Notification).filter(
            Notification.user_id == patient.user_id,
            Notification.is_read == "Unread"
        ).count()

        assigned_patients.append({
            "patient_id": patient.patient_id,
            "full_name": patient_user.full_name,
            "email": patient_user.email,
            "contact_number": patient.contact_number,
            "active_medications": [
                {
                    "medication_id": medication.medication_id,
                    "medication_name": medication.medication_name,
                    "dosage": medication.dosage,
                    "frequency": medication.frequency,
                    "scheduled_time": medication.scheduled_time
                }
                for medication in medications
            ],
            "unread_notification_count": unread_count
        })

    return {
        "caregiver_profile": {
            "user_id": current_user.user_id,
            "full_name": current_user.full_name,
            "email": current_user.email,
            "contact_number": caregiver_profile.contact_number
        },
        "total_assigned_patients": len(assigned_patients),
        "assigned_patients": assigned_patients
    }

@router.get("/patients/{patient_id}")
def get_assigned_patient_details(
    patient_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Caregiver")),
    db: Session = Depends(get_db)
):
    # Find caregiver profile
    caregiver_profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.user_id
    ).first()

    if not caregiver_profile:
        raise HTTPException(
            status_code=404,
            detail="Caregiver profile not found."
        )

    # Verify active patient assignment
    assignment = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver_profile.caregiver_id,
        CaregiverAssignment.patient_id == patient_id,
        CaregiverAssignment.status == "Active"
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=403,
            detail="You are not actively assigned to this patient."
        )

    # Find patient profile
    patient = db.query(PatientProfile).filter(
        PatientProfile.patient_id == patient_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient not found."
        )

    # Find patient user details
    patient_user = db.query(User).filter(
        User.user_id == patient.user_id
    ).first()

    if not patient_user:
        raise HTTPException(
            status_code=404,
            detail="Patient user not found."
        )

    # Get active medications
    medications = db.query(Medication).filter(
        Medication.patient_id == patient_id,
        Medication.is_active == True
    ).all()

    # Get reminders
    reminders = db.query(Reminder).filter(
        Reminder.patient_id == patient_id
    ).order_by(
        Reminder.reminder_date.desc(),
        Reminder.reminder_time.desc()
    ).all()

    # Get dose history
    doses = db.query(Dose).filter(
        Dose.patient_id == patient_id
    ).order_by(
        Dose.scheduled_date.desc(),
        Dose.scheduled_time.desc()
    ).all()

    # Get unread notifications
    unread_count = db.query(Notification).filter(
        Notification.user_id == patient.user_id,
        Notification.is_read == "Unread"
    ).count()
    health_conditions = db.query(HealthCondition).filter(
        HealthCondition.patient_id == patient_id
    ).all()
    return {
        "patient_profile": {
            "patient_id": patient.patient_id,
            "user_id": patient_user.user_id,
            "full_name": patient_user.full_name,
            "email": patient_user.email,
            "date_of_birth": patient.date_of_birth,
            "contact_number": patient.contact_number
        },
        "active_medications": [
            {
                "medication_id": medication.medication_id,
                "medication_name": medication.medication_name,
                "dosage": medication.dosage,
                "frequency": medication.frequency,
                "scheduled_time": medication.scheduled_time,
                "start_date": medication.start_date,
                "end_date": medication.end_date
            }
            for medication in medications
        ],
        "reminders": [
            {
                "reminder_id": reminder.reminder_id,
                "medication_id": reminder.medication_id,
                "reminder_date": reminder.reminder_date,
                "reminder_time": reminder.reminder_time,
                "status": reminder.status,
                "message": reminder.message
            }
            for reminder in reminders
        ],
        "dose_history": [
            {
                "dose_id": dose.dose_id,
                "medication_id": dose.medication_id,
                "scheduled_date": dose.scheduled_date,
                "scheduled_time": dose.scheduled_time,
                "status": dose.status,
                "taken_at": dose.taken_at,
                "notes": dose.notes
            }
            for dose in doses
        ],
        "unread_notification_count": unread_count,
        "health_conditions": [
        {
            "condition_id": condition.condition_id,
            "condition_name": condition.condition_name,
            "description": condition.description,
            "diagnosed_on": condition.diagnosed_on
        }
        for condition in health_conditions
    ]
    }

@router.get("/patients/{patient_id}/medication-monitoring")
def get_patient_medication_monitoring(
    patient_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Caregiver")),
    db: Session = Depends(get_db)
):
    # Find caregiver profile
    caregiver_profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.user_id
    ).first()

    if not caregiver_profile:
        raise HTTPException(
            status_code=404,
            detail="Caregiver profile not found."
        )

    # Verify active assignment
    assignment = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver_profile.caregiver_id,
        CaregiverAssignment.patient_id == patient_id,
        CaregiverAssignment.status == "Active"
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=403,
            detail="You are not actively assigned to this patient."
        )

    # Verify patient exists
    patient = db.query(PatientProfile).filter(
        PatientProfile.patient_id == patient_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient not found."
        )

    # Get active medications
    medications = db.query(Medication).filter(
        Medication.patient_id == patient_id,
        Medication.is_active == True
    ).all()

    medication_monitoring = []

    for medication in medications:

        # Get dose history for this medication
        doses = db.query(Dose).filter(
            Dose.patient_id == patient_id,
            Dose.medication_id == medication.medication_id
        ).order_by(
            Dose.scheduled_date.desc(),
            Dose.scheduled_time.desc()
        ).all()

        # Get pending reminders
        pending_reminders = db.query(Reminder).filter(
            Reminder.patient_id == patient_id,
            Reminder.medication_id == medication.medication_id,
            Reminder.status == "Pending"
        ).order_by(
            Reminder.reminder_date.asc(),
            Reminder.reminder_time.asc()
        ).all()

        taken_count = sum(
            1 for dose in doses if dose.status == "Taken"
        )

        missed_count = sum(
            1 for dose in doses if dose.status == "Missed"
        )

        skipped_count = sum(
            1 for dose in doses if dose.status == "Skipped"
        )
        total_recorded_doses = (
            taken_count + missed_count + skipped_count
        )
        adherence_percentage = (
            round((taken_count / total_recorded_doses) * 100, 2)
            if total_recorded_doses > 0
            else 0
        )

        medication_monitoring.append({
            "medication_id": medication.medication_id,
            "medication_name": medication.medication_name,
            "dosage": medication.dosage,
            "frequency": medication.frequency,
            "scheduled_time": medication.scheduled_time,
            "taken_doses": taken_count,
            "missed_doses": missed_count,
            "skipped_doses": skipped_count,
            "total_recorded_doses": total_recorded_doses,
            "adherence_percentage": adherence_percentage,
            "pending_reminders": [
                {
                    "reminder_id": reminder.reminder_id,
                    "reminder_date": reminder.reminder_date,
                    "reminder_time": reminder.reminder_time,
                    "status": reminder.status,
                    "message": reminder.message
                }
                for reminder in pending_reminders
            ],
            "dose_history": [
                {
                    "dose_id": dose.dose_id,
                    "scheduled_date": dose.scheduled_date,
                    "scheduled_time": dose.scheduled_time,
                    "status": dose.status,
                    "taken_at": dose.taken_at,
                    "notes": dose.notes
                }
                for dose in doses
            ]
        })

    return {
        "patient_id": patient_id,
        "total_active_medications": len(medications),
        "medication_monitoring": medication_monitoring
    }

@router.get("/dashboard/summary")
def get_caregiver_dashboard_summary(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Caregiver")),
    db: Session = Depends(get_db)
):
    # Find caregiver profile
    caregiver_profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.user_id
    ).first()

    if not caregiver_profile:
        raise HTTPException(
            status_code=404,
            detail="Caregiver profile not found."
        )

    # Get active patient assignments
    assignments = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver_profile.caregiver_id,
        CaregiverAssignment.status == "Active"
    ).all()

    patient_summaries = []
    total_active_medications = 0
    total_taken_doses = 0
    total_missed_doses = 0
    total_skipped_doses = 0
    total_overdue_reminders = 0

    for assignment in assignments:

        patient = db.query(PatientProfile).filter(
            PatientProfile.patient_id == assignment.patient_id
        ).first()

        if not patient:
            continue

        patient_user = db.query(User).filter(
            User.user_id == patient.user_id
        ).first()

        if not patient_user:
            continue

        medications = db.query(Medication).filter(
            Medication.patient_id == patient.patient_id,
            Medication.is_active == True
        ).all()

        medication_ids = [
            medication.medication_id
            for medication in medications
        ]

        doses = db.query(Dose).filter(
            Dose.patient_id == patient.patient_id,
            Dose.medication_id.in_(medication_ids)
        ).all() if medication_ids else []
        reminders = db.query(Reminder).filter(
            Reminder.patient_id == patient.patient_id,
            Reminder.status != "Cancelled"
        ).all()

        overdue_count = 0

        for reminder in reminders:
            scheduled_datetime = datetime.combine(
                reminder.reminder_date,
                reminder.reminder_time
            )

            matching_dose = db.query(Dose).filter(
                Dose.patient_id == patient.patient_id,
                Dose.medication_id == reminder.medication_id,
                Dose.scheduled_date == reminder.reminder_date,
                Dose.scheduled_time == reminder.reminder_time
            ).first()

            if not matching_dose and scheduled_datetime < datetime.now():
                overdue_count += 1

        taken_count = sum(
            1 for dose in doses if dose.status == "Taken"
        )

        missed_count = sum(
            1 for dose in doses if dose.status == "Missed"
        )

        skipped_count = sum(
            1 for dose in doses if dose.status == "Skipped"
        )

        total_recorded = (
            taken_count + missed_count + skipped_count
        )

        adherence_percentage = (
            round((taken_count / total_recorded) * 100, 2)
            if total_recorded > 0
            else 0
        )

        patient_summaries.append({
            "patient_id": patient.patient_id,
            "full_name": patient_user.full_name,
            "email": patient_user.email,
            "active_medications_count": len(medications),
            "taken_doses": taken_count,
            "missed_doses": missed_count,
            "skipped_doses": skipped_count,
            "overdue_reminders": overdue_count,
            "total_recorded_doses": total_recorded,
            "adherence_percentage": adherence_percentage,
            "needs_attention": missed_count > 0 or overdue_count > 0
        })

        total_active_medications += len(medications)
        total_taken_doses += taken_count
        total_missed_doses += missed_count
        total_skipped_doses += skipped_count
        total_overdue_reminders += overdue_count

    total_recorded_doses = (
        total_taken_doses
        + total_missed_doses
        + total_skipped_doses
    )

    overall_adherence = (
        round(
            (total_taken_doses / total_recorded_doses) * 100,
            2
        )
        if total_recorded_doses > 0
        else 0
    )

    patients_needing_attention = sum(
        1 for patient in patient_summaries
        if patient["needs_attention"]
    )

    return {
        "caregiver_profile": {
            "user_id": current_user.user_id,
            "full_name": current_user.full_name,
            "email": current_user.email
        },
        "total_assigned_patients": len(patient_summaries),
        "total_active_medications": total_active_medications,
        "total_taken_doses": total_taken_doses,
        "total_missed_doses": total_missed_doses,
        "total_skipped_doses": total_skipped_doses,
        "total_overdue_reminders": total_overdue_reminders,
        "overall_adherence_percentage": overall_adherence,
        "patients_needing_attention": patients_needing_attention,
        "assigned_patients": patient_summaries
    }
@router.get("/patients/{patient_id}/health-conditions")
def get_patient_health_conditions(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Caregiver"))
):
    caregiver = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.user_id
    ).first()

    if not caregiver:
        raise HTTPException(
            status_code=404,
            detail="Caregiver profile not found"
        )

    assignment = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver.caregiver_id,
        CaregiverAssignment.patient_id == patient_id,
        CaregiverAssignment.status == "Active"
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=403,
            detail="You are not assigned to this patient"
        )

    conditions = db.query(HealthCondition).filter(
        HealthCondition.patient_id == patient_id
    ).all()

    return {
        "patient_id": patient_id,
        "total_conditions": len(conditions),
        "health_conditions": [
            {
                "condition_id": condition.condition_id,
                "condition_name": condition.condition_name,
                "description": condition.description,
                "diagnosed_on": condition.diagnosed_on
            }
            for condition in conditions
        ]
    }

@router.get("/alerts")
def get_caregiver_alerts(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Caregiver")),
    db: Session = Depends(get_db)
):
    caregiver = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.user_id
    ).first()

    if not caregiver:
        raise HTTPException(
            status_code=404,
            detail="Caregiver profile not found."
        )

    assignments = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver.caregiver_id,
        CaregiverAssignment.status == "Active"
    ).all()

    alerts = []

    for assignment in assignments:
        patient = db.query(PatientProfile).filter(
            PatientProfile.patient_id == assignment.patient_id
        ).first()

        if not patient:
            continue

        patient_user = db.query(User).filter(
            User.user_id == patient.user_id
        ).first()

        if not patient_user:
            continue

        reminders = db.query(Reminder).filter(
            Reminder.patient_id == patient.patient_id
        ).all()

        notifications = db.query(Notification).filter(
            Notification.user_id == patient.user_id,
            Notification.is_read == "Unread"
        ).all()

        for reminder in reminders:
            dose = db.query(Dose).filter(
                Dose.dose_id == reminder.dose_id
            ).first() if reminder.dose_id else db.query(Dose).filter(
                Dose.patient_id == patient.patient_id,
                Dose.medication_id == reminder.medication_id,
                Dose.scheduled_date == reminder.reminder_date,
                Dose.scheduled_time == reminder.reminder_time
            ).first()
            scheduled_datetime = datetime.combine(
                reminder.reminder_date,
                reminder.reminder_time
            )

            alert_type = "Medication Reminder"
            alert_status = reminder.status
            alert_message = reminder.message

            if dose:
                alert_status = dose.status

                if dose.status == "Missed":
                    alert_type = "Missed Medication"

                elif dose.status == "Skipped":
                    alert_type = "Skipped Medication"

                elif dose.status == "Taken":
                    alert_type = "Medication Taken"

            elif scheduled_datetime < datetime.now():
                alert_type = "Overdue Medication"
                alert_status = "Overdue"
                alert_message = (
                    reminder.message +
                    " No dose has been recorded for this scheduled time."
                )

            alerts.append({
                "patient_id": patient.patient_id,
                "patient_name": patient_user.full_name,
                "type": alert_type,
                "message": alert_message,
                "date": reminder.reminder_date,
                "time": reminder.reminder_time,
                "status": alert_status
            })

        for notification in notifications:
            alerts.append({
                "patient_id": patient.patient_id,
                "patient_name": patient_user.full_name,
                "type": "Notification",
                "message": notification.message,
                "date": notification.created_at.date(),
                "time": notification.created_at.time(),
                "status": notification.is_read
            })

    return {
        "total_alerts": len(alerts),
        "alerts": alerts
    }