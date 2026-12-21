from sqlalchemy.orm import Session

from app.core.middleware import runtime_metrics
from app.models import (
    AdherenceRecord,
    AuditLog,
    CaregiverAssignment,
    Medicine,
    Notification,
    PatientProfile,
    Prescription,
    ReminderLog,
    User,
)
from app.services.adherence_service import compute_adherence_summary
from app.services.refill_engine_service import compute_medicine_refill_prediction
from app.services.reminder_service import check_prescription_expiries, list_reminders


def get_patient_dashboard_analytics(db: Session, patient_profile_ids: list[int]) -> dict:
    medicines = (
        db.query(Medicine)
        .filter(Medicine.patient_profile_id.in_(patient_profile_ids), Medicine.is_active.is_(True))
        .all()
        if patient_profile_ids
        else []
    )
    refill_predictions = [compute_medicine_refill_prediction(db, m) for m in medicines]
    low_stock_items = [p for p in refill_predictions if p["needs_refill"]]

    weekly = compute_adherence_summary(db, patient_profile_ids, days=7)
    monthly = compute_adherence_summary(db, patient_profile_ids, days=30)
    today_reminders = list_reminders(db, patient_profile_ids)
    pending_today = [r for r in today_reminders if r["status"] in ("pending", "sent", "snoozed")]
    expiry_alerts = check_prescription_expiries(db, patient_profile_ids) if patient_profile_ids else []

    # Disease category distribution
    by_disease: dict[str, int] = {}
    for med in medicines:
        by_disease[med.disease_category] = by_disease.get(med.disease_category, 0) + 1

    return {
        "active_medicines_count": len(medicines),
        "pending_reminders_count": len(pending_today),
        "low_stock_count": len(low_stock_items),
        "weekly_adherence_percentage": weekly["adherence_percentage"],
        "monthly_adherence_percentage": monthly["adherence_percentage"],
        "consistency_streak_days": monthly["consistency_streak_days"],
        "weekly_summary": weekly,
        "monthly_summary": monthly,
        "refill_predictions": refill_predictions,
        "low_stock_alerts": low_stock_items,
        "prescription_expiry_alerts": expiry_alerts,
        "disease_distribution": [
            {"disease_category": k, "count": v} for k, v in sorted(by_disease.items())
        ],
    }


def get_caregiver_monitoring_report(db: Session, caregiver_user: User) -> dict:
    assignments = (
        db.query(CaregiverAssignment)
        .filter(CaregiverAssignment.caregiver_id == caregiver_user.id, CaregiverAssignment.status == "active")
        .all()
    )

    patients_report = []
    for assign in assignments:
        profile = db.query(PatientProfile).filter(PatientProfile.id == assign.patient_profile_id).first()
        if not profile:
            continue
        adherence = compute_adherence_summary(db, [profile.id], days=14)
        meds = (
            db.query(Medicine)
            .filter(Medicine.patient_profile_id == profile.id, Medicine.is_active.is_(True))
            .all()
        )
        predictions = [compute_medicine_refill_prediction(db, m) for m in meds]
        low_stock = [p for p in predictions if p["needs_refill"]]
        recent_missed = (
            db.query(AdherenceRecord)
            .filter(
                AdherenceRecord.patient_profile_id == profile.id,
                AdherenceRecord.status == "missed",
            )
            .order_by(AdherenceRecord.recorded_at.desc())
            .limit(5)
            .all()
        )
        patients_report.append(
            {
                "assignment_id": assign.id,
                "patient_profile_id": profile.id,
                "patient_name": profile.full_name,
                "relationship_label": profile.relationship_label,
                "age": profile.age,
                "active_medicines_count": len(meds),
                "adherence_percentage_14d": adherence["adherence_percentage"],
                "missed_doses_14d": adherence["missed_doses"],
                "consistency_streak_days": adherence["consistency_streak_days"],
                "low_stock_alerts": low_stock,
                "recent_missed_count": len(recent_missed),
                "permission_level": assign.permission_level,
            }
        )

    unread_alerts = (
        db.query(Notification)
        .filter(Notification.user_id == caregiver_user.id, Notification.is_read.is_(False))
        .count()
    )

    return {
        "caregiver_id": caregiver_user.id,
        "caregiver_name": caregiver_user.full_name,
        "assigned_patients_count": len(patients_report),
        "unread_alerts_count": unread_alerts,
        "patients": patients_report,
    }


def get_admin_platform_analytics(db: Session) -> dict:
    total_users = db.query(User).count()
    users_by_role = {
        role: db.query(User).filter(User.role == role).count()
        for role in ["patient", "caregiver", "admin"]
    }
    total_profiles = db.query(PatientProfile).count()
    total_medicines = db.query(Medicine).filter(Medicine.is_active.is_(True)).count()
    total_prescriptions = db.query(Prescription).count()
    total_reminders = db.query(ReminderLog).count()
    taken_reminders = db.query(ReminderLog).filter(ReminderLog.status == "taken").count()
    missed_reminders = db.query(ReminderLog).filter(ReminderLog.status == "missed").count()
    total_notifications = db.query(Notification).count()
    delivered_notifications = (
        db.query(Notification).filter(Notification.delivery_status.in_(["sent", "delivered"])).count()
    )
    delivery_rate = (
        round((delivered_notifications / total_notifications) * 100, 1)
        if total_notifications > 0
        else 100.0
    )

    recent_audits = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(25).all()

    return {
        "users": {
            "total": total_users,
            "by_role": users_by_role,
        },
        "patient_profiles": total_profiles,
        "active_medicines": total_medicines,
        "prescriptions_uploaded": total_prescriptions,
        "reminders": {
            "total": total_reminders,
            "taken": taken_reminders,
            "missed": missed_reminders,
        },
        "notifications": {
            "total_dispatched": total_notifications,
            "delivery_success_rate_pct": delivery_rate,
        },
        "performance": runtime_metrics.snapshot(),
        "recent_audit_logs": [
            {
                "id": a.id,
                "user_id": a.user_id,
                "action": a.action,
                "resource_type": a.resource_type,
                "resource_id": a.resource_id,
                "details_json": a.details_json,
                "created_at": a.created_at.isoformat(),
            }
            for a in recent_audits
        ],
    }
