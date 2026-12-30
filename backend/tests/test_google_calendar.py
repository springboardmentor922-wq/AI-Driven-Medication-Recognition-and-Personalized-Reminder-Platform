from datetime import date
from datetime import date
from urllib.parse import parse_qs, urlparse

from cryptography.fernet import Fernet
from oauthlib.oauth2.rfc6749.errors import OAuth2Error
from pydantic import SecretStr
from sqlalchemy import select

from app.models.google_calendar import GoogleCalendarConnection, GoogleCalendarEvent
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.services.google_calendar import (
    _event_body,
    _event_identifier,
    configuration_errors,
    decrypt_credentials,
    encrypt_credentials,
    is_configured,
    sync_schedule,
)


def register_and_login(client) -> dict[str, str]:
    email = "calendar-patient@example.com"
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": "Calendar Patient",
            "password": "a-secure-password",
            "role": "patient",
        },
    )
    assert registration.status_code == 201, registration.text
    login = client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "a-secure-password"},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_calendar_oauth_requires_administrator_configuration(
    client,
    monkeypatch,
) -> None:
    headers = register_and_login(client)
    monkeypatch.setattr(
        "app.services.google_calendar.configuration_errors",
        lambda: ["PILLSYNC_GOOGLE_OAUTH_CLIENT_ID is missing."],
    )

    status_response = client.get(
        "/api/v1/google-calendar/status",
        headers=headers,
    )
    authorize_response = client.post(
        "/api/v1/google-calendar/oauth/authorize",
        headers=headers,
    )

    assert status_response.status_code == 200
    assert status_response.json()["connected"] is False
    assert status_response.json()["configured"] is False
    assert status_response.json()["status"] == "configuration_error"
    assert "PILLSYNC_GOOGLE_OAUTH_CLIENT_ID is missing." in (
        status_response.json()["configuration_errors"]
    )
    assert authorize_response.status_code == 503


def test_calendar_oauth_authorization_uses_signed_cookie_state(
    client,
    monkeypatch,
) -> None:
    headers = register_and_login(client)
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_id",
        "test-client-id",
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_secret",
        SecretStr("test-client-secret"),
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_redirect_uri",
        "http://localhost:8000/api/v1/google-calendar/oauth/callback",
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_calendar_token_encryption_key",
        SecretStr(Fernet.generate_key().decode("ascii")),
    )

    response = client.post(
        "/api/v1/google-calendar/oauth/authorize",
        headers=headers,
    )

    assert response.status_code == 200
    authorization_url = response.json()["authorization_url"]
    query = parse_qs(urlparse(authorization_url).query)
    assert query["client_id"] == ["test-client-id"]
    assert query["access_type"] == ["offline"]
    assert response.cookies.get("pillsync_google_oauth_state")
    assert "httponly" in response.headers["set-cookie"].lower()


def test_calendar_oauth_callback_stores_patient_connection(
    client,
    monkeypatch,
) -> None:
    headers = register_and_login(client)
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_id",
        "test-client-id",
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_secret",
        SecretStr("test-client-secret"),
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_redirect_uri",
        "http://localhost:8000/api/v1/google-calendar/oauth/callback",
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_calendar_token_encryption_key",
        SecretStr(Fernet.generate_key().decode("ascii")),
    )
    authorization = client.post(
        "/api/v1/google-calendar/oauth/authorize",
        headers=headers,
    )
    state = parse_qs(urlparse(authorization.json()["authorization_url"]).query)[
        "state"
    ][0]
    sync_calls = []

    class FakeCredentials:
        def to_json(self) -> str:
            return '{"token":"test-access","refresh_token":"test-refresh"}'

    class FakeFlow:
        credentials = FakeCredentials()

        def fetch_token(self, code: str, code_verifier: str) -> None:
            assert code == "test-authorization-code"
            assert code_verifier

    monkeypatch.setattr(
        "app.services.google_calendar.create_oauth_flow",
        lambda state: FakeFlow(),
    )
    monkeypatch.setattr(
        "app.services.google_calendar.sync_all_active_schedules",
        lambda db, patient_id: sync_calls.append(patient_id),
    )

    callback = client.get(
        "/api/v1/google-calendar/oauth/callback",
        params={"code": "test-authorization-code", "state": state},
        follow_redirects=False,
    )
    status_response = client.get(
        "/api/v1/google-calendar/status",
        headers=headers,
    )

    assert callback.status_code == 303
    assert "calendar_sync=connected" in callback.headers["location"]
    assert status_response.json()["connected"] is True
    assert status_response.json()["status"] == "connected"
    assert len(sync_calls) == 1


