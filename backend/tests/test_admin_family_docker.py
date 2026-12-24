from pathlib import Path
import uuid
import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def ops_users(client: TestClient):
    uid = uuid.uuid4().hex[:8]
    p_email = f"family_patient_{uid}@test.com"
    other_email = f"other_patient_{uid}@test.com"
    a_email = f"ops_admin_{uid}@test.com"

    p_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": p_email,
            "password": "Password123!",
            "role": "PATIENT",
            "full_name": "Aarav Sharma",
        },
    )
    assert p_reg.status_code == 201

    other_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": other_email,
            "password": "Password123!",
            "role": "PATIENT",
            "full_name": "Other Patient",
        },
    )
    assert other_reg.status_code == 201

    a_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": a_email,
            "password": "AdminPassword123!",
            "role": "ADMIN",
            "full_name": "Ops Admin",
        },
    )
    assert a_reg.status_code == 201

    return {
        "patient_id": p_reg.json()["user_id"],
        "patient_email": p_email,
        "patient_headers": {"Authorization": f"Bearer {p_reg.json()['access_token']}"},
        "other_headers": {"Authorization": f"Bearer {other_reg.json()['access_token']}"},
        "admin_id": a_reg.json()["user_id"],
        "admin_headers": {"Authorization": f"Bearer {a_reg.json()['access_token']}"},
    }


def test_01_docker_postgres_configuration():
    root = Path(__file__).resolve().parents[2]
    compose_text = (root / "docker-compose.yml").read_text(encoding="utf-8")
    req_text = (root / "backend" / "requirements.txt").read_text(encoding="utf-8")

    assert "postgresql+psycopg2://" in compose_text
    assert "pg_isready" in compose_text
    assert "psycopg2-binary" in req_text


def test_02_admin_notification_settings_rbac_and_persistence(client: TestClient, ops_users: dict):
    # Patient cannot access admin settings
    forbidden = client.get("/api/v1/admin/settings/notifications", headers=ops_users["patient_headers"])
    assert forbidden.status_code == 403

    # Admin reads default config
    get_res = client.get("/api/v1/admin/settings/notifications", headers=ops_users["admin_headers"])
    assert get_res.status_code == 200
    assert get_res.json()["default_refill_lead_days"] == 5

    # Admin updates config
    put_res = client.put(
        "/api/v1/admin/settings/notifications",
        json={
            "push_notifications_enabled": True,
            "email_reminders_enabled": True,
            "sms_reminders_enabled": True,
            "caregiver_escalation_enabled": True,
            "default_refill_lead_days": 7,
            "quiet_hours_start": "23:00",
            "quiet_hours_end": "06:30",
        },
        headers=ops_users["admin_headers"],
    )
    assert put_res.status_code == 200
    data = put_res.json()
    assert data["sms_reminders_enabled"] is True
    assert data["default_refill_lead_days"] == 7
    assert data["quiet_hours_start"] == "23:00"


def test_03_admin_user_suspend_activate_and_audit_logs(client: TestClient, ops_users: dict):
    # Admin cannot suspend themselves
    self_suspend = client.patch(
        f"/api/v1/admin/users/{ops_users['admin_id']}/status",
        json={"is_active": False},
        headers=ops_users["admin_headers"],
    )
    assert self_suspend.status_code == 400

    # Admin suspends patient
    suspend_res = client.patch(
        f"/api/v1/admin/users/{ops_users['patient_id']}/status",
        json={"is_active": False},
        headers=ops_users["admin_headers"],
    )
    assert suspend_res.status_code == 200
    assert suspend_res.json()["is_active"] is False

    # Suspended user login rejected with 403
    login_blocked = client.post(
        "/api/v1/auth/login",
        json={"email": ops_users["patient_email"], "password": "Password123!"},
    )
    assert login_blocked.status_code == 403

    # Re-activate patient
    activate_res = client.patch(
        f"/api/v1/admin/users/{ops_users['patient_id']}/status",
        json={"is_active": True},
        headers=ops_users["admin_headers"],
    )
    assert activate_res.status_code == 200
    assert activate_res.json()["is_active"] is True

    login_ok = client.post(
        "/api/v1/auth/login",
        json={"email": ops_users["patient_email"], "password": "Password123!"},
    )
    assert login_ok.status_code == 200

    # Audit logs record all actions and filter cleanly
    logs_res = client.get(
        "/api/v1/admin/audit-logs?action=USER_STATUS_UPDATED",
        headers=ops_users["admin_headers"],
    )
    assert logs_res.status_code == 200
    logs = logs_res.json()
    assert len(logs) >= 2
    assert all(entry["action"] == "USER_STATUS_UPDATED" for entry in logs)


def test_04_multiple_family_patient_profiles_isolation(client: TestClient, ops_users: dict):
    headers = ops_users["patient_headers"]

    # Auto-seeds Self primary member
    list_res = client.get("/api/v1/profiles/family", headers=headers)
    assert list_res.status_code == 200
    members = list_res.json()
    assert len(members) == 1
    assert members[0]["is_primary"] is True
    self_id = members[0]["id"]

    # Create Mother family profile
    mom_res = client.post(
        "/api/v1/profiles/family",
        json={
            "full_name": "Lakshmi Sharma",
            "relationship_label": "Mother",
            "blood_group": "B+",
            "allergies_or_notes": "Sulfa allergy",
        },
        headers=headers,
    )
    assert mom_res.status_code == 201
    mom_id = mom_res.json()["id"]

    # Create medicine under Self vs Mom using X-Family-Member-Id header
    client.post(
        "/api/v1/medicines",
        json={"name": "Metformin", "dosage": "500 mg", "current_stock": 20, "schedule_times": ["08:00"]},
        headers={**headers, "X-Family-Member-Id": str(self_id)},
    )
    client.post(
        "/api/v1/medicines",
        json={"name": "Amlodipine", "dosage": "5 mg", "current_stock": 15, "schedule_times": ["09:00"]},
        headers={**headers, "X-Family-Member-Id": str(mom_id)},
    )

    self_meds = client.get("/api/v1/medicines", headers={**headers, "X-Family-Member-Id": str(self_id)}).json()
    mom_meds = client.get("/api/v1/medicines", headers={**headers, "X-Family-Member-Id": str(mom_id)}).json()
    assert [m["name"] for m in self_meds] == ["Metformin"]
    assert [m["name"] for m in mom_meds] == ["Amlodipine"]

    # Timeline & refill forecast also respect family scope
    mom_timeline = client.get(
        "/api/v1/medicines/timeline/today",
        headers={**headers, "X-Family-Member-Id": str(mom_id)},
    ).json()
    assert mom_timeline["total_medicines"] == 1
    assert mom_timeline["timeline"][0]["medicine_name"] == "Amlodipine"

    mom_refill = client.get(
        "/api/v1/analytics/refill-forecast",
        headers={**headers, "X-Family-Member-Id": str(mom_id)},
    ).json()
    assert [f["medicine_name"] for f in mom_refill["forecasts"]] == ["Amlodipine"]

    # Cross-account isolation: another patient cannot use mom_id
    idor_res = client.get(
        "/api/v1/medicines",
        headers={**ops_users["other_headers"], "X-Family-Member-Id": str(mom_id)},
    )
    assert idor_res.status_code == 404

    # Cannot delete primary profile; can delete dependent profile
    del_self = client.delete(f"/api/v1/profiles/family/{self_id}", headers=headers)
    assert del_self.status_code == 400

    del_mom = client.delete(f"/api/v1/profiles/family/{mom_id}", headers=headers)
    assert del_mom.status_code == 204
