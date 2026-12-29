import asyncio
import io
import sys
import tempfile
from pathlib import Path

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed_demo_data  # noqa: E402


class SyncASGIClient:
    """Synchronous test client backed by httpx.AsyncClient + ASGITransport."""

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

    def put(self, url: str, **kwargs) -> httpx.Response:
        return self.request("PUT", url, **kwargs)

    def patch(self, url: str, **kwargs) -> httpx.Response:
        return self.request("PATCH", url, **kwargs)

    def delete(self, url: str, **kwargs) -> httpx.Response:
        return self.request("DELETE", url, **kwargs)


@pytest.fixture(scope="module")
def client():
    with tempfile.TemporaryDirectory() as tmpdir:
        test_db = Path(tmpdir) / "test_pillsync.db"
        test_engine = create_engine(
            f"sqlite:///{test_db.as_posix()}",
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
        )
        TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
        Base.metadata.create_all(bind=test_engine)

        def override_get_db():
            db = TestSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        db = TestSessionLocal()
        try:
            seed_demo_data(db)
        finally:
            db.close()

        try:
            yield SyncASGIClient(app)
        finally:
            app.dependency_overrides.pop(get_db, None)
            test_engine.dispose()


def _auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_health_and_gateway_headers(client: SyncASGIClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"
    assert "x-process-time-ms" in {k.lower() for k in res.headers.keys()}


def test_milestone1_auth_rbac_sessions_and_profiles(client: SyncASGIClient):
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "patient@pillsync.health", "password": "Patient@123"},
    )
    assert res.status_code == 200
    patient_tokens = res.json()
    patient_token = patient_tokens["access_token"]
    assert patient_tokens["user"]["role"] == "patient"

    forbidden = client.get("/api/v1/admin/analytics", headers=_auth_headers(patient_token))
    assert forbidden.status_code == 403

    sessions = client.get("/api/v1/auth/sessions", headers=_auth_headers(patient_token))
    assert sessions.status_code == 200
    assert len(sessions.json()) >= 1

    refreshed = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": patient_tokens["refresh_token"]},
    )
    assert refreshed.status_code == 200
    assert refreshed.json()["access_token"]

    oauth_res = client.post(
        "/api/v1/auth/oauth",
        json={
            "provider": "google",
            "email": "oauth.patient@pillsync.health",
            "full_name": "OAuth Patient",
            "oauth_sub": "google-sub-12345",
            "role": "patient",
        },
    )
    assert oauth_res.status_code == 200
    assert oauth_res.json()["user"]["oauth_provider"] == "google"

    profiles_res = client.get("/api/v1/profiles", headers=_auth_headers(patient_token))
    assert profiles_res.status_code == 200
    assert len(profiles_res.json()) >= 2


def test_milestone2_medicines_reminders_and_notifications(client: SyncASGIClient):
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "patient@pillsync.health", "password": "Patient@123"},
    ).json()
    token = login["access_token"]
    profiles = client.get("/api/v1/profiles", headers=_auth_headers(token)).json()
    profile_id = profiles[0]["id"]

    med_res = client.post(
        "/api/v1/medicines",
        headers=_auth_headers(token),
        json={
            "patient_profile_id": profile_id,
            "name": "Telmisartan",
            "dosage": "40mg",
            "disease_category": "Blood Pressure",
            "initial_quantity": 10,
            "current_stock": 6,
            "quantity_per_dose": 1,
            "low_stock_threshold_days": 5,
            "schedules": [
                {"time_slot": "morning", "scheduled_time": "08:00"},
                {"time_slot": "night", "scheduled_time": "21:00"},
            ],
        },
    )
    assert med_res.status_code == 201
    med = med_res.json()
    assert len(med["schedules"]) == 2

    reminders = client.get(
        f"/api/v1/reminders?patient_profile_id={profile_id}",
        headers=_auth_headers(token),
    ).json()
    telmi_reminders = [r for r in reminders if r["medicine_id"] == med["id"]]
    assert len(telmi_reminders) == 2

    r1 = telmi_reminders[0]["id"]
    snooze_res = client.post(
        f"/api/v1/reminders/{r1}/action",
        headers=_auth_headers(token),
        json={"action": "snooze", "snooze_minutes": 15},
    )
    assert snooze_res.status_code == 200
    assert snooze_res.json()["reminder"]["status"] == "snoozed"

    taken_res = client.post(
        f"/api/v1/reminders/{r1}/action",
        headers=_auth_headers(token),
        json={"action": "taken"},
    )
    assert taken_res.status_code == 200
    assert taken_res.json()["reminder"]["status"] == "taken"
    assert taken_res.json()["refill_prediction"]["remaining_stock"] == 5.0

    r2 = telmi_reminders[1]["id"]
    miss_res = client.post(
        f"/api/v1/reminders/{r2}/action",
        headers=_auth_headers(token),
        json={"action": "missed"},
    )
    assert miss_res.status_code == 200
    assert miss_res.json()["reminder"]["status"] == "missed"

    cg_login = client.post(
        "/api/v1/auth/login",
        json={"email": "caregiver@pillsync.health", "password": "Caregiver@123"},
    ).json()
    cg_notifs = client.get(
        "/api/v1/notifications", headers=_auth_headers(cg_login["access_token"])
    ).json()
    assert any(n["category"] == "missed_dose" for n in cg_notifs)


