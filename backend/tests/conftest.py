import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.database import Base, get_db
from backend.main import create_app
from backend.models import Role, User
from backend.utils.security import hash_password


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)
    with TestingSession() as database:
        roles = {name: Role(role_name=name) for name in ("patient", "caregiver", "admin")}
        database.add_all(roles.values())
        database.commit()
        database.add(User(
            user_id=uuid.uuid4(),
            full_name="PillSync Admin",
            email="admin@example.com",
            password_hash=hash_password("Admin-password-123"),
            role=roles["admin"],
        ))
        database.commit()

    def override_get_db():
        with TestingSession() as database:
            yield database

    application = create_app(init_db=False)
    application.dependency_overrides[get_db] = override_get_db
    with TestClient(application) as test_client:
        yield test_client
    application.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def register(client: TestClient, email: str, role: str) -> dict:
    response = client.post("/api/v1/auth/register", json={
        "full_name": email.split("@")[0].title(),
        "email": email,
        "password": "Secure-password-123",
        "role": role,
    })
    assert response.status_code == 201, response.text
    return response.json()


def login(client: TestClient, email: str, password: str = "Secure-password-123") -> str:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def provision_assignment(client: TestClient, caregiver_id: str, patient_id: str) -> dict:
    admin_token = login(client, "admin@example.com", "Admin-password-123")
    result = client.post(
        "/api/v1/admin/assign-caregiver",
        json={"caregiver_id": caregiver_id, "patient_id": patient_id},
        headers=auth_header(admin_token),
    )
    assert result.status_code == 201, result.text
    return result.json()