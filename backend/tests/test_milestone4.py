"""Milestone 4 tests: adherence analytics, caregiver overview, admin analytics and settings."""
from datetime import date, timedelta

import pytest

from app.models import DoseLog
from app.services import runtime
from app.services.reminders import process_reminders
from app.timeutil import TZ, utcnow

from .conftest import auth, register
from .test_milestone2 import add_med, add_schedule, at
from .test_milestone3 import _assign


@pytest.fixture(autouse=True)
def _reset():
    runtime.reset()
    yield
    runtime.reset()


@pytest.fixture()
def patient(client):
    register(client, "Asha Verma", "asha@example.com", "patient")
    return auth(client, "asha@example.com")


def seed_history(client, h, taken_pattern):
    """taken_pattern: list of booleans, oldest first, one dose per day ending yesterday at 08:00."""
    m = add_med(client, h, total_quantity=100)
    s = add_schedule(client, h, m["id"], start_date=(date.today() + timedelta(days=30)).isoformat())
    today = utcnow().astimezone(TZ).date()
    with client.Session() as db:
        for i, ok in enumerate(reversed(taken_pattern), start=1):
            when = at("08:00", today - timedelta(days=i - 1))
            db.add(DoseLog(patient_id=1, medicine_id=m["id"], medicine_name="Metformin", schedule_id=s["id"], scheduled_at=when, dose_amount="1 tablet",
                           status="taken" if ok else "missed", action_at=(when + timedelta(minutes=10)) if ok else None, auto_missed=not ok))
        db.commit()


def test_adherence_numbers_streaks_and_trend(client, patient):
    seed_history(client, patient, [False, False, True, True, True, True, True, True, True, False, True, True, True, True])  # 14 days
    r = client.get("/analytics/adherence?days=14", headers=patient).json()
    s = r["summary"]
    assert s["total"] == 14 and s["taken"] == 11 and s["missed"] == 3 and s["adherence"] == 78.6
    assert s["current_streak"] == 4 and s["longest_streak"] == 7
    assert r["trend"]["last_7"] == 85.7 and r["trend"]["previous_7"] == 71.4 and r["trend"]["change"] == 14.3
    assert r["timing"]["on_time_rate"] == 100.0 and r["timing"]["avg_delay_minutes"] == 10.0
    assert r["missed_analysis"]["auto_missed"] == 3 and r["by_medicine"][0]["name"] == "Metformin"
    assert len(r["daily"]) == 14 and len(r["by_weekday"]) == 7 and r["by_period"][0]["period"] == "morning"
    assert any("improved" in i for i in r["insights"]) and any("4-day streak" in i for i in r["insights"])


def test_adherence_with_no_data(client, patient):
    r = client.get("/analytics/adherence", headers=patient).json()
    assert r["summary"]["adherence"] is None and r["summary"]["total"] == 0 and "No doses" in r["insights"][0]


def test_weekly_and_monthly_report(client, patient):
    seed_history(client, patient, [True, False, True, True, True, True, True])
    w = client.get("/analytics/report?kind=weekly", headers=patient).json()
    assert w["report"]["summary"]["days"] == 7 and len(w["missed"]) == 1 and w["patient"] == "Asha Verma"
    assert client.get("/analytics/report?kind=monthly", headers=patient).json()["report"]["summary"]["days"] == 30
    assert client.get("/analytics/report?kind=yearly", headers=patient).status_code == 422


def test_analytics_are_patient_only(client, patient):
    register(client, "Ram", "ram@example.com", "caregiver")
    assert client.get("/analytics/adherence", headers=auth(client, "ram@example.com")).status_code == 403


def test_caregiver_overview_respects_assignment(client, patient):
    register(client, "Ram", "ram@example.com", "caregiver")
    register(client, "Sita", "sita@example.com", "caregiver")
    ram, sita = auth(client, "ram@example.com"), auth(client, "sita@example.com")
    _assign(client)
    seed_history(client, patient, [True, True, False])
    r = client.get("/caregivers/patients/1/overview", headers=ram)
    assert r.status_code == 200
    body = r.json()
    assert body["patient"]["full_name"] == "Asha Verma" and body["report"]["summary"]["missed"] == 1 and len(body["recent_missed"]) == 1
    assert client.get("/caregivers/patients/1/overview", headers=sita).status_code == 403
    assert client.get("/caregivers/patients/1/overview", headers=patient).status_code == 403
    assert client.get("/caregivers/patients/99/overview", headers=ram).status_code == 404


def admin_h(client):
    return auth(client, "admin@pillsync.com", "Admin@12345")


def test_admin_analytics(client, patient):
    seed_history(client, patient, [True, True, False, True])
    r = client.get("/admin/analytics", headers=admin_h(client))
    assert r.status_code == 200, r.text
    b = r.json()
    assert b["users"]["by_role"]["patient"] == 1 and b["doses"]["total"] == 4 and b["doses"]["adherence"] == 75.0
    assert b["top_missed"][0] == {"name": "Metformin", "missed": 1} and b["medicines_by_condition"][0]["condition"] == "Diabetes"
    assert client.get("/admin/analytics", headers=patient).status_code == 403


def test_admin_settings_change_behaviour(client, patient):
    h = admin_h(client)
    assert client.get("/admin/settings", headers=h).json()["values"]["missed_after_minutes"] == 60
    r = client.put("/admin/settings", headers=h, json={"values": {"missed_after_minutes": 20}})
    assert r.status_code == 200 and r.json()["values"]["missed_after_minutes"] == 20
    m = add_med(client, patient)
    add_schedule(client, patient, m["id"])
    with client.Session() as db:
        process_reminders(db, at("08:00", plus_min=1))
        process_reminders(db, at("08:00", plus_min=25))  # 25 min > the new 20-minute limit
    with client.Session() as db:
        from sqlalchemy import select
        assert db.scalar(select(DoseLog.status)) == "missed"


def test_admin_settings_validation_and_switches(client, patient):
    h = admin_h(client)
    assert client.put("/admin/settings", headers=h, json={"values": {"missed_after_minutes": 1}}).status_code == 422
    assert client.put("/admin/settings", headers=h, json={"values": {"nope": 1}}).status_code == 422
    assert client.put("/admin/settings", headers=patient, json={"values": {}}).status_code == 403
    client.put("/admin/settings", headers=h, json={"values": {"channel_email": 0}})
    r = client.post("/notifications/test", headers=patient, json={"channel": "email"}).json()["results"]["email"]
    assert r["status"] == "skipped" and "administrator" in r["detail"]
