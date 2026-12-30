import secrets

import pytest
from pydantic import SecretStr
from sqlalchemy import ForeignKeyConstraint, UniqueConstraint, inspect
from sqlalchemy.orm import configure_mappers

from app.core.config import Settings
from app.db.base import Base
from app import models  # noqa: F401


def test_database_url_uses_environment_fields_and_encodes_password() -> None:
    password = f"{secrets.token_urlsafe(8)}@:/%"
    settings = Settings(
        db_user="pillsync_app",
        db_password=SecretStr(password),
        db_host="db.example.test",
        db_port=5544,
        db_name="pillsync",
    )

    url = settings.database_url

    assert url.drivername == "postgresql+psycopg"
    assert url.username == "pillsync_app"
    assert url.password == password
    assert url.host == "db.example.test"
    assert url.port == 5544
    assert url.database == "pillsync"
    assert password not in url.render_as_string(hide_password=True)
    assert "%40" in url.render_as_string(hide_password=False)


def test_managed_database_url_is_normalized_and_uses_tls() -> None:
    settings = Settings(
        _env_file=None,
        database_url_override=SecretStr(
            "postgresql://app-user:private-password@db.example.test:5432/pillsync"
        ),
        db_sslmode="require",
    )

    url = settings.database_url

    assert url.drivername == "postgresql+psycopg"
    assert url.host == "db.example.test"
    assert url.query["sslmode"] == "require"
    assert "private-password" not in url.render_as_string(hide_password=True)


def test_render_cors_origin_can_be_loaded_as_a_single_origin() -> None:
    settings = Settings(
        _env_file=None,
        cors_origins="https://pillsync.example",
    )

    assert settings.cors_origins == ["https://pillsync.example"]


def test_production_settings_require_strong_auth_and_tls_configuration() -> None:
    settings = Settings(
        _env_file=None,
        environment="production",
        jwt_secret_key=secrets.token_urlsafe(48),
        cors_origins=["https://pillsync.example"],
        db_sslmode="require",
    )
    assert settings.environment == "production"

    with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
        Settings(
            _env_file=None,
            environment="production",
            jwt_secret_key="too-short",
            cors_origins=["https://pillsync.example"],
            db_sslmode="require",
        )

    with pytest.raises(ValueError, match="CORS origins"):
        Settings(
            _env_file=None,
            environment="production",
            jwt_secret_key=secrets.token_urlsafe(48),
            cors_origins=["http://localhost:5173"],
            db_sslmode="require",
        )

    with pytest.raises(ValueError, match="must use TLS"):
        Settings(
            _env_file=None,
            environment="production",
            jwt_secret_key=secrets.token_urlsafe(48),
            cors_origins=["https://pillsync.example"],
            db_sslmode="prefer",
        )


def test_database_settings_load_db_environment_variables(monkeypatch) -> None:
    monkeypatch.setenv("DB_HOST", "db.example.test")
    monkeypatch.setenv("DB_PORT", "5544")
    monkeypatch.setenv("DB_NAME", "existing_app")
    monkeypatch.setenv("DB_USER", "existing_user")
    monkeypatch.setenv("DB_PASSWORD", "private-password")

    settings = Settings(_env_file=None)

    assert settings.db_host == "db.example.test"
    assert settings.db_port == 5544
    assert settings.db_name == "existing_app"
    assert settings.db_user == "existing_user"
    assert settings.db_password is not None
    assert settings.db_password.get_secret_value() == "private-password"


def test_database_url_requires_nonempty_user_and_password() -> None:
    missing_user = Settings(db_user=None, db_password=SecretStr("available"))
    missing_password = Settings(db_user="pillsync_app", db_password=None)
    blank_password = Settings(db_user="pillsync_app", db_password=SecretStr(""))

    with pytest.raises(ValueError, match="DB_USER"):
        _ = missing_user.database_url
    with pytest.raises(ValueError, match="DB_USER"):
        _ = missing_password.database_url
    with pytest.raises(ValueError, match="cannot be blank"):
        _ = blank_password.database_url


