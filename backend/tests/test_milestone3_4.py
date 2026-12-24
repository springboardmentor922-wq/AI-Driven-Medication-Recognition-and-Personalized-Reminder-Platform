from datetime import datetime
import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def m34_headers(client: TestClient) -> dict:
    """Register or login a shared patient for Milestone 3 & 4 tests."""
    payload = {
        "email": "m34_patient_shared@test.com",
        "password": "Password123!",
        "full_name": "Milestone 3 & 4 Patient",
        "role": "PATIENT",
    }
    resp = client.post("/api/v1/auth/register", json=payload)
    if resp.status_code == 201:
        token = resp.json()["access_token"]
    else:
        login_resp = client.post(
            "/api/v1/auth/login",
            json={"email": payload["email"], "password": payload["password"]},
        )
        assert login_resp.status_code == 200
        token = login_resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def m34_admin_headers(client: TestClient) -> dict:
    """Register or login as Admin for Milestone 4 platform analytics RBAC tests."""
    payload = {
        "email": "m34_admin_shared@test.com",
        "password": "AdminPassword123!",
        "full_name": "M4 Platform Admin",
        "role": "ADMIN",
    }
    resp = client.post("/api/v1/auth/register", json=payload)
    if resp.status_code == 201:
        token = resp.json()["access_token"]
    else:
        login_resp = client.post(
            "/api/v1/auth/login",
            json={"email": payload["email"], "password": payload["password"]},
        )
        assert login_resp.status_code == 200
        token = login_resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_01_ocr_parse_clinical_prescription(client: TestClient, m34_headers: dict):
    """Milestone 3: Parse prescription text with Clinical NLP extractor."""
    rx_text = """Dr. Ramesh Sharma
1. Tab. Metformin 500 mg Twice daily (1-0-1) After food Qty: 60 tablets
2. Tab. Amlodipine 5 mg Once daily Afternoon After food Qty: 10 tablets
3. Tab. Atorvastatin 20 mg At bedtime (HS) Qty: 30"""

    resp = client.post(
        "/api/v1/ocr/parse",
        json={"raw_text": rx_text, "filename": "rx_sample.txt", "file_type": "text"},
        headers=m34_headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["overall_confidence"] >= 0.9
    meds = data["extracted_medicines"]
    assert len(meds) == 3

    metformin = next(m for m in meds if m["name"] == "Metformin")
    assert metformin["dosage"] == "500 mg"
    assert metformin["quantity"] == 60
    assert metformin["frequency"] == "Twice daily"
    assert metformin["schedule_times"] == ["08:00", "20:00"]
    assert metformin["disease_category"] == "Diabetes"

    amlodipine = next(m for m in meds if m["name"] == "Amlodipine")
    assert amlodipine["quantity"] == 10
    assert amlodipine["disease_category"] == "Blood Pressure"
    assert amlodipine["schedule_times"] == ["14:00"]


def test_02_ocr_file_upload_and_scan_history(client: TestClient, m34_headers: dict):
    """Milestone 3: Upload prescription .txt file and verify scan history persistence."""
    file_content = b"1. Cap. Amoxicillin 500 mg Three times daily (TID) After meal Qty: 15\n"
    resp = client.post(
        "/api/v1/ocr/upload",
        files={"file": ("outpatient_rx.txt", file_content, "text/plain")},
        headers=m34_headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["filename"] == "outpatient_rx.txt"
    assert len(data["extracted_medicines"]) == 1
    assert data["extracted_medicines"][0]["name"] == "Amoxicillin"
    assert data["extracted_medicines"][0]["form"] == "Capsule"
    assert data["extracted_medicines"][0]["frequency"] == "Three times daily"

    # Verify scans endpoint lists both scans
    scans_resp = client.get("/api/v1/ocr/scans", headers=m34_headers)
    assert scans_resp.status_code == 200
    assert len(scans_resp.json()) >= 2


def test_03_ocr_import_creates_medicines_and_schedules(client: TestClient, m34_headers: dict):
    """Milestone 3: Importing verified OCR medicines saves them into My Medicines and Schedules."""
    scans_resp = client.get("/api/v1/ocr/scans", headers=m34_headers)
    scan_id = scans_resp.json()[0]["id"]

    import_payload = {
        "scan_id": scan_id,
        "medicines": [
            {
                "name": "Metformin",
                "dosage": "500 mg",
                "form": "Tablet",
                "quantity": 60,
                "frequency": "Twice daily",
                "disease_category": "Diabetes",
                "health_condition": "Type 2 Diabetes",
                "meal_relation": "After Meal",
                "instructions": "Take after breakfast and dinner.",
                "schedule_times": ["08:00", "20:00"],
            },
            {
                "name": "Lisinopril",
                "dosage": "10 mg",
                "form": "Tablet",
                "quantity": 4,
                "frequency": "Once daily",
                "disease_category": "Blood Pressure",
                "health_condition": "Hypertension",
                "meal_relation": "Before Meal",
                "instructions": "Take before breakfast.",
                "schedule_times": ["09:00"],
            },
        ],
    }

    resp = client.post("/api/v1/ocr/import", json=import_payload, headers=m34_headers)
    assert resp.status_code == 201
    assert resp.json()["imported_count"] == 2
    assert len(resp.json()["medicine_ids"]) == 2

    # Confirm schedules were created
    sched_resp = client.get("/api/v1/medicines/schedules/all", headers=m34_headers)
    assert sched_resp.status_code == 200
    assert len(sched_resp.json()) >= 3


def test_04_refill_prediction_burn_rate_and_alerts(client: TestClient, m34_headers: dict):
    """Milestone 3 & 4: Verify refill forecast math (60 / 2 = 30 days) and critical low-stock alerts."""
    resp = client.get("/api/v1/analytics/refill-forecast", headers=m34_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_active_medicines"] >= 2
    assert data["critical_refill_count"] >= 1

    met = next(f for f in data["forecasts"] if f["medicine_name"] == "Metformin")
    # 60 tablets at 2 doses/day = 30.0 days remaining
    assert met["current_stock"] == 60
    assert met["scheduled_doses_per_day"] == 2.0
    assert met["days_remaining"] == 30.0
    assert met["risk_level"] == "HEALTHY"

    lis = next(f for f in data["forecasts"] if f["medicine_name"] == "Lisinopril")
    # 4 tablets at 1 dose/day -> CRITICAL (low stock threshold <= 5)
    assert lis["risk_level"] == "CRITICAL"

    # Trigger automated refill notification alerts
    alert_resp = client.post("/api/v1/analytics/refill-alerts/notify?days_threshold=7", headers=m34_headers)
    assert alert_resp.status_code == 201
    assert alert_resp.json()["alerts_sent"] >= 1
    assert "Lisinopril" in alert_resp.json()["critical_medicines"]


def test_05_adherence_analytics_trends_and_categories(client: TestClient, m34_headers: dict):
    """Milestone 4: Record dose logs and verify 7-day adherence analytics, time-period, & category reports."""
    meds = client.get("/api/v1/medicines", headers=m34_headers).json()
    met_id = next(m["id"] for m in meds if m["name"] == "Metformin")
    lis_id = next(m["id"] for m in meds if m["name"] == "Lisinopril")

    # Log 1 taken and 1 missed dose
    client.post(
        "/api/v1/medicines/doses/action",
        json={"medicine_id": met_id, "scheduled_time": "08:00", "action": "TAKEN"},
        headers=m34_headers,
    )
    client.post(
        "/api/v1/medicines/doses/action",
        json={"medicine_id": lis_id, "scheduled_time": "09:00", "action": "MISSED"},
        headers=m34_headers,
    )

    resp = client.get("/api/v1/analytics/adherence?days=7", headers=m34_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["days"] == 7
    assert data["total_taken"] >= 1
    assert data["total_missed"] >= 1
    assert data["overall_adherence_rate"] == 50.0
    assert len(data["daily_trend"]) == 7
    assert len(data["by_time_period"]) == 4

    categories = {c["category"]: c for c in data["by_disease_category"]}
    assert "Diabetes" in categories
    assert "Blood Pressure" in categories
    assert categories["Diabetes"]["adherence_rate"] == 100.0
    assert categories["Blood Pressure"]["adherence_rate"] == 0.0


def test_06_platform_analytics_rbac(client: TestClient, m34_headers: dict, m34_admin_headers: dict):
    """Milestone 4: Admin can inspect platform-wide analytics; Patient gets 403 Forbidden."""
    patient_resp = client.get("/api/v1/analytics/platform", headers=m34_headers)
    assert patient_resp.status_code == 403

    admin_resp = client.get("/api/v1/analytics/platform", headers=m34_admin_headers)
    assert admin_resp.status_code == 200
    pdata = admin_resp.json()
    assert pdata["total_users"] >= 2
    assert pdata["total_ocr_scans"] >= 2
    assert pdata["total_notifications_sent"] >= 1


def test_07_ocr_noisy_handwritten_candidates(client: TestClient, m34_headers: dict):
    """Milestone 3: Ensure cursive/noisy handwritten Rx lines extract editable candidates without matching clinic headers."""
    noisy_rx = """Dr. PUSHPAM SURESH MBBS
SUBAM MEDICALS
fab ' Deb - os i . f A
ab: fesipdoc i. 5
ab 7 Coy ||
ANNUR BRANCH"""

    resp = client.post(
        "/api/v1/ocr/parse",
        json={"raw_text": noisy_rx, "filename": "med1.webp", "file_type": "image"},
        headers=m34_headers,
    )
    assert resp.status_code == 201
    meds = resp.json()["extracted_medicines"]
    # Should extract the 3 Rx lines (not Dr./SUBAM MEDICALS/ANNUR BRANCH headers)
    assert len(meds) == 3
    coy_med = next(m for m in meds if m["name"] == "Coy")
    assert coy_med["frequency"] == "Twice daily"
    assert coy_med["schedule_times"] == ["08:00", "20:00"]

    # Also verify cursive 'Taki]' / '350m]' noisy dosage line extracts 350 mg without matching clinic/medical headers
    taki_rx = """SUBAM MEDICALS
ANNUR BRANCH
Taki] U15uqa'e 27 350m] [ger 0)"""
    taki_resp = client.post(
        "/api/v1/ocr/parse",
        json={"raw_text": taki_rx, "filename": "cursive_slip.png", "file_type": "image"},
        headers=m34_headers,
    )
    assert taki_resp.status_code == 201
    taki_meds = taki_resp.json()["extracted_medicines"]
    assert len(taki_meds) == 1
    assert taki_meds[0]["dosage"] == "350 mg"
    assert taki_meds[0]["form"] == "Tablet"

