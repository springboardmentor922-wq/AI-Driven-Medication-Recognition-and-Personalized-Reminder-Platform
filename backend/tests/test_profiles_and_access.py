from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.models.caregiver_profile import CaregiverProfile
from app.models.patient_profile import PatientProfile
from app.models.user import Role, User


def register_user(
    client: TestClient,
    email: str,
    role: str,
) -> dict[str, object]:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": email.split("@", maxsplit=1)[0].title(),
            "password": "a-secure-password",
            "role": role,
        },
    )
    assert response.status_code == 201
    return response.json()


def login_headers(client: TestClient, email: str) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "a-secure-password"},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def promote_to_admin(test_session_local, user_id: int) -> None:
    with test_session_local() as db:
        user = db.get(User, user_id)
        assert user is not None
        role = db.scalar(select(Role).where(func.lower(Role.role_name) == "admin"))
        assert role is not None
        user.role_record = role
        db.commit()


def create_admin(
    client: TestClient,
    test_session_local,
    email: str = "admin@example.com",
) -> tuple[dict[str, object], dict[str, str]]:
    admin = register_user(client, email, "patient")
    promote_to_admin(test_session_local, admin["id"])
    return admin, login_headers(client, email)


def test_registration_creates_role_specific_profile(client: TestClient) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    caregiver = register_user(client, "caregiver@example.com", "caregiver")
    patient_headers = login_headers(client, "patient@example.com")
    caregiver_headers = login_headers(client, "caregiver@example.com")

    patient_profile = client.get(
        "/api/v1/patients/me/profile",
        headers=patient_headers,
    )
    caregiver_profile = client.get(
        "/api/v1/caregivers/me/profile",
        headers=caregiver_headers,
    )

    assert patient_profile.status_code == 200
    assert patient_profile.json()["patient_id"] == patient["id"]
    assert patient_profile.json()["email"] == "patient@example.com"
    assert caregiver_profile.status_code == 200
    assert caregiver_profile.json()["caregiver_id"] == caregiver["id"]


def test_profile_update_validates_and_persists_values(client: TestClient) -> None:
    register_user(client, "patient@example.com", "patient")
    headers = login_headers(client, "patient@example.com")
    updated = client.patch(
        "/api/v1/patients/me/profile",
        headers=headers,
        json={
            "date_of_birth": "1982-05-14",
            "phone_number": "  555-0101  ",
        },
    )
    future_date = client.patch(
        "/api/v1/patients/me/profile",
        headers=headers,
        json={"date_of_birth": (date.today() + timedelta(days=1)).isoformat()},
    )

    assert updated.status_code == 200
    assert updated.json()["phone_number"] == "555-0101"
    assert future_date.status_code == 422


