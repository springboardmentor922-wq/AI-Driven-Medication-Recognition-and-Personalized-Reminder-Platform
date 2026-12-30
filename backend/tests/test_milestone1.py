from datetime import date

from .conftest import auth_header, login, provision_assignment, register


# Scenario 1: New user registration
def test_new_user_registration(client):
    patient_res = client.post("/api/v1/auth/register", json={
        "full_name": "Jane Doe",
        "email": "jane.patient@example.com",
        "password": "Secure-password-123",
        "role": "patient",
    })
    assert patient_res.status_code == 201
    patient_data = patient_res.json()
    assert patient_data["full_name"] == "Jane Doe"
    assert patient_data["email"] == "jane.patient@example.com"
    assert patient_data["role"] == "patient"
    assert "user_id" in patient_data

    caregiver_res = client.post("/api/v1/auth/register", json={
        "full_name": "John Caregiver",
        "email": "john.caregiver@example.com",
        "password": "Secure-password-123",
        "role": "caregiver",
    })
    assert caregiver_res.status_code == 201
    caregiver_data = caregiver_res.json()
    assert caregiver_data["role"] == "caregiver"

    # Admin role cannot be created through public registration
    admin_res = client.post("/api/v1/auth/register", json={
        "full_name": "Hacker Admin",
        "email": "hacker@example.com",
        "password": "Secure-password-123",
        "role": "admin",
    })
    assert admin_res.status_code == 422


# Scenario 2: Duplicate email registration
def test_duplicate_email_registration(client):
    register(client, "duplicate.test@example.com", "patient")

    # Exact duplicate
    res1 = client.post("/api/v1/auth/register", json={
        "full_name": "Duplicate User",
        "email": "duplicate.test@example.com",
        "password": "Secure-password-123",
        "role": "patient",
    })
    assert res1.status_code == 409
    assert "already exists" in res1.json()["detail"].lower()

    # Case-insensitive duplicate (UPPERCASE)
    res2 = client.post("/api/v1/auth/register", json={
        "full_name": "Duplicate User",
        "email": "DUPLICATE.TEST@EXAMPLE.COM",
        "password": "Secure-password-123",
        "role": "caregiver",
    })
    assert res2.status_code == 409


# Scenario 3: Successful login
def test_successful_login(client):
    register(client, "login.test@example.com", "patient")
    res = client.post("/api/v1/auth/login", json={
        "email": "login.test@example.com",
        "password": "Secure-password-123",
    })
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "login.test@example.com"
    assert data["user"]["role"] == "patient"

    # Verify /auth/me returns the authenticated account
    me_res = client.get("/api/v1/auth/me", headers=auth_header(data["access_token"]))
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "login.test@example.com"


def test_patient_showcase_login_seeds_account_once(client):
    endpoint = "/api/v1/auth/showcase-login"
    first = client.post(endpoint, params={"role": "patient"})
    second = client.post(endpoint, params={"role": "patient"})

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["user"]["user_id"] == second.json()["user"]["user_id"]
    assert first.json()["user"]["role"] == "patient"

    token = first.json()["access_token"]
    schedule = client.get(
        f"/api/v1/medicines/schedule?date={date.today().isoformat()}",
        headers=auth_header(token),
    )
    assert schedule.status_code == 200
    assert len(schedule.json()["items"]) == 2


def test_showcase_login_opens_caregiver_and_admin_workspaces(client):
    caregiver = client.post("/api/v1/auth/showcase-login", params={"role": "caregiver"})
    admin = client.post("/api/v1/auth/showcase-login", params={"role": "admin"})

    assert caregiver.status_code == 200
    assert caregiver.json()["user"]["role"] == "caregiver"
    caregiver_dashboard = client.get(
        "/api/v1/caregivers/dashboard",
        headers=auth_header(caregiver.json()["access_token"]),
    )
    assert caregiver_dashboard.status_code == 200
    assert caregiver_dashboard.json()["summary"]["assigned_patients"] == 1

    assert admin.status_code == 200
    assert admin.json()["user"]["role"] == "admin"
    admin_users = client.get(
        "/api/v1/admin/users",
        headers=auth_header(admin.json()["access_token"]),
    )
    assert admin_users.status_code == 200
    assert {user["role"] for user in admin_users.json()["items"]} >= {"patient", "caregiver", "admin"}


