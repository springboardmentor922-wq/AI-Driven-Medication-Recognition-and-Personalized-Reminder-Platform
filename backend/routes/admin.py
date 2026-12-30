from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import (
    AdminAuditEvent,
    CaregiverAssignment,
    CaregiverProfile,
    HealthCondition,
    Medicine,
    PatientProfile,
    Role,
    User,
)
from backend.schemas.api import AdminUserUpdate, AssignmentCreate, AssignmentUpdate
from backend.utils.dependencies import require_roles

router = APIRouter(prefix="/admin", tags=["administration"])


def admin_user_item(user: User) -> dict:
    return {
        "user_id": str(user.user_id),
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role.role_name,
        "is_active": user.is_active,
        "created_at": user.created_at,
        "patient_id": str(user.patient_profile.patient_id) if user.patient_profile else None,
        "caregiver_id": str(user.caregiver_profile.caregiver_id) if user.caregiver_profile else None,
    }


def assignment_item(assignment: CaregiverAssignment) -> dict:
    return {
        "assignment_id": str(assignment.assignment_id),
        "caregiver_id": str(assignment.caregiver_id),
        "caregiver_name": assignment.caregiver.user.full_name,
        "patient_id": str(assignment.patient_id),
        "patient_name": assignment.patient.user.full_name,
        "assigned_at": assignment.assigned_at,
        "status": "active",
    }


@router.get("/dashboard")
def get_dashboard(
    _: User = Depends(require_roles("admin")),
    database: Session = Depends(get_db),
) -> dict:
    active_assignment_patient_ids = database.query(CaregiverAssignment.patient_id).join(
        CaregiverAssignment.caregiver
    ).join(CaregiverProfile.user).filter(User.is_active.is_(True))
    summary = {
        "total_users": database.query(func.count(User.user_id)).scalar() or 0,
        "total_patients": database.query(func.count(PatientProfile.patient_id)).scalar() or 0,
        "total_caregivers": database.query(func.count(CaregiverProfile.caregiver_id)).scalar() or 0,
        "unassigned_patients": database.query(func.count(PatientProfile.patient_id)).join(
            PatientProfile.user
        ).filter(
            User.is_active.is_(True),
            ~PatientProfile.patient_id.in_(active_assignment_patient_ids),
        ).scalar() or 0,
    }
    recent_users = database.query(User).options(
        joinedload(User.role), joinedload(User.patient_profile), joinedload(User.caregiver_profile)
    ).order_by(User.created_at.desc()).limit(5).all()
    recent_assignments = database.query(CaregiverAssignment).options(
        joinedload(CaregiverAssignment.caregiver).joinedload(CaregiverProfile.user),
        joinedload(CaregiverAssignment.patient).joinedload(PatientProfile.user),
    ).order_by(CaregiverAssignment.assigned_at.desc()).limit(5).all()
    return {
        "summary": summary,
        "recent_users": [admin_user_item(user) for user in recent_users],
        "recent_assignments": [assignment_item(item) for item in recent_assignments],
    }


@router.get("/users")
def list_users(
    _: User = Depends(require_roles("admin")),
    database: Session = Depends(get_db),
) -> dict:
    users = database.query(User).options(
        joinedload(User.role), joinedload(User.patient_profile), joinedload(User.caregiver_profile)
    ).order_by(User.created_at.desc()).all()
    return {"items": [admin_user_item(user) for user in users]}


@router.get("/patients")
def list_patients(
    _: User = Depends(require_roles("admin")),
    database: Session = Depends(get_db),
) -> dict:
    patients = database.query(PatientProfile).join(PatientProfile.user).options(
        joinedload(PatientProfile.user),
        joinedload(PatientProfile.assignments)
        .joinedload(CaregiverAssignment.caregiver)
        .joinedload(CaregiverProfile.user),
    ).order_by(User.created_at.desc()).all()
    return {"items": [{
        "patient_id": str(patient.patient_id),
        "user_id": str(patient.user_id),
        "full_name": patient.user.full_name,
        "email": patient.user.email,
        "is_active": patient.user.is_active,
        "created_at": patient.user.created_at,
        "is_assigned": any(item.caregiver.user.is_active for item in patient.assignments),
        "assigned_caregivers": [{
            "caregiver_id": str(item.caregiver_id),
            "full_name": item.caregiver.user.full_name,
            "is_active": item.caregiver.user.is_active,
        } for item in patient.assignments],
    } for patient in patients]}


