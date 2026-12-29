import asyncio
from datetime import date, datetime, timedelta, timezone
import sys
import tempfile
from pathlib import Path

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base, get_db, normalize_database_url  # noqa: E402
from app.core.security import hash_password, verify_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models import (  # noqa: E402
    AdherenceRecord,
    CaregiverAssignment,
    DosageSchedule,
    Medicine,
    Notification,
    NotificationPreference,
    PatientProfile,
    Prescription,
    ReminderLog,
    StockTransaction,
    User,
)
from app.seed import inspect_demo_seed_status, seed_demo_data  # noqa: E402


class SyncASGIClient:
    def __init__(self, asgi_app):
        self.asgi_app = asgi_app

    def request(self, method: str, url: str, **kwargs) -> httpx.Response:
        async def _call():
            transport = httpx.ASGITransport(app=self.asgi_app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
                return await ac.request(method, url, **kwargs)

        return asyncio.run(_call())

    def get(self, url: str, **kwargs) -> httpx.Response:
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs) -> httpx.Response:
        return self.request("POST", url, **kwargs)


@pytest.fixture()
def isolated_db():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "isolated_seed_test.db"
        engine = create_engine(
            f"sqlite:///{db_path.as_posix()}",
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
        )
        TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
        Base.metadata.create_all(bind=engine)

        def override_get_db():
            db = TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        try:
            yield TestingSessionLocal, SyncASGIClient(app)
        finally:
            app.dependency_overrides.pop(get_db, None)
            engine.dispose()


def _snapshot_counts(db) -> dict[str, int]:
    return {
        "users": db.query(User).count(),
        "preferences": db.query(NotificationPreference).count(),
        "profiles": db.query(PatientProfile).count(),
        "assignments": db.query(CaregiverAssignment).count(),
        "prescriptions": db.query(Prescription).count(),
        "medicines": db.query(Medicine).count(),
        "schedules": db.query(DosageSchedule).count(),
        "stock_tx": db.query(StockTransaction).count(),
        "adherence": db.query(AdherenceRecord).count(),
        "reminders": db.query(ReminderLog).count(),
        "notifications": db.query(Notification).count(),
    }


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_normalize_database_url():
    assert normalize_database_url("postgres://user:pass@host/db") == "postgresql://user:pass@host/db"
    assert (
        normalize_database_url("postgresql://user:pass@host/db?sslmode=require")
        == "postgresql://user:pass@host/db?sslmode=require"
    )
    assert normalize_database_url("sqlite:///./pillsync.db") == "sqlite:///./pillsync.db"


def test_seed_creates_all_demo_data_and_is_idempotent(isolated_db):
    SessionFactory, _ = isolated_db
    db = SessionFactory()
    try:
        first_summary = seed_demo_data(db)
        assert set(first_summary["created_users"]) == {
            "patient@pillsync.health",
            "caregiver@pillsync.health",
            "admin@pillsync.health",
        }
        assert first_summary["created_profiles"] == 2
        assert first_summary["created_assignments"] == 2
        assert first_summary["created_prescriptions"] == 1
        assert first_summary["created_medicines"] == 6
        assert first_summary["created_schedules"] == 7
        assert first_summary["created_stock_transactions"] == 6
        assert first_summary["created_adherence_records"] == 70
        assert first_summary["created_notifications"] >= 1
        assert first_summary["role_mismatches"] == []

        counts_after_first = _snapshot_counts(db)

        # Backdate refill notifications by 48h to prove idempotency beyond the 12h dedup window
        old_time = datetime.now(timezone.utc) - timedelta(hours=48)
        for n in db.query(Notification).filter(Notification.category == "refill").all():
            n.created_at = old_time
        db.commit()

        second_summary = seed_demo_data(db)
        assert second_summary["created_users"] == []
        assert len(second_summary["existing_users"]) == 3
        assert second_summary["created_preferences"] == 0
        assert second_summary["created_profiles"] == 0
        assert second_summary["created_assignments"] == 0
        assert second_summary["created_prescriptions"] == 0
        assert second_summary["created_medicines"] == 0
        assert second_summary["created_schedules"] == 0
        assert second_summary["created_stock_transactions"] == 0
        assert second_summary["created_adherence_records"] == 0
        assert second_summary["created_reminders"] == 0
        assert second_summary["created_notifications"] == 0

        counts_after_second = _snapshot_counts(db)
        assert counts_after_second == counts_after_first
    finally:
        db.close()


