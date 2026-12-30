import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from googleapiclient.errors import HttpError
from pydantic import ValidationError
import requests
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.models.patient_profile import PatientProfile
from app.models.user import User, UserRole
from app.schemas.medication_schedules import (
    MedicationScheduleCreate,
    MedicationScheduleResponse,
    MedicationScheduleUpdate,
)
from app.services.google_calendar import (
    CalendarConnectionExpiredError,
    CalendarNotConfiguredError,
    cancel_schedule,
    mark_schedule_failed,
    sync_schedule,
)

logger = logging.getLogger(__name__)
router = APIRouter(
    prefix="/patients/me/medication-schedules",
    tags=["medication schedules"],
)


def _require_patient_profile(db: Session, patient_id: int) -> None:
    if db.get(PatientProfile, patient_id) is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The authenticated patient profile does not exist.",
        )


def _get_patient_medicine(
    db: Session,
    medicine_id: int,
    patient_id: int,
) -> Medicine:
    medicine = db.get(Medicine, medicine_id)
    if medicine is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medicine was not found.",
        )
    if medicine.patient_id != patient_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this medicine.",
        )
    return medicine


def _require_active_medicine(
    medicine: Medicine,
    schedule_is_active: bool,
) -> None:
    if schedule_is_active and not medicine.is_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active schedule requires an active medicine.",
        )


def _get_patient_schedule(
    db: Session,
    schedule_id: int,
    patient_id: int,
) -> MedicationSchedule:
    schedule = db.get(MedicationSchedule, schedule_id)
    if schedule is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication schedule was not found.",
        )
    if schedule.patient_id != patient_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this medication schedule.",
        )
    return schedule


def _commit_schedule(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                "Medication schedule could not be saved because one of its "
                "related records is invalid."
            ),
        ) from None


def _stored_values(
    schedule_data: MedicationScheduleCreate,
) -> dict[str, object]:
    values = schedule_data.model_dump()
    values["scheduled_times"] = [
        scheduled_time.isoformat()
        for scheduled_time in schedule_data.scheduled_times
    ]
    return values


def _sync_google_calendar(
    db: Session,
    schedule: MedicationSchedule,
    medicine: Medicine,
) -> None:
    try:
        sync_schedule(db, schedule, medicine)
    except (CalendarConnectionExpiredError, CalendarNotConfiguredError):
        logger.info(
            "Calendar sync skipped for schedule %s because the account is unavailable.",
            schedule.id,
        )
    except (HttpError, requests.RequestException, ValueError) as error:
        db.rollback()
        logger.warning(
            "Calendar sync failed for schedule %s (%s).",
            schedule.id,
            type(error).__name__,
        )
        mark_schedule_failed(db, schedule)


@router.post(
    "",
    response_model=MedicationScheduleResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_medication_schedule(
    schedule_data: MedicationScheduleCreate,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> MedicationSchedule:
    _require_patient_profile(db, current_user.id)
    medicine = _get_patient_medicine(
        db,
        schedule_data.medicine_id,
        current_user.id,
    )
    _require_active_medicine(medicine, schedule_data.is_active)

    schedule = MedicationSchedule(
        patient_id=current_user.id,
        **_stored_values(schedule_data),
    )
    db.add(schedule)
    _commit_schedule(db)
    db.refresh(schedule)
    _sync_google_calendar(db, schedule, medicine)
    return schedule


@router.get("", response_model=list[MedicationScheduleResponse])
def list_medication_schedules(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
    medicine_id: Annotated[int | None, Query(gt=0)] = None,
    is_active: bool | None = None,
) -> list[MedicationSchedule]:
    statement = select(MedicationSchedule).where(
        MedicationSchedule.patient_id == current_user.id
    )
    if medicine_id is not None:
        statement = statement.where(MedicationSchedule.medicine_id == medicine_id)
    if is_active is not None:
        statement = statement.where(MedicationSchedule.is_active.is_(is_active))
    return list(
        db.scalars(
            statement.order_by(
                MedicationSchedule.start_date.desc(),
                MedicationSchedule.id.desc(),
            )
        )
    )


@router.get("/{schedule_id}", response_model=MedicationScheduleResponse)
def get_medication_schedule(
    schedule_id: Annotated[int, Path(gt=0)],
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> MedicationSchedule:
    return _get_patient_schedule(db, schedule_id, current_user.id)


@router.patch("/{schedule_id}", response_model=MedicationScheduleResponse)
def update_medication_schedule(
    schedule_id: int,
    schedule_data: MedicationScheduleUpdate,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> MedicationSchedule:
    schedule = _get_patient_schedule(db, schedule_id, current_user.id)
    updates = schedule_data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide at least one medication schedule field to update.",
        )

    merged_values = {
        "medicine_id": updates.get("medicine_id", schedule.medicine_id),
        "dosage_per_dose": updates.get(
            "dosage_per_dose",
            schedule.dosage_per_dose,
        ),
        "frequency": updates.get("frequency", schedule.frequency),
        "scheduled_times": updates.get(
            "scheduled_times",
            schedule.scheduled_times,
        ),
        "start_date": updates.get("start_date", schedule.start_date),
        "end_date": updates.get("end_date", schedule.end_date),
        "repeat_type": updates.get("repeat_type", schedule.repeat_type),
        "repeat_days": updates.get("repeat_days", schedule.repeat_days),
        "food_instructions": updates.get(
            "food_instructions",
            schedule.food_instructions,
        ),
        "is_active": updates.get("is_active", schedule.is_active),
    }
    try:
        validated_values = MedicationScheduleCreate.model_validate(merged_values)
    except ValidationError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=[
                validation_error["msg"]
                for validation_error in error.errors(include_context=False)
            ],
        ) from error
    medicine = _get_patient_medicine(
        db,
        validated_values.medicine_id,
        current_user.id,
    )
    _require_active_medicine(medicine, validated_values.is_active)
    stored_updates = _stored_values(validated_values)

    for field, value in stored_updates.items():
        setattr(schedule, field, value)
    _commit_schedule(db)
    db.refresh(schedule)
    _sync_google_calendar(db, schedule, medicine)
    return schedule


@router.delete(
    "/{schedule_id}",
    response_model=MedicationScheduleResponse,
)
def deactivate_medication_schedule(
    schedule_id: int,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> MedicationSchedule:
    schedule = _get_patient_schedule(db, schedule_id, current_user.id)
    schedule.is_active = False
    _commit_schedule(db)
    db.refresh(schedule)
    try:
        cancel_schedule(db, current_user.id, schedule.id)
    except (CalendarConnectionExpiredError, CalendarNotConfiguredError):
        logger.info(
            "Calendar cancellation skipped for schedule %s because the account is unavailable.",
            schedule.id,
        )
    except (HttpError, requests.RequestException, ValueError) as error:
        db.rollback()
        logger.warning(
            "Calendar cancellation failed for schedule %s (%s).",
            schedule.id,
            type(error).__name__,
        )
        mark_schedule_failed(db, schedule)
    return schedule
