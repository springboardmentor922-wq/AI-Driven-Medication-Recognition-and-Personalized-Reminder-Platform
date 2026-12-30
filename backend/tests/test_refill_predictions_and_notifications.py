from datetime import date, datetime, time, timedelta

from .conftest import auth_header, login, register


def create_medicine(client, token, *, stock, threshold, frequency="once_daily", units_per_dose=1):
    today = date.today()
    slots = [{"period": "morning", "time": "08:00"}]
    if frequency == "twice_daily":
        slots.append({"period": "night", "time": "20:00"})
    return client.post(
        "/api/v1/medicines",
        headers=auth_header(token),
        json={
            "name": "Stock test medicine",
            "medicine_type": "Tablet",
            "strength": "10 mg",
            "dosage_amount": "1",
            "dosage_unit": "tablet",
            "units_per_dose": units_per_dose,
            "frequency": frequency,
            "duration_days": 30,
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=29)).isoformat(),
            "timing_slots": slots,
            "initial_quantity": max(stock, 30),
            "current_stock": stock,
            "quantity_unit": "tablets",
            "low_stock_threshold": threshold,
        },
    )


def test_refill_prediction_uses_recorded_dose_schedule(client):
    register(client, "refill.prediction@example.com", "patient")
    token = login(client, "refill.prediction@example.com")

    response = create_medicine(
        client,
        token,
        stock=30,
        threshold=5,
        frequency="twice_daily",
        units_per_dose=1,
    )

    assert response.status_code == 201, response.text
    medicine = response.json()
    assert medicine["daily_consumption"] == 2
    assert medicine["estimated_remaining_days"] == 15
    assert medicine["expected_depletion_date"] == (date.today() + timedelta(days=15)).isoformat()
    assert medicine["expected_refill_date"] == (date.today() + timedelta(days=13)).isoformat()
    assert medicine["stock_status"] == "sufficient"


def test_refill_notifications_are_persisted_deduplicated_and_resolved_on_refill(client):
    register(client, "refill.alert@example.com", "patient")
    token = login(client, "refill.alert@example.com")
    created = create_medicine(client, token, stock=4, threshold=5)
    assert created.status_code == 201, created.text
    medicine = created.json()

    response = client.get("/api/v1/notifications", headers=auth_header(token))
    assert response.status_code == 200
    assert len(response.json()["items"]) == 1
    notification = response.json()["items"][0]
    assert notification["event_type"] == "low_stock"
    assert notification["remaining_quantity"] == 4
    assert notification["expected_refill_date"] == date.today().isoformat()

    marked = client.post(
        f"/api/v1/notifications/{notification['notification_id']}/read",
        headers=auth_header(token),
    )
    assert marked.status_code == 200
    assert marked.json()["is_read"] is True
    assert client.get("/api/v1/notifications", headers=auth_header(token)).json()["items"][0]["is_read"] is True

    refill = client.post(
        f"/api/v1/medicines/{medicine['medicine_id']}/refill",
        headers=auth_header(token),
        json={"added_quantity": 20},
    )
    assert refill.status_code == 200, refill.text
    assert refill.json()["stock_status"] == "sufficient"
    assert client.get("/api/v1/notifications", headers=auth_header(token)).json()["items"] == []


def test_stock_zero_event_is_created_once_and_notifications_are_patient_scoped(client):
    register(client, "stock.zero@example.com", "patient")
    register(client, "stock.other@example.com", "patient")
    token = login(client, "stock.zero@example.com")
    other_token = login(client, "stock.other@example.com")
    created = create_medicine(client, token, stock=1, threshold=0)
    assert created.status_code == 201, created.text
    medicine = created.json()

    dose = client.post(
        f"/api/v1/medicines/{medicine['medicine_id']}/doses",
        headers=auth_header(token),
        json={"scheduled_for": f"{date.today().isoformat()}T08:00:00", "status": "taken"},
    )
    assert dose.status_code == 200, dose.text
    assert dose.json()["current_stock"] == 0

    notifications = client.get("/api/v1/notifications", headers=auth_header(token)).json()["items"]
    assert [item["event_type"] for item in notifications] == ["stock_zero"]
    repeated = client.post(
        f"/api/v1/medicines/{medicine['medicine_id']}/doses",
        headers=auth_header(token),
        json={"scheduled_for": f"{date.today().isoformat()}T08:00:00", "status": "taken"},
    )
    assert repeated.status_code == 200, repeated.text
    assert len(client.get("/api/v1/notifications", headers=auth_header(token)).json()["items"]) == 1

    foreign_read = client.post(
        f"/api/v1/notifications/{notifications[0]['notification_id']}/read",
        headers=auth_header(other_token),
    )
    assert foreign_read.status_code == 404


def test_adherence_excludes_future_pending_doses_from_due_dose_rate(client, monkeypatch):
    register(client, "adherence.pending@example.com", "patient")
    token = login(client, "adherence.pending@example.com")
    today = date.today()

    class FixedDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.combine(today, time(12))

    monkeypatch.setattr("backend.services.medications.datetime", FixedDateTime)
    monkeypatch.setattr("backend.routes.medicines.datetime", FixedDateTime)
    created = client.post(
        "/api/v1/medicines",
        headers=auth_header(token),
        json={
            "name": "Pending dose test",
            "medicine_type": "Tablet",
            "dosage_amount": "1",
            "dosage_unit": "tablet",
            "units_per_dose": 1,
            "frequency": "twice_daily",
            "duration_days": 1,
            "start_date": today.isoformat(),
            "end_date": today.isoformat(),
            "timing_slots": [
                {"period": "morning", "time": "08:00"},
                {"period": "night", "time": "20:00"},
            ],
            "initial_quantity": 10,
            "current_stock": 10,
            "quantity_unit": "tablets",
            "low_stock_threshold": 2,
        },
    )
    assert created.status_code == 201, created.text

    taken = client.post(
        f"/api/v1/medicines/{created.json()['medicine_id']}/doses",
        headers=auth_header(token),
        json={"scheduled_for": f"{today.isoformat()}T08:00:00", "status": "taken"},
    )
    assert taken.status_code == 200, taken.text
    report = client.get("/api/v1/medicines/reports/adherence", headers=auth_header(token))

    assert report.status_code == 200
    assert report.json()["daily"]["total_scheduled"] == 2
    assert report.json()["daily"]["total_due"] == 1
    assert report.json()["daily"]["total_pending"] == 1
    assert report.json()["daily"]["adherence_percentage"] == 100
