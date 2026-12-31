
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, Field
class AssignmentCreate(BaseModel):
    caregiver_id: int
    patient_id: int
from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User, Role
from app.models.patient_profile import PatientProfile
from app.models.caregiver_profile import CaregiverProfile
from app.models.caregiver_assignment import CaregiverAssignment

router = APIRouter(
    prefix="/admin",
    tags=["Admin Management"]
)


class AssignmentRequest(BaseModel):
    caregiver_id: int = Field(gt=0)
    patient_id: int = Field(gt=0)


# 1. View all registered users
@router.get("/users")
def get_all_users(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Admin")),
    db: Session = Depends(get_db)
):
    users = db.query(User, Role).join(
        Role, User.role_id == Role.role_id
    ).order_by(User.user_id).all()

    return {
        "total_users": len(users),
        "users": [
            {
                "user_id": user.user_id,
                "full_name": user.full_name,
                "email": user.email,
                "role": user_role.role_name,
                "is_active": user.is_active
            }
            for user, user_role in users
        ]
    }
# View all registered patients
@router.get("/patients")
def get_all_patients(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Admin")),
    db: Session = Depends(get_db)
):
    patients = db.query(PatientProfile, User).join(
        User,
        PatientProfile.user_id == User.user_id
    ).all()

    return {
        "total_patients": len(patients),
        "patients": [
            {
                "patient_id": patient.patient_id,
                "full_name": user.full_name,
                "email": user.email,
                "date_of_birth": patient.date_of_birth,
                "contact_number": patient.contact_number,
                "is_active": user.is_active
            }
            for patient, user in patients
        ]
    }
# View all registered caregivers
@router.get("/caregivers")
def get_all_caregivers(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Admin")),
    db: Session = Depends(get_db)
):
    caregivers = db.query(CaregiverProfile, User).join(
        User,
        CaregiverProfile.user_id == User.user_id
    ).all()

    return {
        "total_caregivers": len(caregivers),
        "caregivers": [
            {
                "caregiver_id": caregiver.caregiver_id,
                "full_name": user.full_name,
                "email": user.email,
                "contact_number": caregiver.contact_number,
                "is_active": user.is_active
            }
            for caregiver, user in caregivers
        ]
    }
# 2. Assign a patient to a caregiver
@router.post("/assignments", status_code=201)
def create_assignment(
    assignment_data: AssignmentRequest,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Admin")),
    db: Session = Depends(get_db)
):
    caregiver = db.query(CaregiverProfile).filter(
        CaregiverProfile.caregiver_id == assignment_data.caregiver_id
    ).first()

    if not caregiver:
        raise HTTPException(
            status_code=404,
            detail="Caregiver not found."
        )

    patient = db.query(PatientProfile).filter(
        PatientProfile.patient_id == assignment_data.patient_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient not found."
        )

    existing = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == assignment_data.caregiver_id,
        CaregiverAssignment.patient_id == assignment_data.patient_id
    ).first()

    if existing:
        if existing.status == "Active":
            raise HTTPException(
                status_code=409,
                detail="This caregiver is already assigned to this patient."
            )

        existing.status = "Active"
        existing.assigned_by_user_id = current_user.user_id
        assignment = existing

    else:
        assignment = CaregiverAssignment(
            caregiver_id=assignment_data.caregiver_id,
            patient_id=assignment_data.patient_id,
            assigned_by_user_id=current_user.user_id,
            status="Active"
        )
        db.add(assignment)

    try:
        db.commit()
        db.refresh(assignment)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to create caregiver assignment."
        )

    return {
        "message": "Caregiver assigned to patient successfully.",
        "assignment_id": assignment.assignment_id,
        "caregiver_id": assignment.caregiver_id,
        "patient_id": assignment.patient_id,
        "status": assignment.status
    }


# 3. Deactivate a caregiver assignment
@router.put("/assignments/{assignment_id}/deactivate")
def deactivate_assignment(
    assignment_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Admin")),
    db: Session = Depends(get_db)
):
    assignment = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.assignment_id == assignment_id
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=404,
            detail="Assignment not found."
        )

    if assignment.status == "Inactive":
        raise HTTPException(
            status_code=409,
            detail="This assignment is already inactive."
        )

    assignment.status = "Inactive"
    assignment.assigned_by_user_id = current_user.user_id

    try:
        db.commit()
        db.refresh(assignment)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to deactivate assignment."
        )

    return {
        "message": "Caregiver assignment deactivated successfully.",
        "assignment_id": assignment.assignment_id,
        "status": assignment.status
    }

# 4. Deactivate a user account
@router.put("/users/{user_id}/deactivate")
def deactivate_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Admin")),
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.user_id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found."
        )

    if user.role_id == current_user.role_id:
        raise HTTPException(
            status_code=403,
            detail="You cannot deactivate an Admin account."
        )

    if not user.is_active:
        raise HTTPException(
            status_code=409,
            detail="This user is already inactive."
        )

    user.is_active = False

    try:
        db.commit()
        db.refresh(user)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to deactivate user."
        )

    return {
        "message": "User deactivated successfully.",
        "user_id": user.user_id,
        "is_active": user.is_active
    }


# 5. Activate a user account
@router.put("/users/{user_id}/activate")
def activate_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Admin")),
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.user_id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found."
        )

    if user.is_active:
        raise HTTPException(
            status_code=409,
            detail="This user is already active."
        )

    user.is_active = True

    try:
        db.commit()
        db.refresh(user)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to activate user."
        )

    return {
        "message": "User activated successfully.",
        "user_id": user.user_id,
        "is_active": user.is_active
    }

# 6. Admin Dashboard Statistics
@router.get("/dashboard")
def get_admin_dashboard(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Admin")),
    db: Session = Depends(get_db)
):
    total_users = db.query(User).count()

    active_users = db.query(User).filter(
        User.is_active == True
    ).count()

    inactive_users = db.query(User).filter(
        User.is_active == False
    ).count()

    total_patients = db.query(PatientProfile).count()

    total_caregivers = db.query(CaregiverProfile).count()

    active_assignments = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.status == "Active"
    ).count()

    inactive_assignments = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.status == "Inactive"
    ).count()

    return {
        "total_users": total_users,
        "total_patients": total_patients,
        "total_caregivers": total_caregivers,
        "active_users": active_users,
        "inactive_users": inactive_users,
        "active_assignments": active_assignments,
        "inactive_assignments": inactive_assignments
    }
# View all caregiver assignments
@router.get("/assignments")
def get_all_assignments(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Admin")),
    db: Session = Depends(get_db)
):
    assignments = db.query(CaregiverAssignment).all()

    return {
        "total_assignments": len(assignments),
        "assignments": [
            {
                "assignment_id": assignment.assignment_id,
                "caregiver_id": assignment.caregiver_id,
                "caregiver_name": db.query(User.full_name).join(
                    CaregiverProfile,
                    User.user_id == CaregiverProfile.user_id
                ).filter(
                    CaregiverProfile.caregiver_id == assignment.caregiver_id
                ).scalar(),
                "patient_id": assignment.patient_id,
                "patient_name": db.query(User.full_name).join(
                    PatientProfile,
                    User.user_id == PatientProfile.user_id
                ).filter(
                    PatientProfile.patient_id == assignment.patient_id
                ).scalar(),
                "assigned_at": assignment.assigned_at,
                "status": assignment.status
            }
            for assignment in assignments
        ]
    }
