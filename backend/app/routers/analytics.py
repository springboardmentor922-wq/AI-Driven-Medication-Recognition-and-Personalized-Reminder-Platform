"""Milestone 4: adherence analytics for patients, caregivers and the admin dashboard, plus admin settings."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import config
from ..database import get_db
from ..deps import require_roles
from ..models import (ROLE_ADMIN, ROLE_CAREGIVER, ROLE_PATIENT, CaregiverAssignment, DoseLog, Medicine, Notification,
                      PatientProfile, Prescription, Role, User)
from ..serializers import patient_out
from ..services import analytics, channels, push, refill, runtime
from ..timeutil import TZ, day_bounds, utcnow
from .medicines import out as medicine_out

router = APIRouter(tags=["analytics"])


@router.get("/analytics/adherence")
def my_adherence(days: int = Query(30, ge=7, le=180), user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    return analytics.adherence_report(db, user.patient_profile.id, days)


@router.get("/analytics/report")
def my_report(kind: str = Query("weekly", pattern="^(weekly|monthly)$"), user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    days = 7 if kind == "weekly" else 30
    pid = user.patient_profile.id
    return {"kind": kind, "patient": user.full_name, "report": analytics.adherence_report(db, pid, days),
            "refills": [i for i in refill.patient_refills(db, pid) if i["status"] in ("low", "critical", "out")],
            "missed": analytics.recent_missed(db, pid, 10)}


@router.get("/caregivers/patients/{patient_id}/overview")
def patient_overview(patient_id: int, days: int = Query(30, ge=7, le=180), user: User = Depends(require_roles(ROLE_CAREGIVER, ROLE_ADMIN)), db: Session = Depends(get_db)):
    patient = db.get(PatientProfile, patient_id)
    if patient is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found")
    if user.role.name == ROLE_CAREGIVER:
        ok = db.scalar(select(CaregiverAssignment).where(CaregiverAssignment.caregiver_id == user.caregiver_profile.id, CaregiverAssignment.patient_id == patient_id))
        if ok is None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "This patient is not assigned to you")
    meds = db.scalars(select(Medicine).where(Medicine.patient_id == patient_id).order_by(Medicine.name))
    return {"patient": patient_out(patient), "report": analytics.adherence_report(db, patient_id, days),
            "refills": refill.patient_refills(db, patient_id), "medicines": [medicine_out(m, db) for m in meds],
            "recent_missed": analytics.recent_missed(db, patient_id)}


# ------------------------------------------------------------------ admin
admin = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_roles(ROLE_ADMIN))])


@admin.get("/analytics")
def admin_analytics(days: int = Query(14, ge=7, le=90), db: Session = Depends(get_db)):
    now = utcnow()
    today = now.astimezone(TZ).date()
    start = today - timedelta(days=days - 1)
    lo, _ = day_bounds(start)
    roles = dict(db.execute(select(Role.name, func.count(User.id)).join(User, User.role_id == Role.id).group_by(Role.name)).all())
    active = db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0

    series = {start + timedelta(days=i): [0, 0] for i in range(days)}
    top_missed: dict[str, int] = {}
    for d in db.scalars(select(DoseLog).where(DoseLog.scheduled_at >= lo, DoseLog.status.in_(("taken", "missed")))):
        from ..timeutil import local_date
        k = local_date(d.scheduled_at)
        if k in series:
            series[k][1] += 1
            series[k][0] += d.status == "taken"
        if d.status == "missed":
            top_missed[d.medicine_name] = top_missed.get(d.medicine_name, 0) + 1
    total = sum(v[1] for v in series.values())
    taken = sum(v[0] for v in series.values())

    by_type = dict(db.execute(select(Notification.type, func.count()).where(Notification.created_at >= lo).group_by(Notification.type)).all())
    by_push = dict(db.execute(select(Notification.push_status, func.count()).where(Notification.created_at >= lo).group_by(Notification.push_status)).all())
    conds = dict(db.execute(select(func.coalesce(Medicine.health_condition, "Other"), func.count()).where(Medicine.status == "active").group_by(func.coalesce(Medicine.health_condition, "Other"))).all())

    counts = {"out": 0, "critical": 0, "low": 0, "ok": 0, "no_schedule": 0}
    for p in db.scalars(select(PatientProfile)):
        for i in refill.patient_refills(db, p.id, now):
            counts[i["status"]] = counts.get(i["status"], 0) + 1
    recent = [{"id": n.id, "type": n.type, "title": n.title, "created_at": n.created_at, "push_status": n.push_status}
              for n in db.scalars(select(Notification).order_by(Notification.id.desc()).limit(12))]
    return {
        "users": {"by_role": roles, "total": sum(roles.values()), "active": active},
        "doses": {"total": total, "taken": taken, "missed": total - taken, "adherence": round(100 * taken / total, 1) if total else None,
                  "series": [{"date": d, "taken": v[0], "missed": v[1] - v[0]} for d, v in series.items()]},
        "notifications": {"by_type": by_type, "by_push_status": by_push, "total": sum(by_type.values())},
        "medicines_by_condition": [{"condition": k, "count": v} for k, v in sorted(conds.items(), key=lambda x: -x[1])],
        "refills": counts, "prescriptions": db.scalar(select(func.count(Prescription.id))) or 0,
        "top_missed": [{"name": k, "missed": v} for k, v in sorted(top_missed.items(), key=lambda x: -x[1])[:5]],
        "recent_notifications": recent,
    }


def _settings_view() -> dict:
    return {
        "values": {k: runtime.get(k) for k in runtime.SPEC},
        "spec": {k: {"default": v[0], "min": v[1], "max": v[2], "label": v[3]} for k, v in runtime.SPEC.items()},
        "channels": {"push": push.diagnose(), "email": {"ready": channels.email_configured(), "detail": ""}, "sms": {"ready": channels.sms_enabled(), "detail": ""}},
        "timezone": config.APP_TIMEZONE,
    }


@admin.get("/settings")
def get_settings(db: Session = Depends(get_db)):
    runtime.load(db)
    return _settings_view()


class SettingsIn(BaseModel):
    values: dict[str, int]


@admin.put("/settings")
def put_settings(data: SettingsIn, db: Session = Depends(get_db)):
    unknown = [k for k in data.values if k not in runtime.SPEC]
    if unknown:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Unknown setting: {unknown[0]}")
    try:
        runtime.save(db, data.values)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc))
    return _settings_view()