def test_database_models_expose_expected_tables_and_relationships() -> None:
    configure_mappers()

    assert set(Base.metadata.tables) == {
        "roles",
        "users",
        "patient_profiles",
        "caregiver_profiles",
        "caregiver_assignments",
        "health_conditions",
        "revoked_tokens",
        "medications",
        "medication_reminders",
        "medication_schedules",
        "medication_dose_reminders",
        "medication_history",
        "medicines",
        "medicine_scans",
        "user_device_tokens",
        "refill_reminders",
        "google_calendar_connections",
        "google_calendar_events",
    }

    user_table = Base.metadata.tables["users"]
    assert any(
        isinstance(constraint, UniqueConstraint)
        and [column.name for column in constraint.columns] == ["email"]
        for constraint in user_table.constraints
    )
    assert any(
        isinstance(constraint, ForeignKeyConstraint)
        and constraint.column_keys == ["role_id"]
        for constraint in user_table.constraints
    )
    assert "user_id" in user_table.c
    assert "password_hash" in user_table.c
    assert "id" not in user_table.c

    medicine_table = Base.metadata.tables["medicines"]
    assert set(medicine_table.c.keys()) == {
        "medicine_id",
        "patient_id",
        "medicine_name",
        "medicine_type",
        "dosage",
        "total_quantity",
        "quantity_unit",
        "quantity_updated_at",
        "refill_reminder_lead_days",
        "frequency",
        "health_condition_id",
        "start_date",
        "end_date",
        "instructions",
        "is_active",
    }
    assert {
        foreign_key.target_fullname
        for foreign_key in medicine_table.c.patient_id.foreign_keys
    } == {"patient_profiles.patient_id"}
    assert {
        foreign_key.target_fullname
        for foreign_key in medicine_table.c.health_condition_id.foreign_keys
    } == {"health_conditions.condition_id"}

    scan_table = Base.metadata.tables["medicine_scans"]
    assert set(scan_table.c.keys()) == {
        "scan_id",
        "patient_id",
        "medicine_id",
        "medicine_name_snapshot",
        "medicine_type_snapshot",
        "strength_snapshot",
        "brand_name",
        "expiry_date",
        "batch_number",
        "manufacturer",
        "generic_name",
        "dosage_form",
        "total_quantity",
        "manufacturing_date",
        "storage_instructions",
        "usage_instructions",
        "indications",
        "raw_ocr_text",
        "confidence",
        "scan_source",
        "scanned_at",
    }
    assert {
        foreign_key.target_fullname
        for foreign_key in scan_table.c.patient_id.foreign_keys
    } == {"patient_profiles.patient_id"}
    assert {
        foreign_key.target_fullname
        for foreign_key in scan_table.c.medicine_id.foreign_keys
    } == {"medicines.medicine_id"}

    schedule_table = Base.metadata.tables["medication_schedules"]
    assert set(schedule_table.c.keys()) == {
        "schedule_id",
        "patient_id",
        "medicine_id",
        "dosage_per_dose",
        "frequency",
        "scheduled_times",
        "start_date",
        "end_date",
        "repeat_type",
        "repeat_days",
        "food_instructions",
        "is_active",
    }
    assert {
        foreign_key.target_fullname
        for foreign_key in schedule_table.c.patient_id.foreign_keys
    } == {"patient_profiles.patient_id"}
    assert {
        foreign_key.target_fullname
        for foreign_key in schedule_table.c.medicine_id.foreign_keys
    } == {"medicines.medicine_id"}

    reminder_table = Base.metadata.tables["medication_dose_reminders"]
    assert set(reminder_table.c.keys()) == {
        "reminder_id",
        "patient_id",
        "medicine_id",
        "schedule_id",
        "scheduled_at",
        "generated_at",
        "snoozed_until",
        "snooze_count",
        "status",
        "action_at",
    }
    assert any(
        isinstance(constraint, UniqueConstraint)
        and [column.name for column in constraint.columns]
        == ["schedule_id", "scheduled_at"]
        for constraint in reminder_table.constraints
    )
    assert {
        foreign_key.target_fullname
        for foreign_key in reminder_table.c.patient_id.foreign_keys
    } == {"patient_profiles.patient_id"}
    assert {
        foreign_key.target_fullname
        for foreign_key in reminder_table.c.medicine_id.foreign_keys
    } == {"medicines.medicine_id"}
    assert {
        foreign_key.target_fullname
        for foreign_key in reminder_table.c.schedule_id.foreign_keys
    } == {"medication_schedules.schedule_id"}

    history_table = Base.metadata.tables["medication_history"]
    assert set(history_table.c.keys()) == {
        "history_id",
        "patient_id",
        "medicine_id",
        "schedule_id",
        "reminder_id",
        "scheduled_at",
        "medicine_name",
        "dosage_snapshot",
        "status",
        "action_at",
        "notes",
        "created_at",
    }
    assert any(
        isinstance(constraint, UniqueConstraint)
        and [column.name for column in constraint.columns] == ["reminder_id"]
        for constraint in history_table.constraints
    )
    assert {
        foreign_key.target_fullname
        for foreign_key in history_table.c.patient_id.foreign_keys
    } == {"patient_profiles.patient_id"}
    assert {
        foreign_key.target_fullname
        for foreign_key in history_table.c.medicine_id.foreign_keys
    } == {"medicines.medicine_id"}
    assert {
        foreign_key.target_fullname
        for foreign_key in history_table.c.schedule_id.foreign_keys
    } == {"medication_schedules.schedule_id"}
    assert {
        foreign_key.target_fullname
        for foreign_key in history_table.c.reminder_id.foreign_keys
    } == {"medication_dose_reminders.reminder_id"}

    recurring_reminder_table = Base.metadata.tables["medication_reminders"]
    assert set(recurring_reminder_table.c.keys()) == {
        "id",
        "medication_id",
        "patient_id",
        "scheduled_time",
        "timezone_name",
        "days_of_week",
        "is_active",
        "created_at",
    }

    device_tokens_table = Base.metadata.tables["user_device_tokens"]
    assert set(device_tokens_table.c.keys()) == {
        "device_token_id",
        "user_id",
        "device_id",
        "fcm_token",
        "created_at",
        "updated_at",
    }
    assert {
        foreign_key.target_fullname
        for foreign_key in device_tokens_table.c.user_id.foreign_keys
    } == {"users.user_id"}
    assert any(
        isinstance(constraint, UniqueConstraint)
        and [column.name for column in constraint.columns]
        == ["user_id", "device_id"]
        for constraint in device_tokens_table.constraints
    )
    assert any(
        isinstance(constraint, UniqueConstraint)
        and [column.name for column in constraint.columns] == ["fcm_token"]
        for constraint in device_tokens_table.constraints
    )


def test_startup_creates_missing_medicine_tables_without_replacing_existing_tables(
    client,
    test_session_local,
) -> None:
    engine = test_session_local.kw["bind"]
    inspector = inspect(engine)

    assert inspector.has_table("medicines")
    assert inspector.has_table("medication_schedules")
    assert inspector.has_table("medication_dose_reminders")
    assert inspector.has_table("medicine_scans")
    assert inspector.has_table("user_device_tokens")
    assert inspector.has_table("users")
    assert "email" in {
        column["name"] for column in inspector.get_columns("users")
    }
