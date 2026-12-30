from datetime import date, datetime, time, timedelta

from .conftest import auth_header, login, provision_assignment, register


def test_patient_dose_is_visible_to_assigned_caregiver(client):
    register(client, "workflow.patient@example.com", "patient")
    register(client, "workflow.caregiver@example.com", "caregiver")
    patient_token = login(client, "workflow.patient@example.com")
    caregiver_token = login(client, "workflow.caregiver@example.com")

    patient = client.get("/api/v1/patients/me", headers=auth_header(patient_token)).json()
    caregiver = client.get("/api/v1/caregivers/me", headers=auth_header(caregiver_token)).json()
    provision_assignment(client, caregiver["caregiver_id"], patient["patient_id"])

    today = date.today().isoformat()
    medicine_response = client.post("/api/v1/medicines", headers=auth_header(patient_token), json={
        "name": "Metformin",
        "brand_name": "Glucophage",
        "generic_name": "metformin hydrochloride",
        "medicine_type": "Tablet",
        "strength": "10 mg",
        "dosage_amount": "1",
        "dosage_unit": "tablet",
        "units_per_dose": 1,
        "frequency": "once_daily",
        "duration_days": 1,
        "start_date": today,
        "end_date": today,
        "timing_slots": [{"period": "morning", "time": "08:00"}],
        "food_instruction": "with",
        "instructions": "Take with a meal",
        "prescriber_name": "Dr. Example",
        "prescriber_contact": "Clinic",
        "initial_quantity": 20,
        "current_stock": 20,
        "quantity_unit": "tablets",
        "low_stock_threshold": 5,
    })
    assert medicine_response.status_code == 201, medicine_response.text
    medicine = medicine_response.json()
    assert medicine["name"] == "Metformin"
    assert medicine["brand_name"] == "Glucophage"
    assert medicine["generic_name"] == "metformin hydrochloride"
    assert medicine["dosage_amount"] == "1"
    assert medicine["dosage_unit"] == "tablet"
    assert medicine["instructions"] == "Take with a meal"
    assert medicine["prescriber_name"] == "Dr. Example"

    details = client.get(
        f"/api/v1/medicines/{medicine['medicine_id']}",
        headers=auth_header(patient_token),
    )
    assert details.status_code == 200
    assert details.json()["name"] == "Metformin"
    assert details.json()["timing_slots"] == [{"period": "morning", "time": "08:00"}]
    assert details.json()["history"] == []

    dose_response = client.post(
        f"/api/v1/medicines/{medicine['medicine_id']}/doses",
        headers=auth_header(patient_token),
        json={"scheduled_for": f"{today}T08:00:00", "status": "taken"},
    )
    assert dose_response.status_code == 200, dose_response.text
    assert dose_response.json()["status"] == "taken"
    assert dose_response.json()["current_stock"] == 19

    admin_token = login(client, "admin@example.com", "Admin-password-123")
    unsafe_role_change = client.put(
        f"/api/v1/admin/users/{patient['user']['user_id']}",
        headers=auth_header(admin_token),
        json={"role": "caregiver"},
    )
    assert unsafe_role_change.status_code == 409

    schedule = client.get(
        f"/api/v1/caregivers/assigned-patients/{patient['patient_id']}/schedule?date={today}",
        headers=auth_header(caregiver_token),
    )
    assert schedule.status_code == 200
    assert schedule.json()["items"][0]["status"] == "taken"
    assert schedule.json()["items"][0]["food_instruction"] == "with"
    assert schedule.json()["items"][0]["name"] == "Metformin"
    assert schedule.json()["items"][0]["dosage_unit"] == "tablet"

    history = client.get(
        f"/api/v1/caregivers/assigned-patients/{patient['patient_id']}/history",
        headers=auth_header(caregiver_token),
    )
    assert history.status_code == 200
    assert history.json()["items"][0]["medicine_name"] == "Metformin"
    assert history.json()["items"][0]["brand_name"] == "Glucophage"
    assert history.json()["items"][0]["strength"] == "10 mg"
    assert history.json()["items"][0]["taken_at"] is not None

    patient_history = client.get(
        "/api/v1/medicines/history",
        headers=auth_header(patient_token),
    )
    assert patient_history.json()["items"][0]["medicine_name"] == "Metformin"
    assert patient_history.json()["items"][0]["dosage_unit"] == "tablet"

    caregiver_detail = client.get(
        f"/api/v1/caregivers/assigned-patients/{patient['patient_id']}",
        headers=auth_header(caregiver_token),
    )
    assert caregiver_detail.status_code == 200
    caregiver_medicine = caregiver_detail.json()["medicines"][0]
    assert caregiver_medicine["name"] == "Metformin"
    assert caregiver_medicine["brand_name"] == "Glucophage"
    assert caregiver_medicine["instructions"] == "Take with a meal"
    assert caregiver_medicine["prescriber_name"] == "Dr. Example"
    assert caregiver_medicine["refill_status"] == "in_stock"

    report = client.get(
        f"/api/v1/caregivers/assigned-patients/{patient['patient_id']}/reports/adherence?period=daily",
        headers=auth_header(caregiver_token),
    )
    assert report.status_code == 200
    assert report.json()["total_scheduled"] == 1
    assert report.json()["total_taken"] == 1
    assert report.json()["adherence_percentage"] == 100
    assert report.json()["medicines"][0]["medicine_name"] == "Metformin"
    assert report.json()["medicines"][0]["taken"] == 1

    patient_report = client.get(
        "/api/v1/medicines/reports/adherence",
        headers=auth_header(patient_token),
    )
    assert patient_report.status_code == 200
    assert patient_report.json()["daily"]["medicines"][0]["medicine_name"] == "Metformin"