@router.get("/caregivers")
def list_caregivers(
    _: User = Depends(require_roles("admin")),
    database: Session = Depends(get_db),
) -> dict:
    caregivers = database.query(CaregiverProfile).join(CaregiverProfile.user).options(
        joinedload(CaregiverProfile.user),
        joinedload(CaregiverProfile.assignments),
    ).order_by(User.created_at.desc()).all()
    return {"items": [{
        "caregiver_id": str(caregiver.caregiver_id),
        "user_id": str(caregiver.user_id),
        "full_name": caregiver.user.full_name,
        "email": caregiver.user.email,
        "is_active": caregiver.user.is_active,
        "created_at": caregiver.user.created_at,
        "assigned_patients_count": len(caregiver.assignments),
    } for caregiver in caregivers]}


@router.get("/users/{user_id}")
def get_user(
    user_id: UUID,
    _: User = Depends(require_roles("admin")),
    database: Session = Depends(get_db),
) -> dict:
    target = database.query(User).options(
        joinedload(User.role),
        joinedload(User.patient_profile).joinedload(PatientProfile.health_conditions),
        joinedload(User.caregiver_profile).joinedload(CaregiverProfile.assignments).joinedload(CaregiverAssignment.patient).joinedload(PatientProfile.user),
    ).filter(User.user_id == user_id).first()
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    result = admin_user_item(target)
    if target.patient_profile:
        patient = target.patient_profile
        result["profile"] = {
            "date_of_birth": patient.date_of_birth.isoformat() if patient.date_of_birth else None,
            "contact_number": patient.contact_number,
            "health_conditions": [{
                "condition_name": item.condition_name,
                "description": item.description,
            } for item in patient.health_conditions],
        }
    elif target.caregiver_profile:
        caregiver = target.caregiver_profile
        result["profile"] = {
            "contact_number": caregiver.contact_number,
            "assigned_patients": [{
                "patient_id": str(item.patient.patient_id),
                "full_name": item.patient.user.full_name,
                "email": item.patient.user.email,
            } for item in caregiver.assignments],
        }
    return result


