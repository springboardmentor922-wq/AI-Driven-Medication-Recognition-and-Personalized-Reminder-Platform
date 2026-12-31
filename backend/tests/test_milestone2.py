"""Milestone 2 tests: medicines, schedules, reminders, actions, history, security."""
from datetime import date, datetime, timedelta

import pytest

from app.config import MAX_SNOOZES, MISSED_AFTER_MINUTES, SNOOZE_MINUTES
from app.services.reminders import process_reminders
from app.timeutil import TZ, combine_local, utcnow

from .conftest import auth, register

TOMORROW = date.today() + timedelta(days=2)  # a day safely after "real now", whatever the timezone


def at(hhmm: str, d: date = TOMORROW, plus_min: int = 0) -> datetime:
    h, m = map(int, hhmm.split(":"))
    from datetime import time

    return combine_local(d, time(h, m)) + timedelta(minutes=plus_min)


def medicine_body(**over):
    body = {
        "name": "Metformin", "medicine_type": "tablet", "dosage": "500 mg", "total_quantity": 60, "frequency": 2,
        "health_condition": "Diabetes", "start_date": TOMORROW.isoformat(), "end_date": None, "instructions": "After food",
    }
    body.update(over)
    return body


@pytest.fixture()
def patient(client):
    register(client, "Asha Verma", "asha@example.com", "patient")
    return auth(client, "asha@example.com")


def add_med(client, h, **over):
    r = client.post("/medicines", headers=h, json=medicine_body(**over))
    assert r.status_code == 201, r.text
    return r.json()


def add_schedule(client, h, med_id, times=("08:00",), **over):
    body = {"medicine_id": med_id, "dose_amount": "1 tablet", "times": list(times), "start_date": TOMORROW.isoformat()}
    body.update(over)
    r = client.post("/schedules", headers=h, json=body)
    assert r.status_code == 201, r.text
    return r.json()


def run(client, now):
    with client.Session() as db:
        return process_reminders(db, now)


def doses(client, h, **params):
    return client.get("/doses/history", headers=h, params={"range": "day", "on": TOMORROW.isoformat(), **params}).json()


# ---------------------------------------------------------------- medicines
def test_add_medicine_saved(client, patient):
    m = add_med(client, patient)
    assert m["name"] == "Metformin" and m["status"] == "active"
    assert client.get(f"/medicines/{m['id']}", headers=patient).json()["dosage"] == "500 mg"


def test_medicine_validation(client, patient):
    assert client.post("/medicines", headers=patient, json=medicine_body(end_date="2000-01-01")).status_code == 422
    assert client.post("/medicines", headers=patient, json=medicine_body(medicine_type="gummy")).status_code == 422
    assert client.post("/medicines", headers=patient, json=medicine_body(name="  ")).status_code == 422
    assert client.post("/medicines", headers=patient, json=medicine_body(total_quantity=-1)).status_code == 422


def test_edit_search_filter_delete(client, patient):
    m = add_med(client, patient)
    add_med(client, patient, name="Amlodipine", dosage="5 mg")
    r = client.put(f"/medicines/{m['id']}", headers=patient, json=medicine_body(dosage="850 mg", status="discontinued"))
    assert r.status_code == 200 and r.json()["dosage"] == "850 mg"
    assert [x["name"] for x in client.get("/medicines?q=amlo", headers=patient).json()] == ["Amlodipine"]
    assert [x["name"] for x in client.get("/medicines?status=discontinued", headers=patient).json()] == ["Metformin"]
    assert len(client.get("/medicines", headers=patient).json()) == 2
    assert client.delete(f"/medicines/{m['id']}", headers=patient).status_code == 204
    assert client.get(f"/medicines/{m['id']}", headers=patient).status_code == 404


