from datetime import datetime
import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.api.deps import (
    get_current_user,
    get_family_member_header,
    resolve_family_member,
)
from backend.app.api.v1.endpoints.medicines import _verify_target_patient_access, _get_time_period
from backend.app.models.admin_ops import add_audit_log
from backend.app.models.caregiver import CaregiverProfile, CaregiverAssignment
from backend.app.models.capstone import CarePlan
from backend.app.models.medicine import Medicine, MedicineSchedule
from backend.app.models.patient import PatientProfile
from backend.app.models.user import User
from backend.app.schemas.capstone import (
    CarePlanGenerateRequest,
    CarePlanUpdateRequest,
    CarePlanResponse,
    CarePlanMedicationItem,
    CarePlanMetricsResponse,
)
from backend.app.services.care_plan_service import generate_care_plan_draft
from backend.app.services.notification_dispatcher import dispatch_notification

router = APIRouter()


def _serialize_care_plan(cp: CarePlan, db: Session) -> CarePlanResponse:
    pat_name = None
    prof = db.query(PatientProfile).filter(PatientProfile.user_id == cp.patient_user_id).first()
    if prof:
        pat_name = prof.full_name

    try:
        meds_raw = json.loads(cp.medications_json or "[]")
    except Exception:
        meds_raw = []
    try:
        lifestyle_raw = json.loads(cp.lifestyle_recommendations_json or "[]")
    except Exception:
        lifestyle_raw = []
    try:
        red_flags_raw = json.loads(cp.red_flag_symptoms_json or "[]")
    except Exception:
        red_flags_raw = []

    return CarePlanResponse(
        id=cp.id,
        patient_user_id=cp.patient_user_id,
        patient_name=pat_name,
        author_user_id=cp.author_user_id,
        title=cp.title,
        raw_consultation_notes=cp.raw_consultation_notes,
        patient_summary=cp.patient_summary,
        medications=[CarePlanMedicationItem(**m) for m in meds_raw],
        follow_up_date=cp.follow_up_date,
        lifestyle_recommendations=[str(x) for x in lifestyle_raw],
        red_flag_symptoms=[str(x) for x in red_flags_raw],
        status=cp.status,
        edit_count=cp.edit_count,
        estimated_minutes_saved=cp.estimated_minutes_saved,
        approved_by_email=cp.approved_by_email,
        approved_at=cp.approved_at,
        imported_to_tracker=cp.imported_to_tracker,
        created_at=cp.created_at,
    )


def _require_clinician_access_for_plan(plan: CarePlan, current_user: User, db: Session) -> None:
    role = current_user.role.name.upper() if current_user.role else "PATIENT"
    if role == "ADMIN":
        return
    if role == "CAREGIVER":
        _verify_target_patient_access(plan.patient_user_id, current_user, db)
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Clinician/Caregiver or Admin approval is required before sharing care plans.",
    )


