
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import date, datetime, time, timedelta
from backend.services.dose_service import generate_doses_for_date
from backend.database import get_db
from sqlalchemy.exc import SQLAlchemyError
from backend.models import (
    User,
    Medication,
    UserRole,
    PatientCaregiverAssignment,
    MedicationSchedule,
    MedicationRecurrence,
    MedicationDose,
    DoseStatus

)

from backend.schemas import (
    MedicationCreate,
    MedicationResponse,
    MedicationScheduleCreate,
    MedicationScheduleResponse,
    MedicationRecurrenceCreate,
    MedicationRecurrenceResponse,
    MedicationDoseResponse,
    DoseActionRequest
)
from backend.routers.dependencies import get_current_user, require_role


router = APIRouter(
    prefix="/medications",
    tags=["Medication Management"]
)


# ==========================================
# HELPER: GET PATIENT-OWNED MEDICATION
# ==========================================

def get_patient_medication(
    medication_id: int,
    patient_id: int,
    db: Session
):
    medication = (
        db.query(Medication)
        .filter(
            Medication.id == medication_id,
            Medication.patient_id == patient_id
        )
        .first()
    )

    if not medication:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication not found."
        )

    return medication

# ==========================================
# MILESTONE 2: MEDICATION RECURRENCE
# ==========================================

