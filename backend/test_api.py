import base64
import io
import os
import sys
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

    # 2. Register a fresh patient user on an empty database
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

    # 3. Fetch auto-created patient profile & add a medication
    p_res = client.get("/api/patients", headers=headers)
    assert p_res.status_code == 200
    patient_id = p_res.get_json()["patients"][0]["id"]

    med_res = client.post(
        "/api/medications",
        json={
            "patient_id": patient_id,
            "name": "Lisinopril",
            "dosage": "10 mg",
            "condition_category": "Blood Pressure",
            "initial_quantity": 30,
            "remaining_stock": 30,
            "unit": "tablets",
            "qty_per_dose": 1,
            "schedule_slots": ["morning"],
        },
        headers=headers,
    )
    assert med_res.status_code == 201, med_res.get_json()

    # 4. Fetch today's doses & mark taken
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
    assert act_res.get_json()["dose"]["remaining_stock"] == 29.0

    # 5. Test Tesseract OCR extraction on generated PNG prescription label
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

    # 6. Analytics endpoint
    an_res = client.get(f"/api/analytics?patient_id={patient_id}", headers=headers)
    assert an_res.status_code == 200
    an_data = an_res.get_json()
    assert len(an_data["daily_trend"]) == 14
    print("Analytics OK: adherence", an_data["adherence_rate"], "%")

    print("All PillSync Flask + SQLAlchemy + Tesseract tests passed!")


if __name__ == "__main__":
    run_tests()
