import logging
import math
from pathlib import Path
from typing import Sequence

from sqlalchemy import delete
from sqlalchemy.orm import Session

import firebase_admin
from firebase_admin import credentials, exceptions, messaging

from app.core.config import settings
from app.models.user_device_token import UserDeviceToken

logger = logging.getLogger(__name__)


def is_firebase_configured() -> bool:
    return settings.firebase_service_account_info is not None or bool(
        settings.firebase_credentials_file
    )


def initialize_firebase_messaging() -> bool:
    service_account_info = settings.firebase_service_account_info
    if service_account_info is not None:
        try:
            firebase_admin.get_app()
        except ValueError:
            firebase_admin.initialize_app(
                credentials.Certificate(service_account_info),
            )
        logger.info("Firebase push delivery is enabled.")
        return True

    credentials_file = settings.firebase_credentials_file
    if not credentials_file:
        logger.info(
            "Firebase push delivery is disabled. Set Firebase service account "
            "environment variables or PILLSYNC_FIREBASE_CREDENTIALS_FILE to enable it."
        )
        return False

    credentials_path = Path(credentials_file).expanduser()
    if not credentials_path.is_file():
        raise FileNotFoundError(
            "PILLSYNC_FIREBASE_CREDENTIALS_FILE does not point to a readable file."
        )

    try:
        firebase_admin.get_app()
    except ValueError:
        firebase_admin.initialize_app(
            credentials.Certificate(str(credentials_path)),
        )
    logger.info("Firebase push delivery is enabled.")
    return True


def _is_invalid_token_error(error: exceptions.FirebaseError) -> bool:
    code = getattr(error, "code", "") or ""
    message = str(error)
    return any(
        token in code or token in message
        for token in (
            "registration-token-not-registered",
            "invalid-registration-token",
        )
    )


def _delete_invalid_device_tokens(
    db: Session,
    device_records: Sequence[tuple[str, int]],
    invalid_tokens: set[str],
) -> None:
    if not invalid_tokens:
        return
    for fcm_token, user_id in device_records:
        if fcm_token in invalid_tokens:
            db.execute(
                delete(UserDeviceToken).where(
                    UserDeviceToken.fcm_token == fcm_token,
                    UserDeviceToken.user_id == user_id,
                )
            )


def send_medication_reminder_notifications(
    db: Session,
    device_records: Sequence[tuple[str, int]],
    reminder_id: int,
) -> None:
    if not device_records:
        return
    if not is_firebase_configured():
        return

    try:
        app = firebase_admin.get_app()
    except ValueError:
        logger.error(
            "Cannot send reminder %s because Firebase Messaging is not initialized.",
            reminder_id,
        )
        return

    message_data = {
        "url": "/patient#reminders",
        "reminder_id": str(reminder_id),
    }
    invalid_tokens: set[str] = set()
    for fcm_token, _user_id in device_records:
        message = messaging.Message(
            notification=messaging.Notification(
                title="PillSync reminder",
                body="A scheduled dose is due. Open PillSync to review it.",
            ),
            data=message_data,
            token=fcm_token,
        )
        try:
            messaging.send(message, app=app)
        except exceptions.FirebaseError as error:
            logger.warning(
                "Firebase could not deliver reminder %s (%s).",
                reminder_id,
                type(error).__name__,
            )
            if _is_invalid_token_error(error):
                invalid_tokens.add(fcm_token)
    _delete_invalid_device_tokens(db, device_records, invalid_tokens)
    if invalid_tokens:
        db.commit()


def send_refill_reminder_notifications(
    db: Session,
    device_records: Sequence[tuple[str, int]],
    reminder_id: int,
    medicine_name: str,
    remaining_days: float,
) -> tuple[str, str | None]:
    """Send a refill alert through the existing Firebase messaging setup."""
    if not is_firebase_configured():
        return "not_configured", "Firebase push delivery is not configured."
    if not device_records:
        return "no_devices", "No registered devices are available for push delivery."

    try:
        app = firebase_admin.get_app()
    except ValueError:
        logger.error("Cannot send refill reminder %s because Firebase is not initialized.", reminder_id)
        return "failed", "Firebase Messaging is not initialized."

    rounded_days = max(0, math.ceil(remaining_days))
    body = (
        f"Your recorded {medicine_name} supply is estimated to last "
        f"{rounded_days} more day(s). Open PillSync to review refill timing."
    )
    invalid_tokens: set[str] = set()
    delivered = 0
    failures: list[str] = []
    for fcm_token, _user_id in device_records:
        message = messaging.Message(
            notification=messaging.Notification(
                title="PillSync refill reminder",
                body=body,
            ),
            data={
                "url": "/patient#refill-reminders",
                "refill_reminder_id": str(reminder_id),
            },
            token=fcm_token,
        )
        try:
            messaging.send(message, app=app)
            delivered += 1
        except exceptions.FirebaseError as error:
            logger.warning(
                "Firebase delivery failed for refill reminder %s (%s).",
                reminder_id,
                type(error).__name__,
            )
            failures.append(str(error)[:200])
            if _is_invalid_token_error(error):
                invalid_tokens.add(fcm_token)
    _delete_invalid_device_tokens(db, device_records, invalid_tokens)
    if delivered:
        if failures:
            logger.warning("Refill reminder %s reached only some devices.", reminder_id)
        return "sent", ("Some devices could not be reached." if failures else None)
    return "failed", "; ".join(failures)[:500] or "Firebase did not accept the notification."