def test_overdue_schedule_is_recorded_as_missed_and_appears_in_history(client, monkeypatch):
    register(client, "missed.patient@example.com", "patient")
    patient_token = login(client, "missed.patient@example.com")
    today = date.today().isoformat()

    class FixedDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime.combine(date.today(), time(23, 0))

    monkeypatch.setattr("backend.services.medications.datetime", FixedDateTime)
    created = client.post("/api/v1/medicines", headers=auth_header(patient_token), json={
        "name": "Missed-dose medicine",
        "medicine_type": "Capsule",
        "dosage_amount": "1 capsule",
        "units_per_dose": 1,
        "frequency": "once_daily",
        "duration_days": 1,
        "start_date": today,
        "end_date": today,
        "timing_slots": [{"period": "morning", "time": "08:00"}],
        "initial_quantity": 10,
        "current_stock": 10,
        "quantity_unit": "capsules",
        "low_stock_threshold": 2,
    })
    assert created.status_code == 201, created.text

    schedule = client.get(
        f"/api/v1/medicines/schedule?date={today}",
        headers=auth_header(patient_token),
    )
    assert schedule.status_code == 200
    missed = schedule.json()["items"][0]
    assert missed["status"] == "missed"
    assert missed["dose_id"] is not None

    history = client.get("/api/v1/medicines/history", headers=auth_header(patient_token))
    assert history.status_code == 200
    assert history.json()["items"][0]["status"] == "missed"