def test_patient_showcase_login_is_unavailable_in_production(client, monkeypatch):
    monkeypatch.setattr("backend.routes.auth.settings.app_environment", "production")

    response = client.post("/api/v1/auth/showcase-login", params={"role": "patient"})

    assert response.status_code == 404


# Scenario 4: Incorrect password
def test_incorrect_password(client):
    register(client, "badpass.test@example.com", "patient")

    # Wrong password for existing user
    bad_login = client.post("/api/v1/auth/login", json={
        "email": "badpass.test@example.com",
        "password": "Wrong-password-999",
    })
    assert bad_login.status_code == 401
    assert "incorrect" in bad_login.json()["detail"].lower()

    # Non-existent email
    non_existent = client.post("/api/v1/auth/login", json={
        "email": "does.not.exist@example.com",
        "password": "Secure-password-123",
    })
    assert non_existent.status_code == 401
    assert non_existent.json()["detail"] == bad_login.json()["detail"]


# Scenario 5: Patient accessing admin page / API
def test_patient_accessing_admin_api(client):
    register(client, "patient.access@example.com", "patient")
    token = login(client, "patient.access@example.com")

    # Patient attempting to list users
    res1 = client.get("/api/v1/admin/users", headers=auth_header(token))
    assert res1.status_code == 403

    # Patient attempting to assign a caregiver
    res2 = client.post("/api/v1/admin/assign-caregiver", headers=auth_header(token), json={
        "caregiver_id": "00000000-0000-0000-0000-000000000000",
        "patient_id": "00000000-0000-0000-0000-000000000000",
    })
    assert res2.status_code == 403

    # Patient attempting to view audit events
    res3 = client.get("/api/v1/admin/audit-events", headers=auth_header(token))
    assert res3.status_code == 403


# Scenario 6: Caregiver accessing an unassigned patient
def test_caregiver_accessing_unassigned_patient(client):
    register(client, "caregiver.unassigned@example.com", "caregiver")
    register(client, "unassigned.patient@example.com", "patient")

    caregiver_token = login(client, "caregiver.unassigned@example.com")
    patient_token = login(client, "unassigned.patient@example.com")

    patient_profile = client.get("/api/v1/patients/me", headers=auth_header(patient_token)).json()
    unassigned_patient_id = patient_profile["patient_id"]

    # Attempting to access without assignment
    denied = client.get(
        f"/api/v1/caregivers/assigned-patients/{unassigned_patient_id}",
        headers=auth_header(caregiver_token),
    )
    assert denied.status_code == 404
    assert "not found" in denied.json()["detail"].lower()


# Scenario 7: Profile update (patient & caregiver)
def test_profile_update(client):
    # Patient update
    register(client, "update.patient@example.com", "patient")
    p_token = login(client, "update.patient@example.com")

    update_res = client.put("/api/v1/patients/me", headers=auth_header(p_token), json={
        "full_name": "Patient Full Name Updated",
        "date_of_birth": "1990-05-15",
        "contact_number": "+1-555-4321",
        "health_conditions": [
            {"condition_name": "Type 2 Diabetes", "description": "Diet and medication managed"},
            {"condition_name": "Hypertension", "description": "Mild elevation"},
        ],
    })
    assert update_res.status_code == 200
    p_data = update_res.json()
    assert p_data["user"]["full_name"] == "Patient Full Name Updated"
    assert p_data["date_of_birth"] == "1990-05-15"
    assert p_data["contact_number"] == "+1-555-4321"
    assert len(p_data["health_conditions"]) == 2

    # Verify persistence on re-fetch
    fetched = client.get("/api/v1/patients/me", headers=auth_header(p_token)).json()
    assert fetched["user"]["full_name"] == "Patient Full Name Updated"
    assert fetched["date_of_birth"] == "1990-05-15"
    assert len(fetched["health_conditions"]) == 2

    # Caregiver update
    register(client, "update.caregiver@example.com", "caregiver")
    c_token = login(client, "update.caregiver@example.com")

    c_update_res = client.put("/api/v1/caregivers/me", headers=auth_header(c_token), json={
        "full_name": "Caregiver Name Updated",
        "contact_number": "+1-555-9876",
    })
    assert c_update_res.status_code == 200
    c_data = c_update_res.json()
    assert c_data["user"]["full_name"] == "Caregiver Name Updated"
    assert c_data["contact_number"] == "+1-555-9876"