@router.post(
    "/{medication_id}/recurrence",
    response_model=MedicationRecurrenceResponse,
    status_code=status.HTTP_200_OK
)
def create_or_update_medication_recurrence(
    medication_id: int,
    recurrence_data: MedicationRecurrenceCreate,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """
    Create or update recurrence settings for a patient's medication.
    """

    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    recurrence = (
        db.query(MedicationRecurrence)
        .filter(
            MedicationRecurrence.medication_id == medication.id
        )
        .first()
    )

    # Assign the appropriate default unit.
    unit = recurrence_data.interval_unit

    if recurrence_data.recurrence_type == "daily":
        unit = "days"
    elif recurrence_data.recurrence_type == "weekly":
        unit = "weeks"
    elif recurrence_data.recurrence_type == "monthly":
        unit = "months"

    try:
        if recurrence is None:
            recurrence = MedicationRecurrence(
                medication_id=medication.id,
                anchor_date=medication.start_date
            )
            db.add(recurrence)

        recurrence.recurrence_type = recurrence_data.recurrence_type
        recurrence.interval_value = recurrence_data.interval_value
        recurrence.interval_unit = unit
        recurrence.weekdays = recurrence_data.weekdays
        recurrence.day_of_month = recurrence_data.day_of_month
        recurrence.anchor_date = medication.start_date

        db.commit()
        db.refresh(recurrence)

        return recurrence

    except Exception:
        db.rollback()
        raise


@router.get(
    "/{medication_id}/recurrence",
    response_model=MedicationRecurrenceResponse
)
def get_medication_recurrence(
    medication_id: int,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """
    Retrieve recurrence settings for a patient's medication.
    """

    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    recurrence = (
        db.query(MedicationRecurrence)
        .filter(
            MedicationRecurrence.medication_id == medication.id
        )
        .first()
    )

    if not recurrence:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication recurrence settings not found."
        )

    return recurrence


# ==========================================
# EXISTING MEDICATION CRUD
# ==========================================

@router.post(
    "/",
    response_model=MedicationResponse,
    status_code=status.HTTP_201_CREATED
)

@router.post(
    "/",
    response_model=MedicationResponse,
    status_code=status.HTTP_201_CREATED
)
def add_medication(
    medication_data: MedicationCreate,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    if (
        medication_data.end_date
        and medication_data.end_date < medication_data.start_date
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End date cannot be earlier than start date."
        )

    try:
        new_medication = Medication(
            patient_id=current_user.id,
            medicine_name=medication_data.medicine_name,
            dosage=medication_data.dosage,
            frequency=medication_data.frequency,
            start_date=medication_data.start_date,
            end_date=medication_data.end_date,
            instructions=medication_data.instructions
        )

        db.add(new_medication)
        db.flush()

        new_recurrence = MedicationRecurrence(
            medication_id=new_medication.id,
            recurrence_type="daily",
            interval_value=1,
            interval_unit="days",
            weekdays=None,
            day_of_month=None,
            anchor_date=medication_data.start_date
        )

        db.add(new_recurrence)
        db.commit()
        db.refresh(new_medication)

        return new_medication

    except Exception:
        db.rollback()
        raise


@router.get(
    "/",
    response_model=list[MedicationResponse]
)
def get_medications(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    medications = (
        db.query(Medication)
        .filter(Medication.patient_id == current_user.id)
        .order_by(Medication.created_at.desc())
        .all()
    )

    return medications


@router.put(
    "/{medication_id}",
    response_model=MedicationResponse
)
def update_medication(
    medication_id: int,
    medication_data: MedicationCreate,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
)
    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    if medication_data.end_date and medication_data.end_date < medication_data.start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End date cannot be earlier than start date."
        )
   # Update medication details
    medication.medicine_name = medication_data.medicine_name
    medication.dosage = medication_data.dosage
    medication.frequency = medication_data.frequency
    medication.start_date = medication_data.start_date
    medication.end_date = medication_data.end_date
    medication.instructions = medication_data.instructions

    # Synchronize recurrence anchor with the medication start date
    recurrence = (
        db.query(MedicationRecurrence)
        .filter(
            MedicationRecurrence.medication_id == medication_id
        )
        .first()
    )

    if recurrence:
        recurrence.anchor_date = medication_data.start_date

    db.commit()
    db.refresh(medication)

    return medication

@router.delete(
    "/{medication_id}",
    status_code=status.HTTP_200_OK
)
def delete_medication(
    medication_id: int,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    schedules = (
        db.query(MedicationSchedule)
        .filter(MedicationSchedule.medication_id == medication_id)
        .all()
    )

    schedule_ids = [schedule.id for schedule in schedules]

    # Preserve medication history if dose records exist.
    if schedule_ids:
        existing_dose = (
            db.query(MedicationDose)
            .filter(MedicationDose.schedule_id.in_(schedule_ids))
            .first()
        )

        if existing_dose:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "This medication has dose history and cannot be permanently "
                    "deleted. Preserve its records and deactivate its schedules."
                )
            )
    # No dose history exists, so related records can safely be removed.

    recurrence = (
        db.query(MedicationRecurrence)
        .filter(
            MedicationRecurrence.medication_id == medication_id
        )
        .first()
    )

    if recurrence:
        db.delete(recurrence)

    # Delete recurrence before deleting the medication.
    db.flush()

    for schedule in schedules:
        db.delete(schedule)

    # Delete schedules before deleting the medication.
    db.flush()

    try:
        db.delete(medication)
        db.commit()

    except SQLAlchemyError as e:
        db.rollback()
        print("MEDICATION DELETE ERROR:", repr(e))

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.orig) if hasattr(e, "orig") else str(e)
        )

    return {
        "message": "Medication deleted successfully."
    }
@router.get(
    "/patient/{patient_id}",
    response_model=list[MedicationResponse]
)
def get_patient_medications_for_caregiver(
    patient_id: int,
    current_user: User = Depends(require_role(UserRole.CAREGIVER)),
    db: Session = Depends(get_db)
):
    assignment = (
        db.query(PatientCaregiverAssignment)
        .filter(
            PatientCaregiverAssignment.patient_id == patient_id,
            PatientCaregiverAssignment.caregiver_id == current_user.id,
            PatientCaregiverAssignment.is_active == True
        )
        .first()
    )

    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this patient."
        )

    medications = (
        db.query(Medication)
        .filter(Medication.patient_id == patient_id)
        .order_by(Medication.created_at.desc())
        .all()
    )

    return medications


