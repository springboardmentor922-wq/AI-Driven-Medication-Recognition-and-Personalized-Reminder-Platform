import io
import uuid
import pytest
from pypdf import PdfReader
from fastapi.testclient import TestClient


@pytest.fixture()
def m5_actors(client: TestClient):
    uid = uuid.uuid4().hex[:8]

    p_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"m5_pat_{uid}@test.com",
            "password": "Password123!",
            "role": "PATIENT",
            "full_name": "Kiran Rao",
            "emergency_contact": "+919876543210",
        },
    )
    assert p_reg.status_code == 201
    p_headers = {"Authorization": f"Bearer {p_reg.json()['access_token']}"}
    p_uid = p_reg.json()["user_id"]

    c_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"m5_cg_{uid}@test.com",
            "password": "CaregiverPassword123!",
            "role": "CAREGIVER",
            "full_name": "Dr. Meera Caregiver",
        },
    )
    assert c_reg.status_code == 201
    c_headers = {"Authorization": f"Bearer {c_reg.json()['access_token']}"}

    a_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"m5_adm_{uid}@test.com",
            "password": "AdminPassword123!",
            "role": "ADMIN",
            "full_name": "M5 Admin",
        },
    )
    assert a_reg.status_code == 201
    a_headers = {"Authorization": f"Bearer {a_reg.json()['access_token']}"}

    # Resolve profile IDs & assign caregiver -> patient
    p_prof = client.get("/api/v1/profiles/patient", headers=p_headers).json()
    c_prof = client.get("/api/v1/profiles/caregiver", headers=c_headers).json()
    assign_res = client.post(
        "/api/v1/admin/assign-caregiver",
        json={"caregiver_id": c_prof["id"], "patient_id": p_prof["id"], "notes": "M5 oversight"},
        headers=a_headers,
    )
    assert assign_res.status_code == 201

    return {
        "patient_uid": p_uid,
        "patient_headers": p_headers,
        "caregiver_headers": c_headers,
        "admin_headers": a_headers,
    }


def test_01_drug_drug_and_food_drug_safety_engine(client: TestClient, m5_actors: dict):
    h = m5_actors["patient_headers"]
    client.post(
        "/api/v1/medicines",
        json={"name": "Warfarin", "dosage": "5 mg", "current_stock": 20, "schedule_times": ["20:00"]},
        headers=h,
    )
    client.post(
        "/api/v1/medicines",
        json={"name": "Atorvastatin", "dosage": "20 mg", "current_stock": 20, "schedule_times": ["21:00"]},
        headers=h,
    )

    rep = client.get("/api/v1/safety/interactions", headers=h)
    assert rep.status_code == 200
    data = rep.json()
    assert data["polypharmacy_risk"] == "HIGH"
    assert len(data["food_drug_interactions"]) >= 2  # Vitamin K greens + grapefruit

    cand = client.post(
        "/api/v1/safety/check-candidate",
        json={"candidate_drug": "Ibuprofen"},
        headers=h,
    )
    assert cand.status_code == 200
    cdata = cand.json()
    assert cdata["polypharmacy_risk"] == "HIGH"
    assert any(
        d["severity"] == "HIGH" and {"warfarin", "ibuprofen"} == {d["primary_drug"].lower(), d["interacting_with"].lower()}
        for d in cdata["drug_drug_interactions"]
    )


def test_02_emergency_sos_escalates_to_assigned_caregiver(client: TestClient, m5_actors: dict):
    p_h = m5_actors["patient_headers"]
    c_h = m5_actors["caregiver_headers"]

    sos_res = client.post(
        "/api/v1/safety/sos",
        json={
            "latitude": 15.3647,
            "longitude": 75.1240,
            "location_label": "Hubballi Residence",
            "note": "Feeling dizzy after morning dose",
        },
        headers=p_h,
    )
    assert sos_res.status_code == 201
    sdata = sos_res.json()
    assert sdata["caregivers_notified_count"] >= 1
    assert sdata["status"] == "DISPATCHED"

    # Assigned caregiver sees the SOS alert and received urgent notification
    cg_sos = client.get("/api/v1/safety/sos", headers=c_h)
    assert cg_sos.status_code == 200
    assert len(cg_sos.json()) >= 1

    cg_notifs = client.get("/api/v1/notifications/history", headers=c_h).json()
    assert any("EMERGENCY SOS" in n["title"] for n in cg_notifs["notifications"])