# Scenario 8: Caregiver accessing assigned patients
def test_caregiver_accessing_assigned_patients(client):
    register(client, "cg.assigned@example.com", "caregiver")
    register(client, "pt.assigned@example.com", "patient")

    cg_token = login(client, "cg.assigned@example.com")
    pt_token = login(client, "pt.assigned@example.com")

    cg_profile = client.get("/api/v1/caregivers/me", headers=auth_header(cg_token)).json()
    pt_profile = client.get("/api/v1/patients/me", headers=auth_header(pt_token)).json()

    # Add health condition to patient
    client.put("/api/v1/patients/me", headers=auth_header(pt_token), json={
        "health_conditions": [{"condition_name": "Asthma", "description": "Use inhaler"}],
    })

    # Admin assigns caregiver to patient
    provision_assignment(client, cg_profile["caregiver_id"], pt_profile["patient_id"])

    # Caregiver lists assigned patients
    assigned_list = client.get("/api/v1/caregivers/assigned-patients", headers=auth_header(cg_token))
    assert assigned_list.status_code == 200
    items = assigned_list.json()["items"]
    assert len(items) == 1
    assert items[0]["patient_id"] == pt_profile["patient_id"]
    assert items[0]["email"] == "pt.assigned@example.com"

    # Caregiver retrieves specific assigned patient detail
    detail = client.get(
        f"/api/v1/caregivers/assigned-patients/{pt_profile['patient_id']}",
        headers=auth_header(cg_token),
    )
    assert detail.status_code == 200
    detail_data = detail.json()
    assert detail_data["patient_id"] == pt_profile["patient_id"]
    assert len(detail_data["health_conditions"]) == 1
    assert detail_data["health_conditions"][0]["condition_name"] == "Asthma"

    # Caregiver dashboard reflects assigned patient
    dash = client.get("/api/v1/caregivers/dashboard", headers=auth_header(cg_token)).json()
    assert dash["summary"]["assigned_patients"] == 1
    assert dash["summary"]["total_health_conditions"] == 1
    assert len(dash["patients"]) == 1

    # Patient's authorized caregivers list now includes this caregiver
    refreshed_pt = client.get("/api/v1/patients/me", headers=auth_header(pt_token)).json()
    assert len(refreshed_pt["caregivers"]) == 1
    assert refreshed_pt["caregivers"][0]["caregiver_id"] == cg_profile["caregiver_id"]


# Scenario 9: Unauthorized API request
def test_unauthorized_api_requests(client):
    # Missing token
    res1 = client.get("/api/v1/patients/me")
    assert res1.status_code == 401

    # Malformed token
    res2 = client.get("/api/v1/patients/me", headers={"Authorization": "Bearer invalid.token.payload"})
    assert res2.status_code == 401

    # Logout revokes token
    register(client, "logout.test@example.com", "patient")
    token = login(client, "logout.test@example.com")

    # Verified active request
    assert client.get("/api/v1/auth/me", headers=auth_header(token)).status_code == 200

    # Logout
    logout_res = client.post("/api/v1/auth/logout", headers=auth_header(token))
    assert logout_res.status_code == 204

    # Post-logout request with same token fails
    post_logout = client.get("/api/v1/auth/me", headers=auth_header(token))
    assert post_logout.status_code == 401



