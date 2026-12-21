
import logging
import firebase_admin

from firebase_admin import credentials, messaging
from django.conf import settings

logger = logging.getLogger(__name__)


def get_firebase_app():
    """
    Initialize Firebase Admin SDK once.
    Reuse the existing app if already initialized.
    """

    try:
        return firebase_admin.get_app()

    except ValueError:
        credential_path = settings.FIREBASE_SERVICE_ACCOUNT_PATH

        credentials_obj = credentials.Certificate(
            credential_path
        )

        return firebase_admin.initialize_app(
            credentials_obj
        )


def send_push_notification(
    token,
    title,
    message,
    data=None
):
    """
    Send one Firebase push notification to one device.
    """

    try:
        app = get_firebase_app()

        # FCM data payload values must be strings.
        safe_data = {
            str(key): str(value)
            for key, value in (data or {}).items()
            if value is not None
        }

        notification = messaging.Notification(
            title=title,
            body=message
        )

        message_object = messaging.Message(
            notification=notification,
            data=safe_data,
            token=token,

            webpush=messaging.WebpushConfig(
                notification=messaging.WebpushNotification(
                    icon="/pillsync-icon.png"
                )
            )
        )

        response = messaging.send(
            message_object,
            app=app
        )

        logger.info(
            "FCM notification sent successfully: %s",
            response
        )

        return {
            "success": True,
            "message_id": response
        }

    except Exception:
        logger.exception(
            "Firebase push notification delivery failed."
        )

        return {
            "success": False,
            "message_id": None
        }


def send_push_to_user(
    user,
    title,
    message,
    data=None
):
    """
    Send a push notification to all active devices
    registered by a user.
    """

    from .models import DeviceToken

    devices = DeviceToken.objects.filter(
        user=user,
        is_active=True
    )

    results = []

    for device in devices:

        result = send_push_notification(
            token=device.token,
            title=title,
            message=message,
            data=data
        )

        results.append(result)

        if not result["success"]:
            logger.warning(
                "Push notification failed for device %s",
                device.id
            )

    return results
