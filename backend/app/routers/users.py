import json
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import CaregiverAssignment, PatientProfile, User
from app.schemas import (
    CaregiverAssignmentCreate,
    CaregiverAssignmentResponse,
    PatientProfileCreate,
    PatientProfileResponse,
    PatientProfileUpdate,
    UserResponse,
    UserUpdate,
)
from app.services.access_service import (
    get_accessible_profile_ids,
    record_audit_log,
    verify_profile_access,
)

router = APIRouter(tags=["Profiles & Caregivers"])


def _serialize_profile(profile: PatientProfile) -> PatientProfileResponse:
    try:
        conditions = json.loads(profile.chronic_conditions_json or "[]")
    except Exception:
        conditions = []
    return PatientProfileResponse(
        id=profile.id,
        owner_user_id=profile.owner_user_id,
        full_name=profile.full_name,
        relationship_label=profile.relationship_label,
        age=profile.age,
        gender=profile.gender,
        blood_group=profile.blood_group,
        chronic_conditions=conditions,
        allergies=profile.allergies,
        emergency_contact=profile.emergency_contact,
        created_at=profile.created_at,
    )


@router.put("/users/me", response_model=UserResponse)
def update_my_profile(
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(current_user, field, value)
    record_audit_log(db, current_user.id, "USER_PROFILE_UPDATED", "user", current_user.id)
    db.commit()
    db.refresh(current_user)
    return current_user


@router.get("/profiles", response_model=list[PatientProfileResponse])
def list_patient_profiles(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ids = get_accessible_profile_ids(db, current_user)
    if not ids:
        return []
    profiles = db.query(PatientProfile).filter(PatientProfile.id.in_(ids)).all()
    return [_serialize_profile(p) for p in profiles]


@router.post("/profiles", response_model=PatientProfileResponse, status_code=status.HTTP_201_CREATED)
def create_patient_profile(
    payload: PatientProfileCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = PatientProfile(
        owner_user_id=current_user.id,
        full_name=payload.full_name,
        relationship_label=payload.relationship_label,
        age=payload.age,
        gender=payload.gender,
        blood_group=payload.blood_group,
        chronic_conditions_json=json.dumps(payload.chronic_conditions),
        allergies=payload.allergies,
        emergency_contact=payload.emergency_contact,
    )
    db.add(profile)
    db.flush()
    record_audit_log(
        db, current_user.id, "PATIENT_PROFILE_CREATED", "patient_profile", profile.id
    )
    db.commit()
    db.refresh(profile)
    return _serialize_profile(profile)


@router.put("/profiles/{profile_id}", response_model=PatientProfileResponse)
def update_patient_profile(
    profile_id: int,
    payload: PatientProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = verify_profile_access(db, current_user, profile_id, require_write=True)
    updates = payload.model_dump(exclude_unset=True)
    if "chronic_conditions" in updates:
        profile.chronic_conditions_json = json.dumps(updates.pop("chronic_conditions") or [])
    for field, value in updates.items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return _serialize_profile(profile)


@router.delete("/profiles/{profile_id}")
def delete_patient_profile(
    profile_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = verify_profile_access(db, current_user, profile_id, require_write=True)
    if profile.owner_user_id != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only owner or admin can delete")
    db.delete(profile)
    record_audit_log(db, current_user.id, "PATIENT_PROFILE_DELETED", "patient_profile", profile_id)
    db.commit()
    return {"message": "Patient profile deleted"}


@router.get("/caregivers/assignments", response_model=list[CaregiverAssignmentResponse])
def list_caregiver_assignments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == "admin":
        assignments = db.query(CaregiverAssignment).all()
    elif current_user.role == "caregiver":
        assignments = (
            db.query(CaregiverAssignment)
            .filter(CaregiverAssignment.caregiver_id == current_user.id)
            .all()
        )
    else:
        my_profile_ids = [
            p.id
            for p in db.query(PatientProfile)
            .filter(PatientProfile.owner_user_id == current_user.id)
            .all()
        ]
        assignments = (
            db.query(CaregiverAssignment)
            .filter(CaregiverAssignment.patient_profile_id.in_(my_profile_ids))
            .all()
            if my_profile_ids
            else []
        )

    results = []
    for a in assignments:
        cg = db.query(User).filter(User.id == a.caregiver_id).first()
        prof = db.query(PatientProfile).filter(PatientProfile.id == a.patient_profile_id).first()
        if cg and prof:
            results.append(
                CaregiverAssignmentResponse(
                    id=a.id,
                    caregiver_id=cg.id,
                    caregiver_name=cg.full_name,
                    caregiver_email=cg.email,
                    patient_profile_id=prof.id,
                    patient_name=prof.full_name,
                    permission_level=a.permission_level,
                    notify_missed_dose=a.notify_missed_dose,
                    notify_low_stock=a.notify_low_stock,
                    notify_emergency=a.notify_emergency,
                    status=a.status,
                    created_at=a.created_at,
                )
            )
    return results


@router.post(
    "/caregivers/assignments",
    response_model=CaregiverAssignmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def assign_caregiver(
    payload: CaregiverAssignmentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = verify_profile_access(db, current_user, payload.patient_profile_id, require_write=True)
    caregiver_email = payload.caregiver_email.strip().lower()
    caregiver = db.query(User).filter(func.lower(User.email) == caregiver_email).first()
    if not caregiver or caregiver.role not in ("caregiver", "admin"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active caregiver account found with that email",
        )

    existing = (
        db.query(CaregiverAssignment)
        .filter(
            CaregiverAssignment.caregiver_id == caregiver.id,
            CaregiverAssignment.patient_profile_id == profile.id,
        )
        .first()
    )
    if existing:
        existing.status = "active"
        existing.permission_level = payload.permission_level
        existing.notify_missed_dose = payload.notify_missed_dose
        existing.notify_low_stock = payload.notify_low_stock
        existing.notify_emergency = payload.notify_emergency
        db.commit()
        db.refresh(existing)
        assignment = existing
    else:
        assignment = CaregiverAssignment(
            caregiver_id=caregiver.id,
            patient_profile_id=profile.id,
            permission_level=payload.permission_level,
            notify_missed_dose=payload.notify_missed_dose,
            notify_low_stock=payload.notify_low_stock,
            notify_emergency=payload.notify_emergency,
        )
        db.add(assignment)
        db.flush()
        record_audit_log(
            db,
            current_user.id,
            "CAREGIVER_ASSIGNED",
            "caregiver_assignment",
            assignment.id,
            {"caregiver_id": caregiver.id, "patient_profile_id": profile.id},
        )
        db.commit()
        db.refresh(assignment)

    return CaregiverAssignmentResponse(
        id=assignment.id,
        caregiver_id=caregiver.id,
        caregiver_name=caregiver.full_name,
        caregiver_email=caregiver.email,
        patient_profile_id=profile.id,
        patient_name=profile.full_name,
        permission_level=assignment.permission_level,
        notify_missed_dose=assignment.notify_missed_dose,
        notify_low_stock=assignment.notify_low_stock,
        notify_emergency=assignment.notify_emergency,
        status=assignment.status,
        created_at=assignment.created_at,
    )


@router.delete("/caregivers/assignments/{assignment_id}")
def remove_caregiver_assignment(
    assignment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assignment = db.query(CaregiverAssignment).filter(CaregiverAssignment.id == assignment_id).first()
    if not assignment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found")
    verify_profile_access(db, current_user, assignment.patient_profile_id, require_write=True)
    db.delete(assignment)
    db.commit()
    return {"message": "Caregiver assignment removed"}