# Scenario 10: Database insertion, retrieval and account lifecycle
def test_database_insertion_and_retrieval(client):
    p = register(client, "db.patient@example.com", "patient")
    c = register(client, "db.caregiver@example.com", "caregiver")

    admin_token = login(client, "admin@example.com", "Admin-password-123")

    # Admin retrieves user list from DB
    users_res = client.get("/api/v1/admin/users", headers=auth_header(admin_token))
    assert users_res.status_code == 200
    user_emails = [u["email"] for u in users_res.json()["items"]]
    assert "db.patient@example.com" in user_emails
    assert "db.caregiver@example.com" in user_emails

    # Verify patient profile details
    patient_user = next(u for u in users_res.json()["items"] if u["email"] == "db.patient@example.com")
    caregiver_user = next(u for u in users_res.json()["items"] if u["email"] == "db.caregiver@example.com")
    assert patient_user["is_active"] is True
    assert patient_user["patient_id"] is not None
    assert caregiver_user["caregiver_id"] is not None

    # Patient adds health condition
    p_token = login(client, "db.patient@example.com")
    client.put("/api/v1/patients/me", headers=auth_header(p_token), json={
        "health_conditions": [{"condition_name": "Migraine", "description": "Triggered by bright light"}],
    })

    # Admin assigns caregiver to patient
    provision_assignment(client, caregiver_user["caregiver_id"], patient_user["patient_id"])

    # Admin checks audit events
    audit_res = client.get("/api/v1/admin/audit-events", headers=auth_header(admin_token))
    assert audit_res.status_code == 200
    actions = [e["action"] for e in audit_res.json()["items"]]
    assert "caregiver.assigned" in actions

    # Verify admin can deactivate and reactivate user
    deact = client.put(f"/api/v1/admin/users/{patient_user['user_id']}", headers=auth_header(admin_token), json={"is_active": False})
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    # Deactivated user cannot log in
    assert client.post("/api/v1/auth/login", json={"email": "db.patient@example.com", "password": "Secure-password-123"}).status_code == 401

    # Reactivate user
    react = client.put(f"/api/v1/admin/users/{patient_user['user_id']}", headers=auth_header(admin_token), json={"is_active": True})
    assert react.status_code == 200
    assert react.json()["is_active"] is True

    # User can log in again
    assert client.post("/api/v1/auth/login", json={"email": "db.patient@example.com", "password": "Secure-password-123"}).status_code == 200


