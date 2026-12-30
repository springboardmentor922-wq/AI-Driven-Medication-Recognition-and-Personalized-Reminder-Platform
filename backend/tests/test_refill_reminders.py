from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi.testclient import TestClient

from app.models.refill_reminder import RefillReminder
from app.models.user_device_token import UserDeviceToken
from app.services.refill_reminders import (
    deliver_pending_refill_notifications,
    generate_refill_reminders,
)

PREDICTIONS_URL = "/api/v1/patients/me/refill-predictions"
REMINDERS_URL = "/api/v1/patients/me/refill-reminders"


def register_patient(client: TestClient, email: str) -> dict[str, str]:
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": "Refill Reminder Patient",
            "password": "a-secure-password",
            "role": "patient",
        },
    )
    assert registration.status_code == 201, registration.text
    login = client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "a-secure-password"},
    )
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def create_due_medicine(client: TestClient, headers: dict[str, str]) -> tuple[dict, dict]:
    today = date.today().isoformat()
    medicine = client.post(
        "/api/v1/patients/me/medicines",
        headers=headers,
        json={
            "medicine_name": "Soon empty tablets",
            "medicine_type": "tablet",
            "dosage": "10 mg",
            "total_quantity": "10",
            "quantity_unit": "tablet",
            "frequency": "once daily",
            "start_date": today,
        },
    )
    assert medicine.status_code == 201, medicine.text
    schedule = client.post(
        "/api/v1/patients/me/medication-schedules",
        headers=headers,
        json={
            "medicine_id": medicine.json()["id"],
            "dosage_per_dose": "2 tablets",
            "frequency": "once",
            "scheduled_times": ["08:00"],
            "start_date": today,
            "repeat_type": "daily",
        },
    )
    assert schedule.status_code == 201, schedule.text
    return medicine.json(), schedule.json()


def test_refill_events_use_prediction_and_are_deduplicated(client, test_session_local, monkeypatch) -> None:
    headers = register_patient(client, "refill-events@example.com")
    medicine, _ = create_due_medicine(client, headers)
    now = datetime.now(timezone.utc)

    with test_session_local() as db:
        assert generate_refill_reminders(db, now=now) == 1
        assert generate_refill_reminders(db, now=now) == 0
        monkeypatch.setattr("app.services.refill_reminders.settings.refill_reminder_lead_days", 5)
        assert generate_refill_reminders(db, now=now) == 0
        records = db.query(RefillReminder).all()
        assert len(records) == 1
        assert records[0].lead_days == 5
        assert records[0].medicine_id == medicine["id"]
        assert records[0].remaining_days == Decimal("5")
        assert records[0].status == "pending"

    response = client.get(REMINDERS_URL, headers=headers)
    assert response.status_code == 200, response.text
    assert len(response.json()) == 1
    assert response.json()[0]["delivery_status"] == "pending"


def test_patient_can_acknowledge_refill_and_keep_it_in_history(
    client: TestClient,
    test_session_local,
) -> None:
    headers = register_patient(client, "refill-ack@example.com")
    medicine, _ = create_due_medicine(client, headers)
    with test_session_local() as db:
        assert generate_refill_reminders(db) == 1
        reminder_id = db.query(RefillReminder).one().id

    acknowledged = client.patch(
        f"{REMINDERS_URL}/{reminder_id}/acknowledge",
        headers=headers,
    )
    assert acknowledged.status_code == 200, acknowledged.text
    assert acknowledged.json()["status"] == "acknowledged"
    assert acknowledged.json()["acknowledged_at"] is not None
    history = client.get(REMINDERS_URL, headers=headers).json()
    assert len(history) == 1
    assert history[0]["medicine_id"] == medicine["id"]
    assert history[0]["status"] == "acknowledged"
    assert client.patch(
        f"{REMINDERS_URL}/{reminder_id}/acknowledge",
        headers=headers,
    ).json()["status"] == "acknowledged"


def test_refill_notification_dispatch_records_delivery_and_retries_failures(
    client: TestClient,
    test_session_local,
    monkeypatch,
) -> None:
    headers = register_patient(client, "refill-delivery@example.com")
    medicine, _ = create_due_medicine(client, headers)
    patient_id = medicine["patient_id"]
    with test_session_local() as db:
        reminder = RefillReminder(
            patient_id=patient_id,
            medicine_id=medicine["id"],
            event_key="test-event-key",
            lead_days=7,
            quantity_as_of=datetime.now(timezone.utc),
            medicine_name="Soon empty tablets",
            estimated_depletion_date=date.today(),
            remaining_days=Decimal("5"),
            available_quantity=Decimal("10"),
            quantity_unit="tablet",
        )
        db.add(reminder)
        db.add(UserDeviceToken(
            user_id=patient_id,
            device_id="test-device",
            fcm_token="test-fcm-token",
        ))
        db.commit()

        calls = []
        def fail_delivery(*args, **kwargs):
            calls.append(args)
            return "failed", "Firebase unavailable"

        monkeypatch.setattr(
            "app.services.refill_reminders.send_refill_reminder_notifications",
            fail_delivery,
        )
        assert deliver_pending_refill_notifications(db) == 0
        db.refresh(reminder)
        assert reminder.delivery_status == "failed"
        assert reminder.delivery_attempts == 1
        assert reminder.delivery_note == "Firebase unavailable"
        assert reminder.next_delivery_attempt_at is not None
        assert len(calls) == 1

        reminder.next_delivery_attempt_at = datetime.now(timezone.utc)
        db.commit()
        monkeypatch.setattr(
            "app.services.refill_reminders.send_refill_reminder_notifications",
            lambda *args, **kwargs: ("sent", None),
        )
        assert deliver_pending_refill_notifications(db) == 1
        db.refresh(reminder)
        assert reminder.delivery_status == "sent"
        assert reminder.delivery_attempts == 2
        assert reminder.next_delivery_attempt_at is None


def test_existing_firebase_sender_delivers_refill_deep_link(test_session_local, monkeypatch) -> None:
    from app.services import push_notifications

    with test_session_local() as db:
        monkeypatch.setattr(push_notifications, "is_firebase_configured", lambda: True)
        monkeypatch.setattr(push_notifications.firebase_admin, "get_app", lambda: object())
        sent = []
        monkeypatch.setattr(push_notifications.messaging, "send", lambda message, app: sent.append(message) or "message-id")

        result, note = push_notifications.send_refill_reminder_notifications(
            db, [("device-token", 42)], 17, "Example tablets", 2.4
        )

        assert result == "sent"
        assert note is None
        assert sent[0].notification.title == "PillSync refill reminder"
        assert sent[0].data["url"] == "/patient#refill-reminders"
        assert sent[0].data["refill_reminder_id"] == "17"
