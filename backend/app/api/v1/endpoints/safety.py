import json
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.api.deps import (
    get_current_user,
    get_family_member_header,
    resolve_family_member,
    apply_medicine_family_filter,
)
from backend.app.api.v1.endpoints.medicines import _verify_target_patient_access
from backend.app.models.admin_ops import add_audit_log
from backend.app.models.caregiver import CaregiverProfile, CaregiverAssignment
from backend.app.models.capstone import CarePlan, EmergencySOSAlert
from backend.app.models.medicine import Medicine, DoseLog
from backend.app.models.patient import PatientProfile
from backend.app.models.user import User
from backend.app.schemas.capstone import (
    SafetyReportResponse,
    SafetyCheckCandidateRequest,
    EmergencySOSRequest,
    EmergencySOSResponse,
)
from backend.app.services.safety_engine import analyze_medication_safety
from backend.app.services.pdf_report import build_clinical_pdf_bytes
from backend.app.services.notification_dispatcher import dispatch_notification

router = APIRouter()


@router.get("/interactions", response_model=SafetyReportResponse)
def get_patient_safety_interactions(
    patient_id: Optional[int] = Query(None),
    family_member_id: Optional[int] = Query(None),
    check_openfda: bool = Query(False, description="Optionally query openFDA drug label API"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Evaluate active medications for Drug-Drug and Food-Drug contraindications."""
    target_uid = _verify_target_patient_access(patient_id, current_user, db)
    member, _ = resolve_family_member(
        target_uid,
        family_member_id if family_member_id is not None else header_family_id,
        db,
    )
    meds = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_uid, Medicine.is_active == True),
        member,
    ).all()
    med_names = [m.name for m in meds]

    dd, fd, risk, fda_status = analyze_medication_safety(med_names, check_openfda=check_openfda)
    return SafetyReportResponse(
        patient_user_id=target_uid,
        checked_medicines=med_names,
        polypharmacy_risk=risk,
        total_interactions=len(dd) + len(fd),
        drug_drug_interactions=dd,
        food_drug_interactions=fd,
        openfda_status=fda_status,
    )


@router.post("/check-candidate", response_model=SafetyReportResponse)
def check_candidate_drug_safety(
    payload: SafetyCheckCandidateRequest,
    family_member_id: Optional[int] = Query(None),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Check a prospective medication against the patient's active cabinet before adding."""
    target_uid = _verify_target_patient_access(payload.patient_id, current_user, db)
    member, _ = resolve_family_member(
        target_uid,
        family_member_id if family_member_id is not None else header_family_id,
        db,
    )
    meds = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_uid, Medicine.is_active == True),
        member,
    ).all()
    med_names = [m.name for m in meds] + [payload.candidate_drug.strip()]

    dd, fd, risk, fda_status = analyze_medication_safety(med_names, check_openfda=False)
    return SafetyReportResponse(
        patient_user_id=target_uid,
        checked_medicines=med_names,
        polypharmacy_risk=risk,
        total_interactions=len(dd) + len(fd),
        drug_drug_interactions=dd,
        food_drug_interactions=fd,
        openfda_status=fda_status,
    )


