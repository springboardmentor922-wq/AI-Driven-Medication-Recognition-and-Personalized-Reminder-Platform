from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models.medication_dose_reminder import MedicationDoseReminder
from app.models.medication_history import MedicationHistory
from app.services.reminder_scheduler import generate_due_reminders

MEDICINES_URL = "/api/v1/patients/me/medicines"
SCHEDULES_URL = "/api/v1/patients/me/medication-schedules"
REMINDERS_URL = "/api/v1/patients/me/reminders"


def register_and_login(
    client: TestClient,
    email: str,
) -> tuple[dict[str, object], dict[str, str]]:
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": email.split("@", maxsplit=1)[0].title(),
            "password": "a-secure-password",
            "role": "patient",
        },
    )
    assert registration.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "a-secure-password"},
    )
    assert login.status_code == 200
    return registration.json(), {
        "Authorization": f"Bearer {login.json()['access_token']}"
    }


def create_medicine(client: TestClient, headers: dict[str, str]) -> int:
    response = client.post(
        MEDICINES_URL,
        headers=headers,
        json={
            "medicine_name": "Test medicine",
            "medicine_type": "tablet",
            "dosage": "10 mg",
            "total_quantity": "30",
            "frequency": "once daily",
            "start_date": datetime.now().astimezone().date().isoformat(),
            "instructions": "Take with water",
        },
    )
    assert response.status_code == 201
    return response.json()["id"]


