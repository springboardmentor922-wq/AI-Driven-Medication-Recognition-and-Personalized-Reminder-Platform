from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.api.deps import require_role
from backend.app.models.user import User
from backend.app.models.patient import PatientProfile
from backend.app.models.caregiver import CaregiverProfile, CaregiverAssignment
from backend.app.models.admin_ops import SystemNotificationSettings, AuditLog, add_audit_log
from backend.app.schemas.profile import CaregiverAssignmentCreate
from backend.app.schemas.admin_ops import (
    UserStatusUpdate,
    SystemNotificationSettingsResponse,
    SystemNotificationSettingsUpdate,
    AuditLogResponse,
)

router = APIRouter()


@router.get("/users", summary="Admin: List all registered platform users")
def list_all_users(
    admin_user: User = Depends(require_role(["ADMIN"])),
    db: Session = Depends(get_db),
):
    users = db.query(User).all()
    result = []
    for u in users:
        full_name = "N/A"
        if u.patient_profile:
            full_name = u.patient_profile.full_name
        elif u.caregiver_profile:
            full_name = u.caregiver_profile.full_name

        result.append({
            "id": u.id,
            "email": u.email,
            "role": u.role.name if u.role else "UNKNOWN",
            "full_name": full_name,
            "is_active": u.is_active,
            "created_at": u.created_at,
        })
    return result


@router.get("/caregivers", summary="Admin: List all available caregivers")
def list_caregivers(
    admin_user: User = Depends(require_role(["ADMIN"])),
    db: Session = Depends(get_db),
):
    caregivers = db.query(CaregiverProfile).all()
    return [
        {
            "id": c.id,
            "user_id": c.user_id,
            "email": c.user.email if c.user else "",
            "full_name": c.full_name,
            "contact_number": c.contact_number,
            "qualification": c.qualification,
            "relationship_type": c.relationship_type,
            "assigned_count": len(c.assignments),
        }
        for c in caregivers
    ]


@router.get("/patients", summary="Admin: List all available patients")
def list_patients(
    admin_user: User = Depends(require_role(["ADMIN"])),
    db: Session = Depends(get_db),
):
    patients = db.query(PatientProfile).all()
    return [
        {
            "id": p.id,
            "user_id": p.user_id,
            "email": p.user.email if p.user else "",
            "full_name": p.full_name,
            "contact_number": p.contact_number,
            "emergency_contact": p.emergency_contact,
            "conditions": [c.condition_name for c in p.health_conditions],
        }
        for p in patients
    ]


@router.post("/assign", status_code=status.HTTP_201_CREATED, summary="Admin: Assign caregiver to patient")
@router.post("/assign-caregiver", status_code=status.HTTP_201_CREATED, summary="Admin: Assign caregiver to patient")
def assign_caregiver_to_patient(
    assignment_in: CaregiverAssignmentCreate,
    admin_user: User = Depends(require_role(["ADMIN"])),
    db: Session = Depends(get_db),
):
    caregiver = db.query(CaregiverProfile).filter(CaregiverProfile.id == assignment_in.caregiver_id).first()
    if not caregiver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caregiver not found")

    patient = db.query(PatientProfile).filter(PatientProfile.id == assignment_in.patient_id).first()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    existing = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver.id,
        CaregiverAssignment.patient_id == patient.id,
    ).first()

    if existing:
        existing.status = "ACTIVE"
        existing.notes = assignment_in.notes
        add_audit_log(
            db,
            action="CAREGIVER_ASSIGNED",
            target_type="CAREGIVER_ASSIGNMENT",
            target_id=existing.id,
            details=f"Re-activated caregiver '{caregiver.full_name}' -> patient '{patient.full_name}'",
            actor=admin_user,
        )
        db.commit()
        return {"message": "Assignment updated to active", "id": existing.id}

    new_assignment = CaregiverAssignment(
        caregiver_id=caregiver.id,
        patient_id=patient.id,
        status="ACTIVE",
        notes=assignment_in.notes or "Assigned by Administrator",
    )
    db.add(new_assignment)
    db.flush()
    add_audit_log(
        db,
        action="CAREGIVER_ASSIGNED",
        target_type="CAREGIVER_ASSIGNMENT",
        target_id=new_assignment.id,
        details=f"Assigned caregiver '{caregiver.full_name}' -> patient '{patient.full_name}'",
        actor=admin_user,
    )
    db.commit()
    db.refresh(new_assignment)

    return {
        "message": f"Successfully assigned Caregiver '{caregiver.full_name}' to Patient '{patient.full_name}'",
        "assignment_id": new_assignment.id,
    }


