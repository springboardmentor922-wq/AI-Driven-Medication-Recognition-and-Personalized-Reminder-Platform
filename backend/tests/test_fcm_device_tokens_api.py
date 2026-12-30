from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models.user_device_token import UserDeviceToken

DEVICE_TOKENS_URL = "/api/v1/users/me/device-tokens"


def register_and_login(
    client: TestClient,
    email: str,
) -> dict[str, str]:
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": email.split("@", maxsplit=1)[0].title(),
            "password": "a-secure-password",
            "role": "patient",
        },
    )
    assert registration.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "a-secure-password"},
    )
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_registration_supports_multiple_devices_and_replaces_tokens(
    client: TestClient,
    test_session_local,
) -> None:
    first_headers = register_and_login(client, "first-device-user@example.com")
    second_headers = register_and_login(client, "second-device-user@example.com")

    first_registration = client.post(
        DEVICE_TOKENS_URL,
        headers=first_headers,
        json={"device_id": "device-local-001", "fcm_token": "token-first"},
    )
    replaced_token = client.post(
        DEVICE_TOKENS_URL,
        headers=first_headers,
        json={"device_id": "device-local-001", "fcm_token": "token-refreshed"},
    )
    second_device = client.post(
        DEVICE_TOKENS_URL,
        headers=first_headers,
        json={"device_id": "device-local-002", "fcm_token": "token-second-device"},
    )
    transferred_token = client.post(
        DEVICE_TOKENS_URL,
        headers=second_headers,
        json={"device_id": "device-local-001", "fcm_token": "token-refreshed"},
    )

    assert first_registration.status_code == 200
    assert replaced_token.status_code == 200
    assert second_device.status_code == 200
    assert transferred_token.status_code == 200
    for response in (
        first_registration,
        replaced_token,
        second_device,
        transferred_token,
    ):
        assert "fcm_token" not in response.json()
        assert isinstance(response.json()["push_enabled"], bool)

    with test_session_local() as db:
        records = list(
            db.scalars(
                select(UserDeviceToken).order_by(UserDeviceToken.device_id)
            )
        )

    assert len(records) == 2
    assert records[0].device_id == "device-local-001"
    assert records[0].fcm_token == "token-refreshed"
    assert records[0].user_id != records[1].user_id
    assert records[1].device_id == "device-local-002"
    assert records[1].fcm_token == "token-second-device"


def test_device_token_registration_requires_authentication_and_valid_values(
    client: TestClient,
) -> None:
    unauthenticated = client.post(
        DEVICE_TOKENS_URL,
        json={"device_id": "device-local-001", "fcm_token": "token"},
    )
    blank_token = client.post(
        DEVICE_TOKENS_URL,
        headers=register_and_login(client, "validation-user@example.com"),
        json={"device_id": "device-local-001", "fcm_token": "  "},
    )

    assert unauthenticated.status_code == 401
    assert blank_token.status_code == 422
