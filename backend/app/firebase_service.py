
import os

import firebase_admin
from firebase_admin import credentials, messaging


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SERVICE_ACCOUNT_PATH = os.path.join(
    BASE_DIR,
    "firebase-service-account.json"
)


def initialize_firebase():
    if not firebase_admin._apps:
        if not os.path.exists(SERVICE_ACCOUNT_PATH):
            raise FileNotFoundError(
                "Firebase service-account file not found."
            )

        credential = credentials.Certificate(SERVICE_ACCOUNT_PATH)
        firebase_admin.initialize_app(credential)


def send_push_notification(
    device_token: str,
    title: str,
    message: str,
    notification_type: str = "general"
):
    if not device_token:
        print("Firebase error: Device token is missing.")
        return False

    try:
        initialize_firebase()

        notification = messaging.Message(
            notification=messaging.Notification(
                title=title,
                body=message
            ),
            data={
                "type": str(notification_type)
            },
            token=device_token
        )

        response = messaging.send(notification)
        print("FCM message ID:", response)

        print("Firebase push sent successfully:", response)
        return True

    except Exception as error:
        print("Firebase push notification error:", repr(error))
        return False
