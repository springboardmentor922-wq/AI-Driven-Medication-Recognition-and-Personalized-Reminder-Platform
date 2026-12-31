from app.models.device_token import DeviceToken
from app.firebase_sender import send_push


def send_user_push(db, user_id, title, message):
    devices = (
        db.query(DeviceToken)
        .filter(
            DeviceToken.user_id == user_id,
            DeviceToken.is_active.is_(True),
        )
        .all()
    )

    sent = 0

    for device in devices:
        try:
            send_push(device.token, title, message)
            sent += 1
        except Exception as error:
            print(
                f"Firebase push failed for device "
                f"{device.device_token_id}: {type(error).__name__}"
            )

    return sent
