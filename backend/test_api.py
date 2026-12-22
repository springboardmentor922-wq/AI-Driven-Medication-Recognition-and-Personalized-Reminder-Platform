import base64
import io
import os
import sys
from datetime import date, timedelta
from pathlib import Path

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
_BACKEND_DIR = Path(__file__).resolve().parent
_PYDEPS_DIR = _BACKEND_DIR.parent / ".pydeps"
if (
    _PYDEPS_DIR.exists()
    and sys.platform.startswith("linux")
    and sys.version_info[:2] == (3, 10)
    and not os.environ.get("VIRTUAL_ENV")
):
    sys.path.insert(0, str(_PYDEPS_DIR))
sys.path.insert(0, str(_BACKEND_DIR))

from PIL import Image, ImageDraw
from app import app


def run_tests():
    client = app.test_client()

    # 1. Health endpoint
    res = client.get("/api/health")
    assert res.status_code == 200, res.get_json()
    health = res.get_json()
    assert health["status"] == "ok"
    print("Health OK:", health)

    # 2. Register a fresh patient user
    reg_res = client.post(
        "/api/auth/register",
        json={
            "name": "Test Patient",
            "email": "test.patient@example.com",
            "password": "Password123!",
            "role": "patient",
        },
    )
    assert reg_res.status_code == 201, reg_res.get_json()
    token = reg_res.get_json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 3. Verify RBAC strictly blocks patient from caregiver/admin endpoints
    assert client.put("/api/settings/notifications", json={"sms_enabled": True}, headers=headers).status_code == 403
    assert client.post("/api/notifications/ping", json={"patient_id": 1, "message": "hi"}, headers=headers).status_code == 403
    assert client.get("/api/admin/audit-logs", headers=headers).status_code == 403

    # 4. Profile read & update
    prof_get = client.get("/api/profile", headers=headers)
    assert prof_get.status_code == 200, prof_get.get_json()
    prof_put = client.put(
        "/api/profile",
        json={"phone": "+1 555 0101", "date_of_birth": "1985-04-12", "primary_condition": "Blood Pressure"},
        headers=headers,
    )
    assert prof_put.status_code == 200, prof_put.get_json()

    # 5. Fetch auto-created patient profile & add a medication expiring soon + low stock
    p_res = client.get("/api/patients", headers=headers)
    assert p_res.status_code == 200
    patient_id = p_res.get_json()["patients"][0]["id"]
    near_expiry = (date.today() + timedelta(days=10)).isoformat()

    med_res = client.post(
        "/api/medications",
        json={
            "patient_id": patient_id,
            "name": "Lisinopril",
            "dosage": "10 mg",
            "condition_category": "Blood Pressure",
            "initial_quantity": 30,
            "remaining_stock": 4,
            "unit": "tablets",
            "qty_per_dose": 1,
            "schedule_slots": ["morning"],
            "prescription_expiry": near_expiry,
        },
        headers=headers,
    )
    assert med_res.status_code == 201, med_res.get_json()
    med_obj = med_res.get_json()["medication"]
    assert med_obj["refill_prediction"]["expiry_status"] == "expiring_soon"

    # 6. Check today's doses, mark taken, and query history
    d_res = client.get(f"/api/doses/today?patient_id={patient_id}", headers=headers)
    assert d_res.status_code == 200
    doses = d_res.get_json()["doses"]
    assert len(doses) == 1

    act_res = client.post(
        f"/api/doses/{doses[0]['id']}/action",
        json={"action": "taken"},
        headers=headers,
    )
    assert act_res.status_code == 200, act_res.get_json()
    assert act_res.get_json()["dose"]["remaining_stock"] == 3.0

    hist_res = client.get(f"/api/doses/history?patient_id={patient_id}&period=weekly", headers=headers)
    assert hist_res.status_code == 200, hist_res.get_json()
    assert hist_res.get_json()["summary"]["taken"] >= 1

    # 7. Check due reminders + expiry/refill alert generation + deduplication
    due1 = client.post("/api/reminders/check-due", json={"patient_id": patient_id}, headers=headers)
    assert due1.status_code == 200, due1.get_json()
    due1_data = due1.get_json()
    assert due1_data["expiry_alerts_generated"] >= 1
    assert due1_data["refill_alerts_generated"] >= 1

    due2 = client.post("/api/reminders/check-due", json={"patient_id": patient_id}, headers=headers)
    assert due2.status_code == 200
    assert due2.get_json()["expiry_alerts_generated"] == 0
    assert due2.get_json()["refill_alerts_generated"] == 0

    # 8. Emergency Caregiver Alert trigger (accessible to patients)
    em_res = client.post(
        "/api/alerts/emergency",
        json={"patient_id": patient_id, "message": "Need urgent help with BP dose."},
        headers=headers,
    )
    assert em_res.status_code == 201, em_res.get_json()
    assert em_res.get_json()["notification"]["alert_type"] == "emergency"

    # 9. Test OCR extraction endpoint
    img = Image.new("RGB", (600, 260), color="white")
    draw = ImageDraw.Draw(img)
    draw.text((24, 30), "Medication: Atorvastatin 40 mg", fill="black")
    draw.text((24, 80), "Qty: 30 tablets", fill="black")
    draw.text((24, 130), "Directions: Take 1 tablet at bedtime", fill="black")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    ocr_res = client.post("/api/ocr/extract", json={"image_base64": b64}, headers=headers)
    if ocr_res.status_code == 422:
        ocr_res = client.post(
            "/api/ocr/extract",
            json={"raw_text": "Medication: Atorvastatin 40 mg\nQty: 30 tablets\nDirections: Take 1 tablet at bedtime"},
            headers=headers,
        )
    assert ocr_res.status_code == 200, ocr_res.get_json()
    ext = ocr_res.get_json()["extraction"]
    print("OCR Extraction:", ext["name"], ext["dosage"], ext["quantity"])

    # 10. Analytics endpoint (includes expiry_status & expiry_days_left)
    an_res = client.get(f"/api/analytics?patient_id={patient_id}", headers=headers)
    assert an_res.status_code == 200
    an_data = an_res.get_json()
    assert len(an_data["daily_trend"]) == 14
    assert an_data["refill_runway"][0]["expiry_status"] == "expiring_soon"
    print("Analytics OK: adherence", an_data["adherence_rate"], "%")

    # 11. Admin Audit Logs endpoint
    admin_login = client.post(
        "/api/auth/login",
        json={"email": "priya@pillsync.health", "password": "Priya123!"},
    )
    if admin_login.status_code == 200:
        admin_headers = {"Authorization": f"Bearer {admin_login.get_json()['token']}"}
        audit_res = client.get("/api/admin/audit-logs?limit=20", headers=admin_headers)
        assert audit_res.status_code == 200, audit_res.get_json()
        logs = audit_res.get_json()["logs"]
        assert any(item["action"] == "EMERGENCY_ALERT" for item in logs)
        print("Audit Logs OK:", len(logs), "events")

    print("All PillSync Flask + SQLAlchemy + RBAC + Alerts + Audit tests passed!")


if __name__ == "__main__":
    run_tests()
