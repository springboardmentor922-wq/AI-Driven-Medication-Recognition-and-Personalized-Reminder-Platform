from datetime import datetime, date, timedelta
from email.message import EmailMessage
import smtplib
from typing import Dict, List, Optional, Tuple
import httpx
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.admin_ops import SystemNotificationSettings
from backend.app.models.caregiver import CaregiverAssignment
from backend.app.models.medicine import Medicine, MedicineSchedule, DoseLog
from backend.app.models.notification import NotificationLog, NotificationToken
from backend.app.models.user import User


def _get_system_settings(db: Session) -> SystemNotificationSettings:
    cfg = db.query(SystemNotificationSettings).first()
    if not cfg:
        cfg = SystemNotificationSettings(updated_by_email="system@pillsync.local")
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def _is_within_quiet_hours(now_hm: str, start_hm: str, end_hm: str) -> bool:
    """Return True when HH:MM falls inside [start_hm, end_hm) supporting overnight windows."""
    if not start_hm or not end_hm or start_hm == end_hm:
        return False
    if start_hm < end_hm:
        return start_hm <= now_hm < end_hm
    return now_hm >= start_hm or now_hm < end_hm


def _get_user_phone(user: User) -> Optional[str]:
    if user.patient_profile and user.patient_profile.contact_number:
        return user.patient_profile.contact_number.strip()
    if user.caregiver_profile and user.caregiver_profile.contact_number:
        return user.caregiver_profile.contact_number.strip()
    return None


def _send_smtp_email(to_email: str, subject: str, body: str) -> str:
    if not settings.SMTP_HOST:
        return "sandbox_local"
    try:
        msg = EmailMessage()
        msg["Subject"] = f"[PillSync] {subject}"
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = to_email
        msg.set_content(body)
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=8) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return "sent_smtp"
    except Exception:
        return "failed_smtp"


def _send_twilio_sms(to_phone: Optional[str], text_body: str) -> str:
    if not (settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and settings.TWILIO_FROM_NUMBER):
        return "sandbox_local"
    if not to_phone:
        return "skipped_no_phone"
    try:
        url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.TWILIO_ACCOUNT_SID}/Messages.json"
        with httpx.Client(timeout=8.0) as client:
            resp = client.post(
                url,
                data={"To": to_phone, "From": settings.TWILIO_FROM_NUMBER, "Body": text_body},
                auth=(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN),
            )
            return "sent_twilio" if resp.is_success else "failed_twilio"
    except Exception:
        return "failed_twilio"


def _send_fcm_push(tokens: List[str], title: str, body: str) -> str:
    if not settings.FCM_SERVER_KEY:
        return "sandbox_web_push"
    if not tokens:
        return "skipped_no_token"
    try:
        headers = {
            "Authorization": f"key={settings.FCM_SERVER_KEY}",
            "Content-Type": "application/json",
        }
        payload = {
            "registration_ids": tokens,
            "notification": {"title": title, "body": body},
        }
        with httpx.Client(timeout=8.0) as client:
            resp = client.post("https://fcm.googleapis.com/fcm/send", json=payload, headers=headers)
            return "sent_fcm" if resp.is_success else "failed_fcm"
    except Exception:
        return "failed_fcm"


