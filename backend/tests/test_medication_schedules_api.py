from fastapi.testclient import TestClient

MEDICINES_URL = "/api/v1/patients/me/medicines"
SCHEDULES_URL = "/api/v1/patients/me/medication-schedules"


def register_and_login(
    client: TestClient,
    email: str,
    role: str = "patient",
) -> tuple[dict[str, object], dict[str, str]]:
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": email.split("@", maxsplit=1)[0].title(),
            "password": "a-secure-password",
            "role": role,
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


def create_medicine(client: TestClient, headers: dict[str, str], name: str) -> int:
    response = client.post(
        MEDICINES_URL,
        headers=headers,
        json={
            "medicine_name": name,
            "medicine_type": "tablet",
            "dosage": "10 mg",
            "total_quantity": "30",
            "frequency": "once daily",
            "start_date": "2026-12-01",
        },
    )
    assert response.status_code == 201
    return response.json()["id"]


def schedule_payload(medicine_id: int) -> dict[str, object]:
    return {
        "medicine_id": medicine_id,
        "dosage_per_dose": "1 tablet",
        "frequency": "twice",
        "scheduled_times": ["08:00", "20:00"],
        "start_date": "2026-12-01",
        "repeat_type": "daily",
    }


def test_create_schedule_checks_medicine_existence_and_ownership(
    client: TestClient,
) -> None:
    first_patient, first_headers = register_and_login(client, "first@example.com")
    _, second_headers = register_and_login(client, "second@example.com")
    owned_medicine_id = create_medicine(client, first_headers, "Owned medicine")
    other_medicine_id = create_medicine(client, second_headers, "Other medicine")

    missing_medicine = client.post(
        SCHEDULES_URL,
        headers=first_headers,
        json=schedule_payload(999999),
    )
    other_patient_medicine = client.post(
        SCHEDULES_URL,
        headers=first_headers,
        json=schedule_payload(other_medicine_id),
    )
    created = client.post(
        SCHEDULES_URL,
        headers=first_headers,
        json=schedule_payload(owned_medicine_id),
    )

    assert missing_medicine.status_code == 404
    assert other_patient_medicine.status_code == 403
    assert created.status_code == 201
    assert created.json()["patient_id"] == first_patient["id"]
    assert created.json()["medicine_id"] == owned_medicine_id
    assert created.json()["scheduled_times"] == ["08:00:00", "20:00:00"]


def test_active_schedule_requires_an_active_owned_medicine(
    client: TestClient,
) -> None:
    _, headers = register_and_login(client, "inactive-medicine@example.com")
    medicine_id = create_medicine(client, headers, "Discontinued medicine")
    existing_schedule = client.post(
        SCHEDULES_URL,
        headers=headers,
        json=schedule_payload(medicine_id),
    )
    discontinued = client.delete(
        f"{MEDICINES_URL}/{medicine_id}",
        headers=headers,
    )
    schedule = client.post(
        SCHEDULES_URL,
        headers=headers,
        json=schedule_payload(medicine_id),
    )
    existing_schedule_edit = client.patch(
        f"{SCHEDULES_URL}/{existing_schedule.json()['id']}",
        headers=headers,
        json={"dosage_per_dose": "2 tablets"},
    )
    inactive_schedule = client.patch(
        f"{SCHEDULES_URL}/{existing_schedule.json()['id']}",
        headers=headers,
        json={"is_active": False},
    )

    assert existing_schedule.status_code == 201
    assert discontinued.status_code == 200
    assert discontinued.json()["is_active"] is False
    assert schedule.status_code == 409
    assert existing_schedule_edit.status_code == 409
    assert inactive_schedule.status_code == 200
    assert inactive_schedule.json()["is_active"] is False


