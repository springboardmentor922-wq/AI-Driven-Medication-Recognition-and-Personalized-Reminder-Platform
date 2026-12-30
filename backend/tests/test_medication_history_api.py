from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.models.medication_dose_reminder import MedicationDoseReminder
from app.models.medication_history import MedicationHistory
from app.services.reminder_scheduler import generate_due_reminders

MEDICINES_URL = "/api/v1/patients/me/medicines"
SCHEDULES_URL = "/api/v1/patients/me/medication-schedules"
REMINDERS_URL = "/api/v1/patients/me/reminders"
HISTORY_URL = "/api/v1/patients/me/medication-history"


def register_and_login(
    client: TestClient,
    email: str,
) -> dict[str, str]:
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
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def create_medicine(client: TestClient, headers: dict[str, str]) -> int:
    response = client.post(
        MEDICINES_URL,
        headers=headers,
        json={
            "medicine_name": "History medicine",
            "medicine_type": "tablet",
            "dosage": "10 mg",
            "total_quantity": "30",
            "frequency": "once daily",
            "start_date": datetime.now().astimezone().date().isoformat(),
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def create_schedule(
    client: TestClient,
    headers: dict[str, str],
    medicine_id: int,
) -> int:
    response = client.post(
        SCHEDULES_URL,
        headers=headers,
        json={
            "medicine_id": medicine_id,
            "dosage_per_dose": "2 tablets",
            "frequency": "once",
            "scheduled_times": ["00:00"],
            "start_date": datetime.now().astimezone().date().isoformat(),
            "repeat_type": "daily",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_history_tracks_dose_actions_and_supports_filters(
    client: TestClient,
    test_session_local,
) -> None:
    headers = register_and_login(client, "history-patient@example.com")
    medicine_id = create_medicine(client, headers)
    for _ in range(3):
        create_schedule(client, headers, medicine_id)

    with test_session_local() as db:
        assert generate_due_reminders(db) == 3

    reminders = client.get(REMINDERS_URL, headers=headers).json()
    assert len(reminders) == 3
    assert client.post(
        f"{REMINDERS_URL}/{reminders[0]['id']}/taken",
        headers=headers,
    ).status_code == 200
    assert client.post(
        f"{REMINDERS_URL}/{reminders[1]['id']}/missed",
        headers=headers,
    ).status_code == 200
    assert client.post(
        f"{REMINDERS_URL}/{reminders[2]['id']}/snooze",
        headers=headers,
        json={"minutes": 10},
    ).status_code == 200

    scheduled_date = datetime.now().astimezone().date().isoformat()
    response = client.get(
        HISTORY_URL,
        headers=headers,
        params={
            "time_range": "custom",
            "start_date": scheduled_date,
            "end_date": scheduled_date,
            "medicine_id": medicine_id,
        },
    )

    assert response.status_code == 200, response.text
    history = response.json()
    assert history["summary"] == {
        "total": 3,
        "taken": 1,
        "missed": 1,
        "pending": 0,
        "postponed": 1,
    }
    assert {item["status"] for item in history["items"]} == {
        "taken",
        "missed",
        "pending",
    }
    assert sum(item["postponed"] for item in history["items"]) == 1
    assert all(item["medicine_name"] == "History medicine" for item in history["items"])
    assert all(item["dosage_snapshot"] == "2 tablets" for item in history["items"])
    pending = next(item for item in history["items"] if item["status"] == "pending")
    assert pending["action_at"] is not None

    for time_range in ("daily", "weekly", "monthly"):
        ranged = client.get(
            HISTORY_URL,
            headers=headers,
            params={"time_range": time_range, "medicine_id": medicine_id},
        )
        assert ranged.status_code == 200
        assert ranged.json()["summary"]["total"] == 3

    missed = client.get(
        HISTORY_URL,
        headers=headers,
        params={
            "time_range": "custom",
            "start_date": scheduled_date,
            "end_date": scheduled_date,
            "status": "missed",
        },
    )
    assert len(missed.json()["items"]) == 1
    assert missed.json()["items"][0]["status"] == "missed"
    assert missed.json()["summary"]["total"] == 3


def test_history_backfills_existing_reminders_and_validates_custom_ranges(
    client: TestClient,
    test_session_local,
) -> None:
    headers = register_and_login(client, "history-backfill@example.com")
    medicine_id = create_medicine(client, headers)
    create_schedule(client, headers, medicine_id)
    with test_session_local() as db:
        assert generate_due_reminders(db) == 1
        reminder = db.query(MedicationDoseReminder).one()
        scheduled_at = reminder.scheduled_at
        if scheduled_at.tzinfo is None:
            scheduled_at = scheduled_at.replace(tzinfo=timezone.utc)
        scheduled_date = scheduled_at.astimezone().date().isoformat()
        history = db.query(MedicationHistory).one()
        db.delete(history)
        db.commit()

    response = client.get(
        HISTORY_URL,
        headers=headers,
        params={
            "time_range": "custom",
            "start_date": scheduled_date,
            "end_date": scheduled_date,
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["summary"]["total"] == 1

    missing_custom_dates = client.get(
        HISTORY_URL,
        headers=headers,
        params={"time_range": "custom"},
    )
    reversed_custom_dates = client.get(
        HISTORY_URL,
        headers=headers,
        params={
            "time_range": "custom",
            "start_date": "2026-12-02",
            "end_date": "2026-12-01",
        },
    )
    assert missing_custom_dates.status_code == 422
    assert reversed_custom_dates.status_code == 422


def test_history_requires_an_authenticated_patient(client: TestClient) -> None:
    assert client.get(HISTORY_URL).status_code == 401