def test_admin_dashboard_assignment_reassignment_and_role_access(client):
    register(client, "admin-workflow.patient@example.com", "patient")
    register(client, "admin-workflow.unassigned@example.com", "patient")
    register(client, "admin-workflow.first@example.com", "caregiver")
    register(client, "admin-workflow.second@example.com", "caregiver")
    register(client, "admin-workflow.third@example.com", "caregiver")

    admin_token = login(client, "admin@example.com", "Admin-password-123")
    admin_headers = auth_header(admin_token)
    patient_headers = auth_header(login(client, "admin-workflow.patient@example.com"))
    caregiver_headers = auth_header(login(client, "admin-workflow.first@example.com"))

    dashboard = client.get("/api/v1/admin/dashboard", headers=admin_headers)
    assert dashboard.status_code == 200
    assert dashboard.json()["summary"] == {
        "total_users": 6,
        "total_patients": 2,
        "total_caregivers": 3,
        "unassigned_patients": 2,
    }

    patients = client.get("/api/v1/admin/patients", headers=admin_headers).json()["items"]
    caregivers = client.get("/api/v1/admin/caregivers", headers=admin_headers).json()["items"]
    patient = next(item for item in patients if item["email"] == "admin-workflow.patient@example.com")
    first = next(item for item in caregivers if item["email"] == "admin-workflow.first@example.com")
    second = next(item for item in caregivers if item["email"] == "admin-workflow.second@example.com")
    third = next(item for item in caregivers if item["email"] == "admin-workflow.third@example.com")

    created = client.post(
        "/api/v1/admin/assign-caregiver",
        headers=admin_headers,
        json={"caregiver_id": first["caregiver_id"], "patient_id": patient["patient_id"]},
    )
    assert created.status_code == 201
    first_assignment_id = created.json()["assignment_id"]
    assert client.post(
        "/api/v1/admin/assign-caregiver",
        headers=admin_headers,
        json={"caregiver_id": first["caregiver_id"], "patient_id": patient["patient_id"]},
    ).status_code == 409
    assert client.post(
        "/api/v1/admin/assign-caregiver",
        headers=admin_headers,
        json={
            "caregiver_id": first["caregiver_id"],
            "patient_id": "00000000-0000-0000-0000-000000000001",
        },
    ).status_code == 404
    assert client.post(
        "/api/v1/admin/assign-caregiver",
        headers=admin_headers,
        json={"caregiver_id": second["caregiver_id"], "patient_id": patient["patient_id"]},
    ).status_code == 201

    duplicate_reassignment = client.put(
        f"/api/v1/admin/assignments/{first_assignment_id}",
        headers=admin_headers,
        json={"caregiver_id": second["caregiver_id"]},
    )
    assert duplicate_reassignment.status_code == 409

    reassigned = client.put(
        f"/api/v1/admin/assignments/{first_assignment_id}",
        headers=admin_headers,
        json={"caregiver_id": third["caregiver_id"]},
    )
    assert reassigned.status_code == 200
    assert reassigned.json()["caregiver_id"] == third["caregiver_id"]
    assert reassigned.json()["caregiver_name"] == third["full_name"]
    assert reassigned.json()["assignment_id"] == first_assignment_id

    assigned_after_update = client.get("/api/v1/admin/patients", headers=admin_headers).json()["items"]
    patient_after_update = next(item for item in assigned_after_update if item["patient_id"] == patient["patient_id"])
    assert patient_after_update["is_assigned"] is True
    assert {item["full_name"] for item in patient_after_update["assigned_caregivers"]} == {
        second["full_name"],
        third["full_name"],
    }

    old_caregiver_dashboard = client.get("/api/v1/caregivers/dashboard", headers=caregiver_headers)
    assert old_caregiver_dashboard.status_code == 200
    assert old_caregiver_dashboard.json()["summary"]["assigned_patients"] == 0
    old_assigned_patients = client.get(
        "/api/v1/caregivers/assigned-patients",
        headers=caregiver_headers,
    ).json()["items"]
    assert patient["patient_id"] not in {item["patient_id"] for item in old_assigned_patients}
    third_caregiver_headers = auth_header(login(client, "admin-workflow.third@example.com"))
    new_caregiver_dashboard = client.get(
        "/api/v1/caregivers/dashboard",
        headers=third_caregiver_headers,
    )
    assert new_caregiver_dashboard.status_code == 200
    assert new_caregiver_dashboard.json()["summary"]["assigned_patients"] == 1
    new_assigned_patients = client.get(
        "/api/v1/caregivers/assigned-patients",
        headers=third_caregiver_headers,
    ).json()["items"]
    assert patient["patient_id"] in {item["patient_id"] for item in new_assigned_patients}

    for path in ("/api/v1/admin/dashboard", "/api/v1/admin/patients", "/api/v1/admin/caregivers"):
        assert client.get(path, headers=patient_headers).status_code == 403
        assert client.get(path, headers=caregiver_headers).status_code == 403
    assert client.put(
        f"/api/v1/admin/assignments/{first_assignment_id}",
        headers=patient_headers,
        json={"caregiver_id": second["caregiver_id"]},
    ).status_code == 403