# ==========================================
# MILESTONE 2: MEDICATION SCHEDULE MANAGEMENT
# ==========================================

@router.post(
    "/{medication_id}/schedules",
    response_model=MedicationScheduleResponse,
    status_code=status.HTTP_201_CREATED
)
def add_medication_schedule(
    medication_id: int,
    schedule_data: MedicationScheduleCreate,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    # Prevent duplicate active reminder times.
    existing_schedule = (
        db.query(MedicationSchedule)
        .filter(
            MedicationSchedule.medication_id == medication.id,
            MedicationSchedule.scheduled_time == schedule_data.scheduled_time,
            MedicationSchedule.is_active == True
        )
        .first()
    )

    if existing_schedule:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active schedule already exists for this time."
        )

    new_schedule = MedicationSchedule(
        medication_id=medication.id,
        scheduled_time=schedule_data.scheduled_time,
        is_active=True
    )

    db.add(new_schedule)
    db.commit()
    db.refresh(new_schedule)

    return new_schedule


@router.get(
    "/{medication_id}/schedules",
    response_model=list[MedicationScheduleResponse]
)
def get_medication_schedules(
    medication_id: int,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    schedules = (
        db.query(MedicationSchedule)
        .filter(
            MedicationSchedule.medication_id == medication.id
        )
        .order_by(MedicationSchedule.scheduled_time.asc())
        .all()
    )

    return schedules


@router.put(
    "/{medication_id}/schedules/{schedule_id}",
    response_model=MedicationScheduleResponse
)
def update_medication_schedule(
    medication_id: int,
    schedule_id: int,
    schedule_data: MedicationScheduleCreate,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    schedule = (
        db.query(MedicationSchedule)
        .filter(
            MedicationSchedule.id == schedule_id,
            MedicationSchedule.medication_id == medication.id
        )
        .first()
    )

    if not schedule:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication schedule not found."
        )

    duplicate = (
        db.query(MedicationSchedule)
        .filter(
            MedicationSchedule.medication_id == medication.id,
            MedicationSchedule.scheduled_time == schedule_data.scheduled_time,
            MedicationSchedule.is_active == True,
            MedicationSchedule.id != schedule.id
        )
        .first()
    )

    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another active schedule already exists for this time."
        )

    schedule.scheduled_time = schedule_data.scheduled_time
    db.commit()
    db.refresh(schedule)

    return schedule


@router.delete(
    "/{medication_id}/schedules/{schedule_id}",
    status_code=status.HTTP_200_OK
)
def deactivate_medication_schedule(
    medication_id: int,
    schedule_id: int,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    schedule = (
        db.query(MedicationSchedule)
        .filter(
            MedicationSchedule.id == schedule_id,
            MedicationSchedule.medication_id == medication.id
        )
        .first()
    )

    if not schedule:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication schedule not found."
        )

        # Deactivate this medication schedule.
    schedule.is_active = False

    # Cancel all pending doses linked to this schedule.
    pending_doses = (
        db.query(MedicationDose)
        .filter(
            MedicationDose.schedule_id == schedule_id,
            MedicationDose.status == DoseStatus.PENDING
        )
        .all()
    )

    for dose in pending_doses:
        dose.status = DoseStatus.CANCELLED
        dose.snoozed_until = None

    db.commit()
    return {
        "message": "Medication schedule deactivated successfully."
    }


# ==========================================
# MILESTONE 2: DOSE GENERATION AND TRACKING
# ==========================================

