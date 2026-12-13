
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import (
    User,
    UserRole,
    PatientProfile,
    CaregiverProfile,
    PatientCaregiverAssignment,
    Medication,
    HealthCondition
)
from backend.routers.dependencies import require_role
from backend.schemas import (
    AdminUserResponse,
    UserStatusUpdate
)

router = APIRouter(
    prefix="/admin",
    tags=["Admin Management"]
)


# View all registered users
@router.get("/users", response_model=list[AdminUserResponse])
def get_all_users(
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db)
):
    users = db.query(User).order_by(User.id.asc()).all()
    return users


# Activate or deactivate a user account
@router.patch(
    "/users/{user_id}/status",
    response_model=AdminUserResponse
)
def update_user_status(
    user_id: int,
    status_data: UserStatusUpdate,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db)
):
    target_user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found."
        )

    # Prevent status changes to admin accounts
    if target_user.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin account status cannot be changed through this endpoint."
        )

    target_user.is_active = status_data.is_active

    db.commit()
    db.refresh(target_user)

    return target_user


# Permanently delete a patient or caregiver account
@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db)
):
    target_user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found."
        )

    # Never allow deletion of admin accounts
    if target_user.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin accounts cannot be deleted."
        )

    try:
        # Remove patient-caregiver assignments
        db.query(PatientCaregiverAssignment).filter(
            (PatientCaregiverAssignment.patient_id == user_id) |
            (PatientCaregiverAssignment.caregiver_id == user_id)
        ).delete(synchronize_session=False)

        # Remove medications
        db.query(Medication).filter(
            Medication.patient_id == user_id
        ).delete(synchronize_session=False)

        # Remove health conditions
        db.query(HealthCondition).filter(
            HealthCondition.patient_id == user_id
        ).delete(synchronize_session=False)

        # Remove patient profile
        db.query(PatientProfile).filter(
            PatientProfile.user_id == user_id
        ).delete(synchronize_session=False)

        # Remove caregiver profile
        db.query(CaregiverProfile).filter(
            CaregiverProfile.user_id == user_id
        ).delete(synchronize_session=False)

        # Remove user account
        db.delete(target_user)

        db.commit()

        return {
            "message": "User account and related records deleted successfully.",
            "deleted_user_id": user_id
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to delete user account."
        )
