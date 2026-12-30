from datetime import date

from fastapi.testclient import TestClient

from app.models.caregiver_assignment import CaregiverAssignment

MEDICINE_SCANS_URL = "/api/v1/patients/me/medicine-scans"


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
    assert registration.status_code == 201, registration.text

    login = client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "a-secure-password"},
    )
    assert login.status_code == 200, login.text
    return registration.json(), {
        "Authorization": f"Bearer {login.json()['access_token']}"
    }


def confirmed_scan_payload(
    name: str,
    *,
    dosage: str = "500 mg",
    batch_number: str = "BATCH-123",
) -> dict[str, object]:
    return {
        "medicine": {
            "medicine_name": name,
            "medicine_type": "tablet",
            "dosage": dosage,
            "total_quantity": "30",
            "frequency": "once daily",
            "start_date": date.today().isoformat(),
        },
        "scan_source": "upload",
        "brand_name": "Test Brand",
        "expiry_date": "2028-08-31",
        "batch_number": batch_number,
        "manufacturer": "Test Manufacturer",
        "generic_name": "example ingredient",
        "indications": "Label states it is for test indication.",
    }


def test_confirmed_scans_create_patient_owned_medicines_and_history(
    client: TestClient,
) -> None:
    patient, patient_headers = register_and_login(
        client,
        "scanner-patient@example.com",
        "patient",
    )
    _, other_patient_headers = register_and_login(
        client,
        "other-scanner-patient@example.com",
        "patient",
    )

    saved = client.post(
        MEDICINE_SCANS_URL,
        headers=patient_headers,
        json=confirmed_scan_payload("Confirmed medicine"),
    )
    patient_history = client.get(MEDICINE_SCANS_URL, headers=patient_headers)
    other_history = client.get(MEDICINE_SCANS_URL, headers=other_patient_headers)
    patient_medicines = client.get(
        "/api/v1/patients/me/medicines",
        headers=patient_headers,
    )

    assert saved.status_code == 201, saved.text
    assert saved.json()["medicine"]["patient_id"] == patient["id"]
    assert saved.json()["scan"]["medicine_name_snapshot"] == "Confirmed medicine"
    assert saved.json()["scan"]["batch_number"] == "BATCH-123"
    assert saved.json()["scan"]["generic_name"] == "example ingredient"
    assert saved.json()["scan"]["indications"] == "Label states it is for test indication."
    assert float(saved.json()["scan"]["total_quantity"]) == 30
    assert len(patient_history.json()) == 1
    assert other_history.json() == []
    assert [item["id"] for item in patient_medicines.json()] == [
        saved.json()["medicine"]["id"]
    ]


def test_ocr_extraction_endpoint_returns_each_medicine_without_guessing_frequency(
    client: TestClient,
) -> None:
    _, headers = register_and_login(
        client,
        "scanner-ocr@example.com",
        "patient",
    )
    extracted = client.post(
        f"{MEDICINE_SCANS_URL}/extract",
        headers=headers,
        json={
            "raw_text": "\n".join(
                (
                    "1. Amlodipine 5 mg tablet - Take 1 tablet once daily at 08:00 AM",
                    "2. Metformin 500 mg tablet - Take 1 tablet twice daily at 08:00 PM",
                )
            )
        },
    )

    assert extracted.status_code == 200, extracted.text
    medicines = extracted.json()["medicines"]
    assert len(medicines) == 2
    assert medicines[0]["fields"]["medicine_name"] == "Amlodipine"
    assert medicines[0]["fields"]["frequency"] == "once daily"
    assert medicines[1]["fields"]["medicine_name"] == "Metformin"
    assert medicines[1]["fields"]["frequency"] == "twice daily"


def test_duplicate_scan_requires_an_explicit_save_choice(
    client: TestClient,
) -> None:
    _, headers = register_and_login(
        client,
        "scanner-duplicate@example.com",
        "patient",
    )
    first = client.post(
        MEDICINE_SCANS_URL,
        headers=headers,
        json=confirmed_scan_payload("Same medicine"),
    )
    duplicate_payload = confirmed_scan_payload(
        "Same medicine",
        batch_number="BATCH-456",
    )
    duplicate = client.post(
        MEDICINE_SCANS_URL,
        headers=headers,
        json=duplicate_payload,
    )
    history_after_duplicate = client.get(MEDICINE_SCANS_URL, headers=headers)

    attach_payload = {
        **duplicate_payload,
        "existing_medicine_id": first.json()["medicine"]["id"],
    }
    attached = client.post(
        MEDICINE_SCANS_URL,
        headers=headers,
        json=attach_payload,
    )
    separate = client.post(
        MEDICINE_SCANS_URL,
        headers=headers,
        json={**duplicate_payload, "allow_duplicate": True},
    )

    assert first.status_code == 201, first.text
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["duplicate_detected"] is True
    assert duplicate.json()["scan"] is None
    assert len(history_after_duplicate.json()) == 1
    assert attached.status_code == 201, attached.text
    assert attached.json()["medicine"]["id"] == first.json()["medicine"]["id"]
    assert attached.json()["scan"]["batch_number"] == "BATCH-456"
    assert separate.status_code == 201, separate.text
    assert separate.json()["medicine"]["id"] != first.json()["medicine"]["id"]


def test_scanner_access_is_patient_only_and_caregiver_data_is_assignment_scoped(
    client: TestClient,
    test_session_local,
) -> None:
    patient, patient_headers = register_and_login(
        client,
        "assigned-scan-patient@example.com",
        "patient",
    )
    other_patient, other_patient_headers = register_and_login(
        client,
        "unassigned-scan-patient@example.com",
        "patient",
    )
    caregiver, caregiver_headers = register_and_login(
        client,
        "assigned-scan-caregiver@example.com",
        "caregiver",
    )
    _, unrelated_caregiver_headers = register_and_login(
        client,
        "unrelated-scan-caregiver@example.com",
        "caregiver",
    )
    patient_scan = client.post(
        MEDICINE_SCANS_URL,
        headers=patient_headers,
        json=confirmed_scan_payload("Assigned scan"),
    )
    other_scan = client.post(
        MEDICINE_SCANS_URL,
        headers=other_patient_headers,
        json=confirmed_scan_payload("Unassigned scan"),
    )
    with test_session_local() as db:
        db.add(
            CaregiverAssignment(
                patient_id=patient["id"],
                caregiver_id=caregiver["id"],
            )
        )
        db.commit()

    assigned_dashboard = client.get(
        "/api/v1/caregivers/me/dashboard",
        headers=caregiver_headers,
    )
    unrelated_dashboard = client.get(
        "/api/v1/caregivers/me/dashboard",
        headers=unrelated_caregiver_headers,
    )
    caregiver_scan_list = client.get(MEDICINE_SCANS_URL, headers=caregiver_headers)
    foreign_medicine_scan = client.post(
        MEDICINE_SCANS_URL,
        headers=other_patient_headers,
        json={
            **confirmed_scan_payload("Assigned scan"),
            "existing_medicine_id": patient_scan.json()["medicine"]["id"],
        },
    )

    assert patient_scan.status_code == 201, patient_scan.text
    assert other_scan.status_code == 201, other_scan.text
    assigned_medicines = assigned_dashboard.json()["patients"][0]["medicines"]
    assert assigned_medicines[0]["scan_history"][0]["batch_number"] == "BATCH-123"
    assert unrelated_dashboard.json()["patients"] == []
    assert caregiver_scan_list.status_code == 403
    assert foreign_medicine_scan.status_code == 403
