from datetime import datetime, timedelta
from io import BytesIO
from zoneinfo import ZoneInfo

from PIL import Image
import pytesseract
from sqlalchemy import text

from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.database.connection import get_db
from app.models import User
from app.services.admin_provision import provision_admin
from app.core.config import TIME_ZONE
from app.services.medications import send_due_reminder_emails


def register(client, email, role="patient"):
    return client.post(
        "/auth/register",
        json={
            "full_name": "Test User",
            "email": email,
            "password": "Strong-password-123",
            "role": role,
        },
    )


def login(client, email):
    response = client.post(
        "/auth/login",
        json={"email": email, "password": "Strong-password-123"},
    )
    assert response.status_code == 200
    return response.json()["access_token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_database_connectivity(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"
    assert response.headers.get("x-content-type-options") == "nosniff"

    session_generator = client.app.dependency_overrides[get_db]()
    db = next(session_generator)
    try:
        assert db.execute(text("SELECT 1")).scalar_one() == 1
    finally:
        session_generator.close()


def test_password_hashing_and_verification():
    hashed_password = hash_password("Strong-password-123")
    assert hashed_password != "Strong-password-123"
    assert verify_password("Strong-password-123", hashed_password)
    assert not verify_password("not-the-password", hashed_password)
    assert not verify_password("anything", "not-an-argon2-hash")


def test_registration_rejects_admin_and_duplicate_email(client):
    response = register(client, "person@example.com")
    assert response.status_code == 201
    assert "hashed_password" not in response.json()

    duplicate = register(client, "PERSON@example.com")
    assert duplicate.status_code == 409

    forbidden_role = register(client, "admin@example.com", role="admin")
    assert forbidden_role.status_code == 422


def test_login_jwt_and_protected_profile(client):
    register(client, "patient@example.com")
    token = login(client, "patient@example.com")
    claims = decode_access_token(token)
    assert isinstance(claims["sub"], str)
    assert claims["sub"].isdigit()

    profile = client.get("/auth/me", headers=auth(token))
    assert profile.status_code == 200
    assert profile.json()["email"] == "patient@example.com"
    assert "hashed_password" not in profile.json()
    assert client.get("/auth/me").status_code == 401
    assert client.get(
        "/auth/me", headers=auth("malformed-token")
    ).status_code == 401


def test_authenticated_account_update_and_duplicate_email_rejection(client):
    register(client, "patient@example.com")
    token = login(client, "patient@example.com")
    register(client, "other@example.com")

    updated = client.patch(
        "/auth/me",
        headers=auth(token),
        json={"full_name": "Updated Patient", "email": "UPDATED@example.com"},
    )
    assert updated.status_code == 200
    assert updated.json()["full_name"] == "Updated Patient"
    assert updated.json()["email"] == "updated@example.com"
    assert "hashed_password" not in updated.json()

    duplicate = client.patch(
        "/auth/me",
        headers=auth(token),
        json={"email": "other@example.com"},
    )
    assert duplicate.status_code == 409
    assert client.patch("/auth/me", headers=auth(token), json={}).status_code == 422
    assert (
        client.patch(
            "/auth/me",
            headers=auth(token),
            json={"full_name": None},
        ).status_code
        == 422
    )
    assert client.post(
        "/auth/login",
        json={"email": "updated@example.com", "password": "Strong-password-123"},
    ).status_code == 200


def test_logout_revokes_the_access_token(client):
    register(client, "patient@example.com")
    token = login(client, "patient@example.com")

    response = client.post("/auth/logout", headers=auth(token))

    assert response.status_code == 204
    assert client.get("/auth/me", headers=auth(token)).status_code == 401
    assert client.post("/auth/logout", headers=auth(token)).status_code == 401
    assert client.post("/auth/logout").status_code == 401


def test_admin_is_provisioned_outside_public_registration(client):
    session_generator = client.app.dependency_overrides[get_db]()
    db = next(session_generator)
    try:
        admin = provision_admin(
            db,
            "operator@example.com",
            "PillSync Operator",
            "Long-admin-password-123",
        )
        assert admin.role == "admin"
        assert admin.hashed_password != "Long-admin-password-123"
        admin_id = admin.id
    finally:
        session_generator.close()

    assert register(client, "public-admin@example.com", role="admin").status_code == 422
    admin_login = client.post(
        "/auth/login",
        json={
            "email": "operator@example.com",
            "password": "Long-admin-password-123",
        },
    )
    assert admin_login.status_code == 200
    admin_token = admin_login.json()["access_token"]
    admin_users = client.get("/admin/users?role=admin", headers=auth(admin_token))
    assert admin_users.status_code == 200
    assert admin_users.json()[0]["id"] == admin_id

    register(client, "patient@example.com")
    patient_token = login(client, "patient@example.com")
    summary = client.get("/admin/summary", headers=auth(admin_token))
    assert summary.status_code == 200
    assert summary.json()["total_users"] == 2
    assert summary.json()["patients"] == 1
    assert summary.json()["administrators"] == 1
    assert client.get("/admin/users", headers=auth(patient_token)).status_code == 403
    assert client.get("/admin/summary", headers=auth(patient_token)).status_code == 403


def test_admin_account_and_assignment_controls_preserve_patient_consent(client):
    session_generator = client.app.dependency_overrides[get_db]()
    db = next(session_generator)
    try:
        provision_admin(
            db,
            "operator@example.com",
            "PillSync Operator",
            "Long-admin-password-123",
        )
    finally:
        session_generator.close()
    admin_login = client.post(
        "/auth/login",
        json={
            "email": "operator@example.com",
            "password": "Long-admin-password-123",
        },
    )
    admin_token = admin_login.json()["access_token"]
    patient = register(client, "patient@example.com").json()
    register(client, "caregiver@example.com", role="caregiver")
    patient_token = login(client, "patient@example.com")
    caregiver_token = login(client, "caregiver@example.com")
    medicine = client.post(
        "/medicines",
        headers=auth(patient_token),
        json={"name": "Example", "dosage": "10 mg", "quantity": 20},
    )
    assert medicine.status_code == 201
    assert client.get(
        f"/medicines?patient_id={patient['id']}",
        headers=auth(caregiver_token),
    ).status_code == 404

    requested = client.post(
        "/profiles/assignments",
        headers=auth(caregiver_token),
        json={"patient_id": patient["id"]},
    )
    assignment_id = requested.json()["id"]
    admin_assignments = client.get("/admin/assignments", headers=auth(admin_token))
    assert admin_assignments.status_code == 200
    assert admin_assignments.json()[0]["status"] == "pending"
    assert client.patch(
        f"/admin/assignments/{assignment_id}",
        headers=auth(admin_token),
        json={"status": "active"},
    ).status_code == 422

    assert client.patch(
        f"/profiles/assignments/{assignment_id}",
        headers=auth(patient_token),
        json={"decision": "accept"},
    ).status_code == 200
    assert client.get(
        f"/medicines?patient_id={patient['id']}",
        headers=auth(caregiver_token),
    ).status_code == 200
    assert client.patch(
        f"/admin/users/{patient['id']}/status",
        headers=auth(admin_token),
        json={"is_active": False},
    ).status_code == 200
    assert client.get(
        f"/profiles/patients/{patient['id']}",
        headers=auth(caregiver_token),
    ).status_code == 404
    assert client.get("/medicines", headers=auth(caregiver_token)).json() == []
    assert client.patch(
        f"/admin/users/{patient['id']}/status",
        headers=auth(admin_token),
        json={"is_active": True},
    ).status_code == 200
    assert client.get(
        f"/medicines?patient_id={patient['id']}",
        headers=auth(caregiver_token),
    ).status_code == 200
    revoked = client.patch(
        f"/admin/assignments/{assignment_id}",
        headers=auth(admin_token),
        json={"status": "rejected"},
    )
    assert revoked.status_code == 200
    assert revoked.json()["status"] == "rejected"
    assert client.get(
        f"/medicines?patient_id={patient['id']}",
        headers=auth(caregiver_token),
    ).status_code == 404

    disabled = client.patch(
        f"/admin/users/{patient['id']}/status",
        headers=auth(admin_token),
        json={"is_active": False},
    )
    assert disabled.status_code == 200
    assert disabled.json()["is_active"] is False
    assert client.get("/auth/me", headers=auth(patient_token)).status_code == 401
    assert client.post(
        "/auth/login",
        json={"email": "patient@example.com", "password": "Strong-password-123"},
    ).status_code == 403
    admin_user = client.get(
        "/admin/users?role=admin", headers=auth(admin_token)
    ).json()[0]
    assert client.patch(
        f"/admin/users/{admin_user['id']}/status",
        headers=auth(admin_token),
        json={"is_active": False},
    ).status_code == 409
    assert client.patch(
        f"/admin/users/{patient['id']}/status",
        headers=auth(admin_token),
        json={"is_active": True},
    ).status_code == 200
    assert client.get("/auth/me", headers=auth(patient_token)).status_code == 401
    assert client.post(
        "/auth/login",
        json={"email": "patient@example.com", "password": "Strong-password-123"},
    ).status_code == 200


def test_admin_promotion_and_password_reset_invalidate_existing_tokens(client):
    register(client, "caregiver@example.com", role="caregiver")
    old_caregiver_token = login(client, "caregiver@example.com")
    assert client.get(
        "/admin/users", headers=auth(old_caregiver_token)
    ).status_code == 403

    session_generator = client.app.dependency_overrides[get_db]()
    db = next(session_generator)
    try:
        provision_admin(
            db,
            "caregiver@example.com",
            "PillSync Operator",
            "Long-admin-password-123",
        )
    finally:
        session_generator.close()

    assert client.get(
        "/admin/users", headers=auth(old_caregiver_token)
    ).status_code == 401
    promoted_login = client.post(
        "/auth/login",
        json={
            "email": "caregiver@example.com",
            "password": "Long-admin-password-123",
        },
    )
    assert promoted_login.status_code == 200
    admin_token = promoted_login.json()["access_token"]
    assert client.get("/admin/users", headers=auth(admin_token)).status_code == 200

    session_generator = client.app.dependency_overrides[get_db]()
    db = next(session_generator)
    try:
        provision_admin(
            db,
            "caregiver@example.com",
            "PillSync Operator",
            "Long-newer-admin-password-456",
        )
    finally:
        session_generator.close()

    assert client.get("/admin/users", headers=auth(admin_token)).status_code == 401
    assert client.post(
        "/auth/login",
        json={
            "email": "caregiver@example.com",
            "password": "Long-admin-password-123",
        },
    ).status_code == 401
    new_admin_login = client.post(
        "/auth/login",
        json={
            "email": "caregiver@example.com",
            "password": "Long-newer-admin-password-456",
        },
    )
    assert new_admin_login.status_code == 200
    new_admin_token = new_admin_login.json()["access_token"]
    assert client.get(
        "/admin/users", headers=auth(new_admin_token)
    ).status_code == 200


def test_medicine_crud_history_and_patient_isolation(client):
    register(client, "patient@example.com")
    patient_token = login(client, "patient@example.com")
    other_user = register(client, "other@example.com")
    other_token = login(client, "other@example.com")

    created = client.post(
        "/medicines",
        headers=auth(patient_token),
        json={
            "name": "Example Medicine",
            "description": "Daily medication",
            "dosage": "10 mg",
            "quantity": 30,
            "stock_unit": "tablet",
            "disease": "Example condition",
            "details_confirmed_by_user": True,
        },
    )
    assert created.status_code == 201
    medicine_id = created.json()["id"]
    assert created.json()["patient_id"] == 1
    assert client.get(
        "/medicines", headers=auth(patient_token)
    ).json()[0]["name"] == "Example Medicine"
    assert client.get(
        f"/medicines/{medicine_id}", headers=auth(other_token)
    ).status_code == 404

    updated = client.patch(
        f"/medicines/{medicine_id}",
        headers=auth(patient_token),
        json={"quantity": 24, "name": "Updated Medicine"},
    )
    assert updated.status_code == 200
    history = client.get(
        f"/medicines/{medicine_id}/history", headers=auth(patient_token)
    )
    assert history.status_code == 200
    assert {entry["event_type"] for entry in history.json()} == {"created", "updated"}

    assert client.delete(
        f"/medicines/{medicine_id}", headers=auth(patient_token)
    ).status_code == 204
    deleted_history = client.get(
        f"/medicines/{medicine_id}/history", headers=auth(patient_token)
    )
    assert deleted_history.status_code == 200
    assert "deleted" in {entry["event_type"] for entry in deleted_history.json()}
    assert other_user.json()["role"] == "patient"


def test_schedule_reminder_adherence_refill_and_notifications(client, monkeypatch):
    fixed_now = datetime(2026, 11, 24, 12, 0, tzinfo=ZoneInfo(TIME_ZONE))
    monkeypatch.setattr("app.services.medications.local_now", lambda: fixed_now)
    monkeypatch.setattr("app.routes.medications.local_now", lambda: fixed_now)

    register(client, "patient@example.com")
    token = login(client, "patient@example.com")
    medicine = client.post(
        "/medicines",
        headers=auth(token),
        json={
            "name": "Scheduled Medicine",
            "dosage": "1 tablet",
            "quantity": 2,
            "stock_unit": "tablet",
        },
    ).json()
    common_schedule = {
        "medicine_id": medicine["id"],
        "time_of_day": "custom",
        "units_per_dose": 1,
        "days_of_week": list(range(7)),
    }
    past = client.post(
        "/schedules",
        headers=auth(token),
        json={**common_schedule, "scheduled_time": "08:00:00"},
    )
    future = client.post(
        "/schedules",
        headers=auth(token),
        json={**common_schedule, "scheduled_time": "12:30:00"},
    )
    assert past.status_code == future.status_code == 201

    reminders = client.get("/reminders/today", headers=auth(token)).json()
    by_schedule = {reminder["schedule_id"]: reminder for reminder in reminders}
    assert by_schedule[past.json()["id"]]["status"] == "missed"
    future_reminder_id = by_schedule[future.json()["id"]]["id"]
    assert by_schedule[future.json()["id"]]["status"] == "pending"
    schedule_update = client.patch(
        f"/schedules/{future.json()['id']}",
        headers=auth(token),
        json={"units_per_dose": 5},
    )
    assert schedule_update.status_code == 200

    taken = client.post(
        f"/reminders/{future_reminder_id}/taken", headers=auth(token)
    )
    assert taken.status_code == 200
    assert taken.json()["status"] == "taken"
    assert taken.json()["dose_quantity"] == 1
    assert client.post(
        f"/reminders/{future_reminder_id}/taken", headers=auth(token)
    ).status_code == 409

    adherence = client.get(
        "/analytics/adherence?period=day", headers=auth(token)
    ).json()
    assert adherence["scheduled_doses"] == 2
    assert adherence["adherence_percentage"] == 50
    prediction = client.get("/refills", headers=auth(token)).json()[0]
    assert prediction["quantity_remaining"] == 1
    assert prediction["estimated_daily_consumption"] == 3
    assert prediction["estimated_depletion_date"] is not None
    assert prediction["is_estimate"] is True
    assert prediction["low_stock"] is True
    notifications = client.get("/notifications", headers=auth(token)).json()
    assert any(item["category"] == "low_stock" for item in notifications)

    dashboard = client.get("/dashboard", headers=auth(token))
    assert dashboard.status_code == 200
    assert dashboard.json()["total_medicines"] == 1
    assert dashboard.json()["taken_today"] == 1
    assert dashboard.json()["missed_today"] == 1


def test_refill_estimates_follow_stock_and_weekly_schedule_frequency(
    client, monkeypatch
):
    fixed_now = datetime(2026, 11, 24, 12, 0, tzinfo=ZoneInfo(TIME_ZONE))
    monkeypatch.setattr("app.services.medications.local_now", lambda: fixed_now)
    monkeypatch.setattr("app.routes.medications.LOW_STOCK_DAYS", 7)
    register(client, "patient@example.com")
    token = login(client, "patient@example.com")

    def create_medicine(name, quantity):
        response = client.post(
            "/medicines",
            headers=auth(token),
            json={"name": name, "dosage": "1 tablet", "quantity": quantity},
        )
        assert response.status_code == 201
        return response.json()["id"]

    def create_schedule(medicine_id, scheduled_time, units, days):
        response = client.post(
            "/schedules",
            headers=auth(token),
            json={
                "medicine_id": medicine_id,
                "time_of_day": "custom",
                "scheduled_time": scheduled_time,
                "units_per_dose": units,
                "days_of_week": days,
            },
        )
        assert response.status_code == 201

    every_day = list(range(7))
    once_daily_id = create_medicine("Once Daily", 28)
    create_schedule(once_daily_id, "08:00:00", 1, every_day)

    twice_daily_id = create_medicine("Twice Daily", 10)
    create_schedule(twice_daily_id, "08:00:00", 1, every_day)
    create_schedule(twice_daily_id, "20:00:00", 1, every_day)

    intermittent_id = create_medicine("Intermittent", 6)
    create_schedule(intermittent_id, "08:00:00", 2, [0, 2, 4])

    response = client.get("/refills", headers=auth(token))
    assert response.status_code == 200
    estimates = {item["medicine_name"]: item for item in response.json()}
    assert estimates["Once Daily"]["estimated_daily_consumption"] == 1
    assert estimates["Once Daily"]["estimated_days_remaining"] == 28
    assert estimates["Once Daily"]["low_stock"] is False
    assert estimates["Twice Daily"]["estimated_daily_consumption"] == 2
    assert estimates["Twice Daily"]["estimated_days_remaining"] == 5
    assert estimates["Twice Daily"]["low_stock"] is True
    assert estimates["Intermittent"]["estimated_daily_consumption"] == 0.857
    assert estimates["Intermittent"]["estimated_days_remaining"] == 7
    assert estimates["Intermittent"]["low_stock"] is True


def test_reminder_snooze_and_caregiver_assignment_guard(client, monkeypatch):
    fixed_now = datetime(2026, 11, 24, 12, 0, tzinfo=ZoneInfo(TIME_ZONE))
    monkeypatch.setattr("app.services.medications.local_now", lambda: fixed_now)
    monkeypatch.setattr("app.routes.medications.local_now", lambda: fixed_now)
    patient = register(client, "patient@example.com")
    patient_token = login(client, "patient@example.com")
    medicine = client.post(
        "/medicines",
        headers=auth(patient_token),
        json={"name": "Snooze Medicine", "dosage": "1 tablet", "quantity": 5},
    ).json()
    schedule = client.post(
        "/schedules",
        headers=auth(patient_token),
        json={
            "medicine_id": medicine["id"],
            "time_of_day": "custom",
            "scheduled_time": "12:30:00",
            "units_per_dose": 1,
        },
    ).json()
    reminder = client.get("/reminders/today", headers=auth(patient_token)).json()[0]
    snoozed = client.post(
        f"/reminders/{reminder['id']}/snooze",
        headers=auth(patient_token),
        json={"minutes": 20},
    )
    assert snoozed.status_code == 200
    assert snoozed.json()["status"] == "snoozed"
    assert snoozed.json()["snoozed_until"] is not None
    after_original_grace = fixed_now + timedelta(hours=2, minutes=40)
    monkeypatch.setattr(
        "app.services.medications.local_now", lambda: after_original_grace
    )
    monkeypatch.setattr("app.routes.medications.local_now", lambda: after_original_grace)
    refreshed = client.get("/reminders/today", headers=auth(patient_token)).json()[0]
    assert refreshed["status"] == "snoozed"
    missed = client.post(
        f"/reminders/{reminder['id']}/missed", headers=auth(patient_token)
    )
    assert missed.status_code == 200
    assert missed.json()["status"] == "missed"
    dose_history = client.get("/medication-logs", headers=auth(patient_token))
    assert any(log["status"] == "missed" for log in dose_history.json())

    register(client, "caregiver@example.com", role="caregiver")
    caregiver_token = login(client, "caregiver@example.com")
    assert client.get(
        f"/medicines/{medicine['id']}", headers=auth(caregiver_token)
    ).status_code == 404
    assert schedule["patient_id"] == patient.json()["id"]


def test_ocr_returns_unverified_correctable_draft(client, monkeypatch):
    register(client, "patient@example.com")
    token = login(client, "patient@example.com")
    image_buffer = BytesIO()
    Image.new("RGB", (20, 20), color="white").save(image_buffer, format="PNG")
    monkeypatch.setattr(
        pytesseract,
        "image_to_string",
        lambda image: "ExampleMed\n20 mg" if image.mode == "RGB" else "",
    )
    response = client.post(
        "/medicines/recognize",
        headers=auth(token),
        files={"image": ("label.png", image_buffer.getvalue(), "image/png")},
    )
    assert response.status_code == 200
    draft = response.json()
    assert draft["suggested_name"] == "ExampleMed"
    assert draft["suggested_dosage"] == "20 mg"
    assert draft["details_confirmed_by_user"] is False
    assert "unverified" in draft["instructions"]
    assert "prescription" in draft["instructions"]

    invalid = client.post(
        "/medicines/recognize",
        headers=auth(token),
        files={"image": ("label.png", b"not an image", "image/png")},
    )
    assert invalid.status_code == 422

    def tesseract_unavailable(image):
        raise pytesseract.TesseractNotFoundError()

    monkeypatch.setattr(pytesseract, "image_to_string", tesseract_unavailable)
    unavailable = client.post(
        "/medicines/recognize",
        headers=auth(token),
        files={"image": ("label.png", image_buffer.getvalue(), "image/png")},
    )
    assert unavailable.status_code == 503
    assert "Tesseract OCR is unavailable" in unavailable.json()["detail"]


def test_configured_smtp_reminder_is_sent_once(client, monkeypatch):
    fixed_now = datetime(2026, 11, 24, 12, 0, tzinfo=ZoneInfo(TIME_ZONE))
    monkeypatch.setattr("app.services.medications.local_now", lambda: fixed_now)
    monkeypatch.setattr("app.routes.medications.local_now", lambda: fixed_now)
    register(client, "patient@example.com")
    token = login(client, "patient@example.com")
    medicine_response = client.post(
        "/medicines",
        headers=auth(token),
        json={"name": "Email Medicine", "dosage": "1 tablet", "quantity": 10},
    )
    schedule_response = client.post(
        "/schedules",
        headers=auth(token),
        json={
            "medicine_id": medicine_response.json()["id"],
            "time_of_day": "morning",
            "scheduled_time": "11:00:00",
            "units_per_dose": 1,
        },
    )
    assert schedule_response.status_code == 201
    reminder_response = client.get("/reminders/today", headers=auth(token))
    assert reminder_response.status_code == 200

    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            assert host == "mail.example.test"
            assert port == 587
            assert timeout == 15

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def starttls(self):
            pass

        def login(self, username, password):
            assert username == "mailer"
            assert password == "mail-password"

        def send_message(self, message):
            sent_messages.append(message)

    monkeypatch.setattr("app.services.medications.SMTP_HOST", "mail.example.test")
    monkeypatch.setattr("app.services.medications.SMTP_FROM", "reminders@example.test")
    monkeypatch.setattr("app.services.medications.SMTP_PORT", 587)
    monkeypatch.setattr("app.services.medications.SMTP_USERNAME", "mailer")
    monkeypatch.setattr("app.services.medications.SMTP_PASSWORD", "mail-password")
    monkeypatch.setattr("app.services.medications.SMTP_USE_TLS", True)
    monkeypatch.setattr("app.services.medications.smtplib.SMTP", FakeSMTP)

    session_generator = client.app.dependency_overrides[get_db]()
    db = next(session_generator)
    try:
        assert send_due_reminder_emails(db) == 1
        assert send_due_reminder_emails(db) == 0
    finally:
        session_generator.close()
    assert len(sent_messages) == 1
    assert sent_messages[0]["To"] == "patient@example.com"


def test_invalid_credentials_and_inactive_account(client):
    assert client.post(
        "/auth/login",
        json={"email": "nobody@example.com", "password": "incorrect"},
    ).status_code == 401

    db = next(iter(client.app.dependency_overrides[get_db]()))
    db.add(
        User(
            full_name="Inactive User",
            email="inactive@example.com",
            hashed_password=hash_password("Strong-password-123"),
            role="patient",
            is_active=False,
        )
    )
    db.commit()
    db.close()
    assert client.post(
        "/auth/login",
        json={
            "email": "inactive@example.com",
            "password": "Strong-password-123",
        },
    ).status_code == 403


def test_swagger_documents_http_bearer_authentication(client):
    schema = client.get("/openapi.json").json()
    schemes = schema["components"]["securitySchemes"]
    assert any(value["scheme"] == "bearer" for value in schemes.values())


def test_patient_profile_create_update_and_role_guard(client):
    register(client, "patient@example.com")
    token = login(client, "patient@example.com")

    created = client.put(
        "/profiles/me/patient",
        headers=auth(token),
        json={
            "date_of_birth": "1990-05-04",
            "phone": "+1-555-0100",
            "address": "1 Main Street",
        },
    )
    assert created.status_code == 200
    assert created.json()["date_of_birth"] == "1990-05-04"

    updated = client.put(
        "/profiles/me/patient",
        headers=auth(token),
        json={"phone": "+1-555-0111"},
    )
    assert updated.status_code == 200
    assert updated.json()["phone"] == "+1-555-0111"
    assert updated.json()["address"] == "1 Main Street"

    own_profile = client.get("/profiles/me", headers=auth(token))
    assert own_profile.status_code == 200
    assert own_profile.json()["patient_profile"]["user_id"] == 1
    assert client.put(
        "/profiles/me/caregiver",
        headers=auth(token),
        json={"phone": "+1-555-0100"},
    ).status_code == 403


def test_caregiver_profile_create_and_update(client):
    register(client, "caregiver@example.com", role="caregiver")
    token = login(client, "caregiver@example.com")
    response = client.put(
        "/profiles/me/caregiver",
        headers=auth(token),
        json={"phone": "+1-555-0200", "bio": "Family caregiver"},
    )
    assert response.status_code == 200
    assert response.json()["bio"] == "Family caregiver"

    updated = client.put(
        "/profiles/me/caregiver",
        headers=auth(token),
        json={"professional_license": "LIC-123"},
    )
    assert updated.status_code == 200
    assert updated.json()["phone"] == "+1-555-0200"
    assert updated.json()["professional_license"] == "LIC-123"


def test_caregiver_patient_assignment_requires_patient_consent(client):
    patient_response = register(client, "patient@example.com")
    patient_id = patient_response.json()["id"]
    patient_token = login(client, "patient@example.com")
    medicine_response = client.post(
        "/medicines",
        headers=auth(patient_token),
        json={
            "name": "Consent-Test Medicine",
            "dosage": "1 tablet",
            "quantity": 10,
        },
    )
    assert medicine_response.status_code == 201
    register(client, "caregiver@example.com", role="caregiver")
    caregiver_token = login(client, "caregiver@example.com")

    request = client.post(
        "/profiles/assignments",
        headers=auth(caregiver_token),
        json={"patient_id": patient_id},
    )
    assert request.status_code == 201
    assignment_id = request.json()["id"]
    assert request.json()["status"] == "pending"

    assert client.get(
        f"/profiles/patients/{patient_id}", headers=auth(caregiver_token)
    ).status_code == 404
    assert client.get(
        f"/medicines?patient_id={patient_id}", headers=auth(caregiver_token)
    ).status_code == 404

    accepted = client.patch(
        f"/profiles/assignments/{assignment_id}",
        headers=auth(patient_token),
        json={"decision": "accept"},
    )
    assert accepted.status_code == 200
    assert accepted.json()["status"] == "active"
    assert client.get(
        f"/profiles/patients/{patient_id}", headers=auth(caregiver_token)
    ).status_code == 200
    assigned_medicines = client.get(
        f"/medicines?patient_id={patient_id}", headers=auth(caregiver_token)
    )
    assert assigned_medicines.status_code == 200
    assert assigned_medicines.json()[0]["id"] == medicine_response.json()["id"]


def test_token_subject_is_taken_from_database(client):
    response = register(client, "patient@example.com")
    token = create_access_token({"sub": str(response.json()["id"])})
    claims = decode_access_token(token)
    assert claims["sub"] == str(response.json()["id"])
    assert client.get("/auth/me", headers=auth(token)).status_code == 200


def test_profile_data_is_not_visible_to_unrelated_users(client):
    patient_response = register(client, "patient@example.com")
    patient_id = patient_response.json()["id"]
    register(client, "other@example.com")
    unrelated_token = login(client, "other@example.com")

    response = client.get(
        f"/profiles/patients/{patient_id}", headers=auth(unrelated_token)
    )
    assert response.status_code == 404


def test_normalize_database_url_supports_neon_and_render_urls():
    from app.database.connection import normalize_database_url

    assert (
        normalize_database_url("postgres://u:p@ep-test.neon.tech/neondb?sslmode=require")
        == "postgresql+psycopg://u:p@ep-test.neon.tech/neondb?sslmode=require"
    )
    assert (
        normalize_database_url("postgresql://u:p@ep-test.neon.tech/neondb?sslmode=require")
        == "postgresql+psycopg://u:p@ep-test.neon.tech/neondb?sslmode=require"
    )
    assert (
        normalize_database_url("postgresql+psycopg://u:p@localhost:5432/pillsync_db")
        == "postgresql+psycopg://u:p@localhost:5432/pillsync_db"
    )


def test_runtime_configuration_rejects_missing_or_short_secret(monkeypatch):
    import pytest
    from app import main as app_main
    from app.core import security

    monkeypatch.setattr(security, "JWT_SECRET_KEY", "")
    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        app_main.validate_runtime_configuration()

    monkeypatch.setattr(security, "JWT_SECRET_KEY", "replace-with-a-long-random-secret")
    with pytest.raises(RuntimeError, match="placeholder"):
        app_main.validate_runtime_configuration()

    monkeypatch.setattr(security, "JWT_SECRET_KEY", "too-short")
    monkeypatch.setattr(app_main, "DEBUG", False)
    with pytest.raises(RuntimeError, match="at least 32"):
        app_main.validate_runtime_configuration()


def test_health_check_reports_503_when_database_fails(client):
    from sqlalchemy.exc import OperationalError
    from app.database.connection import get_db

    class BrokenSession:
        def execute(self, *_args, **_kwargs):
            raise OperationalError("SELECT 1", {}, Exception("db down"))

    def override_broken_db():
        yield BrokenSession()

    previous = client.app.dependency_overrides[get_db]
    client.app.dependency_overrides[get_db] = override_broken_db
    try:
        response = client.get("/health")
        assert response.status_code == 503
        assert response.json()["detail"] == "Database unavailable"
    finally:
        client.app.dependency_overrides[get_db] = previous


def test_ocr_downscales_oversized_images_before_tesseract(client, monkeypatch):
    register(client, "patient@example.com")
    token = login(client, "patient@example.com")
    image_buffer = BytesIO()
    Image.new("RGB", (3000, 1200), color="white").save(image_buffer, format="PNG")
    observed_sizes = []

    def inspect_image(image):
        observed_sizes.append((image.mode, image.size))
        return "ExampleMed\n10 mg"

    monkeypatch.setattr(pytesseract, "image_to_string", inspect_image)
    response = client.post(
        "/medicines/recognize",
        headers=auth(token),
        files={"image": ("large.png", image_buffer.getvalue(), "image/png")},
    )
    assert response.status_code == 200
    assert observed_sizes == [("RGB", (2400, 960))]
    assert response.json()["suggested_name"] == "ExampleMed"
