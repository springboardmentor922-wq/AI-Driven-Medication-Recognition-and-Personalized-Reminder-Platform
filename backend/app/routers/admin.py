from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models import User
from app.schemas import UserResponse
from app.services.access_service import record_audit_log
from app.services.analytics_service import get_admin_platform_analytics

router = APIRouter(prefix="/admin", tags=["Admin Operations"])


class AdminUserRoleUpdate(BaseModel):
    role: str | None = None
    is_active: bool | None = None


@router.get("/analytics")
def admin_analytics(
    current_user: User = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    return get_admin_platform_analytics(db)


@router.get("/users", response_model=list[UserResponse])
def admin_list_users(
    current_user: User = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    return db.query(User).order_by(User.created_at.desc()).all()


@router.patch("/users/{user_id}", response_model=UserResponse)
def admin_update_user(
    user_id: int,
    payload: AdminUserRoleUpdate,
    current_user: User = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if payload.role is not None:
        if payload.role not in {"patient", "caregiver", "admin"}:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid role")
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active

    record_audit_log(
        db,
        current_user.id,
        "ADMIN_USER_UPDATED",
        "user",
        user_id,
        {"role": user.role, "is_active": user.is_active},
    )
    db.commit()
    db.refresh(user)
    return user
