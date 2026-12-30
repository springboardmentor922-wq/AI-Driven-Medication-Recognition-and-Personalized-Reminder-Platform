from datetime import datetime, time, timedelta, timezone

from fastapi.testclient import TestClient

from app.models.medication_dose_reminder import MedicationDoseReminder
from app.models.medication_history import MedicationHistory
from app.services.medication_history import sync_medication_history

ANALYTICS_URL = "/api/v1/patients/me/medication-history/analytics"
HISTORY_URL = "/api/v1/patients/me/medication-history"


def register_patient(client: TestClient, email: str) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": "Analytics Patient",
            "password": "a-secure-password",
            "role": "patient",
        },
    )
    assert response.status_code == 201, response.text
    login = client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "a-secure-password"},
    )
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def create_schedule(client: TestClient, headers: dict[str, str]) -> tuple[int, int, int]:
    today = datetime.now().astimezone().date()
    medicine = client.post(
        "/api/v1/patients/me/medicines",
        headers=headers,
        json={
            "medicine_name": "Analytics tablets",
            "medicine_type": "tablet",
            "dosage": "10 mg",
            "total_quantity": "30",
            "quantity_unit": "tablet",
            "frequency": "custom",
            "start_date": today.isoformat(),
        },
    )
    assert medicine.status_code == 201, medicine.text
    schedule = client.post(
        "/api/v1/patients/me/medication-schedules",
        headers=headers,
        json={
            "medicine_id": medicine.json()["id"],
            "dosage_per_dose": "1 tablet",
            "frequency": "custom",
            "scheduled_times": ["08:00", "09:00", "10:00", "23:59"],
            "start_date": today.isoformat(),
            "repeat_type": "daily",
        },
    )
    assert schedule.status_code == 201, schedule.text
    return medicine.json()["id"], schedule.json()["id"], medicine.json()["patient_id"]


class FrozenDateTime(datetime):
    frozen: datetime

    @classmethod
    def now(cls, tz=None):
        if tz is None:
            return cls.frozen.replace(tzinfo=None)
        return cls.frozen.astimezone(tz)


def test_daily_analytics_excludes_future_and_counts_postponed_transparently(
    client: TestClient,
    test_session_local,
    monkeypatch,
) -> None:
    headers = register_patient(client, "adherence-analytics@example.com")
    medicine_id, schedule_id, patient_id = create_schedule(client, headers)
    today = datetime.now().astimezone().date()
    FrozenDateTime.frozen = datetime.combine(
        today,
        time(23, 0),
        tzinfo=datetime.now().astimezone().tzinfo,
    )
    monkeypatch.setattr("app.api.routes.medication_history.datetime", FrozenDateTime)

    with test_session_local() as db:
        for hour, status in ((8, "taken"), (9, "missed"), (10, "snoozed"), (23, "pending")):
            scheduled_at = datetime.combine(
                today,
                time(hour, 0) if hour != 23 else time(23, 59),
                tzinfo=FrozenDateTime.frozen.tzinfo,
            ).astimezone(timezone.utc)
            reminder = MedicationDoseReminder(
                patient_id=patient_id,
                medicine_id=medicine_id,
                schedule_id=schedule_id,
                scheduled_at=scheduled_at,
                status=status,
                snooze_count=1 if status == "snoozed" else 0,
                snoozed_until=FrozenDateTime.frozen.astimezone(timezone.utc) + timedelta(minutes=10)
                if status == "snoozed" else None,
                action_at=FrozenDateTime.frozen.astimezone(timezone.utc)
                if status in {"taken", "missed", "snoozed"} else None,
            )
            db.add(reminder)
            db.flush()
            sync_medication_history(db, reminder)
        db.commit()

    result = client.get(
        ANALYTICS_URL,
        headers=headers,
        params={"time_range": "daily"},
    )
    assert result.status_code == 200, result.text
    report = result.json()
    assert report["summary"]["total_scheduled_doses"] == 3
    assert report["summary"]["taken_doses"] == 1
    assert report["summary"]["missed_doses"] == 1
    assert report["summary"]["postponed_doses"] == 1
    assert report["summary"]["pending_doses"] == 0
    assert report["summary"]["postponed_events"] == 1
    assert report["summary"]["adherence_percentage"] == 33.3
    assert report["medicine_analysis"][0]["medicine_id"] == medicine_id
    assert report["missed_by_time_of_day"] == [
        {"label": "Morning", "count": 1},
        {"label": "Afternoon", "count": 0},
        {"label": "Evening", "count": 0},
        {"label": "Night", "count": 0},
    ]
    assert report["trend"][0]["total_scheduled_doses"] == 3
    medicine_summary = report["medicine_analysis"][0]
    assert medicine_summary["total_scheduled_doses"] == 3
    assert medicine_summary["taken_doses"] == 1
    assert medicine_summary["missed_doses"] == 1
    assert medicine_summary["postponed_doses"] == 1
    for period, expected_points in (("weekly", today.weekday() + 1), ("monthly", today.day)):
        ranged = client.get(ANALYTICS_URL, headers=headers, params={"time_range": period})
        assert ranged.status_code == 200, ranged.text
        assert ranged.json()["summary"]["total_scheduled_doses"] == 3
        assert len(ranged.json()["trend"]) == expected_points

    history = client.get(HISTORY_URL, headers=headers, params={"time_range": "daily"}).json()
    assert history["summary"]["postponed"] == 1
    assert history["summary"]["pending"] == 0
    postponed_history = client.get(
        HISTORY_URL,
        headers=headers,
        params={"time_range": "daily", "status": "postponed"},
    ).json()
    assert len(postponed_history["items"]) == 1
    assert postponed_history["items"][0]["postponed"] is True

    with test_session_local() as db:
        postponed = db.query(MedicationDoseReminder).filter_by(status="snoozed").one()
        postponed.status = "taken"
        postponed.action_at = FrozenDateTime.frozen.astimezone(timezone.utc)
        sync_medication_history(db, postponed)
        db.commit()
    completed = client.get(ANALYTICS_URL, headers=headers).json()["summary"]
    assert completed["taken_doses"] == 2
    assert completed["postponed_doses"] == 0
    assert completed["postponed_events"] == 1
    assert completed["adherence_percentage"] == 66.7


def test_weekly_monthly_reports_and_empty_adherence_are_real_data(
    client: TestClient,
) -> None:
    headers = register_patient(client, "adherence-periods@example.com")
    for time_range in ("daily", "weekly", "monthly"):
        response = client.get(ANALYTICS_URL, headers=headers, params={"time_range": time_range})
        assert response.status_code == 200, response.text
        report = response.json()
        assert report["summary"]["total_scheduled_doses"] == 0
        assert report["summary"]["adherence_percentage"] is None
        assert report["medicine_analysis"] == []
        assert all(point["total_scheduled_doses"] == 0 for point in report["trend"])


def test_analytics_requires_patient_and_valid_custom_ranges(client: TestClient) -> None:
    assert client.get(ANALYTICS_URL).status_code == 401
    headers = register_patient(client, "adherence-custom@example.com")
    assert client.get(ANALYTICS_URL, headers=headers, params={"time_range": "custom"}).status_code == 422
    assert client.get(
        ANALYTICS_URL,
        headers=headers,
        params={"time_range": "custom", "start_date": "2026-12-10", "end_date": "2026-12-09"},
    ).status_code == 422
