from datetime import datetime, date, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.api.deps import (
    get_current_user,
    require_role,
    get_family_member_header,
    resolve_family_member,
    apply_medicine_family_filter,
)
from backend.app.models.user import User
from backend.app.models.role import Role
from backend.app.models.caregiver import CaregiverAssignment
from backend.app.models.medicine import Medicine, MedicineSchedule, DoseLog
from backend.app.models.notification import NotificationLog
from backend.app.models.ocr import PrescriptionScan
from backend.app.api.v1.endpoints.medicines import _verify_target_patient_access, _get_time_period
from backend.app.schemas.ocr_refill import (
    RefillForecastItem,
    RefillForecastSummaryResponse,
    RefillAlertTriggerResponse,
    DailyAdherencePoint,
    CategoryAdherenceItem,
    PeriodAdherenceItem,
    AdherenceAnalyticsResponse,
    PlatformAnalyticsResponse,
)

router = APIRouter()


def _infer_scheduled_doses_per_day(med: Medicine, active_schedules: List[MedicineSchedule]) -> float:
    """Compute scheduled doses/day from active schedules, falling back to text frequency."""
    if active_schedules:
        return float(len(active_schedules))
    freq = (med.frequency or "").lower()
    if any(k in freq for k in ["three", "3", "thrice", "8hour", "8 hour"]):
        return 3.0
    if any(k in freq for k in ["twice", "2", "two", "12hour", "12 hour"]):
        return 2.0
    if any(k in freq for k in ["four", "4"]):
        return 4.0
    return 1.0