def test_list_schedules_is_patient_scoped_and_supports_filters(
    client: TestClient,
) -> None:
    _, first_headers = register_and_login(client, "first@example.com")
    _, second_headers = register_and_login(client, "second@example.com")
    first_medicine_id = create_medicine(client, first_headers, "First medicine")
    second_medicine_id = create_medicine(client, first_headers, "Second medicine")
    other_medicine_id = create_medicine(client, second_headers, "Other patient medicine")
    first_schedule = client.post(
        SCHEDULES_URL,
        headers=first_headers,
        json=schedule_payload(first_medicine_id),
    )
    second_schedule = client.post(
        SCHEDULES_URL,
        headers=first_headers,
        json=schedule_payload(second_medicine_id),
    )
    other_schedule = client.post(
        SCHEDULES_URL,
        headers=second_headers,
        json=schedule_payload(other_medicine_id),
    )
    assert first_schedule.status_code == 201
    assert second_schedule.status_code == 201
    assert other_schedule.status_code == 201

    all_first_schedules = client.get(SCHEDULES_URL, headers=first_headers)
    medicine_filter = client.get(
        SCHEDULES_URL,
        headers=first_headers,
        params={"medicine_id": second_medicine_id},
    )
    invalid_medicine_filter = client.get(
        SCHEDULES_URL,
        headers=first_headers,
        params={"medicine_id": other_medicine_id},
    )

    assert all_first_schedules.status_code == 200
    assert len(all_first_schedules.json()) == 2
    assert medicine_filter.status_code == 200
    assert [item["medicine_id"] for item in medicine_filter.json()] == [
        second_medicine_id
    ]
    assert invalid_medicine_filter.status_code == 200
    assert invalid_medicine_filter.json() == []


def test_update_validates_merged_schedule_and_delete_deactivates(
    client: TestClient,
) -> None:
    _, headers = register_and_login(client, "patient@example.com")
    medicine_id = create_medicine(client, headers, "Patient medicine")
    created = client.post(
        SCHEDULES_URL,
        headers=headers,
        json=schedule_payload(medicine_id),
    )
    schedule_id = created.json()["id"]

    invalid_partial_update = client.patch(
        f"{SCHEDULES_URL}/{schedule_id}",
        headers=headers,
        json={"frequency": "once"},
    )
    updated = client.patch(
        f"{SCHEDULES_URL}/{schedule_id}",
        headers=headers,
        json={"frequency": "once", "scheduled_times": ["09:00"]},
    )
    deactivated = client.delete(
        f"{SCHEDULES_URL}/{schedule_id}",
        headers=headers,
    )
    inactive_schedules = client.get(
        SCHEDULES_URL,
        headers=headers,
        params={"is_active": "false"},
    )

    assert invalid_partial_update.status_code == 422
    assert updated.status_code == 200
    assert updated.json()["frequency"] == "once"
    assert updated.json()["scheduled_times"] == ["09:00:00"]
    assert deactivated.status_code == 200
    assert deactivated.json()["is_active"] is False
    assert [item["id"] for item in inactive_schedules.json()] == [schedule_id]


def test_get_and_update_schedule_enforce_ownership_and_authentication(
    client: TestClient,
) -> None:
    _, first_headers = register_and_login(client, "first@example.com")
    _, second_headers = register_and_login(client, "second@example.com")
    medicine_id = create_medicine(client, first_headers, "Patient medicine")
    created = client.post(
        SCHEDULES_URL,
        headers=first_headers,
        json=schedule_payload(medicine_id),
    )
    schedule_id = created.json()["id"]

    owned = client.get(f"{SCHEDULES_URL}/{schedule_id}", headers=first_headers)
    other_patient = client.get(
        f"{SCHEDULES_URL}/{schedule_id}",
        headers=second_headers,
    )
    missing = client.get(f"{SCHEDULES_URL}/999999", headers=first_headers)
    unauthenticated = client.get(SCHEDULES_URL)

    assert owned.status_code == 200
    assert other_patient.status_code == 403
    assert missing.status_code == 404
    assert unauthenticated.status_code == 401