def test_seed_preserves_existing_non_demo_user_and_seeds_missing_demo_accounts(isolated_db):
    SessionFactory, _ = isolated_db
    db = SessionFactory()
    try:
        custom_user = User(
            email="real.patient@example.com",
            full_name="Real Patient",
            password_hash=hash_password("RealPass@999"),
            role="patient",
        )
        db.add(custom_user)
        db.flush()
        custom_profile = PatientProfile(
            owner_user_id=custom_user.id,
            full_name="Real Patient",
            relationship_label="Self",
        )
        db.add(custom_profile)
        db.flush()
        custom_med = Medicine(
            patient_profile_id=custom_profile.id,
            name="Ibuprofen",
            dosage="400mg",
            disease_category="Pain",
            initial_quantity=20.0,
            current_stock=11.0,
            quantity_per_dose=1.0,
        )
        db.add(custom_med)
        db.commit()

        # Previously `if db.query(User).first(): return` would skip everything here!
        summary = seed_demo_data(db)
        assert set(summary["created_users"]) == {
            "patient@pillsync.health",
            "caregiver@pillsync.health",
            "admin@pillsync.health",
        }

        preserved_user = db.query(User).filter(User.email == "real.patient@example.com").first()
        assert preserved_user is not None
        assert preserved_user.full_name == "Real Patient"
        assert verify_password("RealPass@999", preserved_user.password_hash)

        preserved_med = db.query(Medicine).filter(Medicine.id == custom_med.id).first()
        assert preserved_med is not None
        assert preserved_med.current_stock == 11.0
    finally:
        db.close()


def test_seed_never_overwrites_existing_demo_password_role_or_records(isolated_db):
    SessionFactory, _ = isolated_db
    db = SessionFactory()
    try:
        # Existing patient with custom password & custom name
        existing_patient = User(
            email="patient@pillsync.health",
            full_name="Custom Aarav",
            password_hash=hash_password("CustomSecret@42"),
            role="patient",
        )
        # Existing caregiver email mistakenly registered as patient (role mismatch!)
        mismatched_cg = User(
            email="caregiver@pillsync.health",
            full_name="Wrong Role User",
            password_hash=hash_password("KeepMe@123"),
            role="patient",
        )
        db.add_all([existing_patient, mismatched_cg])
        db.flush()

        self_profile = PatientProfile(
            owner_user_id=existing_patient.id,
            full_name="Aarav Sharma",
            relationship_label="Self",
            allergies="Shellfish",
        )
        db.add(self_profile)
        db.flush()

        existing_med = Medicine(
            patient_profile_id=self_profile.id,
            name="Amlodipine",
            dosage="5mg",
            disease_category="Blood Pressure",
            initial_quantity=30.0,
            current_stock=17.0,
            quantity_per_dose=1.0,
        )
        db.add(existing_med)
        db.flush()
        db.add(
            StockTransaction(
                medicine_id=existing_med.id,
                change_amount=17.0,
                reason="manual_adjustment",
                balance_after=17.0,
                recorded_by_user_id=existing_patient.id,
            )
        )
        db.add(
            AdherenceRecord(
                patient_profile_id=self_profile.id,
                medicine_id=existing_med.id,
                status="taken",
                quantity_consumed=1.0,
                recorded_by_user_id=existing_patient.id,
                notes="Real user dose",
            )
        )
        db.commit()

        summary = seed_demo_data(db)
        assert summary["created_users"] == ["admin@pillsync.health"]
        assert len(summary["role_mismatches"]) == 1
        assert summary["role_mismatches"][0]["email"] == "caregiver@pillsync.health"
        assert summary["role_mismatches"][0]["actual_role"] == "patient"
        assert summary["created_assignments"] == 0  # must NOT assign non-caregiver user

        reloaded_patient = db.query(User).filter(User.email == "patient@pillsync.health").first()
        assert reloaded_patient.full_name == "Custom Aarav"
        assert verify_password("CustomSecret@42", reloaded_patient.password_hash)
        assert not verify_password("Patient@123", reloaded_patient.password_hash)

        reloaded_cg = db.query(User).filter(User.email == "caregiver@pillsync.health").first()
        assert reloaded_cg.role == "patient"
        assert verify_password("KeepMe@123", reloaded_cg.password_hash)

        reloaded_profile = db.query(PatientProfile).filter(PatientProfile.id == self_profile.id).first()
        assert reloaded_profile.allergies == "Shellfish"

        reloaded_med = db.query(Medicine).filter(Medicine.id == existing_med.id).first()
        assert reloaded_med.current_stock == 17.0
        assert db.query(StockTransaction).filter(StockTransaction.medicine_id == existing_med.id).count() == 1
        assert db.query(AdherenceRecord).filter(AdherenceRecord.medicine_id == existing_med.id).count() == 1
        # Missing schedule on existing medicine WAS safely completed
        assert db.query(DosageSchedule).filter(DosageSchedule.medicine_id == existing_med.id).count() == 1
        # Missing second profile and remaining 5 medicines WERE completed
        assert db.query(PatientProfile).filter(PatientProfile.owner_user_id == existing_patient.id).count() == 2
        assert db.query(Medicine).filter(Medicine.name == "Metformin").count() == 1

        # Read-only status check reports password_matches_demo accurately without leaking hashes
        report = inspect_demo_seed_status(db, verify_passwords=True)
        by_email = {a["email"]: a for a in report["accounts"]}
        assert by_email["patient@pillsync.health"]["password_matches_demo"] is False
        assert by_email["caregiver@pillsync.health"]["role_matches"] is False
        assert by_email["admin@pillsync.health"]["password_matches_demo"] is True
        assert "password_hash" not in str(report)
        assert "Patient@123" not in str(report)
    finally:
        db.close()


