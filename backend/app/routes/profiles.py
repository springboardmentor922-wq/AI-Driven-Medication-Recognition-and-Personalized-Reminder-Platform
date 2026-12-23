from collections.abc import Sequence

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import get_current_user, require_roles
from app.database.connection import get_db
from app.models.profiles import (
    CaregiverAssignment,
    CaregiverProfile,
    PatientProfile,
)
from app.models.user import User
from app.schemas.profiles import (
    AssignmentCreate,
    AssignmentDecision,
    AssignmentResponse,
    CaregiverProfileResponse,
    CaregiverProfileUpdate,
    PatientDetail,
    PatientProfileResponse,
    PatientProfileUpdate,
    ProfileMe,
)

router = APIRouter(prefix="/profiles", tags=["Profiles"])


@router.get("/me", response_model=ProfileMe)
def get_own_profile(
    current_user: User = Depends(get_current_user),
) -> ProfileMe:
    return ProfileMe(
        user=current_user,
        patient_profile=current_user.patient_profile,
        caregiver_profile=current_user.caregiver_profile,
    )


@router.put("/me/patient", response_model=PatientProfileResponse)
def upsert_patient_profile(
    profile_data: PatientProfileUpdate,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> PatientProfile:
    profile = current_user.patient_profile
    if profile is None:
        profile = PatientProfile(user_id=current_user.id)
        db.add(profile)
    for field, value in profile_data.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile


@router.put("/me/caregiver", response_model=CaregiverProfileResponse)
def upsert_caregiver_profile(
    profile_data: CaregiverProfileUpdate,
    current_user: User = Depends(require_roles("caregiver")),
    db: Session = Depends(get_db),
) -> CaregiverProfile:
    profile = current_user.caregiver_profile
    if profile is None:
        profile = CaregiverProfile(user_id=current_user.id)
        db.add(profile)
    for field, value in profile_data.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/patients/{patient_id}", response_model=PatientDetail)
def get_patient_for_current_user(
    patient_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PatientDetail:
    patient = db.scalar(
        select(User)
        .options(joinedload(User.patient_profile))
        .where(User.id == patient_id, User.role == "patient")
    )
    if patient is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    if patient.id != current_user.id:
        if current_user.role != "caregiver":
            raise HTTPException(status_code=404, detail="Patient not found")
        assignment = db.scalar(
            select(CaregiverAssignment.id).where(
                CaregiverAssignment.caregiver_id == current_user.id,
                CaregiverAssignment.patient_id == patient.id,
                CaregiverAssignment.status == "active",
            )
        )
        if assignment is None or not patient.is_active:
            raise HTTPException(status_code=404, detail="Patient not found")
    return PatientDetail(user=patient, profile=patient.patient_profile)


@router.post(
    "/assignments",
    response_model=AssignmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def request_patient_assignment(
    assignment_data: AssignmentCreate,
    current_user: User = Depends(require_roles("caregiver")),
    db: Session = Depends(get_db),
) -> CaregiverAssignment:
    patient = db.get(User, assignment_data.patient_id)
    if patient is None or patient.role != "patient":
        raise HTTPException(status_code=404, detail="Patient not found")
    existing = db.scalar(
        select(CaregiverAssignment).where(
            CaregiverAssignment.caregiver_id == current_user.id,
            CaregiverAssignment.patient_id == patient.id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An assignment already exists for this patient",
        )
    assignment = CaregiverAssignment(
        caregiver_id=current_user.id,
        patient_id=patient.id,
        status="pending",
    )
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return assignment


@router.get("/assignments", response_model=list[AssignmentResponse])
def list_own_assignments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Sequence[CaregiverAssignment]:
    if current_user.role == "patient":
        statement = select(CaregiverAssignment).where(
            CaregiverAssignment.patient_id == current_user.id
        )
    elif current_user.role == "caregiver":
        statement = select(CaregiverAssignment).where(
            CaregiverAssignment.caregiver_id == current_user.id
        )
    else:
        return []
    return db.scalars(statement.order_by(CaregiverAssignment.created_at.desc())).all()


@router.patch(
    "/assignments/{assignment_id}",
    response_model=AssignmentResponse,
)
def decide_assignment(
    assignment_id: int,
    decision_data: AssignmentDecision,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> CaregiverAssignment:
    assignment = db.get(CaregiverAssignment, assignment_id)
    if assignment is None or assignment.patient_id != current_user.id:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if assignment.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only pending assignments can be decided",
        )
    assignment.status = (
        "active" if decision_data.decision == "accept" else "rejected"
    )
    db.commit()
    db.refresh(assignment)
    return assignment
