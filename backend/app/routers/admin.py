from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db
from app.core.dependencies import require_roles

from app.models.user import User
from app.models.role import Role
from app.models.patient import PatientProfile
from app.models.caregiver import CaregiverProfile
from app.models.assignment import CaregiverAssignment

from app.schemas.admin import (
    AdminUserResponse,
    UserStatusUpdate,
    AssignmentCreate,
    AssignmentResponse,
    ProfileSummary
)


router = APIRouter(
    prefix="/admin",
    tags=["Admin"]
)


# View all users

@router.get(
    "/users",
    response_model=list[AdminUserResponse]
)
def view_users(
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    rows = db.execute(
        select(User, Role.name)
        .join(Role, User.role_id == Role.id)
        .order_by(User.id)
    ).all()

    return [
        AdminUserResponse(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            role=role_name,
            is_active=user.is_active,
            created_at=user.created_at
        )
        for user, role_name in rows
    ]


# Activate or deactivate a user

@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    data: UserStatusUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    user = db.get(User, user_id)

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    role = db.get(Role, user.role_id)

    if role.name == "admin":
        raise HTTPException(
            status_code=403,
            detail="Cannot modify admin accounts here"
        )

    user.is_active = data.is_active

    db.commit()

    return {
        "message": "User status updated successfully",
        "user_id": user.id,
        "is_active": user.is_active
    }


# View all patients

@router.get(
    "/patients",
    response_model=list[ProfileSummary]
)
def view_patients(
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    rows = db.execute(
        select(PatientProfile, User)
        .join(User, PatientProfile.user_id == User.id)
        .order_by(PatientProfile.id)
    ).all()

    return [
        ProfileSummary(
            profile_id=profile.id,
            user_id=user.id,
            full_name=user.full_name,
            email=user.email,
            is_active=user.is_active
        )
        for profile, user in rows
    ]


# View all caregivers

@router.get(
    "/caregivers",
    response_model=list[ProfileSummary]
)
def view_caregivers(
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    rows = db.execute(
        select(CaregiverProfile, User)
        .join(User, CaregiverProfile.user_id == User.id)
        .order_by(CaregiverProfile.id)
    ).all()

    return [
        ProfileSummary(
            profile_id=profile.id,
            user_id=user.id,
            full_name=user.full_name,
            email=user.email,
            is_active=user.is_active
        )
        for profile, user in rows
    ]


# Build assignment response

def build_assignment_response(db, assignment):
    patient = db.get(
        PatientProfile, assignment.patient_id
    )

    caregiver = db.get(
        CaregiverProfile, assignment.caregiver_id
    )

    patient_user = db.get(User, patient.user_id)
    caregiver_user = db.get(User, caregiver.user_id)

    return AssignmentResponse(
        id=assignment.id,
        patient_id=patient.id,
        patient_name=patient_user.full_name,
        caregiver_id=caregiver.id,
        caregiver_name=caregiver_user.full_name,
        assigned_at=assignment.assigned_at
    )


# Assign caregiver to patient

@router.post(
    "/assignments",
    response_model=AssignmentResponse,
    status_code=201
)
def create_assignment(
    data: AssignmentCreate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    patient = db.get(
        PatientProfile, data.patient_id
    )

    caregiver = db.get(
        CaregiverProfile, data.caregiver_id
    )

    if patient is None:
        raise HTTPException(
            status_code=404,
            detail="Patient not found"
        )

    if caregiver is None:
        raise HTTPException(
            status_code=404,
            detail="Caregiver not found"
        )

    patient_user = db.get(User, patient.user_id)
    caregiver_user = db.get(User, caregiver.user_id)

    if not patient_user.is_active or not caregiver_user.is_active:
        raise HTTPException(
            status_code=400,
            detail="Both accounts must be active"
        )

    existing_assignment = db.scalar(
        select(CaregiverAssignment).where(
            CaregiverAssignment.patient_id == data.patient_id,
            CaregiverAssignment.caregiver_id == data.caregiver_id
        )
    )

    if existing_assignment:
        raise HTTPException(
            status_code=409,
            detail="Caregiver already assigned to this patient"
        )

    assignment = CaregiverAssignment(
        patient_id=data.patient_id,
        caregiver_id=data.caregiver_id
    )

    try:
        db.add(assignment)
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Assignment could not be created"
        )

    db.refresh(assignment)

    return build_assignment_response(db, assignment)


# View all assignments

@router.get(
    "/assignments",
    response_model=list[AssignmentResponse]
)
def view_assignments(
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    assignments = db.scalars(
        select(CaregiverAssignment)
        .order_by(CaregiverAssignment.id)
    ).all()

    return [
        build_assignment_response(db, assignment)
        for assignment in assignments
    ]


# Remove caregiver assignment

@router.delete("/assignments/{assignment_id}")
def delete_assignment(
    assignment_id: int,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    assignment = db.get(
        CaregiverAssignment, assignment_id
    )

    if assignment is None:
        raise HTTPException(
            status_code=404,
            detail="Assignment not found"
        )

    db.delete(assignment)
    db.commit()

    return {
        "message": "Caregiver assignment removed successfully"
    }