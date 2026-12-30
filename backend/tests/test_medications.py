from fastapi.testclient import TestClient


def test_medication_and_reminder_routes_report_missing_schema(
    client: TestClient,
) -> None:
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": "patient@example.com",
            "full_name": "Test Patient",
            "password": "a-secure-password",
            "role": "patient",
        },
    )
    assert registration.status_code == 201
    patient_id = registration.json()["id"]
    headers = {
        "Authorization": f"Bearer "
        + client.post(
            "/api/v1/auth/login",
            data={
                "username": "patient@example.com",
                "password": "a-secure-password",
            },
        ).json()["access_token"]
    }

    medications = client.get(
        f"/api/v1/patients/{patient_id}/medications",
        headers=headers,
    )
    reminders = client.get(
        f"/api/v1/patients/{patient_id}/medications/1/reminders",
        headers=headers,
    )

    assert medications.status_code == 501
    assert reminders.status_code == 501
    assert "no medication tables" in medications.json()["detail"]