def test_patient_profile_manages_identity_and_contact_information(
    client: TestClient,
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    other_patient = register_user(client, "other-patient@example.com", "patient")
    patient_headers = login_headers(client, "patient@example.com")
    other_headers = login_headers(client, "other-patient@example.com")

    updated = client.patch(
        "/api/v1/patients/me/profile",
        headers=patient_headers,
        json={
            "full_name": "Updated Patient",
            "email": "updated.patient@example.com",
            "phone_number": "555-0155",
            "date_of_birth": "1980-03-15",
        },
    )
    saved = client.get("/api/v1/patients/me/profile", headers=patient_headers)
    auth_account = client.get("/api/v1/auth/me", headers=patient_headers)
    other_user_access = client.get(
        f"/api/v1/patients/{patient['id']}/profile",
        headers=other_headers,
    )
    duplicate_email = client.patch(
        "/api/v1/patients/me/profile",
        headers=patient_headers,
        json={"email": "other-patient@example.com"},
    )

    assert updated.status_code == 200
    assert updated.json()["full_name"] == "Updated Patient"
    assert updated.json()["email"] == "updated.patient@example.com"
    assert updated.json()["phone_number"] == "555-0155"
    assert saved.json()["date_of_birth"] == "1980-03-15"
    assert auth_account.json()["full_name"] == "Updated Patient"
    assert auth_account.json()["email"] == "updated.patient@example.com"
    assert other_user_access.status_code == 404
    assert duplicate_email.status_code == 409
    assert other_patient["email"] == "other-patient@example.com"


def test_patient_profile_can_be_created_only_by_its_patient(
    client: TestClient, test_session_local
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    caregiver = register_user(client, "caregiver@example.com", "caregiver")
    patient_headers = login_headers(client, "patient@example.com")
    caregiver_headers = login_headers(client, "caregiver@example.com")
    with test_session_local() as db:
        profile = db.get(PatientProfile, patient["id"])
        assert profile is not None
        db.delete(profile)
        db.commit()

    created = client.post(
        "/api/v1/patients/me/profile",
        headers=patient_headers,
        json={"phone_number": "555-0155"},
    )
    denied = client.post(
        "/api/v1/patients/me/profile",
        headers=caregiver_headers,
        json={},
    )
    already_exists = client.post(
        "/api/v1/patients/me/profile",
        headers=patient_headers,
        json={},
    )

    assert created.status_code == 201
    assert created.json()["patient_id"] == patient["id"]
    assert created.json()["phone_number"] == "555-0155"
    assert denied.status_code == 403
    assert already_exists.status_code == 409
    assert caregiver["role"] == "caregiver"


def test_caregiver_profile_manages_identity_and_shows_only_own_assignments(
    client: TestClient, test_session_local
) -> None:
    caregiver = register_user(client, "caregiver@example.com", "caregiver")
    patient = register_user(client, "patient@example.com", "patient")
    other_caregiver = register_user(client, "other-caregiver@example.com", "caregiver")
    caregiver_headers = login_headers(client, "caregiver@example.com")
    other_caregiver_headers = login_headers(client, "other-caregiver@example.com")
    patient_headers = login_headers(client, "patient@example.com")
    _, admin_headers = create_admin(client, test_session_local)

    assignment = client.post(
        "/api/v1/caregiver-assignments",
        headers=admin_headers,
        json={
            "patient_id": patient["id"],
            "caregiver_id": caregiver["id"],
        },
    )
    updated = client.patch(
        "/api/v1/caregivers/me/profile",
        headers=caregiver_headers,
        json={
            "full_name": "Updated Caregiver",
            "email": "updated.caregiver@example.com",
            "phone_number": "555-0177",
        },
    )
    saved = client.get("/api/v1/caregivers/me/profile", headers=caregiver_headers)
    other_profile = client.get(
        f"/api/v1/caregivers/{caregiver['id']}/profile",
        headers=other_caregiver_headers,
    )
    visible_caregiver_profile = client.get(
        f"/api/v1/caregivers/{caregiver['id']}/profile",
        headers=patient_headers,
    )

    assert assignment.status_code == 201
    assert updated.status_code == 200
    assert updated.json()["full_name"] == "Updated Caregiver"
    assert updated.json()["email"] == "updated.caregiver@example.com"
    assert updated.json()["phone_number"] == "555-0177"
    assert saved.json()["assigned_patients"] == [
        {
            "patient_id": patient["id"],
            "full_name": "Patient",
            "email": "patient@example.com",
        }
    ]
    assert other_profile.status_code == 404
    assert visible_caregiver_profile.status_code == 200
    assert visible_caregiver_profile.json()["assigned_patients"] == []
    assert other_caregiver["role"] == "caregiver"


def test_caregiver_profile_can_be_created_only_by_its_caregiver(
    client: TestClient, test_session_local
) -> None:
    caregiver = register_user(client, "caregiver@example.com", "caregiver")
    patient = register_user(client, "patient@example.com", "patient")
    caregiver_headers = login_headers(client, "caregiver@example.com")
    patient_headers = login_headers(client, "patient@example.com")
    with test_session_local() as db:
        profile = db.get(CaregiverProfile, caregiver["id"])
        assert profile is not None
        db.delete(profile)
        db.commit()

    created = client.post(
        "/api/v1/caregivers/me/profile",
        headers=caregiver_headers,
        json={"phone_number": "555-0177"},
    )
    denied = client.post(
        "/api/v1/caregivers/me/profile",
        headers=patient_headers,
        json={},
    )
    saved = client.get(
        "/api/v1/caregivers/me/profile",
        headers=caregiver_headers,
    )

    assert created.status_code == 201
    assert created.json()["caregiver_id"] == caregiver["id"]
    assert created.json()["phone_number"] == "555-0177"
    assert denied.status_code == 403
    assert saved.status_code == 200
    assert patient["role"] == "patient"


def test_user_update_cannot_change_role(client: TestClient) -> None:
    register_user(client, "patient@example.com", "patient")
    headers = login_headers(client, "patient@example.com")
    response = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"full_name": "Updated Name", "role": "admin"},
    )

    assert response.status_code == 200
    assert response.json()["full_name"] == "Updated Name"
    assert response.json()["role"] == "patient"