@router.get("/refill-forecast", response_model=RefillForecastSummaryResponse)
def get_refill_forecast(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Milestone 3 & 4: AI Refill Prediction Engine.
    Calculates daily burn rate, adherence-weighted average consumption, days remaining,
    estimated stock depletion date, and recommended refill date for every active medicine.
    """
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    member, _ = resolve_family_member(target_user_id, family_member_id if family_member_id is not None else header_family_id, db)
    meds = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_user_id, Medicine.is_active == True),
        member,
    ).order_by(Medicine.current_stock.asc()).all()

    today = date.today()
    lookback_start = (today - timedelta(days=13)).isoformat()

    forecasts: List[RefillForecastItem] = []
    critical_cnt = 0
    upcoming_cnt = 0
    healthy_cnt = 0

    for med in meds:
        active_scheds = [s for s in med.schedules if s.is_active]
        scheduled_per_day = _infer_scheduled_doses_per_day(med, active_scheds)

        # Look at actual TAKEN dose logs over past 14 days to measure real consumption velocity
        taken_logs_14d = (
            db.query(DoseLog)
            .filter(
                DoseLog.user_id == target_user_id,
                DoseLog.medicine_id == med.id,
                DoseLog.action == "TAKEN",
                DoseLog.log_date >= lookback_start,
            )
            .all()
        )

        if taken_logs_14d:
            distinct_days = max(1, len({lg.log_date for lg in taken_logs_14d}))
            actual_avg = round(len(taken_logs_14d) / distinct_days, 2)
            # Blend 70% scheduled clinical rate + 30% observed consumption rate
            effective_burn = round((0.7 * scheduled_per_day) + (0.3 * actual_avg), 2)
        else:
            actual_avg = scheduled_per_day
            effective_burn = scheduled_per_day

        effective_burn = max(0.5, effective_burn)

        if med.current_stock <= 0:
            days_rem = 0.0
            depletion_dt = today
            refill_dt = today
        else:
            days_rem = round(med.current_stock / effective_burn, 1)
            depletion_dt = today + timedelta(days=int(round(days_rem)))
            # Recommend refill 5 days prior to depletion (never earlier than today)
            lead_days = max(0, int(round(days_rem)) - 5)
            refill_dt = today + timedelta(days=lead_days)

        # Risk classification
        if med.current_stock <= med.low_stock_threshold or days_rem <= 3.0:
            risk_level = "CRITICAL"
            critical_cnt += 1
            alert_msg = (
                f"Urgent refill required: {med.name} ({med.dosage}) has {med.current_stock} unit(s) left "
                f"(~{days_rem} days remaining)."
            )
        elif days_rem <= 7.0:
            risk_level = "LOW_SOON"
            upcoming_cnt += 1
            alert_msg = (
                f"Your {med.disease_category} medicine ({med.name}) is expected to finish in "
                f"{int(round(days_rem))} days. Please arrange a refill by {refill_dt.isoformat()}."
            )
        else:
            risk_level = "HEALTHY"
            healthy_cnt += 1
            alert_msg = (
                f"Supply healthy for ~{int(round(days_rem))} days. Recommended refill date: {refill_dt.isoformat()}."
            )

        forecasts.append(
            RefillForecastItem(
                medicine_id=med.id,
                medicine_name=med.name,
                dosage=med.dosage,
                form=med.form,
                disease_category=med.disease_category,
                health_condition=med.health_condition,
                frequency=med.frequency,
                current_stock=med.current_stock,
                low_stock_threshold=med.low_stock_threshold,
                scheduled_doses_per_day=scheduled_per_day,
                actual_avg_daily_consumption=actual_avg,
                effective_daily_burn_rate=effective_burn,
                days_remaining=days_rem,
                estimated_depletion_date=depletion_dt.isoformat(),
                recommended_refill_date=refill_dt.isoformat(),
                risk_level=risk_level,
                alert_message=alert_msg,
            )
        )

    return RefillForecastSummaryResponse(
        patient_id=target_user_id,
        total_active_medicines=len(meds),
        critical_refill_count=critical_cnt,
        upcoming_refill_count=upcoming_cnt,
        healthy_count=healthy_cnt,
        forecasts=forecasts,
    )


@router.post("/refill-alerts/notify", response_model=RefillAlertTriggerResponse, status_code=status.HTTP_201_CREATED)
def trigger_refill_notifications(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    days_threshold: int = Query(7, ge=1, le=30, description="Trigger alerts for medicines running out within N days"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Milestone 3 & 4: Evaluate refill forecast and dispatch automated low-stock / refill notifications
    to the patient and assigned caregiver(s).
    """
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    forecast_summary = get_refill_forecast(
        patient_id=target_user_id,
        family_member_id=family_member_id,
        header_family_id=header_family_id,
        current_user=current_user,
        db=db,
    )

    at_risk = [
        f for f in forecast_summary.forecasts
        if f.risk_level in ("CRITICAL", "LOW_SOON") or (f.days_remaining is not None and f.days_remaining <= days_threshold)
    ]

    alerts_sent = 0
    critical_names: List[str] = []

    # Check if patient has assigned caregivers for escalation notifications
    patient_user = db.query(User).filter(User.id == target_user_id).first()
    caregiver_user_ids: List[int] = []
    if patient_user and patient_user.patient_profile:
        assignments = db.query(CaregiverAssignment).filter(
            CaregiverAssignment.patient_id == patient_user.patient_profile.id,
            CaregiverAssignment.status == "ACTIVE",
        ).all()
        for a in assignments:
            if a.caregiver and a.caregiver.user_id:
                caregiver_user_ids.append(a.caregiver.user_id)

    for item in at_risk:
        critical_names.append(item.medicine_name)
        db.add(
            NotificationLog(
                user_id=target_user_id,
                medicine_id=item.medicine_id,
                notification_type="Medicine Reminder",
                title=f"Refill Alert: {item.medicine_name} ({item.dosage})",
                body=item.alert_message,
                status="DELIVERED",
                created_at=datetime.utcnow(),
            )
        )
        alerts_sent += 1

        # Also notify assigned caregivers
        for cg_uid in caregiver_user_ids:
            db.add(
                NotificationLog(
                    user_id=cg_uid,
                    medicine_id=item.medicine_id,
                    notification_type="Medicine Reminder",
                    title=f"Caregiver Refill Escalation: {item.medicine_name}",
                    body=f"Patient supply alert — {item.alert_message}",
                    status="DELIVERED",
                    created_at=datetime.utcnow(),
                )
            )
            alerts_sent += 1

    db.commit()

    return RefillAlertTriggerResponse(
        alerts_sent=alerts_sent,
        critical_medicines=critical_names,
        message=(
            f"Dispatched {alerts_sent} refill alert notification(s) across patient & caregiver channels."
            if alerts_sent > 0
            else "All active medications have healthy stock beyond the threshold."
        ),
    )


@router.get("/adherence", response_model=AdherenceAnalyticsResponse)
def get_adherence_analytics(
    days: int = Query(7, ge=1, le=90, description="Number of days for analytics trend (e.g. 7 or 30)"),
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Milestone 3 & 4: Comprehensive Adherence Analytics Engine.
    Generates daily trend series, disease-category breakdown, time-period consistency, and streak calculations.
    """
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    member, _ = resolve_family_member(target_user_id, family_member_id if family_member_id is not None else header_family_id, db)
    today = date.today()
    start_date = today - timedelta(days=days - 1)
    start_str = start_date.isoformat()
    end_str = today.isoformat()

    logs = apply_medicine_family_filter(
        db.query(DoseLog, Medicine)
        .join(Medicine, DoseLog.medicine_id == Medicine.id)
        .filter(
            DoseLog.user_id == target_user_id,
            DoseLog.log_date >= start_str,
            DoseLog.log_date <= end_str,
        ),
        member,
    ).all()

    meds = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_user_id, Medicine.is_active == True),
        member,
    ).all()

    # Daily bucket map
    daily_map = {}
    for offset in range(days):
        d = start_date + timedelta(days=offset)
        d_str = d.isoformat()
        daily_map[d_str] = {
            "date": d_str,
            "label": d.strftime("%b %d"),
            "taken": 0,
            "missed": 0,
            "snoozed": 0,
        }

    # Period map
    periods_order = ["Morning", "Afternoon", "Evening", "Night"]
    period_map = {p: {"taken": 0, "missed": 0, "snoozed": 0} for p in periods_order}

    # Category map
    cat_map = {}
    for m in meds:
        cat = m.disease_category or "General"
        if cat not in cat_map:
            cat_map[cat] = {"medicine_ids": set(), "taken": 0, "missed": 0, "total_logs": 0}
        cat_map[cat]["medicine_ids"].add(m.id)

    total_taken = 0
    total_missed = 0
    total_snoozed = 0

    for dose_log, med in logs:
        act = dose_log.action.upper()
        d_str = dose_log.log_date
        if d_str in daily_map:
            if act == "TAKEN":
                daily_map[d_str]["taken"] += 1
            elif act == "MISSED":
                daily_map[d_str]["missed"] += 1
            elif act == "SNOOZED":
                daily_map[d_str]["snoozed"] += 1

        p = _get_time_period(dose_log.scheduled_time)
        if p in period_map:
            if act == "TAKEN":
                period_map[p]["taken"] += 1
            elif act == "MISSED":
                period_map[p]["missed"] += 1
            elif act == "SNOOZED":
                period_map[p]["snoozed"] += 1

        cat = med.disease_category or "General"
        if cat not in cat_map:
            cat_map[cat] = {"medicine_ids": {med.id}, "taken": 0, "missed": 0, "total_logs": 0}
        cat_map[cat]["total_logs"] += 1
        if act == "TAKEN":
            cat_map[cat]["taken"] += 1
            total_taken += 1
        elif act == "MISSED":
            cat_map[cat]["missed"] += 1
            total_missed += 1
        elif act == "SNOOZED":
            total_snoozed += 1

    daily_trend: List[DailyAdherencePoint] = []
    days_with_activity = 0
    days_consistent = 0

    for d_str in sorted(daily_map.keys()):
        b = daily_map[d_str]
        tot = b["taken"] + b["missed"] + b["snoozed"]
        rate = round((b["taken"] / tot * 100), 1) if tot > 0 else 0.0
        if tot > 0:
            days_with_activity += 1
            if rate >= 75.0:
                days_consistent += 1
        daily_trend.append(
            DailyAdherencePoint(
                date=b["date"],
                label=b["label"],
                taken=b["taken"],
                missed=b["missed"],
                snoozed=b["snoozed"],
                total=tot,
                adherence_rate=rate,
            )
        )

    # Calculate consecutive adherence streak backwards from today
    streak = 0
    for pt in reversed(daily_trend):
        if pt.total > 0 and pt.missed == 0 and pt.taken > 0:
            streak += 1
        elif pt.total == 0:
            continue
        else:
            break

    total_logs = total_taken + total_missed + total_snoozed
    overall_rate = round((total_taken / total_logs * 100), 1) if total_logs > 0 else 100.0
    consistency_score = (
        round((days_consistent / days_with_activity * 100), 1)
        if days_with_activity > 0
        else 100.0
    )

    by_category = [
        CategoryAdherenceItem(
            category=cat,
            medicine_count=len(vals["medicine_ids"]),
            taken=vals["taken"],
            missed=vals["missed"],
            total_logs=vals["total_logs"],
            adherence_rate=(
                round((vals["taken"] / vals["total_logs"] * 100), 1)
                if vals["total_logs"] > 0
                else 100.0
            ),
        )
        for cat, vals in sorted(cat_map.items())
    ]

    by_period = []
    for p in periods_order:
        vals = period_map[p]
        tot = vals["taken"] + vals["missed"] + vals["snoozed"]
        rate = round((vals["taken"] / tot * 100), 1) if tot > 0 else 100.0
        by_period.append(
            PeriodAdherenceItem(
                period=p,
                taken=vals["taken"],
                missed=vals["missed"],
                snoozed=vals["snoozed"],
                total=tot,
                adherence_rate=rate,
            )
        )

    return AdherenceAnalyticsResponse(
        patient_id=target_user_id,
        days=days,
        overall_adherence_rate=overall_rate,
        consistency_score=consistency_score,
        current_streak_days=streak,
        total_taken=total_taken,
        total_missed=total_missed,
        total_snoozed=total_snoozed,
        total_logs=total_logs,
        daily_trend=daily_trend,
        by_disease_category=by_category,
        by_time_period=by_period,
    )


@router.get("/platform", response_model=PlatformAnalyticsResponse)
def get_platform_analytics(
    current_user: User = Depends(require_role(["ADMIN", "CAREGIVER"])),
    db: Session = Depends(get_db),
):
    """
    Milestone 4: Admin & Caregiver Platform-Wide Analytics Summary.
    """
    total_users = db.query(User).count()
    total_patients = db.query(User).join(Role).filter(Role.name == "PATIENT").count()
    total_caregivers = db.query(User).join(Role).filter(Role.name == "CAREGIVER").count()
    active_meds = db.query(Medicine).filter(Medicine.is_active == True).all()
    low_stock_cnt = sum(1 for m in active_meds if m.current_stock <= m.low_stock_threshold)

    total_logs = db.query(DoseLog).count()
    taken_logs = db.query(DoseLog).filter(DoseLog.action == "TAKEN").count()
    platform_adherence = round((taken_logs / total_logs * 100), 1) if total_logs > 0 else 100.0

    total_scans = db.query(PrescriptionScan).count()
    total_notifs = db.query(NotificationLog).count()

    return PlatformAnalyticsResponse(
        total_users=total_users,
        total_patients=total_patients,
        total_caregivers=total_caregivers,
        total_active_medicines=len(active_meds),
        total_dose_logs=total_logs,
        platform_adherence_rate=platform_adherence,
        low_stock_alerts_count=low_stock_cnt,
        total_ocr_scans=total_scans,
        total_notifications_sent=total_notifs,
    )