@router.patch("/users/{user_id}/status", summary="Admin: Activate or suspend a user account")
def update_user_status(
    user_id: int,
    payload: UserStatusUpdate,
    admin_user: User = Depends(require_role(["ADMIN"])),
    db: Session = Depends(get_db),
):
    if user_id == admin_user.id and not payload.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot suspend their own active session account.",
        )

    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    target_user.is_active = payload.is_active
    target_user.updated_at = datetime.utcnow()
    status_label = "ACTIVE" if payload.is_active else "SUSPENDED"
    add_audit_log(
        db,
        action="USER_STATUS_UPDATED",
        target_type="USER",
        target_id=target_user.id,
        details=f"Set account '{target_user.email}' status to {status_label}",
        actor=admin_user,
    )
    db.commit()

    return {
        "id": target_user.id,
        "email": target_user.email,
        "is_active": target_user.is_active,
        "message": f"User '{target_user.email}' marked as {status_label}.",
    }


@router.get(
    "/settings/notifications",
    response_model=SystemNotificationSettingsResponse,
    summary="Admin: Get global notification configuration",
)
def get_notification_settings(
    admin_user: User = Depends(require_role(["ADMIN"])),
    db: Session = Depends(get_db),
):
    cfg = db.query(SystemNotificationSettings).first()
    if not cfg:
        cfg = SystemNotificationSettings(updated_by_email=admin_user.email)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


@router.put(
    "/settings/notifications",
    response_model=SystemNotificationSettingsResponse,
    summary="Admin: Update global notification configuration",
)
def update_notification_settings(
    payload: SystemNotificationSettingsUpdate,
    admin_user: User = Depends(require_role(["ADMIN"])),
    db: Session = Depends(get_db),
):
    cfg = db.query(SystemNotificationSettings).first()
    if not cfg:
        cfg = SystemNotificationSettings()
        db.add(cfg)

    for field, val in payload.model_dump().items():
        setattr(cfg, field, val)
    cfg.updated_by_email = admin_user.email
    cfg.updated_at = datetime.utcnow()

    add_audit_log(
        db,
        action="NOTIFICATION_SETTINGS_UPDATED",
        target_type="SYSTEM_SETTINGS",
        target_id="1",
        details=(
            f"Push={cfg.push_notifications_enabled}, Email={cfg.email_reminders_enabled}, "
            f"SMS={cfg.sms_reminders_enabled}, RefillLead={cfg.default_refill_lead_days}d, "
            f"Quiet={cfg.quiet_hours_start}-{cfg.quiet_hours_end}"
        ),
        actor=admin_user,
    )
    db.commit()
    db.refresh(cfg)
    return cfg


@router.get(
    "/audit-logs",
    response_model=List[AuditLogResponse],
    summary="Admin: List recent platform audit logs",
)
def list_audit_logs(
    limit: int = Query(50, ge=1, le=200),
    action: Optional[str] = Query(None, description="Optional action filter"),
    admin_user: User = Depends(require_role(["ADMIN"])),
    db: Session = Depends(get_db),
):
    query = db.query(AuditLog)
    if action and action.strip() and action.strip().upper() != "ALL":
        query = query.filter(AuditLog.action == action.strip().upper())
    return query.order_by(AuditLog.id.desc()).limit(limit).all()
