
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, or_

from .database import get_db
from .models import User, AuditLog
from .auth import get_current_user

router = APIRouter(prefix="/admin", tags=["Admin"])




def require_admin(current_user: User = Depends(get_current_user)):
    if not current_user or current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )

    if not current_user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Your account is inactive"
        )

    return current_user




def record_admin_action(
    db: Session,
    admin_id: int,
    action: str,
    details: str
):
    log = AuditLog(
        user_id=admin_id,
        action=action,
        details=details
    )

    db.add(log)
    db.commit()




@router.get("/dashboard")
def admin_dashboard(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    total_users = db.query(func.count(User.id)).scalar() or 0

    active_users = (
        db.query(func.count(User.id))
        .filter(User.is_active == True)
        .scalar() or 0
    )

    inactive_users = total_users - active_users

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

    return {
        "message": "Admin dashboard statistics",
        "total_users": total_users,
        "active_users": active_users,
        "inactive_users": inactive_users,
        "patients": patient_count,
        "caregivers": caregiver_count,
        "admins": admin_count
    }




@router.get("/users")
def get_all_users(
    search: str = Query(default=None, min_length=1),
    role: str = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    query = db.query(User)

    if search:
        search_term = f"%{search}%"
        query = query.filter(
            or_(
                User.name.ilike(search_term),
                User.email.ilike(search_term)
            )
        )

    if role:
        if role not in ["patient", "caregiver", "admin"]:
            raise HTTPException(
                status_code=400,
                detail="Invalid role"
            )

        query = query.filter(User.role == role)

    total = query.count()

    users = (
        query.order_by(User.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "users": [
            {
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "role": user.role,
                "is_active": user.is_active,
                "created_at": user.created_at
            }
            for user in users
        ]
    }




@router.get("/users/{user_id}")
def get_user_details(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at
    }




@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    if user.id == admin.id and not is_active:
        raise HTTPException(
            status_code=400,
            detail="You cannot deactivate your own account"
        )

    user.is_active = is_active

    try:
        db.commit()
        db.refresh(user)

        record_admin_action(
            db,
            admin.id,
            "USER_STATUS_UPDATED",
            f"User ID {user.id} active status changed to {is_active}"
        )

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not update user status"
        )

    return {
        "message": "User status updated successfully",
        "user_id": user.id,
        "is_active": user.is_active
    }




@router.patch("/users/{user_id}/role")
def update_user_role(
    user_id: int,
    new_role: str,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    if new_role not in ["patient", "caregiver"]:
        raise HTTPException(
            status_code=400,
            detail="Allowed roles are patient and caregiver"
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    if user.id == admin.id:
        raise HTTPException(
            status_code=400,
            detail="You cannot change your own role"
        )

    if user.role == "admin":
        raise HTTPException(
            status_code=400,
            detail="Admin roles cannot be changed through this endpoint"
        )

    old_role = user.role
    user.role = new_role

    try:
        db.commit()
        db.refresh(user)

        record_admin_action(
            db,
            admin.id,
            "USER_ROLE_UPDATED",
            f"User ID {user.id}: {old_role} changed to {new_role}"
        )

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not update user role"
        )

    return {
        "message": "User role updated successfully",
        "user_id": user.id,
        "old_role": old_role,
        "new_role": user.role
    }




@router.get("/audit-logs")
def get_audit_logs(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    query = db.query(AuditLog)

    total = query.count()

    logs = (
        query.order_by(AuditLog.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "logs": [
            {
                "id": log.id,
                "user_id": log.user_id,
                "action": log.action,
                "details": log.details,
                "created_at": log.created_at
            }
            for log in logs
        ]
    }