@router.post("/sos", response_model=EmergencySOSResponse, status_code=status.HTTP_201_CREATED)
def trigger_emergency_sos(
    payload: EmergencySOSRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    One-Touch Emergency SOS Alert: records location/note & emergency contact and dispatches
    urgent alerts bypassing quiet hours to all assigned caregivers + notification log.
    """
    profile = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.id).first()
    pat_name = profile.full_name if profile else current_user.email.split("@")[0].title()
    em_contact = profile.emergency_contact if profile else None

    loc_parts = []
    if payload.location_label:
        loc_parts.append(payload.location_label.strip())
    if payload.latitude is not None and payload.longitude is not None:
        loc_parts.append(f"GPS({payload.latitude:.5f}, {payload.longitude:.5f})")
    loc_text = " | ".join(loc_parts) if loc_parts else "Location not shared"

    caregiver_users: List[User] = []
    if profile:
        assignments = (
            db.query(CaregiverAssignment)
            .filter(CaregiverAssignment.patient_id == profile.id, CaregiverAssignment.status == "ACTIVE")
            .all()
        )
        for a in assignments:
            if a.caregiver and a.caregiver.user:
                caregiver_users.append(a.caregiver.user)

    alert_body = (
        f"EMERGENCY SOS from {pat_name} ({current_user.email}). "
        f"Emergency Contact: {em_contact or 'N/A'}. Location: {loc_text}. Note: {payload.note or 'Urgent assistance requested'}."
    )

    notified = 0
    for cg_user in caregiver_users:
        dispatch_notification(
            db,
            target_user=cg_user,
            notification_type="Missed Dose",
            title=f"EMERGENCY SOS: {pat_name}",
            body=alert_body,
            bypass_quiet_hours=True,
        )
        notified += 1

    # Always log confirmation to patient's own notification stream
    dispatch_notification(
        db,
        target_user=current_user,
        notification_type="Missed Dose",
        title="Emergency SOS Dispatched",
        body=alert_body,
        bypass_quiet_hours=True,
    )

    sos = EmergencySOSAlert(
        patient_user_id=current_user.id,
        emergency_contact=em_contact,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_label=payload.location_label,
        note=payload.note,
        caregivers_notified_count=notified,
        status="DISPATCHED",
    )
    db.add(sos)
    db.flush()
    add_audit_log(
        db,
        action="EMERGENCY_SOS_TRIGGERED",
        target_type="EMERGENCY_SOS",
        target_id=sos.id,
        details=f"SOS triggered by {current_user.email}; notified {notified} caregiver(s); {loc_text}",
        actor=current_user,
    )
    db.commit()
    db.refresh(sos)

    return EmergencySOSResponse(
        id=sos.id,
        patient_user_id=sos.patient_user_id,
        patient_name=pat_name,
        emergency_contact=sos.emergency_contact,
        latitude=sos.latitude,
        longitude=sos.longitude,
        location_label=sos.location_label,
        note=sos.note,
        caregivers_notified_count=sos.caregivers_notified_count,
        status=sos.status,
        created_at=sos.created_at,
    )


@router.get("/sos", response_model=List[EmergencySOSResponse])
def list_emergency_sos_alerts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List recent SOS alerts scoped to role (Patient own, Caregiver assigned, Admin all)."""
    role = current_user.role.name.upper() if current_user.role else "PATIENT"
    query = db.query(EmergencySOSAlert)
    if role == "PATIENT":
        query = query.filter(EmergencySOSAlert.patient_user_id == current_user.id)
    elif role == "CAREGIVER":
        cg = db.query(CaregiverProfile).filter(CaregiverProfile.user_id == current_user.id).first()
        uids = [current_user.id]
        if cg:
            for a in db.query(CaregiverAssignment).filter(CaregiverAssignment.caregiver_id == cg.id).all():
                if a.patient and a.patient.user_id:
                    uids.append(a.patient.user_id)
        query = query.filter(EmergencySOSAlert.patient_user_id.in_(uids))

    alerts = query.order_by(EmergencySOSAlert.id.desc()).limit(30).all()
    res = []
    for al in alerts:
        prof = db.query(PatientProfile).filter(PatientProfile.user_id == al.patient_user_id).first()
        res.append(
            EmergencySOSResponse(
                id=al.id,
                patient_user_id=al.patient_user_id,
                patient_name=prof.full_name if prof else None,
                emergency_contact=al.emergency_contact,
                latitude=al.latitude,
                longitude=al.longitude,
                location_label=al.location_label,
                note=al.note,
                caregivers_notified_count=al.caregivers_notified_count,
                status=al.status,
                created_at=al.created_at,
            )
        )
    return res


@router.get("/report/pdf", summary="Export Physician Consultation Clinical Summary PDF")
def export_physician_pdf_report(
    patient_id: Optional[int] = Query(None),
    family_member_id: Optional[int] = Query(None),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate and download a PDF clinical summary for doctor appointments."""
    target_uid = _verify_target_patient_access(patient_id, current_user, db)
    target_user = db.query(User).filter(User.id == target_uid).first()
    member, _ = resolve_family_member(
        target_uid,
        family_member_id if family_member_id is not None else header_family_id,
        db,
    )

    prof = db.query(PatientProfile).filter(PatientProfile.user_id == target_uid).first()
    patient_name = (
        member.full_name if (member and not member.is_primary)
        else (prof.full_name if prof else (target_user.email if target_user else "Patient"))
    )
    patient_email = target_user.email if target_user else "N/A"
    emergency_contact = (member.emergency_contact if (member and member.emergency_contact) else (prof.emergency_contact if prof else "")) or "Not set"
    blood_group = (member.blood_group if (member and member.blood_group) else (prof.blood_group if prof else "")) or "N/A"
    conditions = [c.condition_name for c in prof.health_conditions] if prof else []

    meds = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_uid, Medicine.is_active == True),
        member,
    ).all()
    med_dicts = [
        {
            "name": m.name,
            "dosage": m.dosage,
            "form": m.form,
            "frequency": m.frequency,
            "meal_relation": m.meal_relation,
            "current_stock": m.current_stock,
        }
        for m in meds
    ]

    logs = apply_medicine_family_filter(
        db.query(DoseLog, Medicine)
        .join(Medicine, DoseLog.medicine_id == Medicine.id)
        .filter(DoseLog.user_id == target_uid),
        member,
    ).all()
    total_logs = len(logs)
    taken_logs = sum(1 for lg, _ in logs if lg.action.upper() == "TAKEN")
    adherence_pct = round((taken_logs / total_logs * 100), 1) if total_logs > 0 else 100.0

    dd, fd, _, _ = analyze_medication_safety([m.name for m in meds], check_openfda=False)
    inter_dicts = [i.model_dump() for i in (dd + fd)]

    approved_plans = (
        db.query(CarePlan)
        .filter(CarePlan.patient_user_id == target_uid, CarePlan.status == "APPROVED_SHARED")
        .order_by(CarePlan.id.desc())
        .all()
    )
    plan_dicts = [
        {
            "title": cp.title,
            "approved_by_email": cp.approved_by_email,
            "follow_up_date": cp.follow_up_date,
            "patient_summary": cp.patient_summary,
            "lifestyle": json.loads(cp.lifestyle_recommendations_json or "[]"),
        }
        for cp in approved_plans
    ]

    pdf_bytes = build_clinical_pdf_bytes(
        patient_name=patient_name,
        patient_email=patient_email,
        emergency_contact=emergency_contact,
        blood_group=blood_group,
        conditions=conditions,
        medicines=med_dicts,
        adherence_pct=adherence_pct,
        interactions=inter_dicts,
        approved_care_plans=plan_dicts,
    )

    safe_fname = "".join(c if c.isalnum() else "_" for c in patient_name).strip("_") or "Patient"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="PillSync_Clinical_Report_{safe_fname}.pdf"'},
    )
