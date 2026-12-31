"""Firebase Cloud Messaging sender. Works in 'skipped' mode when no credentials are configured."""
import logging

from ..config import FIREBASE_CREDENTIALS
from . import runtime

log = logging.getLogger("pillsync.push")
_app = None
_tried = False
_error = ""
last_error = ""  # reason the most recent delivery failed, shown by the test button


def _get_app():
    global _app, _tried, _error
    if _tried:
        return _app
    _tried = True
    if not FIREBASE_CREDENTIALS:
        _error = "FIREBASE_CREDENTIALS is not set in backend/.env."
        log.info("FIREBASE_CREDENTIALS not set: push notifications are disabled")
        return None
    try:
        import firebase_admin
        from firebase_admin import credentials

        _app = firebase_admin.initialize_app(credentials.Certificate(FIREBASE_CREDENTIALS))
    except Exception as exc:  # bad path, bad JSON, package missing
        _error = f"Firebase Admin could not start: {exc}"
        log.warning("Could not start Firebase Admin: %s", exc)
        _app = None
    return _app


def diagnose() -> dict:
    """Is the server side of push ready? Used by the channel status panel."""
    ready = _get_app() is not None
    return {"ready": ready, "detail": "" if ready else _error}


def send_push(tokens: list[str], title: str, body: str, data: dict | None = None) -> tuple[str, list[str]]:
    """Returns (status, invalid_tokens). status: sent | failed | skipped | no_token."""
    if not tokens:
        return "no_token", []
    if not runtime.flag("channel_push"):
        return "skipped", []
    app = _get_app()
    if app is None:
        return "skipped", []
    from firebase_admin import messaging

    payload = {k: str(v) for k, v in (data or {}).items()}
    delivered, invalid = 0, []
    for token in tokens:
        try:
            messaging.send(
                messaging.Message(token=token, notification=messaging.Notification(title=title, body=body), data=payload),
                app=app,
            )
            delivered += 1
        except (messaging.UnregisteredError, messaging.SenderIdMismatchError):
            invalid.append(token)  # device uninstalled / token expired
        except Exception as exc:
            global last_error
            last_error = str(exc)
            log.warning("FCM delivery error: %s", exc)
    return ("sent" if delivered else "failed"), invalid