def dispatch_notification(
    db: Session,
    *,
    target_user: User,
    notification_type: str,
    title: str,
    body: str,
    medicine_id: Optional[int] = None,
    requested_channels: Optional[List[str]] = None,
    bypass_quiet_hours: bool = True,
) -> Tuple[NotificationLog, Dict[str, str]]:
    """Deliver notification across enabled external channels (FCM, SMTP Email, Twilio SMS) and log result."""
    cfg = _get_system_settings(db)
    now_hm = datetime.now().strftime("%H:%M")

    if not bypass_quiet_hours and _is_within_quiet_hours(now_hm, cfg.quiet_hours_start, cfg.quiet_hours_end):
        entry = NotificationLog(
            user_id=target_user.id,
            medicine_id=medicine_id,
            notification_type=notification_type,
            title=title,
            body=f"{body} [Held during quiet hours {cfg.quiet_hours_start}-{cfg.quiet_hours_end}]",
            status="QUIET_HOURS",
            created_at=datetime.utcnow(),
        )
        db.add(entry)
        return entry, {"status": "QUIET_HOURS"}

    channel_set = {c.lower().strip() for c in (requested_channels or ["push", "email", "sms"])}
    channel_results: Dict[str, str] = {}

    if "push" in channel_set and cfg.push_notifications_enabled:
        active_tokens = [
            t.token
            for t in db.query(NotificationToken)
            .filter(NotificationToken.user_id == target_user.id, NotificationToken.is_active == True)
            .all()
        ]
        channel_results["push"] = _send_fcm_push(active_tokens, title, body)

    if "email" in channel_set and cfg.email_reminders_enabled and target_user.email:
        channel_results["email"] = _send_smtp_email(target_user.email, title, body)

    if "sms" in channel_set and cfg.sms_reminders_enabled:
        channel_results["sms"] = _send_twilio_sms(_get_user_phone(target_user), f"{title}: {body}")

    entry = NotificationLog(
        user_id=target_user.id,
        medicine_id=medicine_id,
        notification_type=notification_type,
        title=title,
        body=body,
        status="DELIVERED",
        created_at=datetime.utcnow(),
    )
    db.add(entry)
    return entry, channel_results


def _already_notified_today(db: Session, user_id: int, title: str, today_start: datetime) -> bool:
    return (
        db.query(NotificationLog)
        .filter(
            NotificationLog.user_id == user_id,
            NotificationLog.title == title,
            NotificationLog.created_at >= today_start,
        )
        .first()
        is not None
    )


def _get_assigned_caregiver_users(db: Session, patient_user: User) -> List[User]:
    if not patient_user or not patient_user.patient_profile:
        return []
    assignments = (
        db.query(CaregiverAssignment)
        .filter(
            CaregiverAssignment.patient_id == patient_user.patient_profile.id,
            CaregiverAssignment.status == "ACTIVE",
        )
        .all()
    )
    caregivers: List[User] = []
    for a in assignments:
        if a.caregiver and a.caregiver.user:
            caregivers.append(a.caregiver.user)
    return caregivers