def test_unauthorized_access_to_medication_records(client, patient):
    m = add_med(client, patient)
    register(client, "Mohan", "mohan@example.com", "patient")
    register(client, "Rohan", "rohan@example.com", "caregiver")
    other, care = auth(client, "mohan@example.com"), auth(client, "rohan@example.com")
    assert client.get(f"/medicines/{m['id']}", headers=other).status_code == 404
    assert client.put(f"/medicines/{m['id']}", headers=other, json=medicine_body()).status_code == 404
    assert client.delete(f"/medicines/{m['id']}", headers=other).status_code == 404
    assert client.get("/medicines", headers=other).json() == []
    assert client.get("/medicines", headers=care).status_code == 403
    assert client.get("/medicines").status_code == 401
    s = add_schedule(client, patient, m["id"])
    assert client.get(f"/schedules/{s['id']}", headers=other).status_code == 404
    assert client.post("/schedules", headers=other, json={"medicine_id": m["id"], "dose_amount": "1", "times": ["08:00"], "start_date": "2030-01-01"}).status_code == 404


# ---------------------------------------------------------------- schedules
def test_schedule_saved_with_multiple_times(client, patient):
    m = add_med(client, patient)
    s = add_schedule(client, patient, m["id"], times=("20:00", "08:00"))
    assert s["times"] == ["08:00", "20:00"] and s["frequency"] == 2
    assert client.get("/medicines", headers=patient).json()[0]["schedule_count"] == 1


def test_schedule_validation(client, patient):
    m = add_med(client, patient)
    base = {"medicine_id": m["id"], "dose_amount": "1", "start_date": TOMORROW.isoformat()}
    for bad in (
        {"times": ["25:00"]}, {"times": ["8am"]}, {"times": []}, {"times": ["08:00", "08:00"]},
        {"times": ["08:00"], "repeat_type": "weekly"}, {"times": ["08:00"], "end_date": "2000-01-01"},
    ):
        assert client.post("/schedules", headers=patient, json={**base, **bad}).status_code == 422, bad


def test_schedule_update_and_pause(client, patient):
    m = add_med(client, patient)
    s = add_schedule(client, patient, m["id"])
    r = client.put(f"/schedules/{s['id']}", headers=patient, json={
        "medicine_id": m["id"], "dose_amount": "2 tablets", "times": ["09:30"], "start_date": TOMORROW.isoformat()})
    assert r.json()["times"] == ["09:30"] and r.json()["dose_amount"] == "2 tablets"
    p = client.patch(f"/schedules/{s['id']}/active", headers=patient, json={"is_active": False})
    assert p.json()["is_active"] is False
    types = [n["type"] for n in client.get("/notifications", headers=patient).json()]
    assert types.count("schedule_update") == 3  # created, updated, paused


