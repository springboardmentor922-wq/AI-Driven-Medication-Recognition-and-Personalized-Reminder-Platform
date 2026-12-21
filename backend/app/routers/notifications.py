import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models import Notification, User
from app.schemas import (
    EmailSettingsResponse,
    EmailSettingsUpdate,
    EmergencyAlertRequest,
    NotificationPreferenceResponse,
    NotificationPreferenceUpdate,
    NotificationResponse,
)
from app.services.access_service import get_accessible_profile_ids, verify_profile_access
from app.services.notification_service import (
    dispatch_due_reminder_notifications,
    ensure_email_settings,
    ensure_notification_preferences,
    notify_caregivers,
    send_notification,
)

router = APIRouter(prefix="/notifications", tags=["Smart Notifications & Alerts"])
settings = get_settings()


def _serialize_email_settings(cfg) -> EmailSettingsResponse:
    has_pw = bool(cfg.smtp_password or settings.SMTP_PASSWORD)
    has_user = bool(cfg.smtp_username or settings.SMTP_USER)
    has_host = bool(cfg.smtp_host or settings.SMTP_HOST)
    return EmailSettingsResponse(
        recipient_email=cfg.recipient_email,
        smtp_host=cfg.smtp_host or settings.SMTP_HOST or "smtp.gmail.com",
        smtp_port=cfg.smtp_port or settings.SMTP_PORT or 587,
        smtp_username=cfg.smtp_username or settings.SMTP_USER or None,
        has_smtp_password=has_pw,
        from_email=cfg.from_email or settings.SMTP_FROM_EMAIL or None,
        use_tls=cfg.use_tls,
        notify_medicine_due=cfg.notify_medicine_due,
        notify_refill_request=cfg.notify_refill_request,
        smtp_configured=bool((has_host and has_user and has_pw) or settings.SENDGRID_API_KEY),
    )


@router.get("", response_model=list[NotificationResponse])
def list_notifications(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    return query.order_by(Notification.created_at.desc()).limit(limit).all()


@router.post("/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    notif.is_read = True
    db.commit()
    return {"message": "Marked as read"}


@router.post("/read-all")
def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id, Notification.is_read.is_(False)
    ).update({"is_read": True})
    db.commit()
    return {"message": "All notifications marked as read"}


@router.get("/preferences", response_model=NotificationPreferenceResponse)
def get_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ensure_notification_preferences(db, current_user.id)


@router.put("/preferences", response_model=NotificationPreferenceResponse)
def update_preferences(
    payload: NotificationPreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = ensure_notification_preferences(db, current_user.id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(pref, field, value)
    db.commit()
    db.refresh(pref)
    return pref


@router.post("/test-dispatch")
def send_test_notification(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sent = send_notification(
        db=db,
        user=current_user,
        category="reminder",
        title="PillSync Test Reminder",
        message="Multi-channel reminder verification across your enabled Push/Email/SMS channels.",
    )
    db.commit()
    return {
        "dispatched_channels": [n.channel for n in sent],
        "count": len(sent),
    }


@router.post("/emergency-caregiver-alert")
def trigger_emergency_caregiver_alert(
    payload: EmergencyAlertRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = verify_profile_access(db, current_user, payload.patient_profile_id)
    notified = notify_caregivers(
        db=db,
        patient_profile=profile,
        category="emergency_caregiver",
        title=f"EMERGENCY ALERT: {profile.full_name}",
        message=payload.message,
    )
    send_notification(
        db=db,
        user=current_user,
        category="emergency_caregiver",
        title=f"Emergency Alert Dispatched ({profile.full_name})",
        message=f"Notified {notified} assigned caregiver(s): {payload.message}",
        patient_profile_id=profile.id,
        channels=["in_app"],
    )
    db.commit()
    return {"notified_caregivers": notified, "message": "Emergency alert dispatched"}


@router.get("/email-settings", response_model=EmailSettingsResponse)
def get_email_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = ensure_email_settings(db, current_user)
    return _serialize_email_settings(cfg)


@router.put("/email-settings", response_model=EmailSettingsResponse)
def update_email_settings(
    payload: EmailSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = ensure_email_settings(db, current_user)
    updates = payload.model_dump(exclude_unset=True)
    # Only overwrite smtp_password if a non-empty password was provided
    if "smtp_password" in updates and not updates["smtp_password"]:
        updates.pop("smtp_password")
    for field, value in updates.items():
        setattr(cfg, field, value)
    db.commit()
    db.refresh(cfg)
    return _serialize_email_settings(cfg)


@router.post("/test-email")
def send_test_email(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = ensure_email_settings(db, current_user)
    target = cfg.recipient_email or current_user.email
    sent = send_notification(
        db=db,
        user=current_user,
        category="reminder",
        title="PillSync Email Notification Test",
        message=(
            f"Hello {current_user.full_name},\n\n"
            "Your PillSync medicine reminder & refill request email notifications are active!\n"
            "You will receive alerts here when medicines are due or running low on stock."
        ),
        channels=["in_app", "email"],
        metadata={"test_email": True},
    )
    db.commit()
    email_notif = next((n for n in sent if n.channel == "email"), None)
    meta = json.loads(email_notif.metadata_json or "{}") if email_notif else {}
    return {
        "recipient_email": target,
        "delivery_status": email_notif.delivery_status if email_notif else "sent",
        "provider": meta.get("provider", "simulated"),
        "error": meta.get("error"),
    }


@router.post("/send-due-reminders")
def send_due_reminders_now(
    patient_profile_id: int | None = Query(default=None),
    include_all_today: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)

    dispatched = dispatch_due_reminder_notifications(
        db, current_user, profile_ids, include_all_today=include_all_today
    )
    return {
        "dispatched_count": len(dispatched),
        "dispatched": dispatched,
    }


@router.get("/email-outbox")
def list_email_outbox(
    limit: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.channel == "email")
        .order_by(Notification.created_at.desc())
        .limit(limit)
        .all()
    )
    result = []
    for row in rows:
        try:
            meta = json.loads(row.metadata_json or "{}")
        except Exception:
            meta = {}
        result.append(
            {
                "id": row.id,
                "category": row.category,
                "title": row.title,
                "message": row.message,
                "delivery_status": row.delivery_status,
                "recipient_email": meta.get("recipient_email") or current_user.email,
                "provider": meta.get("provider", "in_app"),
                "error": meta.get("error"),
                "created_at": row.created_at.isoformat(),
            }
        )
    return {"emails": result}
