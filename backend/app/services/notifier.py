"""One place that saves a notification and delivers it on every channel: in-app, push, email, SMS."""
from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..models import DeviceToken, DoseLog, Notification, PatientProfile, User
from . import channels, push


def deliver(
    db: Session, user: User, phone: str | None, type_: str, title: str, body: str, dose: DoseLog | None = None
) -> Notification:
    """Save an in-app notification for `user`, then push, email and text it (each channel only if it is set up)."""
    tokens = list(db.scalars(select(DeviceToken.token).where(DeviceToken.user_id == user.id)))
    n = Notification(user_id=user.id, type=type_, title=title, body=body, dose_id=dose.id if dose else None)
    db.add(n)
    db.flush()
    status, invalid = push.send_push(tokens, title, body, {"type": type_, "dose_id": dose.id if dose else ""})
    n.push_status = status
    if invalid:
        db.execute(delete(DeviceToken).where(DeviceToken.token.in_(invalid)))
    channels.send_email(user.email, title, body)
    channels.send_sms(phone, f"PillSync: {title}. {body}")
    return n


def notify(db: Session, patient: PatientProfile, type_: str, title: str, body: str, dose: DoseLog | None = None) -> Notification:
    return deliver(db, patient.user, patient.contact_number, type_, title, body, dose)


def notify_caregivers(db: Session, patient: PatientProfile, type_: str, title: str, body: str, dose: DoseLog | None = None) -> int:
    """Send the same alert to every caregiver assigned to this patient. Returns how many were notified."""
    count = 0
    for a in patient.assignments:
        cg = a.caregiver
        if cg.user.is_active:
            deliver(db, cg.user, cg.contact_number, type_, title, body, dose)
            count += 1
    return count


def already_sent(db: Session, user_id: int, type_: str, title: str, since: datetime) -> bool:
    """Used to send some alerts only once per day or per period."""
    return db.scalar(
        select(Notification.id).where(
            Notification.user_id == user_id, Notification.type == type_, Notification.title == title, Notification.created_at >= since
        ).limit(1)
    ) is not None
