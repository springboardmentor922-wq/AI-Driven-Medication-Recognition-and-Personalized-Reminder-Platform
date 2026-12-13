from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Appointment, User
from app.schemas.appointment import (
    AppointmentCreate,
    AppointmentUpdate,
    AppointmentResponse,
)

router = APIRouter(
    prefix="/api/appointments",
    tags=["Appointments"],
)


def require_patient(current_user: User):
    if current_user.role != "patient":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patient accounts can manage appointments.",
        )


def get_patient_appointment(
    appointment_id: int,
    patient_id: int,
    db: Session,
):
    appointment = (
        db.query(Appointment)
        .filter(
            Appointment.id == appointment_id,
            Appointment.patient_id == patient_id,
        )
        .first()
    )

    if appointment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Appointment not found.",
        )

    return appointment


@router.get("/", response_model=list[AppointmentResponse])
def list_appointments(
    status_filter: Literal["scheduled", "completed", "cancelled"] | None = Query(
        default=None,
        alias="status",
    ),
    search: str | None = Query(default=None, max_length=150),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    query = db.query(Appointment).filter(
        Appointment.patient_id == current_user.id
    )

    if status_filter is not None:
        query = query.filter(Appointment.status == status_filter)

    if search and search.strip():
        search_term = f"%{search.strip()}%"
        query = query.filter(
            (Appointment.doctor_name.ilike(search_term))
            | (Appointment.specialty.ilike(search_term))
            | (Appointment.clinic_name.ilike(search_term))
        )

    return query.order_by(
        Appointment.appointment_datetime.asc()
    ).all()


@router.post(
    "/",
    response_model=AppointmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_appointment(
    data: AppointmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    appointment = Appointment(
        **data.model_dump(),
        patient_id=current_user.id,
    )

    db.add(appointment)
    db.commit()
    db.refresh(appointment)

    return appointment


@router.get("/{appointment_id}", response_model=AppointmentResponse)
def get_appointment(
    appointment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    return get_patient_appointment(
        appointment_id,
        current_user.id,
        db,
    )


@router.put("/{appointment_id}", response_model=AppointmentResponse)
def update_appointment(
    appointment_id: int,
    data: AppointmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    appointment = get_patient_appointment(
        appointment_id,
        current_user.id,
        db,
    )

    update_data = data.model_dump(exclude_unset=True)

    for required_field in ("doctor_name", "clinic_name", "appointment_datetime"):
        if required_field in update_data and update_data[required_field] is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"{required_field} cannot be null.",
            )

    if appointment.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cancelled appointments cannot be edited.",
        )

    for field, value in update_data.items():
        setattr(appointment, field, value)

    db.commit()
    db.refresh(appointment)

    return appointment


@router.post(
    "/{appointment_id}/cancel",
    response_model=AppointmentResponse,
)
def cancel_appointment(
    appointment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    appointment = get_patient_appointment(
        appointment_id,
        current_user.id,
        db,
    )

    if appointment.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Completed appointments cannot be cancelled.",
        )

    appointment.status = "cancelled"

    db.commit()
    db.refresh(appointment)

    return appointment
