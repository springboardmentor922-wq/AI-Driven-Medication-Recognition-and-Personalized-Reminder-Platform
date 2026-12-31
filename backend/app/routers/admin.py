from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_roles
from ..models import (
    ROLE_ADMIN,
    CaregiverAssignment,
    CaregiverProfile,
    PatientProfile,
    User,
)
from ..schemas import ActiveIn, AssignmentIn, AssignmentOut, CaregiverProfileOut, PatientProfileOut, UserOut
from ..serializers import caregiver_out, patient_out
from .auth import user_out

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_roles(ROLE_ADMIN))])


def assignment_out(a: CaregiverAssignment) -> AssignmentOut:
    return AssignmentOut(
        id=a.id,
        caregiver_id=a.caregiver_id,
        caregiver_name=a.caregiver.user.full_name,
        patient_id=a.patient_id,
        patient_name=a.patient.user.full_name,
    )


@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db)):
    return [user_out(u) for u in db.scalars(select(User).order_by(User.id))]


@router.patch("/users/{user_id}/active", response_model=UserOut)
def set_active(user_id: int, data: ActiveIn, db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.role.name == ROLE_ADMIN:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Admin accounts cannot be deactivated here")
    user.is_active = data.is_active
    db.commit()
    return user_out(user)


@router.get("/patients", response_model=list[PatientProfileOut])
def list_patients(db: Session = Depends(get_db)):
    return [patient_out(p) for p in db.scalars(select(PatientProfile).order_by(PatientProfile.id))]


@router.get("/caregivers", response_model=list[CaregiverProfileOut])
def list_caregivers(db: Session = Depends(get_db)):
    return [caregiver_out(c) for c in db.scalars(select(CaregiverProfile).order_by(CaregiverProfile.id))]


@router.get("/assignments", response_model=list[AssignmentOut])
def list_assignments(db: Session = Depends(get_db)):
    return [assignment_out(a) for a in db.scalars(select(CaregiverAssignment).order_by(CaregiverAssignment.id))]


@router.post("/assignments", response_model=AssignmentOut, status_code=status.HTTP_201_CREATED)
def create_assignment(data: AssignmentIn, db: Session = Depends(get_db)):
    if db.get(CaregiverProfile, data.caregiver_id) is None or db.get(PatientProfile, data.patient_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Caregiver or patient not found")
    exists = db.scalar(
        select(CaregiverAssignment).where(
            CaregiverAssignment.caregiver_id == data.caregiver_id,
            CaregiverAssignment.patient_id == data.patient_id,
        )
    )
    if exists:
        raise HTTPException(status.HTTP_409_CONFLICT, "This caregiver is already assigned to this patient")
    a = CaregiverAssignment(caregiver_id=data.caregiver_id, patient_id=data.patient_id)
    db.add(a)
    db.commit()
    db.refresh(a)
    return assignment_out(a)


@router.delete("/assignments/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_assignment(assignment_id: int, db: Session = Depends(get_db)):
    a = db.get(CaregiverAssignment, assignment_id)
    if a is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Assignment not found")
    db.delete(a)
    db.commit()


@router.post("/reminders/run")
def run_reminders_now(db: Session = Depends(get_db)):
    """Runs one reminder pass immediately (handy for demos and debugging)."""
    from ..services.reminders import process_reminders

    return process_reminders(db)
