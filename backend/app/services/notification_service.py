from datetime import date, datetime, timedelta, timezone
from email.message import EmailMessage
import html
import json
import smtplib
import requests
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import (
    CaregiverAssignment,
    DosageSchedule,
    Medicine,
    Notification,
    NotificationPreference,
    PatientProfile,
    ReminderLog,
    User,
    UserEmailSettings,
)

settings = get_settings()


def ensure_notification_preferences(db: Session, user_id: int) -> NotificationPreference:
    pref = (
        db.query(NotificationPreference)
        .filter(NotificationPreference.user_id == user_id)
        .first()
    )
    if not pref:
        pref = NotificationPreference(user_id=user_id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


def ensure_email_settings(db: Session, user: User) -> UserEmailSettings:
    cfg = (
        db.query(UserEmailSettings)
        .filter(UserEmailSettings.user_id == user.id)
        .first()
    )
    if not cfg:
        cfg = UserEmailSettings(
            user_id=user.id,
            recipient_email=user.email,
            smtp_host=settings.SMTP_HOST or "smtp.gmail.com",
            smtp_port=settings.SMTP_PORT or 587,
            smtp_username=settings.SMTP_USER or None,
            smtp_password=settings.SMTP_PASSWORD or None,
            from_email=settings.SMTP_FROM_EMAIL or settings.SENDGRID_FROM_EMAIL,
            use_tls=settings.SMTP_USE_TLS,
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def _build_html_email(title: str, message: str, category: str) -> str:
    safe_title = html.escape(title)
    safe_msg = html.escape(message).replace("\n", "<br/>")
    badge_color = "#d97706" if "refill" in category else "#0d9488"
    return f"""
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <div style="background:{badge_color};color:#ffffff;padding:18px 24px;">
        <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;opacity:0.9;">PillSync Health Alert</div>
        <h2 style="margin:6px 0 0;font-size:18px;">{safe_title}</h2>
      </div>
      <div style="padding:22px 24px;color:#1e293b;font-size:14px;line-height:1.6;">
        <p style="margin:0 0 16px;">{safe_msg}</p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0;"/>
        <p style="margin:0;color:#64748b;font-size:12px;">
          Sent by PillSync Intelligent Medication Tracking Platform.
        </p>
      </div>
    </div>
    """


def _send_email_via_smtp(
    cfg: UserEmailSettings | None,
    to_email: str,
    subject: str,
    body_text: str,
    category: str,
) -> tuple[str, str | None]:
    host = (cfg.smtp_host if cfg and cfg.smtp_host else settings.SMTP_HOST) or ""
    port = (cfg.smtp_port if cfg and cfg.smtp_port else settings.SMTP_PORT) or 587
    username = (cfg.smtp_username if cfg and cfg.smtp_username else settings.SMTP_USER) or ""
    password = (cfg.smtp_password if cfg and cfg.smtp_password else settings.SMTP_PASSWORD) or ""
    from_email = (
        (cfg.from_email if cfg and cfg.from_email else settings.SMTP_FROM_EMAIL)
        or username
        or settings.SENDGRID_FROM_EMAIL
    )
    use_tls = cfg.use_tls if cfg is not None else settings.SMTP_USE_TLS

    if not host or not username or not password:
        return "not_configured", None

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_email
    msg["To"] = to_email
    msg.set_content(body_text)
    msg.add_alternative(_build_html_email(subject, body_text, category), subtype="html")

    try:
        with smtplib.SMTP(host, int(port), timeout=10) as server:
            if use_tls:
                server.starttls()
            server.login(username, password)
            server.send_message(msg)
        return "delivered", None
    except Exception as exc:
        return "failed", str(exc)


def _dispatch_external_channel(
    db: Session,
    user: User,
    channel: str,
    title: str,
    message: str,
    category: str = "reminder",
    override_email: str | None = None,
) -> tuple[str, dict]:
    """Dispatch via SMTP / SendGrid / Twilio when configured; otherwise log simulated delivery."""
    extra_meta: dict = {}
    try:
        if channel == "email":
            cfg = ensure_email_settings(db, user)
            target_email = override_email or cfg.recipient_email or user.email
            extra_meta["recipient_email"] = target_email
            if target_email:
                smtp_status, smtp_err = _send_email_via_smtp(
                    cfg, target_email, title, message, category
                )
                if smtp_status == "delivered":
                    extra_meta["provider"] = "smtp"
                    return "delivered", extra_meta
                if smtp_status == "failed":
                    extra_meta["provider"] = "smtp"
                    extra_meta["error"] = smtp_err
                    return "failed", extra_meta

                if settings.SENDGRID_API_KEY:
                    resp = requests.post(
                        "https://api.sendgrid.com/v3/mail/send",
                        headers={
                            "Authorization": f"Bearer {settings.SENDGRID_API_KEY}",
                            "Content-Type": "application/json",
                        },
                        json={
                            "personalizations": [{"to": [{"email": target_email}]}],
                            "from": {"email": settings.SENDGRID_FROM_EMAIL},
                            "subject": title,
                            "content": [
                                {"type": "text/plain", "value": message},
                                {"type": "text/html", "value": _build_html_email(title, message, category)},
                            ],
                        },
                        timeout=5,
                    )
                    extra_meta["provider"] = "sendgrid"
                    return ("delivered" if resp.status_code in (200, 202) else "sent"), extra_meta

                extra_meta["provider"] = "simulated (configure SMTP in Settings for live inbox delivery)"
                return "sent", extra_meta

        if channel == "sms" and settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and user.phone:
            resp = requests.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{settings.TWILIO_ACCOUNT_SID}/Messages.json",
                auth=(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN),
                data={
                    "From": settings.TWILIO_FROM_NUMBER,
                    "To": user.phone,
                    "Body": f"{title}: {message}",
                },
                timeout=5,
            )
            return ("delivered" if resp.status_code in (200, 201) else "sent"), extra_meta
    except Exception as exc:
        extra_meta["error"] = str(exc)
        return "queued", extra_meta

    return "sent", extra_meta


def send_notification(
    db: Session,
    user: User,
    category: str,
    title: str,
    message: str,
    patient_profile_id: int | None = None,
    medicine_id: int | None = None,
    channels: list[str] | None = None,
    metadata: dict | None = None,
    override_email: str | None = None,
) -> list[Notification]:
    pref = ensure_notification_preferences(db, user.id)
    target_channels = list(channels) if channels is not None else ["in_app"]
    if channels is None:
        if pref.push_enabled:
            target_channels.append("push")
        if pref.email_enabled:
            target_channels.append("email")
        if pref.sms_enabled:
            target_channels.append("sms")
        if pref.whatsapp_enabled:
            target_channels.append("whatsapp")

    created: list[Notification] = []
    for channel in dict.fromkeys(target_channels):
        if channel == "in_app":
            status, extra = "sent", {}
        else:
            status, extra = _dispatch_external_channel(
                db, user, channel, title, message, category=category, override_email=override_email
            )
        merged_meta = {**(metadata or {}), **extra}
        notif = Notification(
            user_id=user.id,
            patient_profile_id=patient_profile_id,
            medicine_id=medicine_id,
            category=category,
            channel=channel,
            title=title,
            message=message,
            delivery_status=status,
            is_read=False,
            metadata_json=json.dumps(merged_meta),
        )
        db.add(notif)
        created.append(notif)
    db.flush()
    return created


def notify_caregivers(
    db: Session,
    patient_profile: PatientProfile,
    category: str,
    title: str,
    message: str,
    medicine_id: int | None = None,
) -> int:
    assignments = (
        db.query(CaregiverAssignment)
        .filter(
            CaregiverAssignment.patient_profile_id == patient_profile.id,
            CaregiverAssignment.status == "active",
        )
        .all()
    )
    notified_count = 0
    for assignment in assignments:
        if category == "missed_dose" and not assignment.notify_missed_dose:
            continue
        if category == "refill" and not assignment.notify_low_stock:
            continue
        if category == "emergency_caregiver" and not assignment.notify_emergency:
            continue
        caregiver = db.query(User).filter(User.id == assignment.caregiver_id, User.is_active.is_(True)).first()
        if caregiver:
            send_notification(
                db=db,
                user=caregiver,
                category=category,
                title=title,
                message=message,
                patient_profile_id=patient_profile.id,
                medicine_id=medicine_id,
            )
            notified_count += 1
    return notified_count


def dispatch_due_reminder_notifications(
    db: Session,
    user: User,
    patient_profile_ids: list[int],
    include_all_today: bool = False,
) -> list[dict]:
    """Send deduplicated email + push/in-app alerts for pending medicine doses."""
    if not patient_profile_ids:
        return []

    pref = ensure_notification_preferences(db, user.id)
    email_cfg = ensure_email_settings(db, user)
    if not email_cfg.notify_medicine_due:
        return []

    now = datetime.now(timezone.utc)
    today = date.today()
    day_start = datetime(today.year, today.month, today.day, 0, 0, 0, tzinfo=timezone.utc)
    day_end = day_start + timedelta(days=1)
    window_end = day_end if include_all_today else now + timedelta(minutes=max(pref.reminder_advance_minutes, 10))

    pending_logs = (
        db.query(ReminderLog)
        .filter(
            ReminderLog.patient_profile_id.in_(patient_profile_ids),
            ReminderLog.status.in_(["pending", "snoozed"]),
            ReminderLog.scheduled_for >= day_start,
            ReminderLog.scheduled_for <= window_end,
        )
        .all()
    )

    dispatched: list[dict] = []
    recent_cutoff = now - timedelta(hours=6)

    for log in pending_logs:
        existing = (
            db.query(Notification)
            .filter(
                Notification.user_id == user.id,
                Notification.medicine_id == log.medicine_id,
                Notification.category == "reminder",
                Notification.created_at >= recent_cutoff,
                Notification.metadata_json.contains(f'"reminder_log_id": {log.id}'),
            )
            .first()
        )
        if existing and not include_all_today:
            continue

        med = db.query(Medicine).filter(Medicine.id == log.medicine_id).first()
        sched = db.query(DosageSchedule).filter(DosageSchedule.id == log.schedule_id).first()
        prof = db.query(PatientProfile).filter(PatientProfile.id == log.patient_profile_id).first()
        if not med:
            continue

        slot_label = sched.time_slot.title() if sched else "Scheduled"
        time_str = sched.scheduled_time if sched else log.scheduled_for.strftime("%H:%M")
        patient_name = prof.full_name if prof else user.full_name

        title = f"Medicine Reminder: Take {med.name} ({med.dosage}) at {time_str}"
        message = (
            f"Hello {user.full_name},\n\n"
            f"It is time for {patient_name} to take:\n"
            f"- Medicine: {med.name} ({med.dosage})\n"
            f"- Dose: {med.quantity_per_dose} {med.form}(s)\n"
            f"- Schedule: {slot_label} ({time_str})\n"
            f"- Category: {med.disease_category}\n"
            f"- Instructions: {med.instructions or 'Take as directed'}\n\n"
            f"Remaining stock: {med.current_stock} {med.form}(s)."
        )
        sent = send_notification(
            db=db,
            user=user,
            category="reminder",
            title=title,
            message=message,
            patient_profile_id=log.patient_profile_id,
            medicine_id=med.id,
            channels=["in_app", "email"] if pref.email_enabled else ["in_app"],
            metadata={"reminder_log_id": log.id, "scheduled_time": time_str},
        )
        dispatched.append(
            {
                "reminder_id": log.id,
                "medicine_name": med.name,
                "channels": [n.channel for n in sent],
                "email_status": next((n.delivery_status for n in sent if n.channel == "email"), None),
            }
        )

    db.commit()
    return dispatched


def send_refill_request_email_for_medicine(
    db: Session,
    user: User,
    medicine: Medicine,
    prediction: dict,
    profile: PatientProfile | None,
    custom_recipient: str | None = None,
    notes: str | None = None,
) -> list[Notification]:
    patient_name = profile.full_name if profile else user.full_name
    title = f"Refill Request: {medicine.name} ({medicine.dosage}) — {prediction['days_remaining']} day(s) left"
    message = (
        f"Hello,\n\n"
        f"This is an automated PillSync Refill Request for {patient_name}:\n"
        f"- Medicine: {medicine.name} ({medicine.dosage})\n"
        f"- Disease Category: {medicine.disease_category}\n"
        f"- Remaining Stock: {prediction['remaining_stock']} {medicine.form}(s)\n"
        f"- Avg. Daily Consumption: {prediction['avg_daily_consumption']} / day\n"
        f"- Estimated Depletion Date: {prediction['estimated_depletion_date']}\n"
        f"- Recommended Refill Date: {prediction['recommended_refill_date']}\n"
        + (f"- Notes: {notes}\n" if notes else "")
        + "\nPlease arrange a refill before the depletion date."
    )

    sent = send_notification(
        db=db,
        user=user,
        category="refill",
        title=title,
        message=message,
        patient_profile_id=medicine.patient_profile_id,
        medicine_id=medicine.id,
        channels=["in_app", "email"],
        metadata={
            "refill_request": True,
            "days_remaining": prediction["days_remaining"],
            "recommended_refill_date": prediction["recommended_refill_date"],
        },
        override_email=custom_recipient,
    )
    if profile:
        notify_caregivers(
            db=db,
            patient_profile=profile,
            category="refill",
            title=f"Caregiver Refill Request ({profile.full_name}): {medicine.name}",
            message=message,
            medicine_id=medicine.id,
        )
    db.commit()
    return sent
