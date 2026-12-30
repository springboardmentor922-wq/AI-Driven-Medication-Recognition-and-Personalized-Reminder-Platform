from fastapi.testclient import TestClient

MEDICINES_URL = "/api/v1/patients/me/medicines"


def register_and_login(
    client: TestClient,
    email: str,
    role: str,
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


def medicine_payload(name: str) -> dict[str, object]:
    return {
        "medicine_name": name,
        "medicine_type": "tablet",
        "dosage": "10 mg",
        "total_quantity": "30",
        "frequency": "once daily",
        "start_date": "2026-12-01",
    }


def test_patient_can_create_and_list_only_their_medicines(
    client: TestClient,
) -> None:
    first_patient, first_headers = register_and_login(
        client,
        "first-patient@example.com",
        "patient",
    )
    second_patient, second_headers = register_and_login(
        client,
        "second-patient@example.com",
        "patient",
    )

    created = client.post(
        MEDICINES_URL,
        headers=first_headers,
        json=medicine_payload("First patient's medicine"),
    )
    other_created = client.post(
        MEDICINES_URL,
        headers=second_headers,
        json=medicine_payload("Second patient's medicine"),
    )
    first_list = client.get(MEDICINES_URL, headers=first_headers)
    second_list = client.get(MEDICINES_URL, headers=second_headers)

    assert created.status_code == 201
    assert created.json()["patient_id"] == first_patient["id"]
    assert created.json()["medicine_name"] == "First patient's medicine"
    assert other_created.status_code == 201
    assert first_list.status_code == 200
    assert [item["medicine_name"] for item in first_list.json()] == [
        "First patient's medicine"
    ]
    assert second_list.status_code == 200
    assert [item["medicine_name"] for item in second_list.json()] == [
        "Second patient's medicine"
    ]


def test_medicine_endpoints_require_an_authenticated_patient(
    client: TestClient,
) -> None:
    _, caregiver_headers = register_and_login(
        client,
        "caregiver@example.com",
        "caregiver",
    )

    unauthenticated = client.get(MEDICINES_URL)
    forbidden_list = client.get(MEDICINES_URL, headers=caregiver_headers)
    forbidden_create = client.post(
        MEDICINES_URL,
        headers=caregiver_headers,
        json=medicine_payload("Not allowed"),
    )

    assert unauthenticated.status_code == 401
    assert forbidden_list.status_code == 403
    assert forbidden_create.status_code == 403


def test_get_medicine_returns_not_found_or_forbidden_by_ownership(
    client: TestClient,
) -> None:
    _, first_headers = register_and_login(
        client,
        "first-patient@example.com",
        "patient",
    )
    _, second_headers = register_and_login(
        client,
        "second-patient@example.com",
        "patient",
    )
    created = client.post(
        MEDICINES_URL,
        headers=first_headers,
        json=medicine_payload("Patient one's medicine"),
    )
    medicine_id = created.json()["id"]

    owned = client.get(f"{MEDICINES_URL}/{medicine_id}", headers=first_headers)
    not_owned = client.get(f"{MEDICINES_URL}/{medicine_id}", headers=second_headers)
    missing = client.get(f"{MEDICINES_URL}/999999", headers=first_headers)

    assert owned.status_code == 200
    assert owned.json()["id"] == medicine_id
    assert not_owned.status_code == 403
    assert missing.status_code == 404


def test_patch_and_delete_update_a_medicine_without_removing_it(
    client: TestClient,
) -> None:
    _, headers = register_and_login(
        client,
        "patient@example.com",
        "patient",
    )
    payload = medicine_payload("Original name")
    payload["end_date"] = "2026-12-10"
    created = client.post(MEDICINES_URL, headers=headers, json=payload)
    medicine_id = created.json()["id"]

    updated = client.patch(
        f"{MEDICINES_URL}/{medicine_id}",
        headers=headers,
        json={"medicine_name": "Updated name"},
    )
    invalid_date_update = client.patch(
        f"{MEDICINES_URL}/{medicine_id}",
        headers=headers,
        json={"start_date": "2026-12-11"},
    )
    discontinued = client.delete(
        f"{MEDICINES_URL}/{medicine_id}",
        headers=headers,
    )
    saved = client.get(f"{MEDICINES_URL}/{medicine_id}", headers=headers)

    assert updated.status_code == 200
    assert updated.json()["medicine_name"] == "Updated name"
    assert invalid_date_update.status_code == 422
    assert discontinued.status_code == 200
    assert discontinued.json()["is_active"] is False
    assert saved.status_code == 200
    assert saved.json()["is_active"] is False


def test_calendar_sync_follows_medicine_name_changes_and_discontinuation(
    client: TestClient,
    monkeypatch,
) -> None:
    _, headers = register_and_login(
        client,
        "calendar-sync@example.com",
        "patient",
    )
    created = client.post(
        MEDICINES_URL,
        headers=headers,
        json=medicine_payload("Original name"),
    )
    sync_calls = []
    monkeypatch.setattr(
        "app.api.routes.medicines.sync_medicine_schedules",
        lambda db, medicine: sync_calls.append(
            (medicine.id, medicine.medicine_name, medicine.is_active)
        ),
    )

    updated = client.patch(
        f"{MEDICINES_URL}/{created.json()['id']}",
        headers=headers,
        json={"medicine_name": "Updated name"},
    )
    discontinued = client.delete(
        f"{MEDICINES_URL}/{created.json()['id']}",
        headers=headers,
    )

    assert updated.status_code == 200
    assert discontinued.status_code == 200
    assert sync_calls == [
        (created.json()["id"], "Updated name", True),
        (created.json()["id"], "Updated name", False),
    ]


def test_list_searches_by_name_and_filters_active_status(
    client: TestClient,
) -> None:
    _, headers = register_and_login(client, "patient@example.com", "patient")
    client.post(
        MEDICINES_URL,
        headers=headers,
        json=medicine_payload("Aspirin"),
    )
    discontinued_payload = medicine_payload("Aspirin discontinued")
    discontinued_payload["is_active"] = False
    client.post(
        MEDICINES_URL,
        headers=headers,
        json=discontinued_payload,
    )
    client.post(
        MEDICINES_URL,
        headers=headers,
        json=medicine_payload("Other medicine"),
    )

    name_matches = client.get(
        MEDICINES_URL,
        headers=headers,
        params={"medicine_name": "aspirin"},
    )
    discontinued_matches = client.get(
        MEDICINES_URL,
        headers=headers,
        params={"is_active": "false"},
    )
    combined_matches = client.get(
        MEDICINES_URL,
        headers=headers,
        params={"medicine_name": "aspirin", "is_active": "false"},
    )

    assert name_matches.status_code == 200
    assert len(name_matches.json()) == 2
    assert discontinued_matches.status_code == 200
    assert [item["medicine_name"] for item in discontinued_matches.json()] == [
        "Aspirin discontinued"
    ]
    assert combined_matches.status_code == 200
    assert [item["medicine_name"] for item in combined_matches.json()] == [
        "Aspirin discontinued"
    ]


def test_deleting_linked_health_condition_clears_medicine_reference(
    client: TestClient,
) -> None:
    patient, headers = register_and_login(client, "condition-link@example.com", "patient")
    condition = client.post(
        f"/api/v1/patients/{patient['id']}/health-conditions",
        headers=headers,
        json={"name": "Hypertension"},
    )
    assert condition.status_code == 201
    condition_id = condition.json()["id"]

    payload = medicine_payload("Lisinopril")
    payload["health_condition"] = condition_id
    created_medicine = client.post(MEDICINES_URL, headers=headers, json=payload)
    assert created_medicine.status_code == 201
    assert created_medicine.json()["health_condition"] == condition_id

    deleted_condition = client.delete(
        f"/api/v1/patients/{patient['id']}/health-conditions/{condition_id}",
        headers=headers,
    )
    assert deleted_condition.status_code == 204

    fetched_medicine = client.get(
        f"{MEDICINES_URL}/{created_medicine.json()['id']}",
        headers=headers,
    )
    assert fetched_medicine.status_code == 200
    assert fetched_medicine.json()["health_condition"] is None
