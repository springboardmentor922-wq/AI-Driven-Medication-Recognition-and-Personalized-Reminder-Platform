from uuid import uuid4
import os
from datetime import datetime, timedelta, timezone

# Set the isolated database before importing application modules.
os.environ["DB_NAME"] = "pillsync_automated_test_db"

import pytest
from sqlalchemy import inspect, text
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import Base, engine, SessionLocal
from app.core.security import create_access_token
from app.main import app as fastapi_app
from app.models import User, MedicationDoseHistory

import app.models


@pytest.fixture(scope="session", autouse=True)
def isolated_analytics_schema():
    if settings.DB_NAME != "pillsync_automated_test_db":
        raise RuntimeError("SAFETY STOP: Wrong database configuration.")

    with engine.connect() as connection:
        actual_db = connection.execute(
            text("SELECT current_database()")
        ).scalar_one()

    if actual_db != "pillsync_automated_test_db":
        raise RuntimeError("SAFETY STOP: Database identity mismatch.")

    existing_tables = inspect(engine).get_table_names()

    if existing_tables:
        raise RuntimeError(
            "SAFETY STOP: Test database is not empty: "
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


@pytest.fixture
def db_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.rollback()
        db.close()


@pytest.fixture
def analytics_users(db_session):
    users = {}
    run_id = uuid4().hex

    for role, email in [
        ("patient", "analytics-patient@example.invalid"),
        ("patient", "analytics-other-patient@example.invalid"),
        ("caregiver", "analytics-caregiver@example.invalid"),
        ("admin", "analytics-admin@example.invalid"),
        ("patient", "analytics-empty-patient@example.invalid"),
    ]:
        original_email = email
        email = email.replace("@example.invalid", f"-{run_id}@example.invalid")

        user = User(
            email=email,
            hashed_password="synthetic-test-hash",
            role=role,
            is_active=True,
        )
        db_session.add(user)
        db_session.flush()
        users[original_email] = user

    db_session.commit()

    return {
        "patient": users["analytics-patient@example.invalid"],
        "other_patient": users["analytics-other-patient@example.invalid"],
        "caregiver": users["analytics-caregiver@example.invalid"],
        "admin": users["analytics-admin@example.invalid"],
        "empty_patient": users["analytics-empty-patient@example.invalid"],
    }


@pytest.fixture
def analytics_records(db_session, analytics_users):
    patient = analytics_users["patient"]
    other_patient = analytics_users["other_patient"]

    now = datetime.now(timezone.utc).replace(microsecond=0)

    rows = [
        MedicationDoseHistory(
            patient_id=patient.id,
            medication_name="Alpha Tablet",
            dosage="1 tablet",
            scheduled_for=now - timedelta(hours=5),
            actual_action_at=now - timedelta(hours=5) + timedelta(minutes=10),
            status="taken",
            snooze_count=0,
        ),
        MedicationDoseHistory(
            patient_id=patient.id,
            medication_name="Alpha Tablet",
            dosage="1 tablet",
            scheduled_for=now - timedelta(hours=4),
            actual_action_at=now - timedelta(hours=4) + timedelta(minutes=45),
            status="taken",
            snooze_count=0,
        ),
        MedicationDoseHistory(
            patient_id=patient.id,
            medication_name="Alpha Tablet",
            dosage="1 tablet",
            scheduled_for=now - timedelta(hours=3),
            status="missed",
            snooze_count=0,
        ),
        MedicationDoseHistory(
            patient_id=patient.id,
            medication_name="Beta Capsule",
            dosage="1 capsule",
            scheduled_for=now - timedelta(hours=2),
            status="pending",
            snooze_count=0,
        ),
        MedicationDoseHistory(
            patient_id=patient.id,
            medication_name="Beta Capsule",
            dosage="1 capsule",
            scheduled_for=now - timedelta(hours=1),
            status="snoozed",
            snooze_count=1,
        ),
        # A separate patient's record must never appear in this response.
        MedicationDoseHistory(
            patient_id=other_patient.id,
            medication_name="PRIVATE OTHER PATIENT MEDICINE",
            dosage="1 tablet",
            scheduled_for=now - timedelta(hours=1),
            status="taken",
            actual_action_at=now - timedelta(hours=1) + timedelta(minutes=5),
            snooze_count=0,
        ),
    ]

    db_session.add_all(rows)
    db_session.commit()

    return rows


def auth_headers(user):
    token = create_access_token(str(user.id), user.role)
    return {"Authorization": f"Bearer {token}"}


def test_analytics_requires_authentication(client):
    response = client.get("/api/analytics/")

    assert response.status_code == 401


@pytest.mark.parametrize("role", ["caregiver", "admin"])
def test_non_patient_roles_are_forbidden(
    client,
    analytics_users,
    role,
):
    user = analytics_users[role]

    response = client.get(
        "/api/analytics/",
        headers=auth_headers(user),
    )

    assert response.status_code == 403


def test_patient_analytics_kpis_and_breakdown(
    client,
    analytics_users,
    analytics_records,
):
    patient = analytics_users["patient"]

    response = client.get(
        "/api/analytics/?days=30&period=daily",
        headers=auth_headers(patient),
    )

    assert response.status_code == 200

    data = response.json()
    kpis = data["kpis"]

    assert kpis["total_taken"] == 2
    assert kpis["total_missed"] == 1
    assert kpis["completed_doses"] == 3

    assert kpis["adherence_rate"] == 66.7
    assert kpis["on_time_taken"] == 1
    assert kpis["on_time_rate"] == 50.0

    assert kpis["pending_doses"] == 1
    assert kpis["snoozed_doses"] == 1
    assert kpis["total_records"] == 5

    assert data["status_breakdown"] == {
        "taken": 2,
        "missed": 1,
        "pending": 1,
        "snoozed": 1,
    }

    assert len(data["medication_breakdown"]) == 2
    assert len(data["time_breakdown"]) == 4
    assert len(data["trend"]) >= 1
    assert len(data["insights"]) >= 1


def test_patient_analytics_never_exposes_another_patient(
    client,
    analytics_users,
    analytics_records,
):
    patient = analytics_users["patient"]

    response = client.get(
        "/api/analytics/",
        headers=auth_headers(patient),
    )

    assert response.status_code == 200

    data = response.json()

    assert data["kpis"]["total_records"] == 5

    medication_names = {
        item["medication_name"]
        for item in data["medication_breakdown"]
    }

    assert medication_names == {"Alpha Tablet", "Beta Capsule"}
    assert "PRIVATE OTHER PATIENT MEDICINE" not in str(data)


def test_patient_with_no_history_gets_zero_metrics(
    client,
    analytics_users,
):
    patient = analytics_users["empty_patient"]

    response = client.get(
        "/api/analytics/",
        headers=auth_headers(patient),
    )

    assert response.status_code == 200

    data = response.json()
    kpis = data["kpis"]

    assert kpis["adherence_rate"] == 0
    assert kpis["total_taken"] == 0
    assert kpis["total_missed"] == 0
    assert kpis["on_time_rate"] == 0
    assert kpis["total_records"] == 0

    assert data["trend"] == []
    assert data["medication_breakdown"] == []


def test_analytics_rejects_invalid_period(
    client,
    analytics_users,
):
    patient = analytics_users["patient"]

    response = client.get(
        "/api/analytics/?period=yearly",
        headers=auth_headers(patient),
    )

    assert response.status_code == 422


# ============================================================
# CAREGIVER ANALYTICS TESTS
# ============================================================

from app.models.profile import (
    CaregiverPatientAssignment,
    CaregiverProfile,
    PatientProfile,
)


@pytest.fixture
def caregiver_analytics_setup(db_session, analytics_users):
    caregiver = analytics_users["caregiver"]
    patient = analytics_users["patient"]
    other_patient = analytics_users["other_patient"]
    empty_patient = analytics_users["empty_patient"]

    caregiver_profile = CaregiverProfile(
        user_id=caregiver.id,
        full_name="Test Caregiver",
    )

    patient_profile = PatientProfile(
        user_id=patient.id,
        full_name="Assigned Test Patient",
    )

    other_patient_profile = PatientProfile(
        user_id=other_patient.id,
        full_name="Unassigned Test Patient",
    )

    empty_patient_profile = PatientProfile(
        user_id=empty_patient.id,
        full_name="Empty Test Patient",
    )

    db_session.add_all([
        caregiver_profile,
        patient_profile,
        other_patient_profile,
        empty_patient_profile,
    ])
    db_session.flush()

    db_session.add_all([
        CaregiverPatientAssignment(
            caregiver_profile_id=caregiver_profile.id,
            patient_profile_id=patient_profile.id,
            relationship_label="Family",
        ),
        CaregiverPatientAssignment(
            caregiver_profile_id=caregiver_profile.id,
            patient_profile_id=empty_patient_profile.id,
            relationship_label="Family",
        ),
    ])

    db_session.commit()

    return {
        "caregiver_profile": caregiver_profile,
        "patient_profile": patient_profile,
        "other_patient_profile": other_patient_profile,
        "empty_patient_profile": empty_patient_profile,
    }


def test_caregiver_analytics_requires_authentication(
    client,
    caregiver_analytics_setup,
):
    profile_id = caregiver_analytics_setup["patient_profile"].id

    response = client.get(
        f"/api/caregiver/analytics/{profile_id}"
    )

    assert response.status_code == 401


@pytest.mark.parametrize("role", ["patient", "admin"])
def test_non_caregiver_cannot_access_caregiver_analytics(
    client,
    analytics_users,
    caregiver_analytics_setup,
    role,
):
    user = analytics_users[role]
    profile_id = caregiver_analytics_setup["patient_profile"].id

    response = client.get(
        f"/api/caregiver/analytics/{profile_id}",
        headers=auth_headers(user),
    )

    assert response.status_code == 403


def test_caregiver_can_access_assigned_patient_analytics(
    client,
    analytics_users,
    analytics_records,
    caregiver_analytics_setup,
):
    caregiver = analytics_users["caregiver"]
    patient_profile = caregiver_analytics_setup["patient_profile"]

    response = client.get(
        f"/api/caregiver/analytics/{patient_profile.id}?days=30&period=daily",
        headers=auth_headers(caregiver),
    )

    assert response.status_code == 200

    data = response.json()

    assert data["patient"]["profile_id"] == patient_profile.id
    assert data["patient"]["user_id"] == analytics_users["patient"].id
    assert data["patient"]["name"] == "Assigned Test Patient"

    assert data["kpis"]["total_taken"] == 2
    assert data["kpis"]["total_missed"] == 1
    assert data["kpis"]["total_records"] == 5

    assert data["status_breakdown"] == {
        "taken": 2,
        "missed": 1,
        "pending": 1,
        "snoozed": 1,
    }


def test_caregiver_cannot_access_unassigned_patient(
    client,
    analytics_users,
    caregiver_analytics_setup,
):
    caregiver = analytics_users["caregiver"]
    other_profile = caregiver_analytics_setup["other_patient_profile"]

    response = client.get(
        f"/api/caregiver/analytics/{other_profile.id}",
        headers=auth_headers(caregiver),
    )

    assert response.status_code == 404


def test_caregiver_without_profile_cannot_access_analytics(
    client,
    db_session,
    caregiver_analytics_setup,
):
    user = User(
        email=f"caregiver-without-profile-{uuid4().hex}@example.invalid",
        hashed_password="synthetic-test-hash",
        role="caregiver",
        is_active=True,
    )

    db_session.add(user)
    db_session.commit()

    patient_profile = caregiver_analytics_setup["patient_profile"]

    response = client.get(
        f"/api/caregiver/analytics/{patient_profile.id}",
        headers=auth_headers(user),
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Caregiver profile not found."


def test_caregiver_can_view_empty_assigned_patient_analytics(
    client,
    analytics_users,
    caregiver_analytics_setup,
):
    caregiver = analytics_users["caregiver"]
    empty_profile = caregiver_analytics_setup["empty_patient_profile"]

    response = client.get(
        f"/api/caregiver/analytics/{empty_profile.id}",
        headers=auth_headers(caregiver),
    )

    assert response.status_code == 200

    data = response.json()

    assert data["patient"]["name"] == "Empty Test Patient"
    assert data["kpis"]["total_records"] == 0
    assert data["kpis"]["total_taken"] == 0
    assert data["kpis"]["total_missed"] == 0
    assert data["kpis"]["adherence_rate"] == 0
    assert data["trend"] == []
    assert data["medication_breakdown"] == []


def test_caregiver_analytics_does_not_expose_other_patient_records(
    client,
    analytics_users,
    analytics_records,
    caregiver_analytics_setup,
):
    caregiver = analytics_users["caregiver"]
    patient_profile = caregiver_analytics_setup["patient_profile"]

    response = client.get(
        f"/api/caregiver/analytics/{patient_profile.id}",
        headers=auth_headers(caregiver),
    )

    assert response.status_code == 200

    data = response.json()

    assert data["kpis"]["total_records"] == 5

    medication_names = {
        item["medication_name"]
        for item in data["medication_breakdown"]
    }

    assert medication_names == {"Alpha Tablet", "Beta Capsule"}
    assert "PRIVATE OTHER PATIENT MEDICINE" not in str(data)
