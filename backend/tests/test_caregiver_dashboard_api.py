from datetime import datetime, time

from fastapi.testclient import TestClient

from app.models.caregiver_assignment import CaregiverAssignment
from app.models.medication_dose_reminder import MedicationDoseReminder
from app.services.reminder_scheduler import generate_due_reminders

DASHBOARD_URL = "/api/v1/caregivers/me/dashboard"


def register_and_login(
    client: TestClient,
    email: str,
    role: str,
) -> tuple[dict[str, object], dict[str, str]]:
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": email.split("@", maxsplit=1)[0].replace("-", " ").title(),
            "password": "a-secure-password",
            "role": role,
        },
    )
    assert registration.status_code == 201, registration.text
    login = client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "a-secure-password"},
    )
    assert login.status_code == 200, login.text
    return registration.json(), {
        "Authorization": f"Bearer {login.json()['access_token']}"
    }


def test_caregiver_dashboard_aggregates_only_assigned_patient_data(
    client: TestClient,
    test_session_local,
) -> None:
    patient, patient_headers = register_and_login(
        client,
        "dashboard-patient@example.com",
        "patient",
    )
    caregiver, caregiver_headers = register_and_login(
        client,
        "dashboard-caregiver@example.com",
        "caregiver",
    )
    _, other_caregiver_headers = register_and_login(
        client,
        "other-caregiver@example.com",
        "caregiver",
    )
    with test_session_local() as db:
        db.add(
            CaregiverAssignment(
                patient_id=patient["id"],
                caregiver_id=caregiver["id"],
            )
        )
        db.commit()

    today = datetime.now().astimezone().date()
    profile_update = client.patch(
        "/api/v1/patients/me/profile",
        headers=patient_headers,
        json={"date_of_birth": "1990-01-01"},
    )
    condition = client.post(
        f"/api/v1/patients/{patient['id']}/health-conditions",
        headers=patient_headers,
        json={"name": "Asthma", "details": "Seasonal"},
    )
    medicine = client.post(
        "/api/v1/patients/me/medicines",
        headers=patient_headers,
        json={
            "medicine_name": "Daily medicine",
            "medicine_type": "tablet",
            "dosage": "10 mg",
            "total_quantity": "3",
            "quantity_unit": "tablet",
            "frequency": "three times daily",
            "start_date": today.isoformat(),
        },
    )
    schedule = client.post(
        "/api/v1/patients/me/medication-schedules",
        headers=patient_headers,
        json={
            "medicine_id": medicine.json()["id"],
            "dosage_per_dose": "1 tablet",
            "frequency": "three_times_daily",
            "scheduled_times": ["00:00", "00:01", "23:59"],
            "start_date": today.isoformat(),
            "repeat_type": "daily",
        },
    )

    assert profile_update.status_code == 200, profile_update.text
    assert condition.status_code == 201, condition.text
    assert medicine.status_code == 201, medicine.text
    assert schedule.status_code == 201, schedule.text

    with test_session_local() as db:
        local_noon = datetime.combine(
            today,
            time(hour=12),
            tzinfo=datetime.now().astimezone().tzinfo,
        )
        assert generate_due_reminders(db, now=local_noon) == 2
        reminders = db.query(MedicationDoseReminder).order_by(
            MedicationDoseReminder.scheduled_at
        ).all()
        reminder_ids = [reminder.id for reminder in reminders]

    assert client.post(
        f"/api/v1/patients/me/reminders/{reminder_ids[0]}/taken",
        headers=patient_headers,
    ).status_code == 200
    assert client.post(
        f"/api/v1/patients/me/reminders/{reminder_ids[1]}/missed",
        headers=patient_headers,
    ).status_code == 200

    dashboard = client.get(DASHBOARD_URL, headers=caregiver_headers)
    assert dashboard.status_code == 200, dashboard.text
    result = dashboard.json()

    assert result["summary"] == {
        "assigned_patients": 1,
        "doses_taken_today": 1,
        "missed_doses_today": 1,
        "total_doses_today": 3,
        "refill_alerts": 1,
    }
    patient_data = result["patients"][0]
    assert patient_data["patient_id"] == patient["id"]
    assert patient_data["full_name"] == "Dashboard Patient"
    assert patient_data["age"] is not None
    assert patient_data["conditions"][0]["name"] == "Asthma"
    assert patient_data["medicines"][0]["medicine_name"] == "Daily medicine"
    assert patient_data["medicines"][0]["remaining_days"] == 2 / 3
    assert patient_data["medicines"][0]["available_quantity"] == 2
    assert patient_data["medicines"][0]["confirmed_consumed_quantity"] == 1
    assert {dose["status"] for dose in result["today_schedules"]} == {
        "taken",
        "missed",
        "pending",
    }
    assert result["refill_alerts"][0]["patient_id"] == patient["id"]
    assert client.get(
        DASHBOARD_URL,
        headers=other_caregiver_headers,
    ).json()["patients"] == []


def test_caregiver_dashboard_requires_caregiver_role(client: TestClient) -> None:
    _, patient_headers = register_and_login(
        client,
        "dashboard-auth-patient@example.com",
        "patient",
    )
    assert client.get(DASHBOARD_URL).status_code == 401
    assert client.get(DASHBOARD_URL, headers=patient_headers).status_code == 403