def test_patient_can_manage_medicine_and_record_multiple_dose_actions(client):
    register(client, "dose.actions@example.com", "patient")
    register(client, "dose.other@example.com", "patient")
    token = login(client, "dose.actions@example.com")
    other_token = login(client, "dose.other@example.com")
    today = date.today().isoformat()
    payload = {
        "name": "Daily medicine",
        "medicine_type": "Tablet",
        "dosage_amount": "1",
        "dosage_unit": "tablet",
        "units_per_dose": 1,
        "frequency": "three_daily",
        "duration_days": 1,
        "start_date": today,
        "end_date": today,
        "timing_slots": [
            {"period": "morning", "time": "08:00"},
            {"period": "afternoon", "time": "13:00"},
            {"period": "night", "time": "20:00"},
        ],
        "initial_quantity": 15,
        "current_stock": 15,
        "quantity_unit": "tablets",
        "low_stock_threshold": 2,
        "snooze_minutes": 15,
    }

    created = client.post("/api/v1/medicines", headers=auth_header(token), json=payload)
    assert created.status_code == 201, created.text
    medicine_id = created.json()["medicine_id"]
    schedule_url = f"/api/v1/medicines/schedule?date={today}"
    schedule = client.get(schedule_url, headers=auth_header(token))
    assert schedule.status_code == 200
    assert len(schedule.json()["items"]) == 3

    first, second, third = schedule.json()["items"]
    taken = client.post(
        f"/api/v1/medicines/{medicine_id}/doses",
        headers=auth_header(token),
        json={"scheduled_for": first["scheduled_for"], "status": "taken"},
    )
    assert taken.status_code == 200, taken.text
    assert taken.json()["taken_at"] is not None
    assert taken.json()["current_stock"] == 14
    repeated_take = client.post(
        f"/api/v1/medicines/{medicine_id}/doses",
        headers=auth_header(token),
        json={"scheduled_for": first["scheduled_for"], "status": "taken"},
    )
    assert repeated_take.json()["current_stock"] == 14

    missed = client.post(
        f"/api/v1/medicines/{medicine_id}/doses",
        headers=auth_header(token),
        json={"scheduled_for": second["scheduled_for"], "status": "missed"},
    )
    assert missed.status_code == 200
    assert missed.json()["status"] == "missed"
    assert missed.json()["taken_at"] is None

    snoozed = client.post(
        f"/api/v1/medicines/{medicine_id}/doses",
        headers=auth_header(token),
        json={"scheduled_for": third["scheduled_for"], "status": "snoozed"},
    )
    assert snoozed.status_code == 200
    assert snoozed.json()["status"] == "snoozed"
    assert snoozed.json()["snoozed_until"] is not None

    updated_payload = {**payload, "name": "Updated daily medicine", "strength": "20 mg"}
    updated = client.put(
        f"/api/v1/medicines/{medicine_id}",
        headers=auth_header(token),
        json=updated_payload,
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Updated daily medicine"
    assert updated.json()["strength"] == "20 mg"

    other_access = client.get(
        f"/api/v1/medicines/{medicine_id}",
        headers=auth_header(other_token),
    )
    assert other_access.status_code == 404

    history = client.get("/api/v1/medicines/history", headers=auth_header(token))
    assert history.status_code == 200
    assert {item["status"] for item in history.json()["items"]} == {"taken", "missed", "snoozed"}
    assert len(history.json()["items"]) == 3

    deleted = client.delete(f"/api/v1/medicines/{medicine_id}", headers=auth_header(token))
    assert deleted.status_code == 204
    assert client.get("/api/v1/medicines", headers=auth_header(token)).json()["items"] == []
    assert client.get(f"/api/v1/medicines/{medicine_id}", headers=auth_header(token)).status_code == 404
    assert len(client.get("/api/v1/medicines/history", headers=auth_header(token)).json()["items"]) == 3


def test_patient_history_supports_daily_weekly_and_monthly_ranges(client):
    register(client, "history.filters@example.com", "patient")
    token = login(client, "history.filters@example.com")
    today = date.today()
    start_day = today - timedelta(days=40)
    payload = {
        "name": "History test medicine",
        "medicine_type": "Capsule",
        "dosage_amount": "1",
        "dosage_unit": "capsule",
        "units_per_dose": 1,
        "frequency": "once_daily",
        "duration_days": 41,
        "start_date": start_day.isoformat(),
        "end_date": today.isoformat(),
        "timing_slots": [{"period": "morning", "time": "08:00"}],
        "initial_quantity": 10,
        "current_stock": 10,
        "quantity_unit": "capsules",
        "low_stock_threshold": 1,
    }
    created = client.post("/api/v1/medicines", headers=auth_header(token), json=payload)
    assert created.status_code == 201, created.text
    medicine_id = created.json()["medicine_id"]

    for offset in (0, 5, 20, 40):
        scheduled_day = today - timedelta(days=offset)
        response = client.post(
            f"/api/v1/medicines/{medicine_id}/doses",
            headers=auth_header(token),
            json={"scheduled_for": f"{scheduled_day.isoformat()}T08:00:00", "status": "taken"},
        )
        assert response.status_code == 200, response.text

    base_url = f"/api/v1/medicines/history?date={today.isoformat()}"
    daily = client.get(f"{base_url}&period=daily", headers=auth_header(token))
    weekly = client.get(f"{base_url}&period=weekly", headers=auth_header(token))
    monthly = client.get(f"{base_url}&period=monthly", headers=auth_header(token))
    all_history = client.get(f"{base_url}&period=all", headers=auth_header(token))
    assert len(daily.json()["items"]) == 1
    assert len(weekly.json()["items"]) == 2
    assert len(monthly.json()["items"]) == 3
    assert len(all_history.json()["items"]) == 4
    assert client.get(
        f"{base_url}&period=yearly",
        headers=auth_header(token),
    ).status_code == 422


def test_admin_can_remove_assignment_and_change_unused_account_role(client):
    register(client, "remove.patient@example.com", "patient")
    register(client, "remove.caregiver@example.com", "caregiver")
    patient_token = login(client, "remove.patient@example.com")
    caregiver_token = login(client, "remove.caregiver@example.com")
    patient = client.get("/api/v1/patients/me", headers=auth_header(patient_token)).json()
    caregiver = client.get("/api/v1/caregivers/me", headers=auth_header(caregiver_token)).json()
    provision_assignment(client, caregiver["caregiver_id"], patient["patient_id"])

    admin_token = login(client, "admin@example.com", "Admin-password-123")
    assignments = client.get("/api/v1/admin/assignments", headers=auth_header(admin_token)).json()["items"]
    assignment = next(item for item in assignments if item["patient_id"] == patient["patient_id"])
    assert assignment["status"] == "active"
    removed = client.delete(
        f"/api/v1/admin/assignments/{assignment['assignment_id']}",
        headers=auth_header(admin_token),
    )
    assert removed.status_code == 204
    assert client.get(
        f"/api/v1/caregivers/assigned-patients/{patient['patient_id']}",
        headers=auth_header(caregiver_token),
    ).status_code == 404
    assert client.get(
        f"/api/v1/caregivers/assigned-patients/{patient['patient_id']}/history",
        headers=auth_header(caregiver_token),
    ).status_code == 404
    assert client.get(
        f"/api/v1/caregivers/assigned-patients/{patient['patient_id']}/reports/adherence?period=weekly",
        headers=auth_header(caregiver_token),
    ).status_code == 404

    users = client.get("/api/v1/admin/users", headers=auth_header(admin_token)).json()["items"]
    unused_caregiver = next(item for item in users if item["email"] == "remove.caregiver@example.com")
    changed = client.put(
        f"/api/v1/admin/users/{unused_caregiver['user_id']}",
        headers=auth_header(admin_token),
        json={"role": "patient"},
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["role"] == "patient"
    assert changed.json()["patient_id"] is not None