# ---------------------------------------------------------------- reminders
def test_reminder_generated_at_configured_time_only(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    assert run(client, at("08:00", plus_min=-1)) == {"reminders": 0, "snoozed_reminders": 0, "missed": 0}
    assert run(client, at("08:00", plus_min=1))["reminders"] == 1
    n = client.get("/notifications", headers=patient).json()
    reminder = [x for x in n if x["type"] == "medicine_reminder"][0]
    assert "Metformin" in reminder["title"] and "1 tablet" in reminder["body"] and "08:00" in reminder["body"]
    due = client.get("/doses/due", headers=patient)
    assert due.status_code == 200


def test_no_duplicate_reminders(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    for minute in (1, 2, 3):
        run(client, at("08:00", plus_min=minute))
    notes = [x for x in client.get("/notifications", headers=patient).json() if x["type"] == "medicine_reminder"]
    assert len(notes) == 1
    assert len(doses(client, patient)["items"]) == 1


def test_multiple_doses_same_medicine(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"], times=("08:00", "14:00", "20:00"))
    run(client, at("08:00", plus_min=1))
    run(client, at("14:00", plus_min=1))
    run(client, at("20:00", plus_min=1))
    assert [d["time"] for d in sorted(doses(client, patient)["items"], key=lambda x: x["time"])] == ["08:00", "14:00", "20:00"]


def test_inactive_schedule_or_discontinued_medicine_gives_no_reminder(client, patient):
    m = add_med(client, patient)
    s = add_schedule(client, patient, m["id"])
    client.patch(f"/schedules/{s['id']}/active", headers=patient, json={"is_active": False})
    assert run(client, at("08:00", plus_min=1))["reminders"] == 0
    client.patch(f"/schedules/{s['id']}/active", headers=patient, json={"is_active": True})
    # resuming only affects the future, so use a time after the resume moment
    client.put(f"/medicines/{m['id']}", headers=patient, json=medicine_body(status="discontinued"))
    assert run(client, at("08:00", plus_min=1))["reminders"] == 0


def test_weekly_schedule_only_on_chosen_days(client, patient):
    m = add_med(client, patient)
    other_day = (TOMORROW.weekday() + 1) % 7
    add_schedule(client, patient, m["id"], repeat_type="weekly", repeat_days=[other_day])
    assert run(client, at("08:00", plus_min=1))["reminders"] == 0
    add_schedule(client, patient, m["id"], times=("09:00",), repeat_type="weekly", repeat_days=[TOMORROW.weekday()])
    assert run(client, at("09:00", plus_min=1))["reminders"] == 1


def test_end_date_stops_reminders(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"], end_date=(TOMORROW - timedelta(days=1)).isoformat(), start_date=(TOMORROW - timedelta(days=5)).isoformat())
    assert run(client, at("08:00", plus_min=1))["reminders"] == 0


def test_new_schedule_does_not_create_missed_doses_for_earlier_today(client, patient):
    m = add_med(client, patient, start_date=(date.today() - timedelta(days=3)).isoformat())
    add_schedule(client, patient, m["id"], times=("00:01",), start_date=(date.today() - timedelta(days=3)).isoformat())
    assert run(client, utcnow()) == {"reminders": 0, "snoozed_reminders": 0, "missed": 0}


def test_server_downtime_catch_up_records_missed_without_reminder(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    counts = run(client, at("08:00", plus_min=MISSED_AFTER_MINUTES + 30))
    assert counts["reminders"] == 0 and counts["missed"] == 1
    d = doses(client, patient)["items"][0]
    assert d["status"] == "missed" and d["auto_missed"] is True


# ---------------------------------------------------------------- actions
def _first_dose(client, h):
    return doses(client, h)["items"][0]


def test_taken_action(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    d = _first_dose(client, patient)
    r = client.post(f"/doses/{d['id']}/action", headers=patient, json={"action": "taken"})
    assert r.status_code == 200 and r.json()["status"] == "taken" and r.json()["action_at"]
    assert client.post(f"/doses/{d['id']}/action", headers=patient, json={"action": "missed"}).status_code == 409
    assert client.get("/doses/due", headers=patient).json() == []


def test_missed_action(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    d = _first_dose(client, patient)
    r = client.post(f"/doses/{d['id']}/action", headers=patient, json={"action": "missed"})
    assert r.json()["status"] == "missed"
    assert doses(client, patient)["summary"]["missed"] == 1


def test_snooze_postpones_then_reminds_again(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    d = _first_dose(client, patient)
    snoozed = client.post(f"/doses/{d['id']}/action", headers=patient, json={"action": "snooze"}).json()
    assert snoozed["status"] == "snoozed" and snoozed["snooze_count"] == 1
    assert client.get("/doses/due", headers=patient).json() == []  # hidden while snoozed
    with client.Session() as db:  # snooze_until is "real now + 10 min", so use the real clock here
        assert process_reminders(db, utcnow() + timedelta(minutes=2))["snoozed_reminders"] == 0
        counts = process_reminders(db, utcnow() + timedelta(minutes=SNOOZE_MINUTES + 1))
    assert counts["snoozed_reminders"] == 1
    types = [n["type"] for n in client.get("/notifications", headers=patient).json()]
    assert "snoozed_reminder" in types


def test_snooze_limit(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    d = _first_dose(client, patient)
    for _ in range(MAX_SNOOZES):
        assert client.post(f"/doses/{d['id']}/action", headers=patient, json={"action": "snooze"}).status_code == 200
    assert client.post(f"/doses/{d['id']}/action", headers=patient, json={"action": "snooze"}).status_code == 400


def test_unanswered_reminder_becomes_missed_and_notifies(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    counts = run(client, at("08:00", plus_min=MISSED_AFTER_MINUTES + 1))
    assert counts["missed"] == 1
    assert doses(client, patient)["items"][0]["status"] == "missed"
    assert "missed_dose" in [n["type"] for n in client.get("/notifications", headers=patient).json()]


def test_cannot_act_on_someone_elses_dose(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    d = _first_dose(client, patient)
    register(client, "Mohan", "mohan@example.com", "patient")
    assert client.post(f"/doses/{d['id']}/action", headers=auth(client, "mohan@example.com"), json={"action": "taken"}).status_code == 404


def test_delete_blocked_once_history_exists(client, patient):
    m = add_med(client, patient)
    s = add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    assert client.delete(f"/medicines/{m['id']}", headers=patient).status_code == 409
    assert client.delete(f"/schedules/{s['id']}", headers=patient).status_code == 409


# ---------------------------------------------------------------- history
def test_history_day_week_month_filters(client, patient):
    m = add_med(client, patient, start_date=(TOMORROW - timedelta(days=40)).isoformat())
    add_schedule(client, patient, m["id"], start_date=(TOMORROW - timedelta(days=40)).isoformat())
    # Old schedule dates are in the past of real "now", so make the engine think nothing before TOMORROW is trackable,
    # then create dose logs for several days by running the engine at each morning.
    with client.Session() as db:
        from app.models import Schedule
        for s in db.query(Schedule):
            s.effective_from = at("00:00", TOMORROW - timedelta(days=40))
        db.commit()
    taken_days = 0
    for back in (0, 1, 2, 9):
        day = TOMORROW - timedelta(days=back)
        run(client, at("08:00", day, 1))
    items = client.get("/doses/history", headers=patient, params={"range": "month", "on": TOMORROW.isoformat()}).json()["items"]
    for d in items[:2]:
        client.post(f"/doses/{d['id']}/action", headers=patient, json={"action": "taken"})
    for d in items[2:3]:
        client.post(f"/doses/{d['id']}/action", headers=patient, json={"action": "missed"})

    day = client.get("/doses/history", headers=patient, params={"range": "day", "on": TOMORROW.isoformat()}).json()
    assert len(day["items"]) == 1 and day["start"] == day["end"] == TOMORROW.isoformat()
    week = client.get("/doses/history", headers=patient, params={"range": "week", "on": TOMORROW.isoformat()}).json()
    assert len(week["days"]) == 7 and datetime.fromisoformat(week["start"]).weekday() == 0
    month = client.get("/doses/history", headers=patient, params={"range": "month", "on": TOMORROW.isoformat()}).json()
    assert month["summary"]["taken"] + month["summary"]["missed"] + month["summary"]["pending"] == len(month["items"])
    only_missed = client.get("/doses/history", headers=patient, params={"range": "month", "on": TOMORROW.isoformat(), "status": "missed"}).json()
    assert all(i["status"] == "missed" for i in only_missed["items"])
    assert month["summary"]["adherence"] is not None


def test_history_is_private(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    register(client, "Mohan", "mohan@example.com", "patient")
    assert doses(client, auth(client, "mohan@example.com"))["items"] == []


# ---------------------------------------------------------------- dashboard + devices
def test_dashboard_shows_upcoming_dose(client, patient):
    m = add_med(client, patient, start_date=date.today().isoformat())
    add_schedule(client, patient, m["id"], times=("23:59",), start_date=date.today().isoformat())
    dash = client.get("/dashboard/patient", headers=patient).json()
    assert dash["medicines_active"] == 1 and dash["total_today"] == 1
    assert dash["next_dose"]["time"] == "23:59" and dash["next_dose"]["period"] == "night"
    assert len(dash["week"]) == 7


def test_device_token_and_notification_flow(client, patient):
    token = "x" * 60
    assert client.post("/devices", headers=patient, json={"token": token}).status_code == 204
    assert client.post("/devices", headers=patient, json={"token": token}).status_code == 204  # idempotent
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    reminder = [n for n in client.get("/notifications", headers=patient).json() if n["type"] == "medicine_reminder"][0]
    assert reminder["push_status"] == "skipped"  # a token exists, Firebase is not configured in tests
    assert client.post(f"/notifications/{reminder['id']}/read", headers=patient).status_code == 204
    assert client.post("/notifications/read-all", headers=patient).status_code == 204
    assert all(n["is_read"] for n in client.get("/notifications", headers=patient).json())
    assert client.request("DELETE", "/devices", headers=patient, json={"token": token}).status_code == 204


def test_no_token_status(client, patient):
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    run(client, at("08:00", plus_min=1))
    rem = [n for n in client.get("/notifications", headers=patient).json() if n["type"] == "medicine_reminder"][0]
    assert rem["push_status"] == "no_token"


# ---- Step 4.3: optional email and SMS channels ----
def test_email_and_sms_channels_are_skipped_without_keys(client, patient):
    from app.services import channels
    assert channels.email_enabled() is False and channels.sms_enabled() is False
    assert channels.send_email("a@b.com", "Hi", "Body") == "skipped"
    assert channels.send_sms("+919876543210", "Hi") == "skipped"


def test_email_and_sms_are_sent_when_configured(client, patient, monkeypatch):
    from app import config
    from app.services import channels

    calls = []

    class Ok:
        def raise_for_status(self): pass

    monkeypatch.setattr(channels.httpx, "post", lambda url, **kw: calls.append((url, kw)) or Ok())
    monkeypatch.setattr(config, "SENDGRID_API_KEY", "k")
    monkeypatch.setattr(config, "SENDGRID_FROM_EMAIL", "noreply@pillsync.test")
    monkeypatch.setattr(config, "TWILIO_ACCOUNT_SID", "AC1")
    monkeypatch.setattr(config, "TWILIO_AUTH_TOKEN", "t")
    monkeypatch.setattr(config, "TWILIO_FROM_NUMBER", "+15550001111")
    assert channels.send_email("p@x.com", "Medicine reminder", "Take Metformin") == "sent"
    assert channels.send_sms("+91 98765 43210", "Take Metformin") == "sent"
    assert channels.send_sms("98765 43210", "no country code") == "skipped"
    assert "sendgrid" in calls[0][0] and "twilio" in calls[1][0]
    assert calls[1][1]["data"]["To"] == "+919876543210"


def test_channel_failure_never_breaks_a_reminder(client, patient, monkeypatch):
    from app import config
    from app.services import channels

    def boom(*a, **k):
        raise RuntimeError("network down")

    monkeypatch.setattr(channels.httpx, "post", boom)
    monkeypatch.setattr(config, "SENDGRID_API_KEY", "k")
    monkeypatch.setattr(config, "SENDGRID_FROM_EMAIL", "n@p.test")
    assert channels.send_email("p@x.com", "s", "b") == "failed"


def test_email_goes_through_smtp_when_configured(client, patient, monkeypatch):
    from app import config
    from app.services import channels

    sent = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=None): sent.append(("connect", host, port))
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def starttls(self): sent.append("tls")
        def login(self, user, password): sent.append(("login", user, password))
        def send_message(self, msg): sent.append(("msg", msg["To"], msg["Subject"]))

    monkeypatch.setattr(channels.smtplib, "SMTP", FakeSMTP)
    assert channels.send_email("p@x.com", "Reminder", "Take it") == "skipped"  # nothing configured yet
    monkeypatch.setattr(config, "SMTP_HOST", "smtp.gmail.com")
    monkeypatch.setattr(config, "SMTP_USER", "me@gmail.com")
    monkeypatch.setattr(config, "SMTP_PASSWORD", "abcd efgh ijkl mnop")
    assert channels.send_email("p@x.com", "Reminder", "Take it") == "sent"
    assert ("login", "me@gmail.com", "abcdefghijklmnop") in sent  # spaces in the app password are removed
    assert ("msg", "p@x.com", "Reminder") in sent
