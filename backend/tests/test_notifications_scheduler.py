from datetime import date, timedelta
import uuid
import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def notif_user(client: TestClient):
    uid = uuid.uuid4().hex[:8]
    email = f"sched_patient_{uid}@test.com"
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123!",
            "role": "PATIENT",
            "full_name": "Scheduler Tester",
            "contact_number": "+919999988888",
        },
    )
    assert res.status_code == 201
    return {
        "user_id": res.json()["user_id"],
        "headers": {"Authorization": f"Bearer {res.json()['access_token']}"},
    }


def test_01_channel_status_and_multi_channel_send(client: TestClient, notif_user: dict):
    headers = notif_user["headers"]

    # Register an FCM device token
    tok_res = client.post(
        "/api/v1/notifications/token",
        json={"fcm_token": "fcm_test_token_001", "device_type": "web"},
        headers=headers,
    )
    assert tok_res.status_code == 201

    status_res = client.get("/api/v1/notifications/channels/status", headers=headers)
    assert status_res.status_code == 200
    sdata = status_res.json()
    assert sdata["push_enabled"] is True
    assert sdata["registered_devices"] >= 1
    assert sdata["scheduler_enabled"] is True

    # Dispatch a Prescription Expiry notification manually
    send_res = client.post(
        "/api/v1/notifications/send",
        json={
            "notification_type": "Prescription Expiry",
            "title": "Renewal Needed: Atorvastatin",
            "body": "Prescription expires in 2 days.",
            "channels": ["push", "email"],
        },
        headers=headers,
    )
    assert send_res.status_code == 201
    assert send_res.json()["notification_type"] == "Prescription Expiry"
    assert send_res.json()["status"] == "DELIVERED"


def test_02_scheduler_detects_due_expiry_and_low_stock_with_dedup(client: TestClient, notif_user: dict):
    headers = notif_user["headers"]
    expiring_soon = (date.today() + timedelta(days=2)).isoformat()

    # Create a medicine that has: due schedule ('00:00' <= now), low stock (2 <= 5), and expires in 2 days
    med_res = client.post(
        "/api/v1/medicines",
        json={
            "name": "ExpiringMed",
            "dosage": "250 mg",
            "form": "Tablet",
            "disease_category": "Cardiac",
            "current_stock": 2,
            "low_stock_threshold": 5,
            "end_date": expiring_soon,
            "schedule_times": ["00:00"],
        },
        headers=headers,
    )
    assert med_res.status_code == 201

    # First scheduler sweep dispatches expiry + refill alerts (and due reminder outside quiet hours)
    run1 = client.post("/api/v1/notifications/run-scheduler", headers=headers)
    assert run1.status_code == 200
    d1 = run1.json()
    assert d1["expiry_alerts_sent"] >= 1
    assert d1["refill_alerts_sent"] >= 1
    assert d1["total_sent"] >= 2

    # Second sweep on the same day must deduplicate identical alerts (0 new duplicate alerts)
    run2 = client.post("/api/v1/notifications/run-scheduler", headers=headers)
    assert run2.status_code == 200
    assert run2.json()["total_sent"] == 0

    # Verify logs contain the Prescription Expiry and Low Stock alerts
    hist = client.get("/api/v1/notifications/history", headers=headers).json()
    titles = [n["title"] for n in hist["notifications"]]
    assert any("Prescription Expiry: ExpiringMed" in t for t in titles)
    assert any("Low Stock Refill Alert: ExpiringMed" in t for t in titles)