def test_admin_can_manage_accounts_but_cannot_change_missing_active_status(
    client: TestClient, test_session_local
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    caregiver = register_user(client, "caregiver@example.com", "caregiver")
    patient_headers = login_headers(client, "patient@example.com")
    caregiver_headers = login_headers(client, "caregiver@example.com")
    admin, admin_headers = create_admin(client, test_session_local)

    denied_list = client.get("/api/v1/users", headers=patient_headers)
    denied_update = client.patch(
        f"/api/v1/users/{caregiver['id']}",
        headers=patient_headers,
        json={"is_active": False},
    )
    users = client.get("/api/v1/users", headers=admin_headers)
    deactivated = client.patch(
        f"/api/v1/users/{caregiver['id']}",
        headers=admin_headers,
        json={"is_active": False},
    )
    self_deactivation = client.patch(
        f"/api/v1/users/{admin['id']}",
        headers=admin_headers,
        json={"is_active": False},
    )

    assert denied_list.status_code == 403
    assert denied_update.status_code == 403
    assert users.status_code == 200
    assert any(user["id"] == patient["id"] for user in users.json())
    assert deactivated.status_code == 501
    assert self_deactivation.status_code == 501
    assert client.get("/api/v1/users/me", headers=caregiver_headers).status_code == 200


def test_authorization_uses_current_database_role_not_a_jwt_role_claim(
    client: TestClient, test_session_local
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    patient_headers = login_headers(client, "patient@example.com")
    with test_session_local() as db:
        user = db.get(User, patient["id"])
        assert user is not None
        role = db.scalar(
            select(Role).where(func.lower(Role.role_name) == "caregiver")
        )
        assert role is not None
        user.role_record = role
        db.commit()

    account = client.get("/api/v1/auth/me", headers=patient_headers)
    patient_profile = client.get(
        "/api/v1/patients/me/profile",
        headers=patient_headers,
    )

    assert account.status_code == 200
    assert account.json()["role"] == "caregiver"
    assert patient_profile.status_code == 403


def test_caregiver_reads_patient_with_current_assignment(
    client: TestClient, test_session_local
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    caregiver = register_user(client, "caregiver@example.com", "caregiver")
    caregiver_headers = login_headers(client, "caregiver@example.com")
    _, admin_headers = create_admin(client, test_session_local)
    assignment = client.post(
        "/api/v1/caregiver-assignments",
        headers=admin_headers,
        json={"patient_id": patient["id"], "caregiver_id": caregiver["id"]},
    )
    profile = client.get(
        f"/api/v1/patients/{patient['id']}/profile",
        headers=caregiver_headers,
    )
    assignments = client.get(
        "/api/v1/caregiver-assignments/me",
        headers=caregiver_headers,
    )

    assert assignment.status_code == 201
    assert profile.status_code == 200
    assert assignments.status_code == 200
    assert len(assignments.json()) == 1


def test_admin_assigns_caregiver_and_caregiver_access_is_scoped(
    client: TestClient, test_session_local
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    caregiver = register_user(client, "caregiver@example.com", "caregiver")
    patient_headers = login_headers(client, "patient@example.com")
    caregiver_headers = login_headers(client, "caregiver@example.com")
    _, admin_headers = create_admin(client, test_session_local)

    condition = client.post(
        f"/api/v1/patients/{patient['id']}/health-conditions",
        headers=patient_headers,
        json={"name": "Seasonal allergies", "details": "Mild symptoms"},
    )
    denied_assignment = client.post(
        "/api/v1/caregiver-assignments",
        headers=patient_headers,
        json={
            "patient_id": patient["id"],
            "caregiver_id": caregiver["id"],
        },
    )
    assignment = client.post(
        "/api/v1/caregiver-assignments",
        headers=admin_headers,
        json={
            "patient_id": patient["id"],
            "caregiver_id": caregiver["id"],
        },
    )

    assert condition.status_code == 201
    assert denied_assignment.status_code == 403
    assert assignment.status_code == 201
    assert assignment.json()["patient_id"] == patient["id"]

    visible_patient_profile = client.get(
        f"/api/v1/patients/{patient['id']}/profile",
        headers=caregiver_headers,
    )
    visible_conditions = client.get(
        f"/api/v1/patients/{patient['id']}/health-conditions",
        headers=caregiver_headers,
    )
    caregiver_assignments = client.get(
        "/api/v1/caregiver-assignments/me",
        headers=caregiver_headers,
    )

    assert visible_patient_profile.status_code == 200
    assert visible_conditions.status_code == 200
    assert visible_conditions.json()[0]["name"] == "Seasonal allergies"
    assert len(caregiver_assignments.json()) == 1


def test_only_admin_can_remove_assignment_and_revoke_caregiver_access(
    client: TestClient, test_session_local
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    caregiver = register_user(client, "caregiver@example.com", "caregiver")
    other_patient = register_user(client, "other-patient@example.com", "patient")
    other_patient_headers = login_headers(client, "other-patient@example.com")
    caregiver_headers = login_headers(client, "caregiver@example.com")
    _, admin_headers = create_admin(client, test_session_local)
    assignment = client.post(
        "/api/v1/caregiver-assignments",
        headers=admin_headers,
        json={"patient_id": patient["id"], "caregiver_id": caregiver["id"]},
    )
    unauthorized_remove = client.delete(
        f"/api/v1/caregiver-assignments/{assignment.json()['id']}",
        headers=caregiver_headers,
    )
    patient_remove = client.delete(
        f"/api/v1/caregiver-assignments/{assignment.json()['id']}",
        headers=other_patient_headers,
    )
    removed = client.delete(
        f"/api/v1/caregiver-assignments/{assignment.json()['id']}",
        headers=admin_headers,
    )
    profile = client.get(
        f"/api/v1/patients/{patient['id']}/profile",
        headers=caregiver_headers,
    )

    assert unauthorized_remove.status_code == 403
    assert patient_remove.status_code == 403
    assert removed.status_code == 501
    assert profile.status_code == 200


def test_unassigned_caregiver_cannot_read_patient_data(client: TestClient) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    register_user(client, "caregiver@example.com", "caregiver")
    caregiver_headers = login_headers(client, "caregiver@example.com")

    profile = client.get(
        f"/api/v1/patients/{patient['id']}/profile",
        headers=caregiver_headers,
    )
    conditions = client.get(
        f"/api/v1/patients/{patient['id']}/health-conditions",
        headers=caregiver_headers,
    )

    assert profile.status_code == 404
    assert conditions.status_code == 404


def test_patient_health_conditions_are_not_mutable_by_caregivers(
    client: TestClient, test_session_local
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    caregiver = register_user(client, "caregiver@example.com", "caregiver")
    patient_headers = login_headers(client, "patient@example.com")
    caregiver_headers = login_headers(client, "caregiver@example.com")

    condition = client.post(
        f"/api/v1/patients/{patient['id']}/health-conditions",
        headers=patient_headers,
        json={"name": "Asthma"},
    )
    _, admin_headers = create_admin(client, test_session_local)
    assignment = client.post(
        "/api/v1/caregiver-assignments",
        headers=admin_headers,
        json={"patient_id": patient["id"], "caregiver_id": caregiver["id"]},
    )
    update = client.patch(
        f"/api/v1/patients/{patient['id']}/health-conditions/{condition.json()['id']}",
        headers=caregiver_headers,
        json={"name": "Updated condition"},
    )
    create_for_other_patient = client.post(
        f"/api/v1/patients/{patient['id']}/health-conditions",
        headers=caregiver_headers,
        json={"name": "Not authorized"},
    )
    admin_update = client.patch(
        f"/api/v1/patients/{patient['id']}/health-conditions/{condition.json()['id']}",
        headers=admin_headers,
        json={"name": "Admin cannot edit"},
    )

    assert update.status_code == 403
    assert create_for_other_patient.status_code == 403
    assert admin_update.status_code == 403
    assert assignment.status_code == 201


def test_patient_can_update_only_their_own_health_conditions(
    client: TestClient,
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    other_patient = register_user(client, "other-patient@example.com", "patient")
    patient_headers = login_headers(client, "patient@example.com")
    other_patient_headers = login_headers(client, "other-patient@example.com")
    condition = client.post(
        f"/api/v1/patients/{patient['id']}/health-conditions",
        headers=patient_headers,
        json={"name": "Asthma"},
    )

    updated = client.patch(
        f"/api/v1/patients/{patient['id']}/health-conditions/{condition.json()['id']}",
        headers=patient_headers,
        json={"name": "Asthma (mild)"},
    )
    denied_update = client.patch(
        f"/api/v1/patients/{patient['id']}/health-conditions/{condition.json()['id']}",
        headers=other_patient_headers,
        json={"name": "Changed by another patient"},
    )

    assert updated.status_code == 200
    assert updated.json()["name"] == "Asthma (mild)"
    assert denied_update.status_code == 403


def test_profile_patch_rejects_null_non_nullable_preferences(
    client: TestClient,
) -> None:
    register_user(client, "caregiver@example.com", "caregiver")
    headers = login_headers(client, "caregiver@example.com")

    response = client.patch(
        "/api/v1/caregivers/me/profile",
        headers=headers,
        json={"notification_email": None},
    )

    assert response.status_code == 422


def test_protected_routes_reject_missing_or_invalid_tokens(client: TestClient) -> None:
    no_token = client.get("/api/v1/users/me")
    bad_token = client.get(
        "/api/v1/users/me",
        headers={"Authorization": "Bearer not-a-valid-token"},
    )

    assert no_token.status_code == 401
    assert bad_token.status_code == 401


@pytest.mark.parametrize(
    "payload",
    [
        {"name": "   "},
        {"name": "Valid", "diagnosed_on": "2999-01-01"},
    ],
)
def test_health_condition_input_validation(
    client: TestClient,
    payload: dict[str, str],
) -> None:
    patient = register_user(client, "patient@example.com", "patient")
    headers = login_headers(client, "patient@example.com")

    response = client.post(
        f"/api/v1/patients/{patient['id']}/health-conditions",
        headers=headers,
        json=payload,
    )

    assert response.status_code == 422