def test_calendar_oauth_callback_handles_token_exchange_errors(
    client,
    monkeypatch,
) -> None:
    headers = register_and_login(client)
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_id",
        "test-client-id",
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_secret",
        SecretStr("test-client-secret"),
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_redirect_uri",
        "http://localhost:8000/api/v1/google-calendar/oauth/callback",
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_calendar_token_encryption_key",
        SecretStr(Fernet.generate_key().decode("ascii")),
    )
    authorization = client.post(
        "/api/v1/google-calendar/oauth/authorize",
        headers=headers,
    )
    state = parse_qs(urlparse(authorization.json()["authorization_url"]).query)[
        "state"
    ][0]

    class FailedFlow:
        def fetch_token(self, code: str, code_verifier: str) -> None:
            assert code_verifier
            raise OAuth2Error("Invalid authorization code.")

    monkeypatch.setattr(
        "app.services.google_calendar.create_oauth_flow",
        lambda state: FailedFlow(),
    )
    callback = client.get(
        "/api/v1/google-calendar/oauth/callback",
        params={"code": "invalid-code", "state": state},
        follow_redirects=False,
    )
    status_response = client.get(
        "/api/v1/google-calendar/status",
        headers=headers,
    )

    assert callback.status_code == 303
    assert "calendar_sync=failed" in callback.headers["location"]
    assert status_response.json()["connected"] is False


def test_calendar_events_sync_idempotently_and_cancel_on_schedule_changes(
    client,
    test_session_local,
    monkeypatch,
) -> None:
    headers = register_and_login(client)
    medicine_response = client.post(
        "/api/v1/patients/me/medicines",
        headers=headers,
        json={
            "medicine_name": "Test medicine",
            "medicine_type": "tablet",
            "dosage": "10 mg",
            "total_quantity": "30",
            "frequency": "once daily",
            "start_date": "2026-12-01",
        },
    )
    schedule_response = client.post(
        "/api/v1/patients/me/medication-schedules",
        headers=headers,
        json={
            "medicine_id": medicine_response.json()["id"],
            "dosage_per_dose": "1 tablet",
            "frequency": "once",
            "scheduled_times": ["08:00"],
            "start_date": "2026-12-01",
            "repeat_type": "daily",
        },
    )
    assert medicine_response.status_code == 201
    assert schedule_response.status_code == 201

    class FakeHttpError(Exception):
        def __init__(self, http_status: int) -> None:
            self.resp = type("Response", (), {"status": http_status})()

    class FakeRequest:
        def __init__(self, execute):
            self._execute = execute

        def execute(self):
            return self._execute()

    class FakeEvents:
        def __init__(self) -> None:
            self.events = {}
            self.insert_count = 0

        def update(self, *, eventId, body, **kwargs):
            def execute():
                if eventId not in self.events:
                    raise FakeHttpError(404)
                self.events[eventId] = body
                return {"id": eventId}

            return FakeRequest(execute)

        def insert(self, *, body, **kwargs):
            def execute():
                self.insert_count += 1
                self.events[body["id"]] = body
                return {"id": body["id"]}

            return FakeRequest(execute)

        def delete(self, *, eventId, **kwargs):
            def execute():
                self.events.pop(eventId, None)
                return {}

            return FakeRequest(execute)

    fake_events = FakeEvents()

    class FakeCalendarService:
        def events(self):
            return fake_events

    monkeypatch.setattr(
        "app.services.google_calendar.HttpError",
        FakeHttpError,
    )
    monkeypatch.setattr(
        "app.services.google_calendar._calendar_service",
        lambda db, connection: FakeCalendarService(),
    )

    with test_session_local() as db:
        schedule = db.get(MedicationSchedule, schedule_response.json()["id"])
        medicine = db.get(Medicine, medicine_response.json()["id"])
        patient_id = schedule.patient_id
        db.add(
            GoogleCalendarConnection(
                patient_id=patient_id,
                encrypted_credentials="test-credentials",
            )
        )
        db.commit()

        first_sync = sync_schedule(db, schedule, medicine)
        event_id = _event_identifier(patient_id, schedule.id, "08:00")
        repeated_sync = sync_schedule(db, schedule, medicine)

        assert first_sync["synced"] == 1
        assert repeated_sync["synced"] == 1
        assert fake_events.insert_count == 1
        assert list(fake_events.events) == [event_id]

        schedule.dosage_per_dose = "2 tablets"
        db.commit()
        sync_schedule(db, schedule, medicine)
        assert "Dose: 2 tablets" in fake_events.events[event_id]["description"]
        assert fake_events.insert_count == 1

        schedule.scheduled_times = ["09:00:00"]
        db.commit()
        sync_schedule(db, schedule, medicine)
        new_event_id = _event_identifier(patient_id, schedule.id, "09:00")
        assert list(fake_events.events) == [new_event_id]
        assert fake_events.insert_count == 2

        schedule.is_active = False
        db.commit()
        cancellation = sync_schedule(db, schedule, medicine)
        mappings = list(
            db.scalars(
                select(GoogleCalendarEvent).where(
                    GoogleCalendarEvent.schedule_id == schedule.id
                )
            )
        )

    assert cancellation["status"] == "cancelled"
    assert not fake_events.events
    assert all(mapping.sync_status == "cancelled" for mapping in mappings)


