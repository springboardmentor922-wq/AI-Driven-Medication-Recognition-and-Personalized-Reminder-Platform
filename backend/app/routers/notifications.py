from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import DeviceToken, Notification, User
from ..schemas import DeviceIn, NotificationOut
from ..services import channels, push, runtime

router = APIRouter(tags=["notifications"])


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(limit: int = 30, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = select(Notification).where(Notification.user_id == user.id).order_by(Notification.id.desc()).limit(min(limit, 100))
    return list(db.scalars(q))


@router.post("/notifications/read-all", status_code=status.HTTP_204_NO_CONTENT)
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user.id).values(is_read=True))
    db.commit()


@router.post("/notifications/{notification_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_read(notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if n is None or n.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    n.is_read = True
    db.commit()


@router.post("/devices", status_code=status.HTTP_204_NO_CONTENT)
def register_device(data: DeviceIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Store the browser's FCM token. If the token was used by another account on this browser, it moves to this user."""
    existing = db.scalar(select(DeviceToken).where(DeviceToken.token == data.token))
    if existing:
        existing.user_id = user.id
    else:
        db.add(DeviceToken(user_id=user.id, token=data.token))
    db.commit()


@router.delete("/devices", status_code=status.HTTP_204_NO_CONTENT)
def unregister_device(data: DeviceIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(delete(DeviceToken).where(DeviceToken.token == data.token, DeviceToken.user_id == user.id))
    db.commit()


# ---------------------------------------------------------------------------
# Channel status + test buttons ("is my notification system actually working?")
# ---------------------------------------------------------------------------
def _contact(user: User) -> str | None:
    prof = user.patient_profile or user.caregiver_profile
    return prof.contact_number if prof else None


def _mask_email(e: str) -> str:
    name, _, dom = e.partition("@")
    return f"{name[:2]}{'*' * max(1, len(name) - 2)}@{dom}"


def _mask_phone(p: str | None) -> str | None:
    return None if not p else f"{'*' * max(0, len(p) - 4)}{p[-4:]}"


@router.get("/notifications/channels")
def channel_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """What can reach this user right now: in-app (always), browser, push, email, SMS."""
    devices = db.scalar(select(func.count()).select_from(DeviceToken).where(DeviceToken.user_id == user.id)) or 0
    pd = push.diagnose()
    phone = _contact(user)
    push_ok = pd["ready"] and runtime.flag("channel_push")
    return {
        "in_app": {"ready": True, "detail": "Always on. Shown on the Alerts page and as a pop-up when a dose is due."},
        "browser": {"ready": True, "detail": "Uses your browser's notification permission. Needs no Firebase or server set-up. Works while PillSync is open in a tab."},
        "push": {
            "ready": push_ok and devices > 0, "configured": pd["ready"], "enabled": runtime.flag("channel_push"), "devices": devices,
            "detail": pd["detail"] or ("An administrator turned push off." if not runtime.flag("channel_push") else
                                       "Server is ready, but no device is registered yet. Turn on alerts on this device." if devices == 0 else
                                       f"{devices} device(s) registered."),
            "last_error": push.last_error or None,
        },
        "email": {
            "ready": channels.email_configured() and runtime.flag("channel_email"), "configured": channels.email_configured(),
            "enabled": runtime.flag("channel_email"), "target": _mask_email(user.email),
            "detail": "Sent through " + ("SendGrid" if channels.email_enabled() else "SMTP (Gmail)") + "." if channels.email_configured()
            else "Not set up. Add SMTP_HOST, SMTP_USER, SMTP_PASSWORD (Gmail app password) to backend/.env.",
        },
        "sms": {
            "ready": channels.sms_enabled() and runtime.flag("channel_sms") and bool(phone), "configured": channels.sms_enabled(),
            "enabled": runtime.flag("channel_sms"), "target": _mask_phone(phone),
            "detail": ("Not set up. Add the TWILIO_* values to backend/.env." if not channels.sms_enabled()
                       else "Add your mobile number (with country code, e.g. +9198...) on the Profile page." if not phone else "Ready."),
        },
    }


class TestIn(BaseModel):
    channel: str = "all"  # all | in_app | push | email | sms


@router.post("/notifications/test")
def send_test(data: TestIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Send a real test message and report, per channel, what happened and why."""
    if data.channel not in ("all", "in_app", "push", "email", "sms"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown channel")
    title, body = "PillSync test alert", "If you can read this, this channel works. Reminders will reach you here."
    want = (lambda c: data.channel in ("all", c))
    results: dict[str, dict] = {}
    if want("in_app"):
        db.add(Notification(user_id=user.id, type="test", title=title, body=body, push_status="n/a"))
        results["in_app"] = {"status": "sent", "detail": "Saved. Open the Alerts page to see it."}
    if want("push"):
        tokens = list(db.scalars(select(DeviceToken.token).where(DeviceToken.user_id == user.id)))
        push.last_error = ""
        st, invalid = push.send_push(tokens, title, body, {"type": "test"})
        if invalid:
            db.execute(delete(DeviceToken).where(DeviceToken.token.in_(invalid)))
        detail = {"sent": "Delivered to your registered device(s).", "no_token": "No device registered. Press 'Turn on alerts' first.",
                  "skipped": push.diagnose()["detail"] or "Push is turned off.", "failed": push.last_error or "Firebase rejected the message."}.get(st, st)
        results["push"] = {"status": st, "detail": detail}
    if want("email"):
        st, detail = channels.email_status(user.email, title, body)
        results["email"] = {"status": st, "detail": detail}
    if want("sms"):
        st, detail = channels.sms_status(_contact(user), f"PillSync: {title}. {body}")
        results["sms"] = {"status": st, "detail": detail}
    db.commit()
    return {"results": results}
