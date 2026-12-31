"""Covers the Step 11 test table from the Milestone 1 guide."""
from .conftest import auth, login, register

ADMIN = ("admin@pillsync.com", "Admin@12345")


def test_new_user_registration(client):
    r = register(client, "Asha Verma", "asha@example.com", "patient")
    assert r.status_code == 201
    assert r.json()["role"] == "patient"
    assert "password" not in r.json()


def test_duplicate_email_registration(client):
    register(client, "Asha Verma", "asha@example.com", "patient")
    r = register(client, "Other", "ASHA@example.com", "caregiver")
    assert r.status_code == 409


def test_cannot_self_register_as_admin(client):
    r = register(client, "Evil", "evil@example.com", "admin")
    assert r.status_code == 422


def test_weak_password_rejected(client):
    assert register(client, "Asha", "a@example.com", "patient", "short1").status_code == 422
    assert register(client, "Asha", "a@example.com", "patient", "onlyletters").status_code == 422


def test_correct_login(client):
    register(client, "Asha Verma", "asha@example.com", "patient")
    r = login(client, "asha@example.com")
    assert r.status_code == 200
    assert r.json()["access_token"]
    assert r.json()["user"]["role"] == "patient"


def test_incorrect_password(client):
    register(client, "Asha Verma", "asha@example.com", "patient")
    assert login(client, "asha@example.com", "WrongPass1").status_code == 401


def test_patient_cannot_access_admin(client):
    register(client, "Asha Verma", "asha@example.com", "patient")
    r = client.get("/admin/users", headers=auth(client, "asha@example.com"))
    assert r.status_code == 403


def test_unauthorized_api_request(client):
    assert client.get("/patients/me").status_code == 401
    assert client.get("/patients/me", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_patient_profile_update(client):
    register(client, "Asha Verma", "asha@example.com", "patient")
    h = auth(client, "asha@example.com")
    r = client.put(
        "/patients/me",
        headers=h,
        json={
            "full_name": "Asha K Verma",
            "date_of_birth": "1968-03-14",
            "contact_number": "+91 98765 43210",
            "conditions": ["Blood pressure", "Diabetes", "Diabetes"],
        },
    )
    assert r.status_code == 200
    body = client.get("/patients/me", headers=h).json()
    assert body["full_name"] == "Asha K Verma"
    assert body["date_of_birth"] == "1968-03-14"
    assert body["conditions"] == ["Blood pressure", "Diabetes"]


def test_caregiver_profile_update(client):
    register(client, "Rohan Verma", "rohan@example.com", "caregiver")
    h = auth(client, "rohan@example.com")
    r = client.put("/caregivers/me", headers=h, json={"contact_number": "+91 90000 12345"})
    assert r.status_code == 200
    assert r.json()["contact_number"] == "+91 90000 12345"


def test_role_mismatch_on_profile_endpoints(client):
    register(client, "Rohan", "rohan@example.com", "caregiver")
    register(client, "Asha", "asha@example.com", "patient")
    assert client.get("/patients/me", headers=auth(client, "rohan@example.com")).status_code == 403
    assert client.get("/caregivers/me", headers=auth(client, "asha@example.com")).status_code == 403


def _setup_assignment(client):
    register(client, "Asha Verma", "asha@example.com", "patient")
    register(client, "Mohan Singh", "mohan@example.com", "patient")
    register(client, "Rohan Verma", "rohan@example.com", "caregiver")
    admin_h = auth(client, *ADMIN)
    pid = client.get("/patients/me", headers=auth(client, "asha@example.com")).json()["id"]
    other_pid = client.get("/patients/me", headers=auth(client, "mohan@example.com")).json()["id"]
    cid = client.get("/caregivers/me", headers=auth(client, "rohan@example.com")).json()["id"]
    r = client.post("/admin/assignments", headers=admin_h, json={"caregiver_id": cid, "patient_id": pid})
    assert r.status_code == 201
    return admin_h, pid, other_pid, cid


def test_caregiver_accesses_assigned_patient(client):
    _, pid, other_pid, _ = _setup_assignment(client)
    h = auth(client, "rohan@example.com")
    ok = client.get(f"/patients/{pid}", headers=h)
    assert ok.status_code == 200 and ok.json()["full_name"] == "Asha Verma"
    assert client.get(f"/patients/{other_pid}", headers=h).status_code == 403
    assert len(client.get("/caregivers/me", headers=h).json()["patients"]) == 1


def test_patient_cannot_read_other_patient(client):
    _, _, other_pid, _ = _setup_assignment(client)
    h = auth(client, "asha@example.com")
    assert client.get(f"/patients/{other_pid}", headers=h).status_code == 403


def test_admin_assignment_rules(client):
    admin_h, pid, _, cid = _setup_assignment(client)
    dup = client.post("/admin/assignments", headers=admin_h, json={"caregiver_id": cid, "patient_id": pid})
    assert dup.status_code == 409
    assert len(client.get("/admin/assignments", headers=admin_h).json()) == 1
    aid = client.get("/admin/assignments", headers=admin_h).json()[0]["id"]
    assert client.delete(f"/admin/assignments/{aid}", headers=admin_h).status_code == 204
    assert client.get(f"/patients/{pid}", headers=auth(client, "rohan@example.com")).status_code == 403


def test_admin_can_deactivate_user(client):
    register(client, "Asha", "asha@example.com", "patient")
    admin_h = auth(client, *ADMIN)
    uid = [u for u in client.get("/admin/users", headers=admin_h).json() if u["email"] == "asha@example.com"][0]["id"]
    assert client.patch(f"/admin/users/{uid}/active", headers=admin_h, json={"is_active": False}).status_code == 200
    assert login(client, "asha@example.com").status_code == 403