def test_calendar_credentials_are_encrypted_at_rest(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.core.config.settings.google_calendar_token_encryption_key",
        SecretStr(Fernet.generate_key().decode("ascii")),
    )
    credentials = '{"refresh_token":"private-token"}'

    encrypted = encrypt_credentials(credentials)

    assert credentials not in encrypted
    assert decrypt_credentials(encrypted) == credentials


def test_calendar_configuration_requires_valid_server_only_credentials(
    monkeypatch,
) -> None:
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_id",
        "test-client-id",
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_secret",
        SecretStr("test-client-secret"),
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_redirect_uri",
        "http://localhost:8000/api/v1/google-calendar/oauth/callback",
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_calendar_token_encryption_key",
        SecretStr(Fernet.generate_key().decode("ascii")),
    )

    assert configuration_errors() == []
    assert is_configured()

    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_redirect_uri",
        "http://[",
    )
    assert any(
        "PILLSYNC_GOOGLE_OAUTH_REDIRECT_URI" in error
        for error in configuration_errors()
    )

    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_secret",
        SecretStr(""),
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_redirect_uri",
        "http://localhost:8000/callback",
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_calendar_token_encryption_key",
        SecretStr("not-a-fernet-key"),
    )
    errors = " ".join(configuration_errors())

    assert "PILLSYNC_GOOGLE_OAUTH_CLIENT_SECRET is missing." in errors
    assert "PILLSYNC_GOOGLE_OAUTH_REDIRECT_URI" in errors
    assert "PILLSYNC_GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY is invalid" in errors
    assert "test-client-secret" not in errors
    assert not is_configured()


def test_calendar_events_include_repeat_schedule_and_pre_dose_popup(
    monkeypatch,
) -> None:
    monkeypatch.setattr(
        "app.core.config.settings.google_calendar_timezone",
        "Asia/Kolkata",
    )
    schedule = MedicationSchedule(
        id=19,
        patient_id=7,
        medicine_id=3,
        dosage_per_dose="1 tablet",
        frequency="twice",
        scheduled_times=["08:00", "20:00"],
        start_date=date(2026, 12, 3),
        end_date=date(2026, 12, 20),
        repeat_type="selected_days",
        repeat_days=["monday", "wednesday", "friday"],
        food_instructions="after food",
    )
    medicine = Medicine(medicine_name="Confirmed label name")

    event = _event_body(schedule, medicine, "20:00")

    assert event["summary"] == "Medication: Confirmed label name"
    assert "Dose: 1 tablet" in event["description"]
    assert "Start date: 2026-12-03" in event["description"]
    assert "End date: 2026-12-20" in event["description"]
    assert "Food instructions: after food" in event["description"]
    assert event["start"]["timeZone"] == "Asia/Kolkata"
    assert event["recurrence"] == [
        "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20261220T235959Z"
    ]
    assert event["reminders"]["overrides"] == [
        {"method": "popup", "minutes": 10}
    ]
    assert event["id"] == _event_identifier(7, 19, "20:00")
    assert event["id"].isalnum()


