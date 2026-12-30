from datetime import date, datetime, time

from backend.database import get_db
from backend.models import PatientDevice, ReminderDelivery
from backend.services.reminders import send_due_reminders
from .conftest import auth_header, login, register


def test_patient_devices_are_private_and_can_be_reassigned(client, monkeypatch):
    monkeypatch.setattr("backend.routes.notifications.is_firebase_configured", lambda: True)
    register(client, "push.patient@example.com", "patient")
    register(client, "push.other@example.com", "patient")
    register(client, "push.caregiver@example.com", "caregiver")
    patient_token = login(client, "push.patient@example.com")
    other_token = login(client, "push.other@example.com")
    caregiver_token = login(client, "push.caregiver@example.com")
    device_token = "test-fcm-device-token"

    registered = client.post(
        "/api/v1/notifications/devices",
        headers=auth_header(patient_token),
        json={"token": device_token},
    )
    assert registered.status_code == 200
    assert registered.json() == {"status": "registered"}
    assert device_token not in registered.text

    forbidden = client.post(
        "/api/v1/notifications/devices",
        headers=auth_header(caregiver_token),
        json={"token": device_token},
    )
    assert forbidden.status_code == 403
    assert client.post(
        "/api/v1/notifications/devices",
        json={"token": device_token},
    ).status_code == 401

    reassigned = client.post(
        "/api/v1/notifications/devices",
        headers=auth_header(other_token),
        json={"token": device_token},
    )
    assert reassigned.status_code == 200
    pushed = []
    monkeypatch.setattr(
        "backend.routes.notifications.send_firebase_push",
        lambda token, message: pushed.append((token, message)) or "mock-message-id",
    )
    test_notification = client.post("/api/v1/notifications/test", headers=auth_header(other_token))
    assert test_notification.status_code == 200
    assert test_notification.json() == {"sent": 1, "failed": 0}
    assert pushed[0][0] == device_token

    database_generator = client.app.dependency_overrides[get_db]()
    database = next(database_generator)
    try:
        devices = database.query(PatientDevice).all()
        assert len(devices) == 1
        assert str(devices[0].patient_id) == client.get(
            "/api/v1/patients/me",
            headers=auth_header(other_token),
        ).json()["patient_id"]
    finally:
        database.close()
        database_generator.close()

    removed = client.request(
        "DELETE",
        "/api/v1/notifications/devices",
        headers=auth_header(other_token),
        json={"token": device_token},
    )
    assert removed.status_code == 204


def test_scheduler_sends_multiple_due_times_once_and_retries_snooze(client, monkeypatch):
    monkeypatch.setattr("backend.routes.notifications.is_firebase_configured", lambda: True)
    register(client, "push.schedule@example.com", "patient")
    token = login(client, "push.schedule@example.com")
    registered = client.post(
        "/api/v1/notifications/devices",
        headers=auth_header(token),
        json={"token": "schedule-test-device"},
    )
    assert registered.status_code == 200

    today = date.today()
    payload = {
        "name": "Scheduled push medicine",
        "medicine_type": "Tablet",
        "dosage_amount": "1",
        "dosage_unit": "tablet",
        "units_per_dose": 1,
        "frequency": "twice_daily",
        "duration_days": 1,
        "start_date": today.isoformat(),
        "end_date": today.isoformat(),
        "timing_slots": [
            {"period": "afternoon", "time": "12:00"},
            {"period": "afternoon", "time": "13:00"},
        ],
        "initial_quantity": 10,
        "current_stock": 10,
        "quantity_unit": "tablets",
        "low_stock_threshold": 1,
        "notification_preference": "browser",
    }
    created = client.post("/api/v1/medicines", headers=auth_header(token), json=payload)
    assert created.status_code == 201, created.text

    class FixedDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime.combine(today, time(13, 15))

    monkeypatch.setattr("backend.routes.medicines.datetime", FixedDateTime)
    database_generator = client.app.dependency_overrides[get_db]()
    database = next(database_generator)
    sent = []

    def fake_sender(device_token, message):
        sent.append((device_token, message))
        return "mock-message-id"

    try:
        now = datetime.combine(today, time(13, 15))
        missed = client.post(
            f"/api/v1/medicines/{created.json()['medicine_id']}/doses",
            headers=auth_header(token),
            json={"scheduled_for": datetime.combine(today, time(12, 0)).isoformat(), "status": "missed"},
        )
        assert missed.status_code == 200, missed.text
        assert send_due_reminders(database, now=now, sender=fake_sender) == 1
        assert send_due_reminders(database, now=now, sender=fake_sender) == 0
        assert len(sent) == 1
        assert database.query(ReminderDelivery).filter(ReminderDelivery.status == "sent").count() == 1
        assert database.query(ReminderDelivery).filter(ReminderDelivery.status == "cancelled").count() == 1

        medicine = created.json()
        scheduled_for = datetime.combine(today, time(13, 0))
        snoozed_until = datetime.combine(today, time(13, 30))
        snoozed = client.post(
            f"/api/v1/medicines/{medicine['medicine_id']}/doses",
            headers=auth_header(token),
            json={
                "scheduled_for": scheduled_for.isoformat(),
                "status": "snoozed",
                "snooze_minutes": 15,
            },
        )
        assert snoozed.status_code == 200, snoozed.text
        database.expire_all()

        def failing_sender(device_token, message):
            raise RuntimeError("simulated Firebase outage")

        assert send_due_reminders(database, now=snoozed_until, sender=failing_sender) == 0
        assert send_due_reminders(
            database,
            now=snoozed_until.replace(second=30),
            sender=fake_sender,
        ) == 0
        retry_time = snoozed_until.replace(minute=31)
        assert send_due_reminders(database, now=retry_time, sender=fake_sender) == 1
        assert send_due_reminders(database, now=retry_time, sender=fake_sender) == 0
        assert len(sent) == 2
        assert len({message["notification_id"] for _, message in sent}) == 2
    finally:
        database.close()
        database_generator.close()