@router.post(
    "/generate-doses",
    status_code=status.HTTP_200_OK
)
def generate_patient_doses(
    target_date: date,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """
    Generate pending dose records for the logged-in patient
    for the selected date.
    """

    result = generate_doses_for_date(
    db=db,
    patient_id=current_user.id,
    target_date=target_date
)

    return result



@router.get(
    "/doses",
    response_model=list[MedicationDoseResponse]
)
def get_patient_doses(
    target_date: date = None,
    period: str = None,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """
    Retrieve dose history for the logged-in patient.

    Supported filters:
    - No filter: all dose records
    - target_date only: selected date
    - period=daily: selected date
    - period=weekly: Monday to Sunday
    - period=monthly: complete calendar month
    """

    query = (
        db.query(MedicationDose, Medication)
        .join(
            Medication,
            MedicationDose.medication_id == Medication.id
        )
        .filter(
            MedicationDose.patient_id == current_user.id,
            Medication.patient_id == current_user.id
        )
    )

    if period is not None:
        period = period.lower()

        if period not in ["daily", "weekly", "monthly"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Period must be daily, weekly, or monthly."
            )

        selected_date = target_date or date.today()

        if period == "daily":
            start_date = selected_date
            end_date = selected_date + timedelta(days=1)

        elif period == "weekly":
            start_date = selected_date - timedelta(
                days=selected_date.weekday()
            )
            end_date = start_date + timedelta(days=7)

        else:
            start_date = selected_date.replace(day=1)

            if start_date.month == 12:
                end_date = date(start_date.year + 1, 1, 1)
            else:
                end_date = date(
                    start_date.year,
                    start_date.month + 1,
                    1
                )

        query = query.filter(
            MedicationDose.scheduled_datetime >= datetime.combine(
                start_date, time.min
            ),
            MedicationDose.scheduled_datetime < datetime.combine(
                end_date, time.min
            )
        )

    elif target_date is not None:
        query = query.filter(
            MedicationDose.scheduled_datetime >= datetime.combine(
                target_date, time.min
            ),
            MedicationDose.scheduled_datetime < datetime.combine(
                target_date + timedelta(days=1), time.min
            )
        )

    results = (
        query
        .order_by(MedicationDose.scheduled_datetime.asc())
        .all()
    )

    doses = []

    for dose, medication in results:
        dose_data = MedicationDoseResponse.model_validate(dose)

        dose_data.medicine_name = medication.medicine_name
        dose_data.dosage = medication.dosage
        dose_data.frequency = medication.frequency

        doses.append(dose_data)

    return doses


# ==========================================
# MILESTONE 2: DOSE ACTIONS
# ==========================================

@router.patch(
    "/doses/{dose_id}/action",
    response_model=MedicationDoseResponse
)
def update_dose_action(
    dose_id: int,
    action_data: DoseActionRequest,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """
    Mark a dose as taken, missed, or snooze its reminder.
    Patients can update only their own dose records.
    """

    dose = (
        db.query(MedicationDose)
        .filter(
            MedicationDose.id == dose_id,
            MedicationDose.patient_id == current_user.id
        )
        .first()
    )

    if not dose:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dose record not found."
        )

    # Do not allow changing an already completed dose.
    if dose.status != DoseStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This dose has already been completed."
        )

    if action_data.action == "taken":
        dose.status = DoseStatus.TAKEN
        dose.taken_at = datetime.now()
        dose.snoozed_until = None

    elif action_data.action == "missed":
        dose.status = DoseStatus.MISSED
        dose.taken_at = None
        dose.snoozed_until = None

    elif action_data.action == "snooze":
        # Do not allow snoozing before the scheduled dose time.
        if datetime.now() < dose.scheduled_datetime:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You can only snooze a dose after its scheduled time."
            )

        if not action_data.snooze_minutes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Snooze duration is required."
            )

        dose.snoozed_until = (
            datetime.now()
            + timedelta(minutes=action_data.snooze_minutes)
        )

    db.commit()
    db.refresh(dose)


    medication = (
        db.query(Medication)
        .filter(
            Medication.id == dose.medication_id,
            Medication.patient_id == current_user.id
        )
        .first()
    )

    dose_data = MedicationDoseResponse.model_validate(dose)

    if medication:
        dose_data.medicine_name = medication.medicine_name
        dose_data.dosage = medication.dosage
        dose_data.frequency = medication.frequency

    return dose_data