def test_seed_completes_partial_demo_database_safely(isolated_db):
    SessionFactory, _ = isolated_db
    db = SessionFactory()
    try:
        # Simulate a half-finished previous seed: patient + 1 profile + 1 rx + 1 med (no schedules/tx/adherence)
        patient = User(
            email="patient@pillsync.health",
            full_name="Aarav Sharma",
            password_hash=hash_password("Patient@123"),
            role="patient",
        )
        db.add(patient)
        db.flush()
        self_profile = PatientProfile(
            owner_user_id=patient.id,
            full_name="Aarav Sharma",
            relationship_label="Self",
        )
        db.add(self_profile)
        db.flush()
        rx = Prescription(
            patient_profile_id=self_profile.id,
            uploaded_by_user_id=patient.id,
            doctor_name="Dr. Priya Nair",
            clinic_name="City Care Multispeciality Clinic",
            issued_date=date.today() - timedelta(days=20),
            expiry_date=date.today() + timedelta(days=10),
        )
        db.add(rx)
        db.flush()
        med = Medicine(
            patient_profile_id=self_profile.id,
            prescription_id=rx.id,
            name="Metformin",
            dosage="500mg",
            disease_category="Diabetes",
            initial_quantity=60.0,
            current_stock=34.0,
            quantity_per_dose=1.0,
        )
        db.add(med)
        db.commit()

        summary = seed_demo_data(db)
        assert set(summary["created_users"]) == {"caregiver@pillsync.health", "admin@pillsync.health"}
        assert summary["created_profiles"] == 1
        assert summary["created_assignments"] == 2
        assert summary["created_prescriptions"] == 0
        assert summary["created_medicines"] == 5
        assert db.query(DosageSchedule).filter(DosageSchedule.medicine_id == med.id).count() == 2
        assert db.query(StockTransaction).filter(StockTransaction.medicine_id == med.id).count() == 1
        assert db.query(AdherenceRecord).filter(AdherenceRecord.medicine_id == med.id).count() == 14
    finally:
        db.close()


