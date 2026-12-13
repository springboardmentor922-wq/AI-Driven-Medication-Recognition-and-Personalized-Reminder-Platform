import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Medication, MedicationSchedule, User
from app.schemas.medication_schedule import (
    MedicationScheduleCreate,
    MedicationScheduleUpdate,
    MedicationScheduleResponse,
)

router = APIRouter(
    prefix="/api/schedules",
    tags=["Medication Schedules"],
)

logger = logging.getLogger("pillsync.medication_schedules")


def _notify_schedule_update(db, patient_id, schedule, action):
    try:
        from app.services.notification_dispatcher import notify_schedule_update
        notify_schedule_update(db, patient_id, schedule, action)
    except Exception:
        logger.exception(
            "Schedule notification failed after the schedule change was saved."
        )


def _sync_google_calendar(db, schedule):
    try:
        from app.services.google_calendar_service import sync_schedule
        sync_schedule(db, schedule)
    except Exception:
        logger.exception('Google Calendar sync failed after schedule change was saved.')


def require_patient(current_user: User):
    if current_user.role != "patient":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patient accounts can manage medication schedules.",
        )


def get_patient_medication(medication_id: int, patient_id: int, db: Session):
    medication = (
        db.query(Medication)
        .filter(
            Medication.id == medication_id,
            Medication.patient_id == patient_id,
        )
        .first()
    )

    if medication is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication not found.",
        )

    return medication


def get_patient_schedule(schedule_id: int, patient_id: int, db: Session):
    schedule = (
        db.query(MedicationSchedule)
        .filter(
            MedicationSchedule.id == schedule_id,
            MedicationSchedule.patient_id == patient_id,
        )
        .first()
    )

    if schedule is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication schedule not found.",
        )

    return schedule


def validate_schedule_dates(start_date, end_date):
    if end_date is not None and end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="End date cannot be earlier than start date.",
        )


def validate_recurrence(frequency_type, weekdays):
    if frequency_type == "selected_days" and not weekdays:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Select at least one weekday for this schedule.",
        )

    if frequency_type == "daily" and weekdays:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Daily schedules should not specify weekdays.",
        )

    if weekdays is not None:
        if len(weekdays) != len(set(weekdays)):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Duplicate weekdays are not allowed.",
            )

        if any(day < 0 or day > 6 for day in weekdays):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Weekdays must be between 0 and 6.",
            )


@router.get("/", response_model=list[MedicationScheduleResponse])
def list_schedules(
    medication_id: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    query = db.query(MedicationSchedule).filter(
        MedicationSchedule.patient_id == current_user.id
    )

    if medication_id is not None:
        query = query.filter(
            MedicationSchedule.medication_id == medication_id
        )

    return query.order_by(
        MedicationSchedule.reminder_time.asc()
    ).all()


@router.post(
    "/",
    response_model=MedicationScheduleResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_schedule(
    data: MedicationScheduleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    medication = get_patient_medication(
        data.medication_id,
        current_user.id,
        db,
    )

    if not medication.is_active:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Cannot create a schedule for an inactive medication.",
        )

    validate_schedule_dates(data.start_date, data.end_date)
    validate_recurrence(data.frequency_type, data.weekdays)

    if data.start_date < medication.start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Schedule cannot start before the medication start date.",
        )

    if medication.end_date is not None:
        if data.end_date is None or data.end_date > medication.end_date:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Schedule must end on or before the medication end date.",
            )

    schedule = MedicationSchedule(
        **data.model_dump(),
        patient_id=current_user.id,
    )

    db.add(schedule)
    db.commit()
    db.refresh(schedule)

    _notify_schedule_update(db, current_user.id, schedule, "created")
    _sync_google_calendar(db, schedule)

    return schedule


@router.get("/{schedule_id}", response_model=MedicationScheduleResponse)
def get_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    return get_patient_schedule(schedule_id, current_user.id, db)


@router.put("/{schedule_id}", response_model=MedicationScheduleResponse)
def update_schedule(
    schedule_id: int,
    data: MedicationScheduleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    schedule = get_patient_schedule(
        schedule_id,
        current_user.id,
        db,
    )

    update_data = data.model_dump(exclude_unset=True)

    new_start = update_data.get("start_date", schedule.start_date)
    new_end = update_data.get("end_date", schedule.end_date)

    new_frequency = update_data.get(
        "frequency_type",
        schedule.frequency_type,
    )

    # Daily recurrence must never retain selected weekdays.
    if (
        new_frequency == "daily"
        and "frequency_type" in update_data
        and "weekdays" not in update_data
    ):
        update_data["weekdays"] = []

    new_weekdays = update_data.get("weekdays", schedule.weekdays)

    validate_schedule_dates(new_start, new_end)
    validate_recurrence(new_frequency, new_weekdays)

    medication = get_patient_medication(
        schedule.medication_id,
        current_user.id,
        db,
    )

    if update_data.get("is_active") is True and not medication.is_active:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Cannot activate a schedule for an inactive medication.",
        )

    if new_start < medication.start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Schedule cannot start before the medication start date.",
        )

    if medication.end_date is not None:
        if new_end is None or new_end > medication.end_date:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Schedule must end on or before the medication end date.",
            )

    for field, value in update_data.items():
        setattr(schedule, field, value)

    db.commit()
    db.refresh(schedule)

    action = "deactivated" if not schedule.is_active else "updated"
    _notify_schedule_update(db, current_user.id, schedule, action)
    _sync_google_calendar(db, schedule)

    return schedule


@router.delete("/{schedule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    schedule = get_patient_schedule(
        schedule_id,
        current_user.id,
        db,
    )

    # Archive the schedule instead of deleting it.
    # This preserves associated reminder records and dose history.
    schedule.is_active = False

    db.commit()

    _notify_schedule_update(db, current_user.id, schedule, "deactivated")
    _sync_google_calendar(db, schedule)

    return None
