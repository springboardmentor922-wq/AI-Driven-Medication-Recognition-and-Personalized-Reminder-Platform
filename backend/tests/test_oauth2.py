import uuid
from fastapi.testclient import TestClient
from backend.app.api.v1.endpoints import auth as auth_endpoints


def test_01_oauth_config_endpoint(client: TestClient):
    res = client.get("/api/v1/auth/oauth/config")
    assert res.status_code == 200
    data = res.json()
    assert "google_enabled" in data
    assert "google_client_id" in data


def test_02_google_oauth_login_provisions_and_reuses_user(client: TestClient, monkeypatch):
    uid = uuid.uuid4().hex[:8]
    oauth_email = f"google_user_{uid}@gmail.com"

    def fake_verify(token: str) -> dict:
        assert token == "valid-google-jwt-token-sample"
        return {
            "email": oauth_email,
            "email_verified": "true",
            "name": "Priya Nair",
            "aud": "test-client-id.apps.googleusercontent.com",
        }

    monkeypatch.setattr(auth_endpoints, "verify_google_id_token", fake_verify)

    # First login: attempts to pass ADMIN role should safely downgrade to PATIENT
    res1 = client.post(
        "/api/v1/auth/google",
        json={"id_token": "valid-google-jwt-token-sample", "role": "ADMIN"},
    )
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["email"] == oauth_email
    assert data1["role"] == "PATIENT"
    assert data1["full_name"] == "Priya Nair"

    # Returned JWT works against protected /auth/me endpoint
    me_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {data1['access_token']}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["email"] == oauth_email

    # Second login reuses the same user_id
    res2 = client.post(
        "/api/v1/auth/google",
        json={"id_token": "valid-google-jwt-token-sample", "role": "PATIENT"},
    )
    assert res2.status_code == 200
    assert res2.json()["user_id"] == data1["user_id"]


def test_03_google_oauth_rejects_unverified_or_bad_token(client: TestClient, monkeypatch):
    class FakeResp:
        status_code = 400
        def json(self):
            return {"error_description": "Invalid Value"}

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass
        def __enter__(self):
            return self
        def __exit__(self, *args):
            return False
        def get(self, *args, **kwargs):
            return FakeResp()

    monkeypatch.setattr(auth_endpoints.httpx, "Client", FakeClient)

    bad_res = client.post(
        "/api/v1/auth/google",
        json={"id_token": "forged-or-invalid-token-12345", "role": "PATIENT"},
    )
    assert bad_res.status_code == 401
