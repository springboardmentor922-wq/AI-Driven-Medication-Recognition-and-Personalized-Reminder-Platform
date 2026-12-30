import logging

import firebase_admin
from firebase_admin import exceptions, messaging

from app.core.config import settings
from app.services.push_notifications import (
    initialize_firebase_messaging,
    is_firebase_configured,
    send_medication_reminder_notifications,
)


def test_push_delivery_is_explicitly_disabled_without_service_credentials(
    monkeypatch,
    caplog,
) -> None:
    monkeypatch.setattr(settings, "firebase_credentials_file", None)
    monkeypatch.setattr(settings, "firebase_project_id", None)
    monkeypatch.setattr(settings, "firebase_private_key", None)

    with caplog.at_level(logging.INFO, logger="app.services.push_notifications"):
        assert initialize_firebase_messaging() is False

    assert "Firebase push delivery is disabled" in caplog.text


def test_is_firebase_configured_false_without_credentials(monkeypatch) -> None:
    monkeypatch.setattr(settings, "firebase_credentials_file", None)
    monkeypatch.setattr(settings, "firebase_project_id", None)
    monkeypatch.setattr(settings, "firebase_private_key", None)
    assert is_firebase_configured() is False


def test_send_medication_reminder_notifications_new_signature(monkeypatch) -> None:
    firebase_app = object()
    messages = []
    monkeypatch.setattr(settings, "firebase_credentials_file", "configured.json")
    monkeypatch.setattr(firebase_admin, "get_app", lambda: firebase_app)
    monkeypatch.setattr(
        messaging,
        "send",
        lambda message, app: messages.append((message, app)),
    )

    class FakeDb:
        def __init__(self) -> None:
            self.executed = []
            self.committed = False

        def execute(self, statement, params=None) -> None:
            self.executed.append(statement)

        def commit(self) -> None:
            self.committed = True

    db = FakeDb()
    send_medication_reminder_notifications(
        db,
        [("device-token-one", 1), ("device-token-two", 2)],
        reminder_id=42,
    )

    assert len(messages) == 2
    for message, app in messages:
        assert app is firebase_app
        assert message.notification.title == "PillSync reminder"
        assert message.notification.body == (
            "A scheduled dose is due. Open PillSync to review it."
        )
        assert message.data == {
            "url": "/patient#reminders",
            "reminder_id": "42",
        }
    assert db.executed == []
    assert db.committed is False


def test_send_removes_invalid_device_tokens(monkeypatch) -> None:
    firebase_app = object()
    monkeypatch.setattr(settings, "firebase_credentials_file", "configured.json")
    monkeypatch.setattr(firebase_admin, "get_app", lambda: firebase_app)

    sent: list[str] = []

    def fake_send(message, app) -> None:
        sent.append(message.token)
        if message.token == "invalid-token":
            raise exceptions.FirebaseError(
                "registration-token-not-registered",
                "The registration token is not registered.",
            )

    monkeypatch.setattr(messaging, "send", fake_send)

    class FakeDb:
        def __init__(self) -> None:
            self.executed = []
            self.committed = False

        def execute(self, statement, params=None) -> None:
            self.executed.append(statement)

        def commit(self) -> None:
            self.committed = True

    db = FakeDb()
    send_medication_reminder_notifications(
        db,
        [("valid-token", 1), ("invalid-token", 1)],
        reminder_id=7,
    )

    assert sent == ["valid-token", "invalid-token"]
    assert len(db.executed) == 1
    assert db.committed is True
