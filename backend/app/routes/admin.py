from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.dependencies import require_roles
from app.database.connection import get_db
from app.models.profiles import CaregiverAssignment
from app.models.user import User
from app.schemas.profiles import AdminAssignmentUpdate, AssignmentResponse
from app.schemas.user import AdminSummary, UserResponse, UserStatusUpdate

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get(
    "/users",
    response_model=list[UserResponse],
    dependencies=[Depends(require_roles("admin"))],
)
def list_users(
    role: Literal["patient", "caregiver", "admin"] | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[User]:
    statement = select(User).order_by(User.created_at.desc())
    if role is not None:
        statement = statement.where(User.role == role)
    return list(db.scalars(statement.limit(500)).all())


@router.get(
    "/summary",
    response_model=AdminSummary,
    dependencies=[Depends(require_roles("admin"))],
)
def admin_summary(db: Session = Depends(get_db)) -> dict[str, int]:
    totals = db.execute(
        select(
            func.count(User.id),
            func.sum(case((User.role == "patient", 1), else_=0)),
            func.sum(case((User.role == "caregiver", 1), else_=0)),
            func.sum(case((User.role == "admin", 1), else_=0)),
            func.sum(case((User.is_active.is_(True), 1), else_=0)),
        )
    ).one()
    return {
        "total_users": totals[0],
        "patients": totals[1],
        "caregivers": totals[2],
        "administrators": totals[3],
        "active_users": totals[4],
    }


@router.patch(
    "/users/{user_id}/status",
    response_model=UserResponse,
)
def update_user_status(
    user_id: int,
    status_data: UserStatusUpdate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == current_user.id and not status_data.is_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Administrators cannot deactivate their own account",
        )
    if user.is_active != status_data.is_active:
        user.is_active = status_data.is_active
        user.token_version += 1
        db.commit()
        db.refresh(user)
    return user


@router.get(
    "/assignments",
    response_model=list[AssignmentResponse],
    dependencies=[Depends(require_roles("admin"))],
)
def list_assignments(db: Session = Depends(get_db)) -> list[CaregiverAssignment]:
    return list(
        db.scalars(
            select(CaregiverAssignment).order_by(
                CaregiverAssignment.created_at.desc()
            )
        ).all()
    )


@router.patch(
    "/assignments/{assignment_id}",
    response_model=AssignmentResponse,
    dependencies=[Depends(require_roles("admin"))],
)
def reject_assignment(
    assignment_id: int,
    update: AdminAssignmentUpdate,
    db: Session = Depends(get_db),
) -> CaregiverAssignment:
    assignment = db.get(CaregiverAssignment, assignment_id)
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    assignment.status = update.status
    db.commit()
    db.refresh(assignment)
    return assignment