@router.put("/users/{user_id}")
def update_user(
    user_id: UUID,
    payload: AdminUserUpdate,
    actor: User = Depends(require_roles("admin")),
    database: Session = Depends(get_db),
) -> dict:
    target = database.query(User).options(joinedload(User.role), joinedload(User.patient_profile), joinedload(User.caregiver_profile)).filter(User.user_id == user_id).first()
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    values = payload.model_dump(exclude_unset=True)
    if not values:
        raise HTTPException(status_code=422, detail="Provide at least one account field to update")
    if "role" in values and values["role"] is None:
        raise HTTPException(status_code=422, detail="Role cannot be empty")
    if "role" in values and target.user_id == actor.user_id:
        raise HTTPException(status_code=400, detail="You cannot change your own role")
    if target.user_id == actor.user_id and values.get("is_active") is False:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own account")
    if values.get("is_active") is False and target.role.role_name == "admin":
        admin_role = database.query(Role).filter(Role.role_name == "admin").first()
        active_admins = database.query(User).filter(User.role_id == admin_role.role_id, User.is_active.is_(True)).count()
        if active_admins <= 1:
            raise HTTPException(status_code=400, detail="The last active administrator cannot be deactivated")
    if values.get("role") not in {None, "admin"} and target.role.role_name == "admin" and target.is_active:
        admin_role = database.query(Role).filter(Role.role_name == "admin").first()
        active_admins = database.query(User).filter(User.role_id == admin_role.role_id, User.is_active.is_(True)).count()
        if active_admins <= 1:
            raise HTTPException(status_code=400, detail="The last active administrator cannot be assigned a different role")
    if "role" in values and values["role"] != target.role.role_name:
        next_role = database.query(Role).filter(Role.role_name == values["role"]).first()
        if next_role is None:
            raise HTTPException(status_code=500, detail="Account role configuration is unavailable")
        if target.patient_profile:
            patient_id = target.patient_profile.patient_id
            has_patient_data = any((
                database.query(Medicine).filter(Medicine.patient_id == patient_id).first(),
                database.query(HealthCondition).filter(HealthCondition.patient_id == patient_id).first(),
                database.query(CaregiverAssignment).filter(CaregiverAssignment.patient_id == patient_id).first(),
            ))
            if has_patient_data:
                raise HTTPException(status_code=409, detail="Remove the patient's medication, conditions, and assignments before changing this role")
            database.delete(target.patient_profile)
            target.patient_profile = None
        if target.caregiver_profile:
            caregiver_id = target.caregiver_profile.caregiver_id
            if database.query(CaregiverAssignment).filter(CaregiverAssignment.caregiver_id == caregiver_id).first():
                raise HTTPException(status_code=409, detail="Remove the caregiver's assignments before changing this role")
            database.delete(target.caregiver_profile)
            target.caregiver_profile = None
        target.role = next_role
        if values["role"] == "patient":
            target.patient_profile = PatientProfile()
        elif values["role"] == "caregiver":
            target.caregiver_profile = CaregiverProfile()
    if "full_name" in values:
        target.full_name = values["full_name"]
    if "email" in values:
        target.email = str(values["email"]).strip().lower()
    if "is_active" in values:
        target.is_active = values["is_active"]
    database.add(AdminAuditEvent(
        actor_user_id=actor.user_id,
        action="user.updated",
        target_user_id=target.user_id,
        event_metadata={"changed_fields": sorted(values.keys()), "is_active": target.is_active, "role": target.role.role_name},
    ))
    try:
        database.commit()
    except IntegrityError:
        database.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists") from None
    database.refresh(target)
    return admin_user_item(target)


@router.post("/assign-caregiver", status_code=status.HTTP_201_CREATED)
def assign_caregiver(
    payload: AssignmentCreate,
    actor: User = Depends(require_roles("admin")),
    database: Session = Depends(get_db),
) -> dict:
    caregiver = database.query(CaregiverProfile).options(joinedload(CaregiverProfile.user)).filter(CaregiverProfile.caregiver_id == payload.caregiver_id).first()
    patient = database.query(PatientProfile).options(joinedload(PatientProfile.user)).filter(PatientProfile.patient_id == payload.patient_id).first()
    if caregiver is None or patient is None:
        raise HTTPException(status_code=404, detail="Caregiver or patient profile not found")
    if not caregiver.user.is_active or not patient.user.is_active:
        raise HTTPException(status_code=409, detail="Both accounts must be active to create an assignment")
    existing = database.query(CaregiverAssignment).filter_by(caregiver_id=caregiver.caregiver_id, patient_id=patient.patient_id).first()
    if existing:
        raise HTTPException(status_code=409, detail="This caregiver is already assigned to the patient")
    assignment = CaregiverAssignment(caregiver_id=caregiver.caregiver_id, patient_id=patient.patient_id)
    database.add(assignment)
    database.flush()
    database.add(AdminAuditEvent(
        actor_user_id=actor.user_id,
        action="caregiver.assigned",
        target_user_id=patient.user_id,
        event_metadata={"caregiver_user_id": str(caregiver.user_id), "patient_id": str(patient.patient_id)},
    ))
    try:
        database.commit()
    except IntegrityError:
        database.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This caregiver is already assigned to the patient") from None
    return {
        "assignment_id": str(assignment.assignment_id),
        "caregiver_id": str(caregiver.caregiver_id),
        "caregiver_name": caregiver.user.full_name,
        "patient_id": str(patient.patient_id),
        "patient_name": patient.user.full_name,
        "assigned_at": assignment.assigned_at,
    }


