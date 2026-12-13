import os

# This must be set before importing any PillSync application module.
os.environ["DB_NAME"] = "pillsync_automated_test_db"

from sqlalchemy import inspect, text
import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import Base, engine
from app.main import app as fastapi_app
import app.models


if settings.DB_NAME != "pillsync_automated_test_db":
    raise RuntimeError("SAFETY STOP: Not connected to the isolated test database.")


@pytest.fixture(scope="session", autouse=True)
def isolated_test_schema():
    if settings.DB_NAME != "pillsync_automated_test_db":
        raise RuntimeError("Refusing to run tests against a non-test database.")

    with engine.connect() as connection:
        database_name = connection.execute(
            text("SELECT current_database()")
        ).scalar_one()

    if database_name != "pillsync_automated_test_db":
        raise RuntimeError("Database connection safety check failed.")

    existing_tables = inspect(engine).get_table_names()

    if existing_tables:
        raise RuntimeError(
            "Test database is not empty. Refusing to modify existing tables: "
            + ", ".join(existing_tables)
        )

    Base.metadata.create_all(bind=engine)

    try:
        yield
    finally:
        Base.metadata.drop_all(bind=engine)


@pytest.fixture
def client():
    with TestClient(fastapi_app) as test_client:
        yield test_client


def test_database_is_isolated():
    with engine.connect() as connection:
        name = connection.execute(
            text("SELECT current_database()")
        ).scalar_one()

    assert name == "pillsync_automated_test_db"


def test_all_application_tables_are_registered():
    expected = {
        "users",
        "patient_profiles",
        "caregiver_profiles",
        "caregiver_patient_assignments",
        "medications",
        "medication_schedules",
        "reminders",
        "medication_dose_history",
        "medication_dose_events",
        "device_tokens",
        "appointments",
    }

    actual = set(inspect(engine).get_table_names())

    assert expected.issubset(actual)


def test_application_openapi_is_available(client):
    response = client.get("/openapi.json")

    assert response.status_code == 200

    paths = response.json().get("paths", {})

    assert "/api/auth/login" in paths
    assert "/api/medications/" in paths
    assert "/api/schedules/" in paths
    assert "/api/reminders/" in paths
    assert "/api/history/" in paths


def test_health_endpoint(client):
    response = client.get("/api/health")

    assert response.status_code == 200


def test_authentication_required_for_protected_endpoints(client):
    protected_paths = [
        "/api/auth/me",
        "/api/profiles/patient/me",
        "/api/profiles/caregiver/me",
        "/api/medications/",
        "/api/schedules/",
        "/api/reminders/",
        "/api/history/",
        "/api/appointments/",
    ]

    for path in protected_paths:
        response = client.get(path)

        assert response.status_code in (401, 403), (
            f"{path} returned {response.status_code} without authentication"
        )
