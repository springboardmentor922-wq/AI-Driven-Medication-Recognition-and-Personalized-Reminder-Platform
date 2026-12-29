
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo
from backend.services.dose_service import generate_doses_for_date
from backend.database import get_db
from sqlalchemy.exc import SQLAlchemyError
from decimal import Decimal
from backend.models import (
    User,
    Medication,
    UserRole,
    PatientCaregiverAssignment,
    MedicationSchedule,
    MedicationRecurrence,
    MedicationDose,
    MedicationStockTransaction,
    DoseStatus
)

from backend.schemas import (
    MedicationCreate,
    MedicationResponse,
    MedicationScheduleCreate,
    MedicationScheduleResponse,
    MedicationRecurrenceCreate,
    MedicationRecurrenceResponse,
    CaregiverMedicationStockResponse,
    MedicationDoseResponse,
    DoseActionRequest,
    CaregiverMedicationScheduleResponse,
    MedicationStockUpdate,
    MedicationStockAdjustment,
    MedicationStockResponse,
    MedicationStockTransactionResponse,
    MedicationRefillPredictionResponse,
    MedicationAdherenceResponse,
    MedicationLowStockThresholdUpdate,
    MedicationLowStockThresholdResponse,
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
):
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
        # Remove stock ledger records before deleting the medication.
    db.query(MedicationStockTransaction).filter(
        MedicationStockTransaction.medication_id == medication_id,
        MedicationStockTransaction.patient_id == current_user.id
    ).delete(synchronize_session=False)

    db.flush()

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


