from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.health_condition import HealthCondition
from app.models.medicine import Medicine
from app.models.patient_profile import PatientProfile
from app.models.user import User, UserRole
from app.services.google_calendar import sync_medicine_schedules
from app.schemas.medicines import (
    MedicineCreate,
    MedicineResponse,
    MedicineUpdate,
)

router = APIRouter(
    prefix="/patients/me/medicines",
    tags=["medicines"],
)


def _require_medicines_table(db: Session) -> None:
    if not inspect(db.get_bind()).has_table(Medicine.__tablename__):
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=(
                "The medicines table must be created before medicine records "
                "can be stored."
            ),
        )


def _require_patient_profile(db: Session, patient_id: int) -> None:
    if db.get(PatientProfile, patient_id) is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The authenticated patient profile does not exist.",
        )


def _require_owned_health_condition(
    db: Session,
    patient_id: int,
    health_condition_id: int | None,
) -> None:
    if health_condition_id is None:
        return

    condition_id = db.scalar(
        select(HealthCondition.id).where(
            HealthCondition.id == health_condition_id,
            HealthCondition.patient_id == patient_id,
        )
    )
    if condition_id is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Health condition was not found for this patient.",
        )


def _get_patient_medicine(
    db: Session,
    medicine_id: int,
    patient_id: int,
) -> Medicine:
    _require_medicines_table(db)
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


def _commit_medicine(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Medicine could not be saved because one of its related records is invalid.",
        ) from None


@router.post(
    "",
    response_model=MedicineResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_medicine(
    medicine_data: MedicineCreate,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> Medicine:
    _require_medicines_table(db)
    _require_patient_profile(db, current_user.id)
    _require_owned_health_condition(
        db,
        current_user.id,
        medicine_data.health_condition,
    )

    medicine = Medicine(
        patient_id=current_user.id,
        **medicine_data.model_dump(),
    )
    db.add(medicine)
    _commit_medicine(db)
    db.refresh(medicine)
    return medicine


@router.get("", response_model=list[MedicineResponse])
def list_medicines(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
    medicine_name: Annotated[
        str | None,
        Query(min_length=1, max_length=150, description="Case-insensitive name search."),
    ] = None,
    is_active: Annotated[
        bool | None,
        Query(
            description=(
                "Filter active medicines; false selects discontinued medicines."
            )
        ),
    ] = None,
) -> list[Medicine]:
    _require_medicines_table(db)
    statement = select(Medicine).where(Medicine.patient_id == current_user.id)
    if medicine_name is not None and medicine_name.strip():
        statement = statement.where(
            Medicine.medicine_name.ilike(f"%{medicine_name.strip()}%")
        )
    if is_active is not None:
        statement = statement.where(Medicine.is_active.is_(is_active))
    return list(
        db.scalars(
            statement.order_by(Medicine.start_date.desc(), Medicine.id.desc())
        )
    )


@router.get("/{medicine_id}", response_model=MedicineResponse)
def get_medicine(
    medicine_id: int,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> Medicine:
    return _get_patient_medicine(db, medicine_id, current_user.id)


@router.patch("/{medicine_id}", response_model=MedicineResponse)
def update_medicine(
    medicine_id: int,
    medicine_data: MedicineUpdate,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> Medicine:
    medicine = _get_patient_medicine(db, medicine_id, current_user.id)
    updates = medicine_data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide at least one medicine field to update.",
        )

    start_date = updates.get("start_date", medicine.start_date)
    end_date = updates.get("end_date", medicine.end_date)
    if end_date is not None and end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="End date must be on or after start date.",
        )
    if "health_condition" in updates:
        _require_owned_health_condition(
            db,
            current_user.id,
            updates["health_condition"],
        )

    for field, value in updates.items():
        setattr(medicine, field, value)
    if "total_quantity" in updates or "quantity_unit" in updates:
        medicine.quantity_updated_at = datetime.now(timezone.utc)
    _commit_medicine(db)
    db.refresh(medicine)
    if updates.keys() & {"medicine_name", "instructions", "is_active"}:
        sync_medicine_schedules(db, medicine)
    return medicine


@router.delete("/{medicine_id}", response_model=MedicineResponse)
def discontinue_medicine(
    medicine_id: int,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> Medicine:
    medicine = _get_patient_medicine(db, medicine_id, current_user.id)
    medicine.is_active = False
    _commit_medicine(db)
    db.refresh(medicine)
    sync_medicine_schedules(db, medicine)
    return medicine