@router.get("/assignments")
def list_assignments(_: User = Depends(require_roles("admin")), database: Session = Depends(get_db)) -> dict:
    rows = database.query(CaregiverAssignment).options(
        joinedload(CaregiverAssignment.caregiver).joinedload(CaregiverProfile.user),
        joinedload(CaregiverAssignment.patient).joinedload(PatientProfile.user),
    ).order_by(CaregiverAssignment.assigned_at.desc()).all()
    return {"items": [assignment_item(row) for row in rows]}


@router.put("/assignments/{assignment_id}")
def update_assignment(
    assignment_id: UUID,
    payload: AssignmentUpdate,
    actor: User = Depends(require_roles("admin")),
    database: Session = Depends(get_db),
) -> dict:
    assignment = database.query(CaregiverAssignment).options(
        joinedload(CaregiverAssignment.patient).joinedload(PatientProfile.user),
        joinedload(CaregiverAssignment.caregiver).joinedload(CaregiverProfile.user),
    ).filter(CaregiverAssignment.assignment_id == assignment_id).first()
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")

    caregiver = database.query(CaregiverProfile).options(
        joinedload(CaregiverProfile.user)
    ).filter(CaregiverProfile.caregiver_id == payload.caregiver_id).first()
    if caregiver is None:
        raise HTTPException(status_code=404, detail="Caregiver profile not found")
    if not caregiver.user.is_active or not assignment.patient.user.is_active:
        raise HTTPException(status_code=409, detail="Both accounts must be active to update an assignment")

    if caregiver.caregiver_id == assignment.caregiver_id:
        return assignment_item(assignment)

    duplicate = database.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver.caregiver_id,
        CaregiverAssignment.patient_id == assignment.patient_id,
        CaregiverAssignment.assignment_id != assignment.assignment_id,
    ).first()
    if duplicate is not None:
        raise HTTPException(status_code=409, detail="This caregiver is already assigned to the patient")

    previous_caregiver_user_id = assignment.caregiver.user_id
    assignment.caregiver = caregiver
    assignment.assigned_at = datetime.now(timezone.utc)
    database.add(AdminAuditEvent(
        actor_user_id=actor.user_id,
        action="caregiver.reassigned",
        target_user_id=assignment.patient.user_id,
        event_metadata={
            "from_caregiver_user_id": str(previous_caregiver_user_id),
            "to_caregiver_user_id": str(caregiver.user_id),
            "patient_id": str(assignment.patient_id),
        },
    ))
    try:
        database.commit()
    except IntegrityError:
        database.rollback()
        raise HTTPException(status_code=409, detail="This caregiver is already assigned to the patient") from None
    database.refresh(assignment)
    return assignment_item(assignment)


@router.delete("/assignments/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_assignment(
    assignment_id: UUID,
    actor: User = Depends(require_roles("admin")),
    database: Session = Depends(get_db),
) -> Response:
    assignment = database.query(CaregiverAssignment).options(
        joinedload(CaregiverAssignment.patient).joinedload(PatientProfile.user),
        joinedload(CaregiverAssignment.caregiver).joinedload(CaregiverProfile.user),
    ).filter(CaregiverAssignment.assignment_id == assignment_id).first()
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    database.add(AdminAuditEvent(
        actor_user_id=actor.user_id,
        action="caregiver.unassigned",
        target_user_id=assignment.patient.user_id,
        event_metadata={
            "caregiver_user_id": str(assignment.caregiver.user_id),
            "patient_id": str(assignment.patient_id),
        },
    ))
    database.delete(assignment)
    database.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/audit-events")
def list_audit_events(_: User = Depends(require_roles("admin")), database: Session = Depends(get_db)) -> dict:
    events = database.query(AdminAuditEvent).order_by(AdminAuditEvent.created_at.desc()).limit(50).all()
    user_ids = {event.target_user_id for event in events if event.target_user_id is not None}
    names = {str(user.user_id): user.full_name for user in database.query(User).filter(User.user_id.in_(user_ids)).all()} if user_ids else {}
    return {"items": [{
        "event_id": str(event.event_id),
        "action": event.action,
        "target_user_id": str(event.target_user_id) if event.target_user_id else None,
        "target_name": names.get(str(event.target_user_id)) if event.target_user_id else None,
        "created_at": event.created_at,
    } for event in events]}