@router.get(
    "/patient/{patient_id}/doses",
    response_model=list[MedicationDoseResponse]
)
def get_assigned_patient_doses(
    patient_id: int,
    target_date: date = None,
    period: str = None,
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

    query = (
        db.query(MedicationDose, Medication)
        .join(
            Medication,
            MedicationDose.medication_id == Medication.id
        )
        .filter(
            MedicationDose.patient_id == patient_id,
            Medication.patient_id == patient_id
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
            end_date = start_date + timedelta(days=1)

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

    results = query.order_by(
        MedicationDose.scheduled_datetime.asc()
    ).all()

    doses = []

    for dose, medication in results:
        dose_data = MedicationDoseResponse.model_validate(dose)
        dose_data.medicine_name = medication.medicine_name
        dose_data.dosage = medication.dosage
        dose_data.frequency = medication.frequency
        doses.append(dose_data)

    return doses


@router.get(
    "/patient/{patient_id}/analytics/adherence",
    response_model=MedicationAdherenceResponse
)
def get_assigned_patient_adherence(
    patient_id: int,
    period: str = "monthly",
    target_date: date = None,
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

    period = period.lower()

    if period not in ["daily", "weekly", "monthly"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Period must be daily, weekly, or monthly."
        )

    selected_date = target_date or date.today()

    if period == "daily":
        start_date = selected_date
        exclusive_end_date = start_date + timedelta(days=1)

    elif period == "weekly":
        start_date = selected_date - timedelta(
            days=selected_date.weekday()
        )
        exclusive_end_date = start_date + timedelta(days=7)

    else:
        start_date = selected_date.replace(day=1)

        if start_date.month == 12:
            exclusive_end_date = date(
                start_date.year + 1, 1, 1
            )
        else:
            exclusive_end_date = date(
                start_date.year,
                start_date.month + 1,
                1
            )

    doses = (
        db.query(MedicationDose)
        .join(
            Medication,
            MedicationDose.medication_id == Medication.id
        )
        .filter(
            MedicationDose.patient_id == patient_id,
            Medication.patient_id == patient_id,
            MedicationDose.scheduled_datetime >= datetime.combine(
                start_date, time.min
            ),
            MedicationDose.scheduled_datetime < datetime.combine(
                exclusive_end_date, time.min
            ),
            MedicationDose.status != DoseStatus.CANCELLED
        )
        .all()
    )

    taken_doses = sum(
        1 for dose in doses
        if dose.status == DoseStatus.TAKEN
    )

    missed_doses = sum(
        1 for dose in doses
        if dose.status == DoseStatus.MISSED
    )

    pending_doses = sum(
        1 for dose in doses
        if dose.status == DoseStatus.PENDING
    )

    total_doses = taken_doses + missed_doses + pending_doses
    completed_doses = taken_doses + missed_doses

    adherence_percentage = (
        round((taken_doses / completed_doses) * 100, 2)
        if completed_doses > 0
        else 0.0
    )

    message = (
        "No completed doses were recorded for this period."
        if completed_doses == 0
        else "Adherence calculated from completed medication doses."
    )

    return MedicationAdherenceResponse(
        patient_id=patient_id,
        period=period,
        start_date=start_date,
        end_date=exclusive_end_date - timedelta(days=1),
        total_doses=total_doses,
        taken_doses=taken_doses,
        missed_doses=missed_doses,
        pending_doses=pending_doses,
        adherence_percentage=adherence_percentage,
        completed_doses=completed_doses,
        message=message
    )

@router.get(
    "/patient/{patient_id}/schedules",
    response_model=list[CaregiverMedicationScheduleResponse]
)
def get_assigned_patient_schedules(
    patient_id: int,
    current_user: User = Depends(require_role(UserRole.CAREGIVER)),
    db: Session = Depends(get_db)
):
    assignment = db.query(PatientCaregiverAssignment).filter(
        PatientCaregiverAssignment.patient_id == patient_id,
        PatientCaregiverAssignment.caregiver_id == current_user.id,
        PatientCaregiverAssignment.is_active == True
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this patient."
        )

    schedules = (
        db.query(MedicationSchedule, Medication)
        .join(
            Medication,
            MedicationSchedule.medication_id == Medication.id
        )
        .filter(Medication.patient_id == patient_id)
        .order_by(
            Medication.medicine_name,
            MedicationSchedule.scheduled_time
        )
        .all()
    )

    return [
        CaregiverMedicationScheduleResponse(
            medication_id=medication.id,
            medicine_name=medication.medicine_name,
            dosage=medication.dosage,
            scheduled_time=schedule.scheduled_time,
            is_active=schedule.is_active
        )
        for schedule, medication in schedules
    ]

@router.get(
    "/patient/{patient_id}/stock",
    response_model=list[CaregiverMedicationStockResponse]
)
def get_assigned_patient_stock(
    patient_id: int,
    current_user: User = Depends(require_role(UserRole.CAREGIVER)),
    db: Session = Depends(get_db)
):
    assignment = db.query(PatientCaregiverAssignment).filter(
        PatientCaregiverAssignment.patient_id == patient_id,
        PatientCaregiverAssignment.caregiver_id == current_user.id,
        PatientCaregiverAssignment.is_active == True
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this patient."
        )

    medications = db.query(Medication).filter(
        Medication.patient_id == patient_id
    ).order_by(Medication.medicine_name).all()

    return [
        CaregiverMedicationStockResponse(
            medication_id=medication.id,
            medicine_name=medication.medicine_name,
            stock_quantity=medication.stock_quantity,
            stock_unit=medication.stock_unit,
            low_stock_threshold=medication.low_stock_threshold,
            is_low_stock=(
                medication.stock_quantity is not None
                and medication.low_stock_threshold is not None
                and medication.stock_quantity <= medication.low_stock_threshold
            )
        )
        for medication in medications
    ]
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

    Stock is deducted only when a pending dose is successfully
    marked as taken. Dose status, stock and ledger are committed
    in one transaction.
    """

    try:
        # Lock the dose to prevent concurrent duplicate actions.
        dose = (
            db.query(MedicationDose)
            .filter(
                MedicationDose.id == dose_id,
                MedicationDose.patient_id == current_user.id
            )
            .with_for_update()
            .first()
        )

        if not dose:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Dose record not found."
            )

        if dose.status != DoseStatus.PENDING:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This dose has already been completed."
            )

        # Lock the associated medication while checking or changing stock.
        medication = (
            db.query(Medication)
            .filter(
                Medication.id == dose.medication_id,
                Medication.patient_id == current_user.id
            )
            .with_for_update()
            .first()
        )

        if not medication:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Associated medication not found."
            )

        if action_data.action == "taken":

            stock_values = (
                medication.stock_quantity,
                medication.stock_unit,
                medication.quantity_per_dose
            )

            # Existing medicines without configured stock remain supported.
            if all(value is None for value in stock_values):
                pass

            # Reject incomplete stock configuration.
            elif any(value is None for value in stock_values):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "Medication stock configuration is incomplete. "
                        "Please configure stock before recording this dose."
                    )
                )

            else:
                current_stock = Decimal(
                    str(medication.stock_quantity)
                )
                quantity_to_deduct = Decimal(
                    str(medication.quantity_per_dose)
                )

                if current_stock < 0 or quantity_to_deduct <= 0:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Medication stock configuration is invalid."
                    )

                if current_stock < quantity_to_deduct:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=(
                            f"Insufficient stock. Available: "
                            f"{current_stock} {medication.stock_unit}; "
                            f"required: {quantity_to_deduct} "
                            f"{medication.stock_unit}."
                        )
                    )

                previous_stock = current_stock
                new_stock = current_stock - quantity_to_deduct

                medication.stock_quantity = new_stock

                stock_transaction = MedicationStockTransaction(
                    medication_id=medication.id,
                    patient_id=current_user.id,
                    dose_id=dose.id,
                    transaction_type="DOSE_TAKEN",
                    quantity_change=-quantity_to_deduct,
                    previous_quantity=previous_stock,
                    new_quantity=new_stock,
                    note="Stock deducted after dose marked as taken."
                )

                db.add(stock_transaction)

            dose.status = DoseStatus.TAKEN
            dose.taken_at = datetime.now()
            dose.snoozed_until = None

        elif action_data.action == "missed":

            dose.status = DoseStatus.MISSED
            dose.taken_at = None
            dose.snoozed_until = None

        elif action_data.action == "snooze":

            current_time = datetime.now(
                ZoneInfo("Asia/Kolkata")
            ).replace(tzinfo=None)

            if current_time < dose.scheduled_datetime:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        "You can only snooze a dose after its scheduled time."
                    )
                )

            if not action_data.snooze_minutes:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Snooze duration is required."
                )

            dose.snoozed_until = (
                current_time
                + timedelta(minutes=action_data.snooze_minutes)
            )

        # Dose, medication stock and stock ledger commit together.
        db.commit()
        db.refresh(dose)
        db.refresh(medication)

        dose_data = MedicationDoseResponse.model_validate(dose)
        dose_data.medicine_name = medication.medicine_name
        dose_data.dosage = medication.dosage
        dose_data.frequency = medication.frequency

        return dose_data

    except HTTPException:
        db.rollback()
        raise

    except SQLAlchemyError as e:
        db.rollback()
        print("DOSE ACTION / STOCK UPDATE ERROR:", repr(e))

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update dose and medication stock."
        )


# ==========================================
# MILESTONE 3: MEDICATION STOCK MANAGEMENT
# ==========================================

@router.put(
    "/{medication_id}/stock/threshold",
    response_model=MedicationLowStockThresholdResponse
)
def configure_low_stock_threshold(
    medication_id: int,
    threshold_data: MedicationLowStockThresholdUpdate,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """Configure the low-stock alert threshold for a medication."""

    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    if medication.stock_quantity is None or medication.stock_unit is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Configure medication stock before setting a low-stock threshold."
        )

    medication.low_stock_threshold = threshold_data.low_stock_threshold

    try:
        db.commit()
        db.refresh(medication)

        return MedicationLowStockThresholdResponse(
            medication_id=medication.id,
            low_stock_threshold=medication.low_stock_threshold,
            stock_quantity=medication.stock_quantity,
            stock_unit=medication.stock_unit
        )

    except SQLAlchemyError as e:
        db.rollback()
        print("LOW STOCK THRESHOLD UPDATE ERROR:", repr(e))

        raise HTTPException(
            status_code=500,
            detail="Unable to configure low-stock threshold."
        )

@router.put(
    "/{medication_id}/stock",
    response_model=MedicationStockResponse
)
def configure_medication_stock(
    medication_id: int,
    stock_data: MedicationStockUpdate,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """Configure initial stock for a medication."""

    try:
        medication = (
            db.query(Medication)
            .filter(
                Medication.id == medication_id,
                Medication.patient_id == current_user.id
            )
            .with_for_update()
            .first()
        )

        if not medication:
            raise HTTPException(status_code=404, detail="Medication not found.")

        if any(value is not None for value in (
            medication.stock_quantity,
            medication.stock_unit,
            medication.quantity_per_dose
        )):
            raise HTTPException(
                status_code=409,
                detail="Stock is already configured. Use stock adjustments."
            )

        quantity = Decimal(str(stock_data.stock_quantity))
        per_dose = Decimal(str(stock_data.quantity_per_dose))

        medication.stock_quantity = quantity
        medication.stock_unit = stock_data.stock_unit
        medication.quantity_per_dose = per_dose

        db.add(MedicationStockTransaction(
            medication_id=medication.id,
            patient_id=current_user.id,
            transaction_type="INITIAL",
            quantity_change=quantity,
            previous_quantity=Decimal("0"),
            new_quantity=quantity,
            note="Initial stock configured."
        ))

        db.commit()
        db.refresh(medication)

        return MedicationStockResponse(
            medication_id=medication.id,
            stock_quantity=medication.stock_quantity,
            stock_unit=medication.stock_unit,
            quantity_per_dose=medication.quantity_per_dose,
            low_stock_threshold=medication.low_stock_threshold
        )

    except HTTPException:
        db.rollback()
        raise
    except SQLAlchemyError as e:
        db.rollback()
        print("INITIAL STOCK CONFIGURATION ERROR:", repr(e))
        raise HTTPException(status_code=500, detail="Unable to configure medication stock.")


@router.get(
    "/{medication_id}/stock",
    response_model=MedicationStockResponse
)
def get_medication_stock(
    medication_id: int,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    medication = get_patient_medication(medication_id, current_user.id, db)

    return MedicationStockResponse(
        medication_id=medication.id,
        stock_quantity=medication.stock_quantity,
        stock_unit=medication.stock_unit,
        quantity_per_dose=medication.quantity_per_dose,
        low_stock_threshold=medication.low_stock_threshold
    )


@router.post(
    "/{medication_id}/stock/adjustments",
    response_model=MedicationStockResponse
)
def adjust_medication_stock(
    medication_id: int,
    adjustment: MedicationStockAdjustment,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """Manually add or remove medication stock."""

    try:
        medication = (
            db.query(Medication)
            .filter(
                Medication.id == medication_id,
                Medication.patient_id == current_user.id
            )
            .with_for_update()
            .first()
        )

        if not medication:
            raise HTTPException(status_code=404, detail="Medication not found.")

        if (
            medication.stock_quantity is None
            or medication.stock_unit is None
            or medication.quantity_per_dose is None
        ):
            raise HTTPException(
                status_code=409,
                detail="Configure medication stock before making adjustments."
            )

        previous_stock = Decimal(str(medication.stock_quantity))
        quantity = Decimal(str(adjustment.quantity))

        if adjustment.action == "add":
            new_stock = previous_stock + quantity
            transaction_type = "MANUAL_ADD"
            quantity_change = quantity
        else:
            if quantity > previous_stock:
                raise HTTPException(
                    status_code=409,
                    detail="Cannot remove more stock than is currently available."
                )

            new_stock = previous_stock - quantity
            transaction_type = "MANUAL_REMOVE"
            quantity_change = -quantity

        medication.stock_quantity = new_stock

        db.add(MedicationStockTransaction(
            medication_id=medication.id,
            patient_id=current_user.id,
            transaction_type=transaction_type,
            quantity_change=quantity_change,
            previous_quantity=previous_stock,
            new_quantity=new_stock,
            note=adjustment.note
        ))

        db.commit()
        db.refresh(medication)

        return MedicationStockResponse(
            medication_id=medication.id,
            stock_quantity=medication.stock_quantity,
            stock_unit=medication.stock_unit,
            quantity_per_dose=medication.quantity_per_dose,
            low_stock_threshold=medication.low_stock_threshold
        )

    except HTTPException:
        db.rollback()
        raise
    except SQLAlchemyError as e:
        db.rollback()
        print("STOCK ADJUSTMENT ERROR:", repr(e))
        raise HTTPException(status_code=500, detail="Unable to adjust medication stock.")


@router.get(
    "/{medication_id}/stock/transactions",
    response_model=list[MedicationStockTransactionResponse]
)
def get_medication_stock_transactions(
    medication_id: int,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """Return stock transaction history for a patient's medication."""

    get_patient_medication(medication_id, current_user.id, db)

    return (
        db.query(MedicationStockTransaction)
        .filter(
            MedicationStockTransaction.medication_id == medication_id,
            MedicationStockTransaction.patient_id == current_user.id
        )
        .order_by(
            MedicationStockTransaction.created_at.desc(),
            MedicationStockTransaction.id.desc()
        )
        .all()
    )



# ==========================================
# MILESTONE 3 - MEDICATION REFILL PREDICTION
# ==========================================

@router.get(
    "/{medication_id}/refill-prediction",
    response_model=MedicationRefillPredictionResponse
)
def get_medication_refill_prediction(
    medication_id: int,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """Predict medication refill needs using actual stock consumption."""

    medication = get_patient_medication(
        medication_id,
        current_user.id,
        db
    )

    # Validate stock configuration
    if (
        medication.stock_quantity is None
        or medication.stock_unit is None
        or medication.quantity_per_dose is None
    ):
        raise HTTPException(
            status_code=409,
            detail="Configure medication stock before requesting refill prediction."
        )

    current_stock = Decimal(str(medication.stock_quantity))
    today = date.today()
    analysis_start = datetime.now() - timedelta(days=30)

    # Check whether medication is out of stock
    if current_stock <= 0:
        return MedicationRefillPredictionResponse(
            medication_id=medication.id,
            medicine_name=medication.medicine_name,
            current_stock=current_stock,
            stock_unit=medication.stock_unit,
            analysis_period_days=30,
            prediction_status="out_of_stock",
            estimated_days_remaining=0,
            predicted_depletion_date=today,
            recommended_refill_date=today,
            message="Medication stock is empty. Refill is needed immediately."
        )

    # Fetch actual medication consumption transactions
    transactions = (
        db.query(MedicationStockTransaction)
        .filter(
            MedicationStockTransaction.medication_id == medication.id,
            MedicationStockTransaction.patient_id == current_user.id,
            MedicationStockTransaction.transaction_type == "DOSE_TAKEN",
            MedicationStockTransaction.created_at >= analysis_start,
            MedicationStockTransaction.quantity_change < 0
        )
        .all()
    )

    # Calculate total actual consumption
    total_consumption = sum(
        (
            abs(Decimal(str(transaction.quantity_change)))
            for transaction in transactions
        ),
        Decimal("0")
    )

    # Check whether any consumption was recorded
    if total_consumption <= 0:
        return MedicationRefillPredictionResponse(
            medication_id=medication.id,
            medicine_name=medication.medicine_name,
            current_stock=current_stock,
            stock_unit=medication.stock_unit,
            analysis_period_days=30,
            prediction_status="insufficient_data",
            message=(
                "No recorded medication consumption was found in the last "
                "30 days. More consumption data is required for refill prediction."
            )
        )

    # Count distinct calendar days with recorded consumption
    consumption_days = {
        transaction.created_at.date()
        for transaction in transactions
        if transaction.created_at is not None
    }

    # Require at least 7 distinct consumption days
    if len(consumption_days) < 7:
        return MedicationRefillPredictionResponse(
            medication_id=medication.id,
            medicine_name=medication.medicine_name,
            current_stock=current_stock,
            stock_unit=medication.stock_unit,
            analysis_period_days=30,
            prediction_status="insufficient_data",
            message=(
                f"Consumption was recorded on only {len(consumption_days)} "
                "distinct days in the last 30 days. At least 7 distinct "
                "days are required for a reliable refill prediction."
            )
        )

    # Calculate average daily consumption over 30 days
    average_daily_consumption = (
        total_consumption / Decimal("30")
    )

    # Estimate remaining stock duration
    estimated_days = int(
        current_stock / average_daily_consumption
    )

    # Predict stock depletion date
    depletion_date = today + timedelta(days=estimated_days)

    # Recommend refilling 5 days before depletion
    refill_date = depletion_date - timedelta(days=5)

    # Do not recommend a past refill date
    if refill_date < today:
        refill_date = today

    # Return refill prediction
    return MedicationRefillPredictionResponse(
        medication_id=medication.id,
        medicine_name=medication.medicine_name,
        current_stock=current_stock,
        stock_unit=medication.stock_unit,
        average_daily_consumption=average_daily_consumption.quantize(
            Decimal("0.01")
        ),
        estimated_days_remaining=estimated_days,
        predicted_depletion_date=depletion_date,
        recommended_refill_date=refill_date,
        analysis_period_days=30,
        prediction_status="prediction_available",
        message=(
            "Refill prediction calculated from recorded medication consumption."
        )
    )


# ==========================================
# MILESTONE 3: MEDICATION ADHERENCE ANALYTICS
# ==========================================

@router.get(
    "/analytics/adherence",
    response_model=MedicationAdherenceResponse
)
def get_medication_adherence(
    period: str = "monthly",
    target_date: date = None,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db)
):
    """
    Retrieve medication adherence analytics for the logged-in patient.

    Supported periods:
    - daily
    - weekly
    - monthly

    Cancelled doses are excluded from analytics.
    """

    period = period.lower()

    if period not in ["daily", "weekly", "monthly"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Period must be daily, weekly, or monthly."
        )

    selected_date = target_date or date.today()

    # Calculate the reporting date range
    if period == "daily":
        start_date = selected_date
        exclusive_end_date = start_date + timedelta(days=1)

    elif period == "weekly":
        start_date = selected_date - timedelta(
            days=selected_date.weekday()
        )
        exclusive_end_date = start_date + timedelta(days=7)

    else:
        start_date = selected_date.replace(day=1)

        if start_date.month == 12:
            exclusive_end_date = date(
                start_date.year + 1, 1, 1
            )
        else:
            exclusive_end_date = date(
                start_date.year,
                start_date.month + 1,
                1
            )

    # Fetch only the logged-in patient's medication doses
    doses = (
        db.query(MedicationDose)
        .join(
            Medication,
            MedicationDose.medication_id == Medication.id
        )
        .filter(
            MedicationDose.patient_id == current_user.id,
            Medication.patient_id == current_user.id,
            MedicationDose.scheduled_datetime >= datetime.combine(
                start_date, time.min
            ),
            MedicationDose.scheduled_datetime < datetime.combine(
                exclusive_end_date, time.min
            ),
            MedicationDose.status != DoseStatus.CANCELLED
        )
        .all()
    )

    # Calculate dose counts
    taken_doses = sum(
        1 for dose in doses
        if dose.status == DoseStatus.TAKEN
    )

    missed_doses = sum(
        1 for dose in doses
        if dose.status == DoseStatus.MISSED
    )

    pending_doses = sum(
        1 for dose in doses
        if dose.status == DoseStatus.PENDING
    )

    total_doses = (
        taken_doses + missed_doses + pending_doses
    )

    completed_doses = taken_doses + missed_doses

    # Calculate adherence percentage
    adherence_percentage = (
        round((taken_doses / completed_doses) * 100, 2)
        if completed_doses > 0
        else 0.0
    )

    if completed_doses == 0:
        message = (
            "No completed doses were recorded for this period."
        )
    else:
        message = (
            "Adherence calculated from completed medication doses."
        )

    return MedicationAdherenceResponse(
        patient_id=current_user.id,
        period=period,
        start_date=start_date,
        end_date=exclusive_end_date - timedelta(days=1),
        total_doses=total_doses,
        taken_doses=taken_doses,
        missed_doses=missed_doses,
        pending_doses=pending_doses,
        adherence_percentage=adherence_percentage,
        completed_doses=completed_doses,
        message=message
    )