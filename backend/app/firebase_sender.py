import os
import firebase_admin
from firebase_admin import credentials, messaging


def initialize_firebase():
    if not firebase_admin._apps:
        path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
        if not path:
            from dotenv import dotenv_values
            path = dotenv_values(".env").get("GOOGLE_APPLICATION_CREDENTIALS")

        if not path:
            raise RuntimeError("Firebase credentials not configured")

        firebase_admin.initialize_app(
            credentials.Certificate(path),
            {"projectId": "pillsync-ea5d2"}
        )


def send_push(fid, title, body):
    initialize_firebase()

    message = messaging.Message(
        notification=messaging.Notification(
            title=title,
            body=body
        ),
        fid=fid
    )

    return messaging.send(message)
