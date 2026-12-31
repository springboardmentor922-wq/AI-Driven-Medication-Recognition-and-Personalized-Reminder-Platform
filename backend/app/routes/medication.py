
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.models.patient_profile import PatientProfile
from app.models.medication import Medication
from app.models.medication_schedule import MedicationSchedule
from sqlalchemy.exc import IntegrityError
from app.schemas import (
    MedicationCreate,
    MedicationUpdate,
    MedicationResponse,
    MedicationScheduleCreate,
    MedicationScheduleResponse
)

router = APIRouter(
    prefix="/patient/medications",
    tags=["Patient Medication Management"]
)


def get_patient(current_user: User, db: Session):
    patient = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.user_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile not found."
        )

    return patient


@router.post("/", response_model=MedicationResponse, status_code=201)
def add_medication(
    medication_data: MedicationCreate,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    if medication_data.end_date and medication_data.end_date < medication_data.start_date:
        raise HTTPException(
            status_code=400,
            detail="End date cannot be earlier than start date."
        )

    medication = Medication(
        patient_id=patient.patient_id,
        **medication_data.model_dump()
    )

    db.add(medication)
    db.commit()
    db.refresh(medication)

    return medication


@router.get("/", response_model=list[MedicationResponse])
def get_medications(
    search: str | None = None,
    medication_type: str | None = None,
    health_condition: str | None = None,
    is_active: bool | None = None,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    query = db.query(Medication).filter(
        Medication.patient_id == patient.patient_id
    )

    if search:
        query = query.filter(
            Medication.medication_name.ilike(f"%{search}%")
        )

    if medication_type:
        query = query.filter(
            Medication.medication_type.ilike(medication_type)
        )

    if health_condition:
        query = query.filter(
            Medication.health_condition.ilike(health_condition)
        )

    if is_active is not None:
        query = query.filter(
            Medication.is_active == is_active
        )

    return query.order_by(
        Medication.created_at.desc()
    ).all()
@router.get("/{medication_id}", response_model=MedicationResponse)
def get_medication(
    medication_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    medication = db.query(Medication).filter(
        Medication.medication_id == medication_id,
        Medication.patient_id == patient.patient_id
    ).first()

    if not medication:
        raise HTTPException(
            status_code=404,
            detail="Medication not found."
        )

    return medication

@router.put("/{medication_id}", response_model=MedicationResponse)
def update_medication(
    medication_id: int,
    medication_data: MedicationUpdate,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    medication = db.query(Medication).filter(
        Medication.medication_id == medication_id,
        Medication.patient_id == patient.patient_id
    ).first()

    if not medication:
        raise HTTPException(
            status_code=404,
            detail="Medication not found."
        )

    updates = medication_data.model_dump(exclude_unset=True)
    for field in ("medication_name", "dosage", "frequency", "start_date", "is_active"):
        if field in updates and updates[field] is None:
            raise HTTPException(
                status_code=400,
                detail=f"{field} cannot be null."
            )
    new_start_date = updates.get("start_date", medication.start_date)
    new_end_date = updates.get("end_date", medication.end_date)

    if new_end_date and new_end_date < new_start_date:
        raise HTTPException(
            status_code=400,
            detail="End date cannot be earlier than start date."
        )

    for field, value in updates.items():
        setattr(medication, field, value)

    db.commit()
    db.refresh(medication)

    return medication


@router.delete("/{medication_id}")
def deactivate_medication(
    medication_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = get_patient(current_user, db)

    medication = db.query(Medication).filter(
        Medication.medication_id == medication_id,
        Medication.patient_id == patient.patient_id
    ).first()

    if not medication:
        raise HTTPException(
            status_code=404,
            detail="Medication not found."
        )

    medication.is_active = False
    db.commit()

    return {
        "message": "Medication deactivated successfully.",
        "medication_id": medication.medication_id
    }


def get_owned_schedule_medication(
    medication_id: int,
    current_user: User,
    db: Session
):
    patient = get_patient(current_user, db)

    medication = db.query(Medication).filter(
        Medication.medication_id == medication_id,
        Medication.patient_id == patient.patient_id
    ).first()

    if medication is None:
        raise HTTPException(
            status_code=404,
            detail="Medication not found."
        )

    return medication


@router.post(
    "/{medication_id}/schedules",
    response_model=list[MedicationScheduleResponse],
    status_code=201
)
def create_medication_schedules(
    medication_id: int,
    data: MedicationScheduleCreate,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    medication = get_owned_schedule_medication(
        medication_id, current_user, db
    )

    if not medication.is_active:
        raise HTTPException(409, "Medication is inactive.")

    if any(day < 0 or day > 6 for day in data.days_of_week):
        raise HTTPException(422, "Weekdays must be between 0 and 6.")

    if any(t.tzinfo is not None for t in data.scheduled_times):
        raise HTTPException(
            422, "Use local Asia/Kolkata times without timezone offsets."
        )

    times = set(data.scheduled_times)
    days = set(data.days_of_week)

    if len(times) != len(data.scheduled_times) or len(days) != len(data.days_of_week):
        raise HTTPException(422, "Duplicate times or weekdays.")

    records = [
        MedicationSchedule(
            medication_id=medication.medication_id,
            scheduled_time=t,
            day_of_week=day,
            is_active=True
        )
        for t in sorted(times)
        for day in sorted(days)
    ]

    try:
        db.add_all(records)
        db.flush()

        result = [
            MedicationScheduleResponse(
                schedule_id=r.schedule_id,
                medication_id=r.medication_id,
                scheduled_time=r.scheduled_time,
                day_of_week=r.day_of_week,
                is_active=r.is_active
            )
            for r in records
        ]

        db.commit()
        return result

    except IntegrityError as exc:
        db.rollback()
        constraint = getattr(
            getattr(exc.orig, "diag", None), "constraint_name", None
        )

        if constraint == "uq_active_medication_schedule":
            raise HTTPException(
                409, "An active schedule already exists for this time and weekday."
            ) from exc

        raise


@router.get(
    "/{medication_id}/schedules",
    response_model=list[MedicationScheduleResponse]
)
def list_medication_schedules(
    medication_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    medication = get_owned_schedule_medication(
        medication_id, current_user, db
    )

    records = db.query(MedicationSchedule).filter(
        MedicationSchedule.medication_id == medication.medication_id,
        MedicationSchedule.is_active.is_(True)
    ).order_by(
        MedicationSchedule.day_of_week,
        MedicationSchedule.scheduled_time
    ).all()

    return [
        MedicationScheduleResponse(
            schedule_id=r.schedule_id,
            medication_id=r.medication_id,
            scheduled_time=r.scheduled_time,
            day_of_week=r.day_of_week,
            is_active=r.is_active
        )
        for r in records
    ]


@router.delete(
    "/{medication_id}/schedules/{schedule_id}",
    status_code=204
)
def deactivate_medication_schedule(
    medication_id: int,
    schedule_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    medication = get_owned_schedule_medication(
        medication_id, current_user, db
    )

    record = db.query(MedicationSchedule).filter(
        MedicationSchedule.medication_id == medication.medication_id,
        MedicationSchedule.schedule_id == schedule_id,
        MedicationSchedule.is_active.is_(True)
    ).with_for_update().first()

    if record is None:
        raise HTTPException(404, "Active schedule not found.")

    try:
        record.is_active = False
        db.commit()
    except Exception:
        db.rollback()
        raise
