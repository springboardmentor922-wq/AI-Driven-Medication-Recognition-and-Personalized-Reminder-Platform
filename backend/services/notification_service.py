
from firebase_admin import messaging
from sqlalchemy.orm import Session

from backend.models import FCMDeviceToken


def send_push_notification(
    db: Session,
    user_id: int,
    title: str,
    body: str,
    data: dict | None = None
):
    """
    Send a Firebase push notification to all active devices
    registered by a specific user.
    """

    device_tokens = db.query(FCMDeviceToken).filter(
        FCMDeviceToken.user_id == user_id,
        FCMDeviceToken.is_active == True
    ).all()

    if not device_tokens:
        return {
            "success": False,
            "message": "No active device tokens found.",
            "sent": 0,
            "failed": 0
        }

    sent_count = 0
    failed_count = 0

    for device in device_tokens:
        try:
            message = messaging.Message(
                notification=messaging.Notification(
                    title=title,
                    body=body
                ),
                data={
                    str(key): str(value)
                    for key, value in (data or {}).items()
                },
                token=device.token
            )

            messaging.send(message)
            sent_count += 1

        except messaging.UnregisteredError:
            # Firebase says this device token is no longer valid.
            device.is_active = False
            failed_count += 1

        except Exception as error:
            print(
                f"[PillSync FCM] Failed to send notification "
                f"to device {device.id}: {error}"
            )
            failed_count += 1

    db.commit()

    return {
        "success": sent_count > 0,
        "message": "Push notification delivery attempted.",
        "sent": sent_count,
        "failed": failed_count
    }
