from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_role
from app.core.database import get_db
from app.models import (
    Appointment,
    CaregiverProfile,
    Medication,
    PatientProfile,
    Reminder,
    User,
)

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin"],
)

require_admin = require_role("admin")


class UserStatusUpdate(BaseModel):
    is_active: bool


def user_display_name(user, patient_profile=None, caregiver_profile=None):
    if user.role == "patient" and patient_profile:
        return patient_profile.full_name

    if user.role == "caregiver" and caregiver_profile:
        return caregiver_profile.full_name

    return user.email


def serialize_user(user, patient_profile=None, caregiver_profile=None):
    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "name": user_display_name(
            user,
            patient_profile,
            caregiver_profile,
        ),
        "is_active": user.is_active,
        "created_at": (
            user.created_at.isoformat()
            if user.created_at else None
        ),
        "updated_at": (
            user.updated_at.isoformat()
            if user.updated_at else None
        ),
    }


@router.get("/dashboard")
def get_admin_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    total_users = db.query(func.count(User.id)).scalar() or 0

    patient_count = (
        db.query(func.count(User.id))
        .filter(User.role == "patient")
        .scalar() or 0
    )

    caregiver_count = (
        db.query(func.count(User.id))
        .filter(User.role == "caregiver")
        .scalar() or 0
    )

    admin_count = (
        db.query(func.count(User.id))
        .filter(User.role == "admin")
        .scalar() or 0
    )

    active_users = (
        db.query(func.count(User.id))
        .filter(User.is_active.is_(True))
        .scalar() or 0
    )

    inactive_users = total_users - active_users

    total_medications = (
        db.query(func.count(Medication.id)).scalar() or 0
    )

    active_medications = (
        db.query(func.count(Medication.id))
        .filter(Medication.is_active.is_(True))
        .scalar() or 0
    )

    total_reminders = (
        db.query(func.count(Reminder.id)).scalar() or 0
    )

    total_appointments = (
        db.query(func.count(Appointment.id)).scalar() or 0
    )

    low_stock_medications = (
        db.query(func.count(Medication.id))
        .filter(
            Medication.is_active.is_(True),
            Medication.quantity.is_not(None),
            Medication.quantity <= 5,
        )
        .scalar() or 0
    )

    recent_rows = (
        db.query(User, PatientProfile, CaregiverProfile)
        .outerjoin(
            PatientProfile,
            PatientProfile.user_id == User.id,
        )
        .outerjoin(
            CaregiverProfile,
            CaregiverProfile.user_id == User.id,
        )
        .order_by(User.created_at.desc(), User.id.desc())
        .limit(8)
        .all()
    )

    recent_users = [
        serialize_user(user, patient, caregiver)
        for user, patient, caregiver in recent_rows
    ]

    return {
        "administrator": {
            "id": current_user.id,
            "email": current_user.email,
        },
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "summary": {
            "total_users": total_users,
            "patients": patient_count,
            "caregivers": caregiver_count,
            "administrators": admin_count,
            "active_users": active_users,
            "inactive_users": inactive_users,
            "total_medications": total_medications,
            "active_medications": active_medications,
            "total_reminders": total_reminders,
            "total_appointments": total_appointments,
            "low_stock_medications": low_stock_medications,
        },
        "recent_users": recent_users,
    }


@router.get("/users")
def list_admin_users(
    search: str | None = Query(default=None, max_length=150),
    role: str | None = Query(
        default=None,
        pattern="^(patient|caregiver|admin)$",
    ),
    is_active: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    query = (
        db.query(User, PatientProfile, CaregiverProfile)
        .outerjoin(
            PatientProfile,
            PatientProfile.user_id == User.id,
        )
        .outerjoin(
            CaregiverProfile,
            CaregiverProfile.user_id == User.id,
        )
    )

    if role:
        query = query.filter(User.role == role)

    if is_active is not None:
        query = query.filter(User.is_active.is_(is_active))

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                User.email.ilike(term),
                PatientProfile.full_name.ilike(term),
                CaregiverProfile.full_name.ilike(term),
            )
        )

    total = query.with_entities(
        func.count(User.id)
    ).scalar() or 0

    rows = (
        query
        .order_by(User.created_at.desc(), User.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return {
        "items": [
            serialize_user(user, patient, caregiver)
            for user, patient, caregiver in rows
        ],
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
            "pages": (total + limit - 1) // limit,
        },
    }


@router.get("/users/{user_id}")
def get_admin_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    row = (
        db.query(User, PatientProfile, CaregiverProfile)
        .outerjoin(
            PatientProfile,
            PatientProfile.user_id == User.id,
        )
        .outerjoin(
            CaregiverProfile,
            CaregiverProfile.user_id == User.id,
        )
        .filter(User.id == user_id)
        .first()
    )

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    user, patient, caregiver = row

    result = serialize_user(user, patient, caregiver)

    result["profile"] = None

    if patient:
        result["profile"] = {
            "full_name": patient.full_name,
            "phone": patient.phone,
            "date_of_birth": (
                patient.date_of_birth.isoformat()
                if patient.date_of_birth else None
            ),
            "gender": patient.gender,
            "address": patient.address,
            "emergency_contact_name": patient.emergency_contact_name,
            "emergency_contact_phone": patient.emergency_contact_phone,
        }

    elif caregiver:
        result["profile"] = {
            "full_name": caregiver.full_name,
            "phone": caregiver.phone,
            "relationship_to_patient": caregiver.relationship_to_patient,
        }

    return result


@router.patch("/users/{user_id}/status")
def update_admin_user_status(
    user_id: int,
    data: UserStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    if user_id == current_user.id and not data.is_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You cannot deactivate your own administrator account.",
        )

    user = (
        db.query(User)
        .filter(User.id == user_id)
        .with_for_update()
        .first()
    )

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    if user.role == "admin" and user.is_active and not data.is_active:
        active_admins = (
            db.query(User)
            .filter(
                User.role == "admin",
                User.is_active.is_(True),
            )
            .with_for_update()
            .all()
        )

        if len(active_admins) <= 1:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The last active administrator cannot be deactivated.",
            )

    if user.is_active == data.is_active:
        return {
            "message": "Account status is already set.",
            "user": serialize_user(user),
        }

    user.is_active = data.is_active

    db.commit()
    db.refresh(user)

    return {
        "message": (
            "Account activated successfully."
            if user.is_active
            else "Account deactivated successfully."
        ),
        "user": serialize_user(user),
    }


@router.get("/security/overview")
def get_security_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    total_users = db.query(func.count(User.id)).scalar() or 0

    active_users = (
        db.query(func.count(User.id))
        .filter(User.is_active.is_(True))
        .scalar() or 0
    )

    inactive_users = (
        db.query(func.count(User.id))
        .filter(User.is_active.is_(False))
        .scalar() or 0
    )

    role_rows = (
        db.query(User.role, func.count(User.id))
        .group_by(User.role)
        .all()
    )

    recent_users = (
        db.query(User)
        .order_by(User.created_at.desc(), User.id.desc())
        .limit(8)
        .all()
    )

    return {
        "summary": {
            "total_users": total_users,
            "active_users": active_users,
            "inactive_users": inactive_users,
        },
        "role_counts": {
            str(role): count
            for role, count in role_rows
        },
        "recent_users": [
            {
                "id": user.id,
                "email": user.email,
                "role": user.role,
                "is_active": user.is_active,
                "created_at": (
                    user.created_at.isoformat()
                    if user.created_at else None
                ),
            }
            for user in recent_users
        ],
    }