@router.post("/generate", response_model=CarePlanResponse, status_code=status.HTTP_201_CREATED)
def generate_care_plan(
    payload: CarePlanGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate a DRAFT post-consultation care plan from clinical notes (hidden from patient until approved)."""
    target_user_id = _verify_target_patient_access(payload.patient_id, current_user, db)
    draft = generate_care_plan_draft(payload.consultation_notes, use_ai_refinement=payload.use_ai_refinement)

    cp = CarePlan(
        patient_user_id=target_user_id,
        author_user_id=current_user.id,
        title=(payload.title or "Post-Consultation Care Plan").strip(),
        raw_consultation_notes=payload.consultation_notes.strip(),
        patient_summary=draft["patient_summary"],
        medications_json=json.dumps(draft["medications"]),
        follow_up_date=draft["follow_up_date"],
        lifestyle_recommendations_json=json.dumps(draft["lifestyle_recommendations"]),
        red_flag_symptoms_json=json.dumps(draft["red_flag_symptoms"]),
        status="DRAFT",
        edit_count=0,
        estimated_minutes_saved=draft["estimated_minutes_saved"],
    )
    db.add(cp)
    db.flush()
    add_audit_log(
        db,
        action="CARE_PLAN_GENERATED",
        target_type="CARE_PLAN",
        target_id=cp.id,
        details=f"Generated DRAFT care plan for patient user #{target_user_id}",
        actor=current_user,
    )
    db.commit()
    db.refresh(cp)
    return _serialize_care_plan(cp, db)


@router.get("", response_model=List[CarePlanResponse])
def list_care_plans(
    patient_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List care plans. Patients strictly see APPROVED_SHARED plans only; Caregivers/Admins also see DRAFTS."""
    role = current_user.role.name.upper() if current_user.role else "PATIENT"

    if role == "PATIENT":
        plans = (
            db.query(CarePlan)
            .filter(CarePlan.patient_user_id == current_user.id, CarePlan.status == "APPROVED_SHARED")
            .order_by(CarePlan.id.desc())
            .all()
        )
        return [_serialize_care_plan(p, db) for p in plans]

    if role == "CAREGIVER":
        if patient_id is not None:
            target_uid = _verify_target_patient_access(patient_id, current_user, db)
            plans = (
                db.query(CarePlan)
                .filter(CarePlan.patient_user_id == target_uid)
                .order_by(CarePlan.id.desc())
                .all()
            )
            return [_serialize_care_plan(p, db) for p in plans]

        cg = db.query(CaregiverProfile).filter(CaregiverProfile.user_id == current_user.id).first()
        assigned_uids = [current_user.id]
        if cg:
            for a in db.query(CaregiverAssignment).filter(CaregiverAssignment.caregiver_id == cg.id).all():
                if a.patient and a.patient.user_id:
                    assigned_uids.append(a.patient.user_id)
        plans = (
            db.query(CarePlan)
            .filter(CarePlan.patient_user_id.in_(assigned_uids))
            .order_by(CarePlan.id.desc())
            .all()
        )
        return [_serialize_care_plan(p, db) for p in plans]

    # ADMIN
    query = db.query(CarePlan)
    if patient_id is not None:
        query = query.filter(CarePlan.patient_user_id == patient_id)
    return [_serialize_care_plan(p, db) for p in query.order_by(CarePlan.id.desc()).all()]


@router.get("/metrics", response_model=CarePlanMetricsResponse)
def get_care_plan_metrics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return workflow metrics (approval rate, average edits, clinician minutes saved)."""
    role = current_user.role.name.upper() if current_user.role else "PATIENT"
    query = db.query(CarePlan)
    if role == "PATIENT":
        query = query.filter(CarePlan.patient_user_id == current_user.id)
    elif role == "CAREGIVER":
        cg = db.query(CaregiverProfile).filter(CaregiverProfile.user_id == current_user.id).first()
        uids = [current_user.id]
        if cg:
            for a in db.query(CaregiverAssignment).filter(CaregiverAssignment.caregiver_id == cg.id).all():
                if a.patient and a.patient.user_id:
                    uids.append(a.patient.user_id)
        query = query.filter(CarePlan.patient_user_id.in_(uids))

    plans = query.all()
    total = len(plans)
    approved = sum(1 for p in plans if p.status == "APPROVED_SHARED")
    drafts = total - approved
    approval_rate = round((approved / total * 100), 1) if total > 0 else 0.0
    avg_edits = round(sum(p.edit_count for p in plans) / total, 2) if total > 0 else 0.0
    mins_saved = round(sum(p.estimated_minutes_saved for p in plans if p.status == "APPROVED_SHARED"), 1)

    return CarePlanMetricsResponse(
        total_plans=total,
        draft_count=drafts,
        approved_count=approved,
        approval_rate_pct=approval_rate,
        avg_edits_per_plan=avg_edits,
        total_estimated_minutes_saved=mins_saved,
    )


@router.put("/{plan_id}", response_model=CarePlanResponse)
def update_care_plan_draft(
    plan_id: int,
    payload: CarePlanUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Clinician edits draft instructions, medications, follow-up date, or lifestyle advice before approval."""
    cp = db.query(CarePlan).filter(CarePlan.id == plan_id).first()
    if not cp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Care plan not found")
    _require_clinician_access_for_plan(cp, current_user, db)

    if payload.title is not None:
        cp.title = payload.title.strip()
    if payload.patient_summary is not None:
        cp.patient_summary = payload.patient_summary.strip()
    if payload.follow_up_date is not None:
        cp.follow_up_date = payload.follow_up_date.strip()
    if payload.medications is not None:
        cp.medications_json = json.dumps([m.model_dump() for m in payload.medications])
    if payload.lifestyle_recommendations is not None:
        cp.lifestyle_recommendations_json = json.dumps(payload.lifestyle_recommendations)
    if payload.red_flag_symptoms is not None:
        cp.red_flag_symptoms_json = json.dumps(payload.red_flag_symptoms)

    cp.edit_count = (cp.edit_count or 0) + 1
    cp.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(cp)
    return _serialize_care_plan(cp, db)


@router.post("/{plan_id}/approve", response_model=CarePlanResponse)
def approve_and_share_care_plan(
    plan_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Mandatory clinician review & sign-off before sharing care plan with the patient."""
    cp = db.query(CarePlan).filter(CarePlan.id == plan_id).first()
    if not cp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Care plan not found")
    _require_clinician_access_for_plan(cp, current_user, db)

    cp.status = "APPROVED_SHARED"
    cp.approved_by_email = current_user.email
    cp.approved_at = datetime.utcnow()
    cp.updated_at = datetime.utcnow()

    patient_user = db.query(User).filter(User.id == cp.patient_user_id).first()
    if patient_user:
        dispatch_notification(
            db,
            target_user=patient_user,
            notification_type="Schedule Update",
            title=f"New Approved Care Plan: {cp.title}",
            body=f"Your clinician approved your post-consultation care plan. Follow-up date: {cp.follow_up_date or 'See plan'}.",
            bypass_quiet_hours=True,
        )

    add_audit_log(
        db,
        action="CARE_PLAN_APPROVED",
        target_type="CARE_PLAN",
        target_id=cp.id,
        details=f"Approved and shared care plan with patient user #{cp.patient_user_id}",
        actor=current_user,
    )
    db.commit()
    db.refresh(cp)
    return _serialize_care_plan(cp, db)


@router.post("/{plan_id}/sync-to-tracker")
def sync_care_plan_to_tracker(
    plan_id: int,
    family_member_id: Optional[int] = Query(None),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Import approved care plan medications & schedules directly into the patient's tracker."""
    cp = db.query(CarePlan).filter(CarePlan.id == plan_id).first()
    if not cp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Care plan not found")

    target_uid = _verify_target_patient_access(cp.patient_user_id, current_user, db)
    if cp.status != "APPROVED_SHARED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only clinician-approved care plans can be synced to medication tracker.",
        )

    _, effective_fid = resolve_family_member(
        target_uid,
        family_member_id if family_member_id is not None else header_family_id,
        db,
    )
    meds_raw = json.loads(cp.medications_json or "[]")
    created_count = 0
    for item in meds_raw:
        med = Medicine(
            user_id=target_uid,
            family_member_id=effective_fid,
            name=str(item.get("name", "Medication")).strip(),
            dosage=str(item.get("dosage", "500 mg")).strip(),
            form=str(item.get("form", "Tablet")).strip(),
            disease_category="Consultation Plan",
            frequency=str(item.get("frequency", "Once daily")).strip(),
            meal_relation=str(item.get("meal_relation", "After Meal")).strip(),
            current_stock=max(1, int(item.get("quantity", 30) or 30)),
            low_stock_threshold=5,
            instructions=item.get("instructions") or f"From approved care plan: {cp.title}",
            is_active=True,
        )
        db.add(med)
        db.flush()

        for t in item.get("schedule_times") or ["08:00"]:
            t_clean = str(t).strip()
            period = _get_time_period(t_clean)
            db.add(
                MedicineSchedule(
                    medicine_id=med.id,
                    time_str=t_clean,
                    label=f"{period} Dose",
                    dosage=med.dosage,
                    frequency=med.frequency,
                    repeat_days="Daily",
                    is_active=True,
                )
            )
        created_count += 1

    cp.imported_to_tracker = True
    db.commit()
    return {"imported_count": created_count, "message": f"Added {created_count} care plan medication(s) to tracker."}
