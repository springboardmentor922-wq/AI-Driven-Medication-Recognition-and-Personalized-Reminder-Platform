from datetime import date

from fastapi.testclient import TestClient

PREDICTIONS_URL = "/api/v1/patients/me/refill-predictions"


def register_and_login(client: TestClient, email: str) -> dict[str, str]:
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": "Refill Patient",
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


def test_refill_prediction_uses_saved_stock_and_active_schedule(client: TestClient) -> None:
    headers = register_and_login(client, "refill-patient@example.com")
    medicine = client.post(
        "/api/v1/patients/me/medicines",
        headers=headers,
        json={
            "medicine_name": "Test tablets",
            "medicine_type": "tablet",
            "dosage": "10 mg",
            "total_quantity": "16",
            "quantity_unit": "tablet",
            "frequency": "once daily",
            "start_date": date.today().isoformat(),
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
            "start_date": date.today().isoformat(),
            "repeat_type": "daily",
        },
    )
    assert schedule.status_code == 201, schedule.text

    initial = client.get(PREDICTIONS_URL, headers=headers)
    assert initial.status_code == 200, initial.text
    prediction = initial.json()[0]
    assert float(prediction["available_quantity"]) == 16
    assert float(prediction["estimated_daily_consumption"]) == 2
    assert prediction["remaining_days"] == 8
    assert prediction["refill_status"] == "sufficient_stock"
    assert prediction["prescribed_dosage"] == "10 mg"
    assert prediction["expected_daily_consumption"] == "2"
    assert prediction["stock_comparison"] == "comparable"
    assert prediction["dosage_schedules"][0]["prescribed_quantity"] == "2 tablets"
    assert prediction["dosage_schedules"][0]["scheduled_times"] == ["08:00:00"]

    changed_schedule = client.patch(
        f"/api/v1/patients/me/medication-schedules/{schedule.json()['id']}",
        headers=headers,
        json={"dosage_per_dose": "4 tablets"},
    )
    assert changed_schedule.status_code == 200, changed_schedule.text
    after_schedule_change = client.get(PREDICTIONS_URL, headers=headers).json()[0]
    assert float(after_schedule_change["estimated_daily_consumption"]) == 4
    assert after_schedule_change["remaining_days"] == 4
    changed_stock = client.patch(
        f"/api/v1/patients/me/medicines/{medicine.json()['id']}",
        headers=headers,
        json={"total_quantity": "6"},
    )
    assert changed_stock.status_code == 200, changed_stock.text
    changed = client.get(PREDICTIONS_URL, headers=headers).json()[0]
    assert float(changed["available_quantity"]) == 6
    assert changed["remaining_days"] == 1.5
    assert changed["refill_status"] == "refill_required"
    assert changed["estimated_depletion_date"] is not None

    discontinued = client.delete(
        f"/api/v1/patients/me/medicines/{medicine.json()['id']}",
        headers=headers,
    )
    assert discontinued.status_code == 200
    after_discontinue = client.get(PREDICTIONS_URL, headers=headers).json()[0]
    assert after_discontinue["refill_status"] == "discontinued"
    assert after_discontinue["estimated_depletion_date"] is None


def test_refill_prediction_requires_patient_authentication(client: TestClient) -> None:
    assert client.get(PREDICTIONS_URL).status_code == 401