def test_inactive_schedules_cancel_calendar_events(monkeypatch) -> None:
    schedule = MedicationSchedule(
        id=19,
        patient_id=7,
        medicine_id=3,
        dosage_per_dose="1 tablet",
        frequency="once",
        scheduled_times=["08:00"],
        start_date=date(2026, 12, 3),
        repeat_type="daily",
        is_active=False,
    )
    medicine = Medicine(medicine_name="Medicine")
    calls = []

    def fake_cancel(db, patient_id, schedule_id):
        calls.append((patient_id, schedule_id))
        return {"status": "cancelled", "synced": 0, "failed": 0}

    monkeypatch.setattr("app.services.google_calendar.cancel_schedule", fake_cancel)

    result = sync_schedule(None, schedule, medicine)

    assert result["status"] == "cancelled"
    assert calls == [(7, 19)]


def test_sync_all_active_schedules_continues_after_per_schedule_error(
    client,
    test_session_local,
    monkeypatch,
) -> None:
    """sync_all_active_schedules must not abort remaining schedules when one
    schedule fails.  Before the .all() fix the live CursorResult was invalidated
    by db.rollback() inside the loop, causing the second schedule to be silently
    skipped."""
    headers = register_and_login(client)

    med_a = client.post(
        "/api/v1/patients/me/medicines",
        headers=headers,
        json={
            "medicine_name": "Medicine A",
            "medicine_type": "tablet",
            "dosage": "5 mg",
            "total_quantity": "30",
            "frequency": "once daily",
            "start_date": "2026-12-01",
        },
    )
    med_b = client.post(
        "/api/v1/patients/me/medicines",
        headers=headers,
        json={
            "medicine_name": "Medicine B",
            "medicine_type": "capsule",
            "dosage": "10 mg",
            "total_quantity": "30",
            "frequency": "once daily",
            "start_date": "2026-12-01",
        },
    )
    sched_a = client.post(
        "/api/v1/patients/me/medication-schedules",
        headers=headers,
        json={
            "medicine_id": med_a.json()["id"],
            "dosage_per_dose": "1 tablet",
            "frequency": "once",
            "scheduled_times": ["08:00"],
            "start_date": "2026-12-01",
            "repeat_type": "daily",
        },
    )
    sched_b = client.post(
        "/api/v1/patients/me/medication-schedules",
        headers=headers,
        json={
            "medicine_id": med_b.json()["id"],
            "dosage_per_dose": "1 capsule",
            "frequency": "once",
            "scheduled_times": ["09:00"],
            "start_date": "2026-12-01",
            "repeat_type": "daily",
        },
    )
    assert sched_a.status_code == 201
    assert sched_b.status_code == 201

    from googleapiclient.errors import HttpError as RealHttpError

    class FakeHttpError(Exception):
        def __init__(self, http_status: int) -> None:
            self.resp = type("Response", (), {"status": http_status})()

    class FakeRequest:
        def __init__(self, fn):
            self._fn = fn

        def execute(self):
            return self._fn()

    call_log: list[str] = []
    first_call = True

    class FakeEvents:
        def update(self, *, eventId, body, **kwargs):
            def execute():
                nonlocal first_call
                if first_call:
                    first_call = False
                    raise FakeHttpError(500)
                raise FakeHttpError(404)

            return FakeRequest(execute)

        def insert(self, *, body, **kwargs):
            def execute():
                call_log.append(body["extendedProperties"]["private"]["pillsyncScheduleId"])
                return {"id": body["id"]}

            return FakeRequest(execute)

        def delete(self, *, eventId, **kwargs):
            return FakeRequest(lambda: {})

    class FakeCalendarService:
        def events(self):
            return FakeEvents()

    monkeypatch.setattr(
        "app.services.google_calendar.HttpError",
        FakeHttpError,
    )
    monkeypatch.setattr(
        "app.services.google_calendar._calendar_service",
        lambda db, connection: FakeCalendarService(),
    )

    from app.services.google_calendar import sync_all_active_schedules
    from sqlalchemy import select as sa_select

    with test_session_local() as db:
        # Identify the patient from the first schedule.
        schedule_a = db.get(MedicationSchedule, sched_a.json()["id"])
        patient_id = schedule_a.patient_id
        db.add(
            GoogleCalendarConnection(
                patient_id=patient_id,
                encrypted_credentials="test-creds",
            )
        )
        db.commit()

        sync_all_active_schedules(db, patient_id)

        mappings = list(
            db.scalars(
                sa_select(GoogleCalendarEvent).where(
                    GoogleCalendarEvent.patient_id == patient_id
                ).order_by(GoogleCalendarEvent.schedule_id)
            )
        )

    # Schedule A failed (HTTP 500) so its mapping is "failed".
    # Schedule B succeeded so its mapping is "synced" and insert was called.
    failed_mappings = [m for m in mappings if m.sync_status == "failed"]
    synced_mappings = [m for m in mappings if m.sync_status == "synced"]
    assert len(failed_mappings) == 1, (
        "Schedule A should have one failed mapping, but got: "
        + str([m.sync_status for m in mappings])
    )
    assert len(synced_mappings) == 1, (
        "Schedule B should have been processed after schedule A failed, "
        "but no synced mapping was found. This indicates the cursor was "
        "invalidated by the rollback (the pre-.all() bug)."
    )
    assert call_log == [str(sched_b.json()["id"])]


