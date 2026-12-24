from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.api.deps import get_current_user
from backend.app.models.user import User
from backend.app.models.patient import PatientProfile
from backend.app.models.caregiver import CaregiverProfile, CaregiverAssignment
from backend.app.models.notification import NotificationToken, NotificationLog
from backend.app.schemas.notification import (
    NotificationTokenCreate,
    NotificationTokenResponse,
    NotificationSendRequest,
    NotificationLogResponse,
    NotificationHistoryResponse,
    ChannelStatusResponse,
    SchedulerRunResponse,
)
from backend.app.services.notification_dispatcher import (
    dispatch_notification,
    run_scheduled_checks,
    _get_system_settings,
)

router = APIRouter()


def _resolve_target_user_id(target_id: Optional[int], current_user: User, db: Session) -> int:
    if target_id is None or target_id == current_user.id:
        return current_user.id

    role = current_user.role.name.upper()
    if role == "ADMIN":
        return target_id

    if role == "CAREGIVER":
        caregiver_profile = db.query(CaregiverProfile).filter(CaregiverProfile.user_id == current_user.id).first()
        if not caregiver_profile:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Caregiver profile not found")

        prof_by_uid = db.query(PatientProfile).filter(PatientProfile.user_id == target_id).first()
        candidate_pids = [target_id] + ([prof_by_uid.id] if prof_by_uid and prof_by_uid.id != target_id else [])
        assignment = (
            db.query(CaregiverAssignment)
            .filter(
                CaregiverAssignment.caregiver_id == caregiver_profile.id,
                CaregiverAssignment.patient_id.in_(candidate_pids),
            )
            .first()
        )
        if not assignment:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to access notifications for this patient",
            )
        return prof_by_uid.user_id if prof_by_uid else (assignment.patient.user_id if assignment.patient else target_id)

    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")


@router.post("/token", response_model=NotificationTokenResponse, status_code=status.HTTP_201_CREATED)
def register_notification_token(
    payload: NotificationTokenCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Register or refresh an FCM device push token for the current user."""
    token_str = payload.fcm_token.strip()
    token_rec = (
        db.query(NotificationToken)
        .filter(
            NotificationToken.user_id == current_user.id,
            NotificationToken.token == token_str,
        )
        .first()
    )

    if token_rec:
        token_rec.device_type = payload.device_type or "web"
        token_rec.is_active = True
        token_rec.updated_at = datetime.utcnow()
    else:
        token_rec = NotificationToken(
            user_id=current_user.id,
            token=token_str,
            device_type=payload.device_type or "web",
            is_active=True,
        )
        db.add(token_rec)

    db.commit()
    db.refresh(token_rec)
    return NotificationTokenResponse(
        id=token_rec.id,
        user_id=token_rec.user_id,
        fcm_token=token_rec.token,
        device_type=token_rec.device_type,
        is_active=token_rec.is_active,
        created_at=token_rec.created_at,
    )


@router.get("/token", response_model=Optional[NotificationTokenResponse])
def get_current_token(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve active FCM device token for the current user."""
    token_rec = (
        db.query(NotificationToken)
        .filter(NotificationToken.user_id == current_user.id, NotificationToken.is_active == True)
        .order_by(NotificationToken.id.desc())
        .first()
    )
    if not token_rec:
        return None
    return NotificationTokenResponse(
        id=token_rec.id,
        user_id=token_rec.user_id,
        fcm_token=token_rec.token,
        device_type=token_rec.device_type,
        is_active=token_rec.is_active,
        created_at=token_rec.created_at,
    )


@router.post("/send", response_model=NotificationLogResponse, status_code=status.HTTP_201_CREATED)
def send_notification(
    payload: NotificationSendRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Trigger a multi-channel notification alert (Push / Email / SMS) and log delivery history.
    Supports: Medicine Reminder, Missed Dose, Snoozed Reminder, Schedule Update, Prescription Expiry.
    """
    target_user_id = _resolve_target_user_id(payload.patient_id, current_user, db)
    target_user = db.query(User).filter(User.id == target_user_id).first() or current_user

    valid_types = {
        "Medicine Reminder",
        "Missed Dose",
        "Snoozed Reminder",
        "Schedule Update",
        "Prescription Expiry",
    }
    n_type = payload.notification_type.strip()
    if n_type not in valid_types:
        n_type = "Medicine Reminder"

    log_entry, _ = dispatch_notification(
        db,
        target_user=target_user,
        notification_type=n_type,
        title=payload.title.strip(),
        body=payload.body.strip(),
        requested_channels=payload.channels,
        bypass_quiet_hours=True,
    )
    db.commit()
    db.refresh(log_entry)

    return NotificationLogResponse(
        id=log_entry.id,
        user_id=log_entry.user_id,
        notification_type=log_entry.notification_type,
        title=log_entry.title,
        body=log_entry.body,
        status=log_entry.status,
        sent_at=log_entry.created_at,
    )


@router.get("/channels/status", response_model=ChannelStatusResponse)
def get_notification_channels_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Report gateway configuration status (FCM, SMTP Email, Twilio SMS) and active admin flags."""
    cfg = _get_system_settings(db)
    reg_devices = (
        db.query(NotificationToken)
        .filter(NotificationToken.user_id == current_user.id, NotificationToken.is_active == True)
        .count()
    )
    return ChannelStatusResponse(
        push_enabled=cfg.push_notifications_enabled,
        email_enabled=cfg.email_reminders_enabled,
        sms_enabled=cfg.sms_reminders_enabled,
        caregiver_escalation_enabled=cfg.caregiver_escalation_enabled,
        fcm_configured=bool(settings.FCM_SERVER_KEY),
        smtp_configured=bool(settings.SMTP_HOST),
        twilio_configured=bool(settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and settings.TWILIO_FROM_NUMBER),
        registered_devices=reg_devices,
        default_refill_lead_days=cfg.default_refill_lead_days,
        quiet_hours_start=cfg.quiet_hours_start,
        quiet_hours_end=cfg.quiet_hours_end,
        scheduler_enabled=settings.SCHEDULER_ENABLED,
    )


@router.post("/run-scheduler", response_model=SchedulerRunResponse)
def trigger_scheduler_checks(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Manually run due-dose, prescription-expiry, and low-stock refill checks now."""
    role = current_user.role.name.upper() if current_user.role else "PATIENT"
    if role == "ADMIN" and patient_id is None:
        result = run_scheduled_checks(db, target_user_id=None)
    else:
        target_uid = _resolve_target_user_id(patient_id, current_user, db)
        result = run_scheduled_checks(db, target_user_id=target_uid)
    return SchedulerRunResponse(**result)


@router.get("/history", response_model=NotificationHistoryResponse)
def get_notification_history(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    limit: int = Query(50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get history of push notifications delivered to the user or their patient."""
    target_user_id = _resolve_target_user_id(patient_id, current_user, db)

    query = (
        db.query(NotificationLog)
        .filter(NotificationLog.user_id == target_user_id)
        .order_by(NotificationLog.created_at.desc())
    )
    total = query.count()
    items = query.limit(limit).all()

    return NotificationHistoryResponse(
        total_count=total,
        notifications=[
            NotificationLogResponse(
                id=x.id,
                user_id=x.user_id,
                notification_type=x.notification_type,
                title=x.title,
                body=x.body,
                status=x.status,
                sent_at=x.created_at,
            )
            for x in items
        ],
    )
