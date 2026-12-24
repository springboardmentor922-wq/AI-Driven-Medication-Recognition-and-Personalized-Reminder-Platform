from datetime import datetime, date, timedelta
import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def auth_headers(client: TestClient):
    """Register and login a dedicated Milestone 2 patient."""
    email = f"m2_patient_{datetime.utcnow().timestamp()}@test.com"
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123!",
            "full_name": "Milestone2 Patient",
            "role": "PATIENT",
        },
    )
    assert reg_resp.status_code == 201
    token = reg_resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def other_patient_headers(client: TestClient):
    """Register and login an unrelated patient for authorization tests."""
    email = f"unauth_patient_{datetime.utcnow().timestamp()}@test.com"
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123!",
            "full_name": "Unauth Patient",
            "role": "PATIENT",
        },
    )
    assert reg_resp.status_code == 201
    token = reg_resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ------------------------------------------------------------------------------
# Test 1, 2, 3: Medicine Management CRUD, Search, and Status/Condition Filters
# ------------------------------------------------------------------------------

def test_01_create_medicine_with_milestone2_fields(client: TestClient, auth_headers: dict):
    resp = client.post(
        "/api/v1/medicines",
        json={
            "name": "Metformin XR",
            "dosage": "1000 mg",
            "form": "Tablet",
            "disease_category": "Diabetes",
            "health_condition": "Type 2 Diabetes Mellitus",
            "frequency": "Twice daily",
            "meal_relation": "After Meal",
            "current_stock": 60,
            "low_stock_threshold": 10,
            "start_date": "2026-05-01",
            "end_date": "2026-08-01",
            "instructions": "Take with evening meal and full glass of water.",
            "schedule_times": ["08:00", "20:00"],
        },
        headers=auth_headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Metformin XR"
    assert data["health_condition"] == "Type 2 Diabetes Mellitus"
    assert data["current_stock"] == 60
    assert data["is_active"] is True
    assert len(data["schedules"]) == 2


def test_02_search_and_filter_medicines(client: TestClient, auth_headers: dict):
    # Add Metformin XR
    client.post(
        "/api/v1/medicines",
        json={
            "name": "Metformin 500mg",
            "dosage": "500 mg",
            "form": "Tablet",
            "disease_category": "Diabetes",
            "health_condition": "Type 2 Diabetes",
            "frequency": "Once daily",
            "current_stock": 30,
            "schedule_times": ["08:00"],
        },
        headers=auth_headers,
    )

    # Add Amlodipine
    client.post(
        "/api/v1/medicines",
        json={
            "name": "Amlodipine Besylate",
            "dosage": "5 mg",
            "form": "Tablet",
            "disease_category": "Hypertension",
            "health_condition": "High Blood Pressure",
            "frequency": "Once daily",
            "current_stock": 30,
            "schedule_times": ["14:00"],
        },
        headers=auth_headers,
    )

    # Search by name "Amlodipine"
    search_resp = client.get("/api/v1/medicines?search=Amlodipine", headers=auth_headers)
    assert search_resp.status_code == 200
    res = search_resp.json()
    assert len(res) == 1
    assert "Amlodipine" in res[0]["name"]

    # Filter by condition "Diabetes"
    cond_resp = client.get("/api/v1/medicines?disease=Diabetes", headers=auth_headers)
    assert cond_resp.status_code == 200
    assert any("Metformin" in m["name"] for m in cond_resp.json())


def test_03_edit_and_discontinue_medicine(client: TestClient, auth_headers: dict):
    create_resp = client.post(
        "/api/v1/medicines",
        json={
            "name": "Temporary Atorvastatin",
            "dosage": "20 mg",
            "form": "Tablet",
            "current_stock": 20,
            "schedule_times": ["21:00"],
        },
        headers=auth_headers,
    )
    med_id = create_resp.json()["id"]

    # Update dosage and stock
    update_resp = client.put(
        f"/api/v1/medicines/{med_id}",
        json={"dosage": "40 mg", "current_stock": 25, "health_condition": "Hyperlipidemia"},
        headers=auth_headers,
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["dosage"] == "40 mg"
    assert update_resp.json()["health_condition"] == "Hyperlipidemia"

    # Delete / Discontinue
    del_resp = client.delete(f"/api/v1/medicines/{med_id}", headers=auth_headers)
    assert del_resp.status_code == 204

    # Verify filtered under discontinued
    disc_resp = client.get("/api/v1/medicines?status_filter=discontinued", headers=auth_headers)
    assert disc_resp.status_code == 200
    disc_ids = [m["id"] for m in disc_resp.json()]
    assert med_id in disc_ids


# ------------------------------------------------------------------------------
# Test 4: Dosage Scheduling Module (CRUD & Categorization)
# ------------------------------------------------------------------------------

def test_04_dosage_scheduling_crud_and_periods(client: TestClient, auth_headers: dict):
    # Create test medicine
    med_resp = client.post(
        "/api/v1/medicines",
        json={
            "name": "Scheduling Test Med",
            "dosage": "250 mg",
            "form": "Tablet",
            "current_stock": 30,
            "schedule_times": ["08:00"],
        },
        headers=auth_headers,
    )
    assert med_resp.status_code == 201
    target_med_id = med_resp.json()["id"]

    # Create Afternoon dose at 14:00
    sched_resp = client.post(
        "/api/v1/medicines/schedules",
        json={
            "medicine_id": target_med_id,
            "time_str": "14:00",
            "dosage": "250 mg",
            "frequency": "Daily",
            "repeat_days": "Daily",
            "label": "Afternoon Dose",
        },
        headers=auth_headers,
    )
    assert sched_resp.status_code == 201
    sched_data = sched_resp.json()
    assert sched_data["time_period"] == "Afternoon"
    assert sched_data["time_str"] == "14:00"
    sched_id = sched_data["id"]

    # Retrieve all schedules grouped
    all_schedules = client.get("/api/v1/medicines/schedules/all", headers=auth_headers)
    assert all_schedules.status_code == 200
    s_list = all_schedules.json()
    assert any(s["id"] == sched_id for s in s_list)

    # Filter by period "Afternoon"
    afternoon_schedules = client.get("/api/v1/medicines/schedules/all?period=Afternoon", headers=auth_headers)
    assert afternoon_schedules.status_code == 200
    for s in afternoon_schedules.json():
        assert s["time_period"] == "Afternoon"

    # Update schedule timing to Night (21:00)
    put_sched = client.put(
        f"/api/v1/medicines/schedules/{sched_id}",
        json={"time_str": "21:00", "label": "Night Dose"},
        headers=auth_headers,
    )
    assert put_sched.status_code == 200
    assert put_sched.json()["time_period"] == "Night"

    # Delete schedule
    del_sched = client.delete(f"/api/v1/medicines/schedules/{sched_id}", headers=auth_headers)
    assert del_sched.status_code == 204


# ------------------------------------------------------------------------------
# Test 5, 6, 7: Smart Reminder Actions (Taken, Missed, Snooze) & Due List
# ------------------------------------------------------------------------------

def test_05_smart_reminder_due_and_taken_action(client: TestClient, auth_headers: dict):
    med_resp = client.post(
        "/api/v1/medicines",
        json={
            "name": "Vitamin C Booster",
            "dosage": "500 mg",
            "form": "Tablet",
            "current_stock": 20,
            "schedule_times": ["01:00"],
        },
        headers=auth_headers,
    )
    med_id = med_resp.json()["id"]

    # Check due reminders
    due_resp = client.get("/api/v1/medicines/reminders/due", headers=auth_headers)
    assert due_resp.status_code == 200
    due_items = due_resp.json()
    assert any(d["medicine_id"] == med_id for d in due_items)

    # Action: TAKEN
    action_resp = client.post(
        "/api/v1/medicines/doses/action",
        json={
            "medicine_id": med_id,
            "scheduled_time": "01:00",
            "action": "TAKEN",
            "notes": "Taken with warm water",
        },
        headers=auth_headers,
    )
    assert action_resp.status_code == 200
    summary = action_resp.json()
    assert summary["taken_doses"] >= 1

    # Verify stock decremented from 20 -> 19
    med_detail = client.get(f"/api/v1/medicines/{med_id}", headers=auth_headers).json()
    assert med_detail["current_stock"] == 19

    # Verify no longer appears in due list (prevents duplicates)
    due_after_taken = client.get("/api/v1/medicines/reminders/due", headers=auth_headers).json()
    assert not any(d["medicine_id"] == med_id and d["scheduled_time"] == "01:00" for d in due_after_taken)


def test_06_smart_reminder_missed_action(client: TestClient, auth_headers: dict):
    med_resp = client.post(
        "/api/v1/medicines",
        json={
            "name": "Evening Zinc",
            "dosage": "50 mg",
            "form": "Capsule",
            "current_stock": 15,
            "schedule_times": ["02:00"],
        },
        headers=auth_headers,
    )
    med_id = med_resp.json()["id"]

    # Action: MISSED
    action_resp = client.post(
        "/api/v1/medicines/doses/action",
        json={
            "medicine_id": med_id,
            "scheduled_time": "02:00",
            "action": "MISSED",
            "notes": "Patient was asleep",
        },
        headers=auth_headers,
    )
    assert action_resp.status_code == 200
    summary = action_resp.json()
    assert summary["missed_doses"] >= 1

    # Stock should NOT decrement for MISSED dose
    med_detail = client.get(f"/api/v1/medicines/{med_id}", headers=auth_headers).json()
    assert med_detail["current_stock"] == 15


def test_07_smart_reminder_snooze_action(client: TestClient, auth_headers: dict):
    med_resp = client.post(
        "/api/v1/medicines",
        json={
            "name": "Calcium D3",
            "dosage": "250 mg",
            "form": "Tablet",
            "current_stock": 30,
            "schedule_times": ["03:00"],
        },
        headers=auth_headers,
    )
    med_id = med_resp.json()["id"]

    # Action: SNOOZED (snooze for 15 minutes)
    action_resp = client.post(
        "/api/v1/medicines/doses/action",
        json={
            "medicine_id": med_id,
            "scheduled_time": "03:00",
            "action": "SNOOZED",
            "snooze_minutes": 15,
        },
        headers=auth_headers,
    )
    assert action_resp.status_code == 200
    summary = action_resp.json()
    assert summary["snoozed_doses"] >= 1

    # Item in timeline should show SNOOZED and snooze_count >= 1
    snoozed_item = next((item for item in summary["timeline"] if item["medicine_id"] == med_id), None)
    assert snoozed_item is not None
    assert snoozed_item["status"] == "SNOOZED"
    assert snoozed_item["snooze_count"] >= 1


# ------------------------------------------------------------------------------
# Test 8: Push Notification Module (Token, Send, History)
# ------------------------------------------------------------------------------

def test_08_push_notification_flow(client: TestClient, auth_headers: dict):
    # 1. Register Token
    token_resp = client.post(
        "/api/v1/notifications/token",
        json={"fcm_token": "fcm_test_device_token_abc_123", "device_type": "web"},
        headers=auth_headers,
    )
    assert token_resp.status_code == 201
    assert token_resp.json()["fcm_token"] == "fcm_test_device_token_abc_123"

    # 2. Get active token
    get_token = client.get("/api/v1/notifications/token", headers=auth_headers)
    assert get_token.status_code == 200
    assert get_token.json()["fcm_token"] == "fcm_test_device_token_abc_123"

    # 3. Send test notification (Medicine Reminder)
    send_resp = client.post(
        "/api/v1/notifications/send",
        json={
            "notification_type": "Medicine Reminder",
            "title": "Time for Metformin XR",
            "body": "Please take 1 tablet with water.",
        },
        headers=auth_headers,
    )
    assert send_resp.status_code == 201
    assert send_resp.json()["status"] == "DELIVERED"

    # 4. Send test notification (Missed Dose)
    send_missed = client.post(
        "/api/v1/notifications/send",
        json={
            "notification_type": "Missed Dose",
            "title": "Missed Dose Alert",
            "body": "You missed your scheduled 08:00 AM Metformin dose.",
        },
        headers=auth_headers,
    )
    assert send_missed.status_code == 201

    # 5. Get notification history
    hist_resp = client.get("/api/v1/notifications/history", headers=auth_headers)
    assert hist_resp.status_code == 200
    hist_data = hist_resp.json()
    assert hist_data["total_count"] >= 2
    types = [n["notification_type"] for n in hist_data["notifications"]]
    assert "Medicine Reminder" in types
    assert "Missed Dose" in types


# ------------------------------------------------------------------------------
# Test 9: Medication History Tracking (Daily, Weekly, Monthly)
# ------------------------------------------------------------------------------

def test_09_medication_history_daily_weekly_monthly(client: TestClient, auth_headers: dict):
    # Create test medicine and record doses
    med_resp = client.post(
        "/api/v1/medicines",
        json={
            "name": "History Test Med",
            "dosage": "10 mg",
            "form": "Tablet",
            "current_stock": 30,
            "schedule_times": ["08:00", "20:00"],
        },
        headers=auth_headers,
    )
    med_id = med_resp.json()["id"]

    # Log TAKEN dose
    client.post(
        "/api/v1/medicines/doses/action",
        json={"medicine_id": med_id, "scheduled_time": "08:00", "action": "TAKEN"},
        headers=auth_headers,
    )
    # Log MISSED dose
    client.post(
        "/api/v1/medicines/doses/action",
        json={"medicine_id": med_id, "scheduled_time": "20:00", "action": "MISSED"},
        headers=auth_headers,
    )

    # Daily filter
    daily_resp = client.get("/api/v1/medicines/history?interval=daily", headers=auth_headers)
    assert daily_resp.status_code == 200
    daily_data = daily_resp.json()
    assert daily_data["interval"] == "daily"
    assert daily_data["total_doses"] >= 2
    assert daily_data["taken_doses"] >= 1
    assert daily_data["missed_doses"] >= 1
    assert "adherence_percentage" in daily_data

    # Weekly filter
    weekly_resp = client.get("/api/v1/medicines/history?interval=weekly", headers=auth_headers)
    assert weekly_resp.status_code == 200
    assert weekly_resp.json()["interval"] == "weekly"

    # Monthly filter
    monthly_resp = client.get("/api/v1/medicines/history?interval=monthly", headers=auth_headers)
    assert monthly_resp.status_code == 200
    assert monthly_resp.json()["interval"] == "monthly"

    # Action filter: TAKEN
    taken_resp = client.get("/api/v1/medicines/history?interval=daily&action_filter=TAKEN", headers=auth_headers)
    assert taken_resp.status_code == 200
    for item in taken_resp.json()["items"]:
        assert item["action"] == "TAKEN"


# ------------------------------------------------------------------------------
# Test 10: Security & Unauthorized Access Guard
# ------------------------------------------------------------------------------

def test_10_unauthorized_access_denied(client: TestClient, auth_headers: dict, other_patient_headers: dict):
    # Patient A creates a medicine
    med_resp = client.post(
        "/api/v1/medicines",
        json={
            "name": "Secret Patient A Med",
            "dosage": "10 mg",
            "current_stock": 10,
        },
        headers=auth_headers,
    )
    med_id = med_resp.json()["id"]

    # Unrelated Patient B attempts to read Patient A's medicine details
    unauth_resp = client.get(
        f"/api/v1/medicines/{med_id}",
        headers=other_patient_headers,
    )
    # Should be rejected with 403 Forbidden
    assert unauth_resp.status_code == 403