def test_milestone3_ocr_refill_and_adherence(client: SyncASGIClient):
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "patient@pillsync.health", "password": "Patient@123"},
    ).json()
    token = login["access_token"]
    profile_id = client.get("/api/v1/profiles", headers=_auth_headers(token)).json()[0]["id"]

    sample_png = client.get("/api/v1/ocr/sample-prescription.png")
    assert sample_png.status_code == 200
    assert sample_png.headers["content-type"] == "image/png"

    ocr_img_res = client.post(
        "/api/v1/ocr/extract-image",
        headers=_auth_headers(token),
        data={"patient_profile_id": str(profile_id)},
        files={"file": ("sample.png", io.BytesIO(sample_png.content), "image/png")},
    )
    assert ocr_img_res.status_code == 200
    ocr_data = ocr_img_res.json()
    assert len(ocr_data["medicines"]) >= 3
    assert any(m["medicine_name"] == "Amlodipine" for m in ocr_data["medicines"])
    assert ocr_data["prescription_id"] is not None

    # Real pixel OCR on an image without embedded metadata
    from PIL import Image, ImageDraw, ImageFont

    custom_img = Image.new("RGB", (900, 260), color=(255, 255, 255))
    draw = ImageDraw.Draw(custom_img)
    try:
        font = ImageFont.truetype("arial.ttf", 26)
    except Exception:
        font = ImageFont.load_default()
    draw.text((30, 40), "1. Paracetamol 650mg - Qty: 15 Tablets - 1-1-1", fill=(0, 0, 0), font=font)
    draw.text((30, 110), "2. Amoxicillin 250mg - Qty: 10 Capsules - 1-0-1", fill=(0, 0, 0), font=font)
    pixel_buf = io.BytesIO()
    custom_img.save(pixel_buf, format="PNG")
    pixel_ocr_res = client.post(
        "/api/v1/ocr/extract-image",
        headers=_auth_headers(token),
        files={"file": ("custom.png", io.BytesIO(pixel_buf.getvalue()), "image/png")},
    )
    assert pixel_ocr_res.status_code == 200
    pixel_data = pixel_ocr_res.json()
    assert any(m["medicine_name"] == "Paracetamol" for m in pixel_data["medicines"])
    assert any(m["medicine_name"] == "Amoxicillin" for m in pixel_data["medicines"])

    # Regression: address/clinic/patient header lines must not be extracted as medicines
    addr_res = client.post(
        "/api/v1/ocr/extract-text",
        headers=_auth_headers(token),
        json={
            "raw_text": (
                "CITYCARECLINIC\n"
                "124 Medical Plaza, Suite 300 - Tel: (555) 819-2834\n"
                "Dr. Sarah Jenkins, MD - Internal Medicine\n"
                "Patient Name: John Doe Date: 12/09/2026\n"
                "Age: 34 Sex: M Weight: 78 kg\n"
                "1. Amoxicillin 500mg - 1 tab 3x daily x 7 days\n"
                "2. Paracetamol 650mg - 1 tab SOS for fever\n"
                "3. Cetirizine 10mg - 1 tab at night"
            )
        },
    )
    assert addr_res.status_code == 200
    addr_meds = addr_res.json()["medicines"]
    names = [m["medicine_name"] for m in addr_meds]
    assert "Medical Plaza" not in names
    assert names == ["Amoxicillin", "Paracetamol", "Cetirizine"]
    assert addr_meds[0]["quantity"] == 21.0
    assert addr_meds[0]["frequency"] == "3x daily (TDS)"

    refill_res = client.get(
        f"/api/v1/refill/predictions?patient_profile_id={profile_id}",
        headers=_auth_headers(token),
    )
    assert refill_res.status_code == 200
    preds = refill_res.json()["predictions"]
    assert any(p["needs_refill"] for p in preds)

    adh_res = client.get(
        f"/api/v1/adherence/summary?patient_profile_id={profile_id}&days=30",
        headers=_auth_headers(token),
    )
    assert adh_res.status_code == 200
    assert adh_res.json()["total_doses"] > 0

    csv_res = client.get(
        f"/api/v1/adherence/export.csv?patient_profile_id={profile_id}",
        headers=_auth_headers(token),
    )
    assert csv_res.status_code == 200
    assert "Medicine,Dosage,Disease Category" in csv_res.text


