from functools import lru_cache

import firebase_admin
from firebase_admin import credentials, messaging

from backend.config import settings


def is_firebase_configured() -> bool:
    return bool(settings.firebase_project_id or settings.firebase_service_account_file)


@lru_cache(maxsize=1)
def get_firebase_app():
    try:
        return firebase_admin.get_app("pillsync")
    except ValueError:
        pass

    if settings.firebase_service_account_file:
        credential = credentials.Certificate(settings.firebase_service_account_file)
    else:
        credential = credentials.ApplicationDefault()

    options = {}
    if settings.firebase_project_id:
        options["projectId"] = settings.firebase_project_id
    return firebase_admin.initialize_app(credential, options=options, name="pillsync")


def send_firebase_push(token: str, data: dict[str, str]) -> str:
    if not is_firebase_configured():
        raise RuntimeError("Firebase Cloud Messaging is not configured")
    message = messaging.Message(token=token, data=data)
    return messaging.send(message, app=get_firebase_app())
