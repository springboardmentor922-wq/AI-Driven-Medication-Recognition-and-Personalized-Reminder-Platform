import json
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import AuditLog, CaregiverAssignment, PatientProfile, User


def record_audit_log(
    db: Session,
    user_id: int | None,
    action: str,
    resource_type: str,
    resource_id: str | int | None = None,
    details: dict | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    entry = AuditLog(
        user_id=user_id,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        details_json=json.dumps(details or {}),
        ip_address=ip_address,
    )
    db.add(entry)
    db.flush()
    return entry


def get_accessible_profile_ids(db: Session, user: User) -> list[int]:
    if user.role == "admin":
        return [row[0] for row in db.query(PatientProfile.id).all()]

    owned_ids = [
        row[0]
        for row in db.query(PatientProfile.id).filter(PatientProfile.owner_user_id == user.id).all()
    ]
    assigned_ids = [
        row[0]
        for row in db.query(CaregiverAssignment.patient_profile_id)
        .filter(
            CaregiverAssignment.caregiver_id == user.id,
            CaregiverAssignment.status == "active",
        )
        .all()
    ]
    return sorted(set(owned_ids + assigned_ids))


def verify_profile_access(
    db: Session, user: User, patient_profile_id: int, require_write: bool = False
) -> PatientProfile:
    profile = db.query(PatientProfile).filter(PatientProfile.id == patient_profile_id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found")

    if user.role == "admin" or profile.owner_user_id == user.id:
        return profile

    assignment = (
        db.query(CaregiverAssignment)
        .filter(
            CaregiverAssignment.caregiver_id == user.id,
            CaregiverAssignment.patient_profile_id == patient_profile_id,
            CaregiverAssignment.status == "active",
        )
        .first()
    )
    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this patient profile",
        )
    if require_write and assignment.permission_level == "view":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Caregiver has read-only permission for this patient profile",
        )
    return profile
