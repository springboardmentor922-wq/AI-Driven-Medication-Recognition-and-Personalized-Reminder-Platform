from fastapi.testclient import TestClient


def test_register_login_and_read_current_user(client: TestClient) -> None:
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": "  PATIENT@example.com ",
            "full_name": "  Pat Patient  ",
            "password": "a-secure-password",
            "role": "patient",
        },
    )

    assert registration.status_code == 201
    user = registration.json()
    assert user["email"] == "patient@example.com"
    assert user["full_name"] == "Pat Patient"
    assert user["role"] == "patient"
    assert "hashed_password" not in user

    login = client.post(
        "/api/v1/auth/login",
        data={"username": "PATIENT@example.com", "password": "a-secure-password"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]

    current_user = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert current_user.status_code == 200
    assert current_user.json()["id"] == user["id"]


def test_registration_rejects_admin_role(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "admin@example.com",
            "full_name": "Admin User",
            "password": "a-secure-password",
            "role": "admin",
        },
    )

    assert response.status_code == 422


def test_registration_rejects_non_string_email(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": 123,
            "full_name": "Pat Patient",
            "password": "a-secure-password",
        },
    )

    assert response.status_code == 422


def test_registration_rejects_password_over_bcrypt_limit(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "patient@example.com",
            "full_name": "Pat Patient",
            "password": "🙂" * 19,
        },
    )

    assert response.status_code == 422


def test_duplicate_registration_returns_conflict(client: TestClient) -> None:
    user = {
        "email": "patient@example.com",
        "full_name": "Pat Patient",
        "password": "a-secure-password",
    }

    assert client.post("/api/v1/auth/register", json=user).status_code == 201
    duplicate = client.post("/api/v1/auth/register", json=user)

    assert duplicate.status_code == 409


def test_login_rejects_incorrect_password(client: TestClient) -> None:
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "patient@example.com",
            "full_name": "Pat Patient",
            "password": "a-secure-password",
        },
    )
    response = client.post(
        "/api/v1/auth/login",
        data={"username": "patient@example.com", "password": "wrong-password"},
    )

    assert response.status_code == 401


def test_logout_revokes_only_the_current_access_token(client: TestClient) -> None:
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": "logout@example.com",
            "full_name": "Logout Patient",
            "password": "a-secure-password",
            "role": "patient",
        },
    )
    assert registration.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        data={
            "username": "logout@example.com",
            "password": "a-secure-password",
        },
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    second_login = client.post(
        "/api/v1/auth/login",
        data={
            "username": "logout@example.com",
            "password": "a-secure-password",
        },
    )
    second_headers = {
        "Authorization": f"Bearer {second_login.json()['access_token']}"
    }

    before_logout = client.get("/api/v1/auth/me", headers=headers)
    logout = client.post("/api/v1/auth/logout", headers=headers)
    after_logout = client.get("/api/v1/auth/me", headers=headers)
    other_token = client.get("/api/v1/auth/me", headers=second_headers)
    no_token_logout = client.post("/api/v1/auth/logout")

    assert before_logout.status_code == 200
    assert logout.status_code == 204
    assert after_logout.status_code == 401
    assert other_token.status_code == 200
    assert no_token_logout.status_code == 401