def create_schedule(
    client: TestClient,
    headers: dict[str, str],
    medicine_id: int,
    **overrides: object,
) -> dict[str, object]:
    payload: dict[str, object] = {
        "medicine_id": medicine_id,
        "dosage_per_dose": "1 tablet",
        "frequency": "once",
        "scheduled_times": ["00:00"],
        "start_date": datetime.now().astimezone().date().isoformat(),
        "repeat_type": "daily",
    }
    payload.update(overrides)
    response = client.post(SCHEDULES_URL, headers=headers, json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def generate_reminders(test_session_local, now: datetime) -> int:
    with test_session_local() as db:
        return generate_due_reminders(db, now=now)


def test_scheduler_generates_only_applicable_due_doses_once(
    client: TestClient,
    test_session_local,
) -> None:
    _, headers = register_and_login(client, "schedule-patient@example.com")
    medicine_id = create_medicine(client, headers)
    now = datetime.now().astimezone()
    today = now.date()
    yesterday = today - timedelta(days=1)
    today_weekday = today.strftime("%A").lower()
    weekdays = [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
    ]
    other_weekday = weekdays[(weekdays.index(today_weekday) + 1) % len(weekdays)]

    daily = create_schedule(client, headers, medicine_id)
    create_schedule(
        client,
        headers,
        medicine_id,
        repeat_type="selected_days",
        repeat_days=[other_weekday],
    )
    create_schedule(
        client,
        headers,
        medicine_id,
        start_date=yesterday.isoformat(),
        end_date=yesterday.isoformat(),
    )
    create_schedule(client, headers, medicine_id, is_active=False)

    assert generate_reminders(test_session_local, now) == 1
    assert generate_reminders(test_session_local, now) == 0

    reminders = client.get(REMINDERS_URL, headers=headers)
    assert reminders.status_code == 200
    assert len(reminders.json()) == 1
    reminder = reminders.json()[0]
    assert reminder["schedule_id"] == daily["id"]
    assert reminder["medicine_name"] == "Test medicine"
    assert reminder["dosage_per_dose"] == "1 tablet"
    assert reminder["status"] == "pending"
    assert reminder["generated_at"] is not None


def test_scheduler_notifies_registered_patient_for_new_and_resumed_doses(
    client: TestClient,
    test_session_local,
    monkeypatch,
) -> None:
    _, headers = register_and_login(client, "push-patient@example.com")
    medicine_id = create_medicine(client, headers)
    create_schedule(client, headers, medicine_id)
    token_registration = client.post(
        "/api/v1/users/me/device-tokens",
        headers=headers,
        json={
            "device_id": "push-device-001",
            "fcm_token": "push-token-001",
        },
    )
    assert token_registration.status_code == 200

    sent_notifications = []

    def record_notification(db, device_records, reminder_id):
        with test_session_local() as db:
            history = db.scalar(
                select(MedicationHistory).where(
                    MedicationHistory.reminder_id == reminder_id,
                )
            )
        assert history is not None
        sent_notifications.append((tuple(device_records), reminder_id))

    monkeypatch.setattr(
        "app.services.reminder_scheduler.send_medication_reminder_notifications",
        record_notification,
    )
    now = datetime.now().astimezone()
    assert generate_reminders(test_session_local, now) == 1

    with test_session_local() as db:
        reminder = db.query(MedicationDoseReminder).one()
        reminder_id = reminder.id
    assert len(sent_notifications) == 1
    device_records_tuple, recorded_reminder_id = sent_notifications[0]
    assert recorded_reminder_id == reminder_id
    assert len(device_records_tuple) == 1
    fcm_token, user_id = device_records_tuple[0]
    assert fcm_token == "push-token-001"

    snoozed = client.post(
        f"{REMINDERS_URL}/{reminder_id}/snooze",
        headers=headers,
        json={"minutes": 10},
    )
    assert snoozed.status_code == 200
    with test_session_local() as db:
        reminder = db.get(MedicationDoseReminder, reminder_id)
        assert reminder is not None
        reminder.snoozed_until = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()
        assert generate_due_reminders(db) == 0

    assert len(sent_notifications) == 2
    last_records, last_reminder_id = sent_notifications[-1]
    assert last_reminder_id == reminder_id
    assert len(last_records) == 1
    assert last_records[0][0] == "push-token-001"
    with test_session_local() as db:
        reminder = db.get(MedicationDoseReminder, reminder_id)
        history = db.scalar(
            select(MedicationHistory).where(
                MedicationHistory.reminder_id == reminder_id,
            )
        )
        assert reminder is not None
        assert history is not None
        assert reminder.status == "pending"
        assert reminder.snoozed_until is None
        assert history.status == "pending"
        assert history.action_at == reminder.action_at


def test_patient_can_snooze_take_and_mark_missed_only_due_owned_reminders(
    client: TestClient,
    test_session_local,
) -> None:
    _, first_headers = register_and_login(client, "first-reminder@example.com")
    _, second_headers = register_and_login(client, "second-reminder@example.com")
    first_medicine_id = create_medicine(client, first_headers)
    second_medicine_id = create_medicine(client, second_headers)
    first_schedule = create_schedule(client, first_headers, first_medicine_id)
    create_schedule(client, first_headers, first_medicine_id)
    create_schedule(client, second_headers, second_medicine_id)
    now = datetime.now().astimezone()
    assert generate_reminders(test_session_local, now) == 3

    first_list = client.get(REMINDERS_URL, headers=first_headers)
    second_list = client.get(REMINDERS_URL, headers=second_headers)
    first_reminder_id = first_list.json()[0]["id"]
    second_reminder_id = first_list.json()[1]["id"]
    other_patient_reminder_id = second_list.json()[0]["id"]

    invalid_snooze = client.post(
        f"{REMINDERS_URL}/{first_reminder_id}/snooze",
        headers=first_headers,
        json={"minutes": 12},
    )
    snoozed = client.post(
        f"{REMINDERS_URL}/{first_reminder_id}/snooze",
        headers=first_headers,
        json={"minutes": 15},
    )
    hidden_until_due = client.get(REMINDERS_URL, headers=first_headers)
    early_action = client.post(
        f"{REMINDERS_URL}/{first_reminder_id}/taken",
        headers=first_headers,
    )
    other_patient_action = client.post(
        f"{REMINDERS_URL}/{other_patient_reminder_id}/taken",
        headers=first_headers,
    )

    assert invalid_snooze.status_code == 422
    assert snoozed.status_code == 200
    assert snoozed.json()["status"] == "snoozed"
    assert snoozed.json()["snooze_count"] == 1
    assert datetime.fromisoformat(snoozed.json()["snoozed_until"]) > datetime.fromisoformat(
        snoozed.json()["action_at"]
    )
    assert hidden_until_due.json() == [first_list.json()[1]]
    assert early_action.status_code == 409
    assert other_patient_action.status_code == 404

    with test_session_local() as db:
        reminder = db.get(MedicationDoseReminder, first_reminder_id)
        assert reminder is not None
        reminder.snoozed_until = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()
        generate_due_reminders(db)

    pending_after_snooze = client.get(REMINDERS_URL, headers=first_headers)
    assert pending_after_snooze.status_code == 200
    assert pending_after_snooze.json()[0]["id"] == first_reminder_id
    taken = client.post(
        f"{REMINDERS_URL}/{first_reminder_id}/taken",
        headers=first_headers,
    )
    missed = client.post(
        f"{REMINDERS_URL}/{second_reminder_id}/missed",
        headers=first_headers,
    )
    duplicate_action = client.post(
        f"{REMINDERS_URL}/{first_reminder_id}/missed",
        headers=first_headers,
    )

    assert taken.status_code == 200
    assert taken.json()["status"] == "taken"
    assert taken.json()["action_at"] is not None
    assert missed.status_code == 200
    assert missed.json()["status"] == "missed"
    assert missed.json()["action_at"] is not None
    assert duplicate_action.status_code == 409


def test_reminder_endpoints_require_an_authenticated_patient(
    client: TestClient,
) -> None:
    assert client.get(REMINDERS_URL).status_code == 401


def test_scheduler_marks_previous_day_pending_reminders_as_missed(
    client: TestClient,
    test_session_local,
) -> None:
    _, headers = register_and_login(client, "overdue-patient@example.com")
    medicine_id = create_medicine(client, headers)
    now = datetime.now().astimezone()
    yesterday = now.date() - timedelta(days=1)
    create_schedule(
        client,
        headers,
        medicine_id,
        start_date=yesterday.isoformat(),
        end_date=yesterday.isoformat(),
        scheduled_times=["08:00"],
    )

    yesterday_noon = datetime.combine(
        yesterday,
        datetime.min.time(),
        tzinfo=now.tzinfo,
    ) + timedelta(hours=12)
    assert generate_reminders(test_session_local, yesterday_noon) == 1
    assert generate_reminders(test_session_local, now) == 0

    with test_session_local() as db:
        reminder = db.query(MedicationDoseReminder).one()
        history = db.scalar(
            select(MedicationHistory).where(
                MedicationHistory.reminder_id == reminder.id,
            )
        )
        assert reminder.status == "missed"
        assert reminder.action_at is not None
        assert history is not None
        assert history.status == "missed"