def test_03_care_plan_draft_clinician_approval_and_tracker_sync(client: TestClient, m5_actors: dict):
    p_h = m5_actors["patient_headers"]
    c_h = m5_actors["caregiver_headers"]

    # Caregiver generates draft care plan from unstructured consultation notes
    gen_res = client.post(
        "/api/v1/care-plans/generate",
        json={
            "patient_id": m5_actors["patient_uid"],
            "title": "Hypertension & Diabetes Follow-up Plan",
            "consultation_notes": (
                "BP 148/92 today. Start Tab. Lisinopril 10 mg OD Before food Qty: 30 and "
                "continue Tab. Metformin 500 mg BD After food Qty: 60. Low-salt diet and daily walk. "
                "Follow up in 14 days."
            ),
        },
        headers=c_h,
    )
    assert gen_res.status_code == 201
    plan = gen_res.json()
    plan_id = plan["id"]
    assert plan["status"] == "DRAFT"
    assert len(plan["medications"]) == 2
    assert len(plan["lifestyle_recommendations"]) >= 1

    # Draft must be strictly hidden from patient until clinician sign-off
    pat_list_before = client.get("/api/v1/care-plans", headers=p_h).json()
    assert all(p["id"] != plan_id for p in pat_list_before)

    # Patient cannot self-approve a care plan
    self_approve = client.post(f"/api/v1/care-plans/{plan_id}/approve", headers=p_h)
    assert self_approve.status_code == 403

    # Clinician edits draft (increments edit_count) and approves
    edit_res = client.put(
        f"/api/v1/care-plans/{plan_id}",
        json={"patient_summary": "Reviewed by Dr. Meera: Take Lisinopril each morning & Metformin twice daily."},
        headers=c_h,
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["edit_count"] == 1

    approve_res = client.post(f"/api/v1/care-plans/{plan_id}/approve", headers=c_h)
    assert approve_res.status_code == 200
    assert approve_res.json()["status"] == "APPROVED_SHARED"

    # Patient now sees approved care plan and syncs meds to tracker
    pat_list_after = client.get("/api/v1/care-plans", headers=p_h).json()
    assert any(p["id"] == plan_id and p["status"] == "APPROVED_SHARED" for p in pat_list_after)

    sync_res = client.post(f"/api/v1/care-plans/{plan_id}/sync-to-tracker", headers=p_h)
    assert sync_res.status_code == 200
    assert sync_res.json()["imported_count"] == 2

    metrics_res = client.get("/api/v1/care-plans/metrics", headers=c_h).json()
    assert metrics_res["approved_count"] >= 1
    assert metrics_res["total_estimated_minutes_saved"] >= 6.5


def test_04_physician_pdf_report_valid_pdf(client: TestClient, m5_actors: dict):
    p_h = m5_actors["patient_headers"]
    client.post(
        "/api/v1/medicines",
        json={"name": "Amlodipine", "dosage": "5 mg", "current_stock": 18, "schedule_times": ["08:00"]},
        headers=p_h,
    )

    pdf_res = client.get("/api/v1/safety/report/pdf", headers=p_h)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-1.4")

    reader = PdfReader(io.BytesIO(pdf_res.content))
    assert len(reader.pages) >= 1
    extracted = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert "PILLSYNC PHYSICIAN CONSULTATION CLINICAL REPORT" in extracted
    assert "Kiran Rao" in extracted
    assert "Amlodipine" in extracted
