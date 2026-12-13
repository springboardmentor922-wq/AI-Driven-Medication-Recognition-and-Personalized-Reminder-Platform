import os
from datetime import date, datetime, timezone

# Force the isolated database before importing application modules.
os.environ["DB_NAME"] = "pillsync_automated_test_db"

import pytest
from sqlalchemy import inspect, text

from app.core.config import settings
from app.core.database import Base, engine, SessionLocal
from app.models import (
    User,
    PatientProfile,
    CaregiverProfile,
    CaregiverPatientAssignment,
    Medication,
    MedicationRefillAlert,
    MedicationRefillAlertDelivery,
)

import app.models
import app.services.refill_alert_service as refill_service


@pytest.fixture(scope="session", autouse=True)
def isolated_refill_schema():
    if settings.DB_NAME != "pillsync_automated_test_db":
        raise RuntimeError("SAFETY STOP: Wrong database configuration.")

    with engine.connect() as connection:
        actual_db = connection.execute(
            text("SELECT current_database()")
        ).scalar_one()

    if actual_db != "pillsync_automated_test_db":
        raise RuntimeError("SAFETY STOP: Database identity mismatch.")

    existing = inspect(engine).get_table_names()

    if existing:
        raise RuntimeError(
            "SAFETY STOP: Test database is not empty: "
            + ", ".join(existing)
        )

    Base.metadata.create_all(bind=engine)

    try:
        yield
    finally:
        Base.metadata.drop_all(bind=engine)


def test_refill_alert_lifecycle(monkeypatch):
    assert settings.DB_NAME == "pillsync_automated_test_db"

    # Keep push delivery disabled and detect any attempted dispatch.
    monkeypatch.setattr(
        refill_service.settings,
        "FIREBASE_ENABLED",
        False,
    )

    dispatch_calls = []

    def unexpected_dispatch(*args, **kwargs):
        dispatch_calls.append((args, kwargs))
        raise AssertionError(
            "Push dispatch must not run when Firebase is disabled."
        )

    monkeypatch.setattr(
        refill_service,
        "_send_to_user",
        unexpected_dispatch,
    )

    db = SessionLocal()

    try:
        patient = User(
            email="refill-test-patient@example.invalid",
            hashed_password="test-only-hash",
            role="patient",
            is_active=True,
        )

        caregiver = User(
            email="refill-test-caregiver@example.invalid",
            hashed_password="test-only-hash",
            role="caregiver",
            is_active=True,
        )

        db.add_all([patient, caregiver])
        db.flush()

        patient_profile = PatientProfile(
            user_id=patient.id,
            full_name="Synthetic Test Patient",
        )

        caregiver_profile = CaregiverProfile(
            user_id=caregiver.id,
            full_name="Synthetic Test Caregiver",
        )

        db.add_all([patient_profile, caregiver_profile])
        db.flush()

        assignment = CaregiverPatientAssignment(
            caregiver_profile_id=caregiver_profile.id,
            patient_profile_id=patient_profile.id,
            relationship_label="Test caregiver",
        )

        medication = Medication(
            patient_id=patient.id,
            name="Synthetic Refill Test Medicine",
            dosage="1 tablet",
            quantity=3,
            frequency="Once daily",
            start_date=date.today(),
            is_active=True,
        )

        db.add_all([assignment, medication])
        db.commit()

        # First pass: create the low-stock alert and deliveries.
        first = refill_service.process_refill_stock_alerts(
            db,
            now_utc=datetime.now(timezone.utc),
        )

        assert first["alerts_created"] == 1
        assert first["delivery_records_created"] == 2

        alert = (
            db.query(MedicationRefillAlert)
            .filter(
                MedicationRefillAlert.medication_id == medication.id
            )
            .one()
        )

        assert alert.status == "active"
        assert alert.quantity_at_alert == 3

        deliveries = (
            db.query(MedicationRefillAlertDelivery)
            .filter(
                MedicationRefillAlertDelivery.alert_id == alert.id
            )
            .all()
        )

        assert len(deliveries) == 2

        recipients = {
            (row.recipient_user_id, row.recipient_role, row.status)
            for row in deliveries
        }

        assert (
            patient.id, "patient", "pending"
        ) in recipients

        assert (
            caregiver.id, "caregiver", "pending"
        ) in recipients

        # Second pass: no duplicate active alert or deliveries.
        second = refill_service.process_refill_stock_alerts(
            db,
            now_utc=datetime.now(timezone.utc),
        )

        assert second["alerts_created"] == 0
        assert second["delivery_records_created"] == 0

        assert (
            db.query(MedicationRefillAlert)
            .filter(
                MedicationRefillAlert.medication_id == medication.id,
                MedicationRefillAlert.status == "active",
            )
            .count()
        ) == 1

        assert (
            db.query(MedicationRefillAlertDelivery)
            .filter(
                MedicationRefillAlertDelivery.alert_id == alert.id
            )
            .count()
        ) == 2

        # Restock: the active alert should resolve.
        medication.quantity = 12
        db.commit()

        recovery = refill_service.process_refill_stock_alerts(
            db,
            now_utc=datetime.now(timezone.utc),
        )

        assert recovery["alerts_resolved"] == 1

        db.refresh(alert)
        assert alert.status == "resolved"
        assert alert.resolved_at is not None

        # Firebase is disabled: no external push call is allowed.
        assert dispatch_calls == []

    finally:
        db.close()