def test_disconnect_with_expired_credentials_still_clears_mappings(
    client,
    test_session_local,
    monkeypatch,
) -> None:
    """Disconnecting when credentials have already expired must mark all
    event mappings as disconnected without raising an unhandled exception."""
    headers = register_and_login(client)

    # Patch settings so the OAuth flow can be authorised.
    from cryptography.fernet import Fernet as _Fernet
    monkeypatch.setattr("app.core.config.settings.google_oauth_client_id", "test-id")
    from pydantic import SecretStr as _SecretStr
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_client_secret",
        _SecretStr("test-secret"),
    )
    monkeypatch.setattr(
        "app.core.config.settings.google_oauth_redirect_uri",
        "http://localhost:8000/api/v1/google-calendar/oauth/callback",
    )
    test_key = _Fernet.generate_key().decode("ascii")
    monkeypatch.setattr(
        "app.core.config.settings.google_calendar_token_encryption_key",
        _SecretStr(test_key),
    )

    from app.services.google_calendar import (
        CalendarConnectionExpiredError,
        encrypt_credentials,
        disconnect_calendar,
    )
    import json as _json

    with test_session_local() as db:
        # Register the patient (re-use the already-logged-in user).
        from sqlalchemy import select as sa_select
        from app.models.user import User
        user = db.scalar(sa_select(User).where(User.email == "calendar-patient@example.com"))
        patient_id = user.id

        # Store a fake (but encryptable) connection.
        fake_creds = _json.dumps({"token": "expired", "refresh_token": "old-refresh"})
        db.add(
            GoogleCalendarConnection(
                patient_id=patient_id,
                encrypted_credentials=encrypt_credentials(fake_creds),
            )
        )
        # Store a fake event mapping.
        db.add(
            GoogleCalendarEvent(
                patient_id=patient_id,
                schedule_id=1,
                time_slot="08:00",
                google_event_id="fake-event-id",
                sync_status="synced",
            )
        )
        db.commit()

        # Make _calendar_service raise CalendarConnectionExpiredError
        # (simulates a token that is expired and cannot be refreshed; the real
        # _calendar_service deletes the connection before raising, but the
        # production disconnect_calendar now re-fetches and deletes explicitly
        # so both paths — real and mocked — are covered).
        monkeypatch.setattr(
            "app.services.google_calendar._calendar_service",
            lambda db, conn: (_ for _ in ()).throw(
                CalendarConnectionExpiredError("expired")
            ),
        )

        disconnect_calendar(db, patient_id)

        remaining_connection = db.get(GoogleCalendarConnection, patient_id)
        mappings = list(
            db.scalars(
                sa_select(GoogleCalendarEvent).where(
                    GoogleCalendarEvent.patient_id == patient_id
                )
            )
        )

    assert remaining_connection is None, (
        "GoogleCalendarConnection should have been deleted by _calendar_service on expiry."
    )
    # The mapping was not in {cancelled, failed} so it should be marked disconnected.
    assert all(m.sync_status == "disconnected" for m in mappings), (
        "Event mappings should be marked 'disconnected' after credentials expire."
    )