def run_scheduled_checks(db: Session, *, target_user_id: Optional[int] = None) -> Dict[str, object]:
    """
    Evaluate active medications for:
    1) Due scheduled reminders without a dose log today
    2) Prescription expiry warnings based on Medicine.end_date
    3) Low-stock refill alerts (with caregiver escalation when enabled)
    """
    cfg = _get_system_settings(db)
    today = date.today()
    today_str = today.isoformat()
    today_start = datetime(today.year, today.month, today.day)
    now_hm = datetime.now().strftime("%H:%M")
    lead_days = max(1, cfg.default_refill_lead_days or 5)

    med_query = db.query(Medicine).filter(Medicine.is_active == True)
    if target_user_id is not None:
        med_query = med_query.filter(Medicine.user_id == target_user_id)
    active_meds = med_query.all()

    due_sent = 0
    expiry_sent = 0
    refill_sent = 0
    details: List[str] = []

    user_cache: Dict[int, User] = {}

    for med in active_meds:
        if med.user_id not in user_cache:
            u = db.query(User).filter(User.id == med.user_id, User.is_active == True).first()
            if u:
                user_cache[med.user_id] = u
        owner = user_cache.get(med.user_id)
        if not owner:
            continue

        # 1. Due Reminders
        today_logs = {
            (lg.medicine_id, lg.scheduled_time): lg
            for lg in db.query(DoseLog)
            .filter(DoseLog.user_id == owner.id, DoseLog.medicine_id == med.id, DoseLog.log_date == today_str)
            .all()
        }
        for sched in med.schedules:
            if not sched.is_active:
                continue
            if sched.time_str <= now_hm and (med.id, sched.time_str) not in today_logs:
                alert_title = f"Due Dose: {med.name} ({sched.time_str})"
                if not _already_notified_today(db, owner.id, alert_title, today_start):
                    dispatch_notification(
                        db,
                        target_user=owner,
                        notification_type="Medicine Reminder",
                        title=alert_title,
                        body=f"Scheduled {sched.dosage or med.dosage} {med.form} at {sched.time_str} ({med.meal_relation}).",
                        medicine_id=med.id,
                        bypass_quiet_hours=False,
                    )
                    due_sent += 1
                    details.append(alert_title)

        # 2. Prescription Expiry Reminders (based on Medicine.end_date)
        if med.end_date:
            try:
                end_dt = date.fromisoformat(med.end_date.strip()[:10])
                days_to_expiry = (end_dt - today).days
                if -7 <= days_to_expiry <= lead_days:
                    exp_title = f"Prescription Expiry: {med.name}"
                    if not _already_notified_today(db, owner.id, exp_title, today_start):
                        if days_to_expiry < 0:
                            exp_body = f"Your prescription for {med.name} ({med.dosage}) expired on {med.end_date}. Please consult your doctor for renewal."
                        elif days_to_expiry == 0:
                            exp_body = f"Your prescription for {med.name} ({med.dosage}) expires today ({med.end_date}). Arrange renewal."
                        else:
                            exp_body = f"Your prescription for {med.name} ({med.dosage}) expires in {days_to_expiry} day(s) on {med.end_date}."
                        dispatch_notification(
                            db,
                            target_user=owner,
                            notification_type="Prescription Expiry",
                            title=exp_title,
                            body=exp_body,
                            medicine_id=med.id,
                            bypass_quiet_hours=True,
                        )
                        expiry_sent += 1
                        details.append(exp_title)

                        if cfg.caregiver_escalation_enabled:
                            for cg_user in _get_assigned_caregiver_users(db, owner):
                                cg_exp_title = f"Caregiver Expiry Alert: {med.name}"
                                if not _already_notified_today(db, cg_user.id, cg_exp_title, today_start):
                                    dispatch_notification(
                                        db,
                                        target_user=cg_user,
                                        notification_type="Prescription Expiry",
                                        title=cg_exp_title,
                                        body=f"Patient {owner.email}: {exp_body}",
                                        medicine_id=med.id,
                                        bypass_quiet_hours=True,
                                    )
                                    expiry_sent += 1
            except ValueError:
                pass

        # 3. Low-Stock Refill Alerts
        if med.current_stock <= med.low_stock_threshold:
            refill_title = f"Low Stock Refill Alert: {med.name}"
            if not _already_notified_today(db, owner.id, refill_title, today_start):
                refill_body = f"{med.name} ({med.dosage}) is down to {med.current_stock} unit(s). Please arrange a refill."
                dispatch_notification(
                    db,
                    target_user=owner,
                    notification_type="Medicine Reminder",
                    title=refill_title,
                    body=refill_body,
                    medicine_id=med.id,
                    bypass_quiet_hours=True,
                )
                refill_sent += 1
                details.append(refill_title)

                if cfg.caregiver_escalation_enabled:
                    for cg_user in _get_assigned_caregiver_users(db, owner):
                        cg_refill_title = f"Caregiver Low-Stock Alert: {med.name}"
                        if not _already_notified_today(db, cg_user.id, cg_refill_title, today_start):
                            dispatch_notification(
                                db,
                                target_user=cg_user,
                                notification_type="Medicine Reminder",
                                title=cg_refill_title,
                                body=f"Patient {owner.email}: {refill_body}",
                                medicine_id=med.id,
                                bypass_quiet_hours=True,
                            )
                            refill_sent += 1

    db.commit()
    return {
        "due_reminders_sent": due_sent,
        "expiry_alerts_sent": expiry_sent,
        "refill_alerts_sent": refill_sent,
        "total_sent": due_sent + expiry_sent + refill_sent,
        "details": details,
    }
