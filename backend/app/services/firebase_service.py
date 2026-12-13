from pathlib import Path

import firebase_admin
from firebase_admin import credentials, messaging

from app.core.config import settings


def get_firebase_app():
    """
    Initialize Firebase lazily.

    This function does not run during application startup.
    Firebase must be explicitly enabled and configured before use.
    """
    if not settings.FIREBASE_ENABLED:
        raise RuntimeError("Firebase notification delivery is disabled.")

    service_account_path = settings.FIREBASE_SERVICE_ACCOUNT_PATH

    if not service_account_path:
        raise RuntimeError(
            "FIREBASE_SERVICE_ACCOUNT_PATH is not configured."
        )

    path = Path(service_account_path).expanduser()

    if not path.is_absolute():
        backend_root = Path(__file__).resolve().parents[2]
        path = backend_root / path

    if not path.is_file():
        raise RuntimeError(
            "Configured Firebase service-account file was not found."
        )

    try:
        return firebase_admin.get_app()
    except ValueError:
        credential = credentials.Certificate(str(path))

        options = {}
        if settings.FIREBASE_PROJECT_ID:
            options["projectId"] = settings.FIREBASE_PROJECT_ID

        return firebase_admin.initialize_app(
            credential,
            options=options or None,
        )


def send_push_notification(
    token: str,
    title: str,
    body: str,
    data: dict[str, str] | None = None,
) -> str:
    """
    Send one Firebase Cloud Messaging notification.

    This function is not connected to reminder processing yet.
    It can only send after Firebase has been explicitly enabled.
    """
    app = get_firebase_app()

    message = messaging.Message(
        notification=messaging.Notification(
            title=title,
            body=body,
        ),
        data=data or {},
        token=token,
    )

    return messaging.send(message, app=app)