def test_all_three_demo_logins_dashboards_and_rbac(isolated_db):
    SessionFactory, client = isolated_db
    db = SessionFactory()
    try:
        seed_demo_data(db)
    finally:
        db.close()

    # Patient login works even with surrounding whitespace and mixed case
    p_res = client.post(
        "/api/v1/auth/login",
        json={"email": "  Patient@PillSync.health  ", "password": "Patient@123"},
    )
    assert p_res.status_code == 200
    assert p_res.json()["user"]["role"] == "patient"
    p_token = p_res.json()["access_token"]

    c_res = client.post(
        "/api/v1/auth/login",
        json={"email": "caregiver@pillsync.health", "password": "Caregiver@123"},
    )
    assert c_res.status_code == 200
    assert c_res.json()["user"]["role"] == "caregiver"
    c_token = c_res.json()["access_token"]

    a_res = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@pillsync.health", "password": "Admin@123"},
    )
    assert a_res.status_code == 200
    assert a_res.json()["user"]["role"] == "admin"
    a_token = a_res.json()["access_token"]

    # Wrong password still returns clean 401
    bad_res = client.post(
        "/api/v1/auth/login",
        json={"email": "patient@pillsync.health", "password": "WrongPassword"},
    )
    assert bad_res.status_code == 401
    assert bad_res.json()["detail"] == "Invalid email or password"

    # Patient dashboard populated
    p_profiles = client.get("/api/v1/profiles", headers=_auth_headers(p_token))
    assert p_profiles.status_code == 200
    assert len(p_profiles.json()) == 2

    p_dash = client.get("/api/v1/analytics/dashboard", headers=_auth_headers(p_token))
    assert p_dash.status_code == 200
    p_data = p_dash.json()
    assert p_data["active_medicines_count"] == 6
    assert p_data["low_stock_count"] >= 2
    assert len(p_data["prescription_expiry_alerts"]) == 1

    # Caregiver dashboard populated
    c_assigns = client.get("/api/v1/caregivers/assignments", headers=_auth_headers(c_token))
    assert c_assigns.status_code == 200
    assert len(c_assigns.json()) == 2

    c_rep = client.get("/api/v1/analytics/caregiver-report", headers=_auth_headers(c_token))
    assert c_rep.status_code == 200
    assert c_rep.json()["assigned_patients_count"] == 2
    assert c_rep.json()["unread_alerts_count"] >= 1

    # Admin dashboard populated
    a_ana = client.get("/api/v1/admin/analytics", headers=_auth_headers(a_token))
    assert a_ana.status_code == 200
    assert a_ana.json()["users"]["total"] == 3
    assert a_ana.json()["active_medicines"] == 6

    a_users = client.get("/api/v1/admin/users", headers=_auth_headers(a_token))
    assert a_users.status_code == 200
    assert {u["role"] for u in a_users.json()} == {"patient", "caregiver", "admin"}

    # Strict RBAC restrictions remain enforced
    assert client.get("/api/v1/admin/analytics", headers=_auth_headers(p_token)).status_code == 403
    assert client.get("/api/v1/admin/users", headers=_auth_headers(p_token)).status_code == 403
    assert (
        client.get("/api/v1/analytics/caregiver-report", headers=_auth_headers(p_token)).status_code
        == 403
    )
    assert client.get("/api/v1/admin/analytics", headers=_auth_headers(c_token)).status_code == 403


def test_lifespan_respects_seed_demo_data_flag_and_handles_errors(monkeypatch):
    from app import main as main_mod

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "lifespan_test.db"
        engine = create_engine(
            f"sqlite:///{db_path.as_posix()}",
            connect_args={"check_same_thread": False},
        )
        SessionFactory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
        monkeypatch.setattr(main_mod, "engine", engine)
        monkeypatch.setattr(main_mod, "SessionLocal", SessionFactory)

        async def _run_lifespan():
            async with main_mod.lifespan(app):
                pass

        try:
            # 1. Disabled: no demo accounts created
            monkeypatch.setattr(main_mod.settings, "SEED_DEMO_DATA", False)
            asyncio.run(_run_lifespan())
            db = SessionFactory()
            assert db.query(User).count() == 0
            db.close()

            # 2. Enabled: seeds once and is idempotent on restart
            monkeypatch.setattr(main_mod.settings, "SEED_DEMO_DATA", True)
            asyncio.run(_run_lifespan())
            db = SessionFactory()
            first_counts = _snapshot_counts(db)
            assert first_counts["users"] == 3
            db.close()

            asyncio.run(_run_lifespan())
            db = SessionFactory()
            assert _snapshot_counts(db) == first_counts
            db.close()

            # 3. Seeding failure during startup is caught safely and rolled back
            def _boom(db_session):
                raise RuntimeError("simulated transient db error")

            monkeypatch.setattr(main_mod, "seed_demo_data", _boom)
            asyncio.run(_run_lifespan())
        finally:
            engine.dispose()