def test_milestone4_dashboards_caregiver_and_admin(client: SyncASGIClient):
    patient_token = client.post(
        "/api/v1/auth/login",
        json={"email": "patient@pillsync.health", "password": "Patient@123"},
    ).json()["access_token"]
    caregiver_token = client.post(
        "/api/v1/auth/login",
        json={"email": "caregiver@pillsync.health", "password": "Caregiver@123"},
    ).json()["access_token"]
    admin_token = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@pillsync.health", "password": "Admin@123"},
    ).json()["access_token"]

    dash = client.get("/api/v1/analytics/dashboard", headers=_auth_headers(patient_token))
    assert dash.status_code == 200
    assert dash.json()["active_medicines_count"] >= 5

    cg_rep = client.get("/api/v1/analytics/caregiver-report", headers=_auth_headers(caregiver_token))
    assert cg_rep.status_code == 200
    assert cg_rep.json()["assigned_patients_count"] >= 2

    admin_res = client.get("/api/v1/admin/analytics", headers=_auth_headers(admin_token))
    assert admin_res.status_code == 200
    admin_data = admin_res.json()
    assert admin_data["users"]["total"] >= 3
    assert admin_data["performance"]["total_requests"] > 0


def test_calendar_and_email_notifications(client: SyncASGIClient):
    token = client.post(
        "/api/v1/auth/login",
        json={"email": "patient@pillsync.health", "password": "Patient@123"},
    ).json()["access_token"]
    profiles = client.get("/api/v1/profiles", headers=_auth_headers(token)).json()
    profile_id = profiles[0]["id"]

    # Calendar events (doses + refill alerts) and ICS feed
    cal_res = client.get(
        f"/api/v1/calendar/events?patient_profile_id={profile_id}",
        headers=_auth_headers(token),
    )
    assert cal_res.status_code == 200
    events = cal_res.json()["events"]
    assert any(e["event_type"] == "dose" for e in events)
    assert any(e["event_type"] == "refill" for e in events)
    assert all("google.com/calendar" in e["google_calendar_url"] for e in events)

    ics_res = client.get(
        f"/api/v1/calendar/export.ics?patient_profile_id={profile_id}",
        headers=_auth_headers(token),
    )
    assert ics_res.status_code == 200
    assert "BEGIN:VCALENDAR" in ics_res.text
    assert "BEGIN:VALARM" in ics_res.text

    # Email settings update, test email, due reminders email, refill request email, outbox
    upd_res = client.put(
        "/api/v1/notifications/email-settings",
        headers=_auth_headers(token),
        json={"recipient_email": "custom.alerts@pillsync.health", "notify_medicine_due": True},
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["recipient_email"] == "custom.alerts@pillsync.health"

    test_mail = client.post("/api/v1/notifications/test-email", headers=_auth_headers(token))
    assert test_mail.status_code == 200
    assert test_mail.json()["recipient_email"] == "custom.alerts@pillsync.health"

    due_mail = client.post(
        f"/api/v1/notifications/send-due-reminders?patient_profile_id={profile_id}&include_all_today=true",
        headers=_auth_headers(token),
    )
    assert due_mail.status_code == 200
    assert due_mail.json()["dispatched_count"] >= 1

    meds = client.get(
        f"/api/v1/medicines?patient_profile_id={profile_id}",
        headers=_auth_headers(token),
    ).json()
    refill_mail = client.post(
        f"/api/v1/refill/request-email/{meds[0]['id']}",
        headers=_auth_headers(token),
        json={"notes": "Please refill soon"},
    )
    assert refill_mail.status_code == 200

    outbox = client.get("/api/v1/notifications/email-outbox", headers=_auth_headers(token)).json()
    assert len(outbox["emails"]) >= 3


def test_google_oauth_oidc_role_security(client: SyncASGIClient, monkeypatch):
    from urllib.parse import parse_qs, urlparse
    from app.core.config import get_settings
    from app.routers import auth as auth_router

    settings = get_settings()
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "")

    # 1. Missing config returns 503 clearly (never simulates login)
    status_res = client.get("/api/v1/auth/google/status")
    assert status_res.status_code == 200
    assert status_res.json()["configured"] is False
    assert "GOOGLE_CLIENT_ID" in status_res.json()["missing"]

    unconfigured_login = client.get("/api/v1/auth/google/login?portal_role=patient")
    assert unconfigured_login.status_code == 503
    assert "GOOGLE_CLIENT_ID" in unconfigured_login.json()["detail"]

    # 2. Configure Google OAuth and test signed state + role enforcement
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-google-client-id.apps.googleusercontent.com")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-google-client-secret")

    login_url_res = client.get(
        "/api/v1/auth/google/login?portal_role=patient&redirect_uri=http://127.0.0.1:5173/auth/google/callback"
    )
    assert login_url_res.status_code == 200
    auth_url = login_url_res.json()["auth_url"]
    assert auth_url.startswith("https://accounts.google.com/o/oauth2/v2/auth")
    state_patient = parse_qs(urlparse(auth_url).query)["state"][0]

    # Mock verified Google identity response for patient@pillsync.health
    monkeypatch.setattr(
        auth_router,
        "exchange_google_code_and_verify",
        lambda code, state_payload: {
            "sub": "google-sub-patient-001",
            "email": "patient@pillsync.health",
            "name": "Aarav Sharma",
        },
    )
    ok_patient = client.post(
        "/api/v1/auth/google/callback",
        json={"code": "auth-code-1", "state": state_patient},
    )
    assert ok_patient.status_code == 200
    assert ok_patient.json()["user"]["role"] == "patient"
    assert ok_patient.json()["user"]["oauth_provider"] == "google"

    # 3. Prevent role switching: patient cannot sign in through Admin portal
    admin_url = client.get(
        "/api/v1/auth/google/login?portal_role=admin&redirect_uri=http://127.0.0.1:5173/auth/google/callback"
    ).json()["auth_url"]
    state_admin = parse_qs(urlparse(admin_url).query)["state"][0]
    denied_role = client.post(
        "/api/v1/auth/google/callback",
        json={"code": "auth-code-2", "state": state_admin},
    )
    assert denied_role.status_code == 403
    assert "cannot sign in via the admin portal" in denied_role.json()["detail"].lower()

    # 4. Prevent unregistered Google email from auto-gaining Admin access
    monkeypatch.setattr(
        auth_router,
        "exchange_google_code_and_verify",
        lambda code, state_payload: {
            "sub": "google-sub-unknown-999",
            "email": "random.attacker@gmail.com",
            "name": "Random User",
        },
    )
    denied_unknown = client.post(
        "/api/v1/auth/google/callback",
        json={"code": "auth-code-3", "state": state_admin},
    )
    assert denied_unknown.status_code == 403
    assert "no registered pillsync account" in denied_unknown.json()["detail"].lower()

    # 5. Authorized Admin Google sign-in succeeds
    monkeypatch.setattr(
        auth_router,
        "exchange_google_code_and_verify",
        lambda code, state_payload: {
            "sub": "google-sub-admin-001",
            "email": "admin@pillsync.health",
            "name": "System Admin",
        },
    )
    ok_admin = client.post(
        "/api/v1/auth/google/callback",
        json={"code": "auth-code-4", "state": state_admin},
    )
    assert ok_admin.status_code == 200
    assert ok_admin.json()["user"]["role"] == "admin"
