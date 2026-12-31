"""Milestone 3 + notification tests: OCR parsing, prescriptions, refill prediction, alerts, caregiver alerts."""
import io
import os
from datetime import date, datetime, timedelta

import pytest
from PIL import Image, ImageDraw, ImageFont

from app.models import DoseLog, Notification, Prescription
from app.services import ocr, refill, runtime
from app.services.prescription_parser import match_drug, parse_medicine_label, parse_prescription
from app.services.reminders import process_reminders
from app.timeutil import TZ, utcnow

from .conftest import auth, register
from .test_milestone2 import TOMORROW, add_med, add_schedule, at, medicine_body

RX = """City Care Clinic
Dr. Ramesh Sharma MD
Date: 12/12/2026   Valid till 12/01/2027
1. Tab Metformln 500mg  1-0-1  after food  x 30 days
2. Tab Amlodipine 5 mg OD for 15 days
3. Cap Azithromycin 500mg BD x 5 days
4. Tab Dolo 650 SOS
"""


@pytest.fixture(autouse=True)
def _reset_runtime():
    runtime.reset()
    yield
    runtime.reset()


@pytest.fixture()
def patient(client):
    register(client, "Asha Verma", "asha@example.com", "patient")
    return auth(client, "asha@example.com")


# ---------------------------------------------------------------- parser / OCR
def test_parser_extracts_medicines():
    r = parse_prescription(RX)
    names = [i["name"] for i in r["items"]]
    assert names == ["Metformin", "Amlodipine", "Azithromycin", "Dolo"]  # 'Metformln' fixed by fuzzy matching
    met = r["items"][0]
    assert met["dosage"] == "500 mg" and met["frequency"] == "BD" and met["times"] == ["08:00", "20:00"]
    assert met["duration_days"] == 30 and met["total_quantity"] == 60 and met["health_condition"] == "Diabetes"
    assert met["instructions"] == "After food"
    assert r["items"][2]["health_condition"] == "Antibiotics" and r["items"][2]["medicine_type"] == "capsule"
    assert r["items"][3]["as_needed"] is True
    assert r["doctor_name"] == "Dr. Ramesh Sharma"
    assert r["issued_date"] == date(2026, 12, 12) and r["valid_until"] == date(2027, 1, 12)


def test_doctor_name_stops_at_line_end():
    assert parse_prescription("Dr. Ramesh Sharma\nDate: 12/12/2026\nTab Dolo 650 SOS")["doctor_name"] == "Dr. Ramesh Sharma"


def test_fuzzy_match_and_unknown():
    assert match_drug("Atorvastatn")[0] == "atorvastatin"
    assert match_drug("zzzzqq")[0] is None


def test_medicine_label_pack_expiry():
    r = parse_medicine_label("PARACETAMOL TABLETS IP 500 mg\nMfg 01/2025\nExp 08/2027")
    assert r["pack_expiry"] == date(2027, 8, 28) and r["items"][0]["name"] == "Paracetamol"


def _rx_image() -> bytes:
    img = Image.new("RGB", (1000, 420), "white")
    d = ImageDraw.Draw(img)
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 34)
    for i, line in enumerate(["Dr. Ramesh Sharma", "1. Tab Metformin 500mg 1-0-1 after food x 30 days", "2. Tab Amlodipine 5 mg OD for 15 days"]):
        d.text((30, 30 + i * 90), line, font=font, fill="black")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


@pytest.mark.skipif(not ocr.status()["ready"], reason="Tesseract is not installed")
def test_real_tesseract_reads_an_image(client, patient):
    r = client.post("/ocr/scan", headers=patient, files={"file": ("rx.png", _rx_image(), "image/png")}, data={"kind": "prescription"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert [i["name"] for i in body["items"]] == ["Metformin", "Amlodipine"]
    assert body["items"][0]["frequency"] == "BD"
    assert os.path.exists(os.path.join(os.getenv("UPLOAD_DIR", "uploads"), body["upload_id"]))


def test_scan_rejects_bad_files(client, patient):
    r = client.post("/ocr/scan", headers=patient, files={"file": ("x.exe", b"abc", "application/octet-stream")})
    assert r.status_code == 422
    r = client.post("/ocr/scan", headers=patient, files={"file": ("x.png", b"not an image", "image/png")})
    assert r.status_code == 422


def test_ocr_is_patient_only(client, patient):
    register(client, "Ram", "ram@example.com", "caregiver")
    assert client.get("/ocr/status", headers=auth(client, "ram@example.com")).status_code == 403
    assert client.get("/ocr/status").status_code == 401


def test_parse_text_and_confirm_creates_everything(client, patient):
    parsed = client.post("/ocr/parse-text", headers=patient, json={"text": RX}).json()
    assert len(parsed["items"]) == 4
    items = [{"name": i["name"], "medicine_type": i["medicine_type"], "dosage": i["dosage"], "dose_amount": i["dose_amount"],
              "total_quantity": i["total_quantity"] or 10, "health_condition": i["health_condition"], "instructions": i["instructions"],
              "times": i["times"], "duration_days": i["duration_days"], "create_schedule": not i["as_needed"]} for i in parsed["items"]]
    r = client.post("/ocr/confirm", headers=patient, json={"items": items, "doctor_name": parsed["doctor_name"], "valid_until": "2027-01-12", "extracted_text": RX})
    assert r.status_code == 201, r.text
    meds = client.get("/medicines", headers=patient).json()
    assert {m["name"] for m in meds} == {"Metformin", "Amlodipine", "Azithromycin", "Dolo"}
    assert next(m for m in meds if m["name"] == "Metformin")["schedule_count"] == 1
    assert next(m for m in meds if m["name"] == "Dolo")["schedule_count"] == 0
    pres = client.get("/prescriptions", headers=patient).json()
    assert len(pres) == 1 and len(pres[0]["medicines"]) == 4 and pres[0]["doctor_name"] == "Dr. Ramesh Sharma"


def test_prescription_is_private(client, patient):
    client.post("/ocr/confirm", headers=patient, json={"items": [{"name": "Metformin"}]})
    pid = client.get("/prescriptions", headers=patient).json()[0]["id"]
    register(client, "Other", "other@example.com", "patient")
    other = auth(client, "other@example.com")
    assert client.get("/prescriptions", headers=other).json() == []
    assert client.delete(f"/prescriptions/{pid}", headers=other).status_code == 404
    assert client.get(f"/prescriptions/{pid}/file", headers=other).status_code == 404


# ---------------------------------------------------------------- refill engine
def test_units_from_dose():
    assert refill.units_from_dose("2 tablets") == 2 and refill.units_from_dose("1/2 tablet") == 0.5
    assert refill.units_from_dose("500 mg") == 1 and refill.units_from_dose("10 ml") == 10


def test_refill_prediction_matches_the_guides_example(client, patient):
    """60 tablets at 2 per day lasts 30 days."""
    m = add_med(client, patient, total_quantity=60, start_date=date.today().isoformat())
    add_schedule(client, patient, m["id"], times=("08:00", "20:00"), start_date=date.today().isoformat())
    info = client.get(f"/refills/{m['id']}", headers=patient).json()
    assert info["days_left"] == 30 and info["status"] == "ok" and info["avg_daily"] == 2.0
    assert info["depletion_date"] == (utcnow().astimezone(TZ).date() + timedelta(days=30)).isoformat()


def test_low_stock_and_manual_refill(client, patient):
    m = add_med(client, patient, total_quantity=8, start_date=date.today().isoformat())
    add_schedule(client, patient, m["id"], times=("08:00", "20:00"), start_date=date.today().isoformat())
    info = client.get(f"/refills/{m['id']}", headers=patient).json()
    assert info["days_left"] == 4 and info["status"] == "low" and "expected to finish in 4 days" in info["message"]
    assert info["refill_date"] == utcnow().astimezone(TZ).date().isoformat()
    after = client.post(f"/refills/{m['id']}/stock", headers=patient, json={"kind": "refill", "quantity": 52}).json()
    assert after["remaining"] == 60 and after["status"] == "ok"
    after = client.post(f"/refills/{m['id']}/stock", headers=patient, json={"kind": "count", "quantity": 1}).json()
    assert after["status"] == "critical"
    assert client.post(f"/refills/{m['id']}/stock", headers=patient, json={"kind": "refill", "quantity": 0}).status_code == 422
    ev = client.get(f"/refills/{m['id']}", headers=patient).json()["events"]
    assert [e["kind"] for e in ev] == ["count", "refill", "initial"]


def test_taken_doses_reduce_stock(client, patient):
    m = add_med(client, patient, total_quantity=10, start_date=TOMORROW.isoformat())
    s = add_schedule(client, patient, m["id"], times=("08:00",))
    with client.Session() as db:
        db.add_all([DoseLog(patient_id=1, medicine_id=m["id"], medicine_name="Metformin", schedule_id=s["id"], scheduled_at=utcnow() + timedelta(seconds=i), dose_amount="2 tablets",
                            status="taken", action_at=utcnow() + timedelta(seconds=i)) for i in range(3)])
        db.commit()
    assert client.get(f"/refills/{m['id']}", headers=patient).json()["remaining"] == 4  # 10 - 3 x 2


def test_no_schedule_and_out_of_stock(client, patient):
    m = add_med(client, patient, total_quantity=0)
    assert client.get(f"/refills/{m['id']}", headers=patient).json()["status"] == "out"
    m2 = add_med(client, patient, name="Vit D", total_quantity=30)
    assert client.get(f"/refills/{m2['id']}", headers=patient).json()["status"] == "no_schedule"


def test_editing_quantity_is_a_new_count(client, patient):
    m = add_med(client, patient, total_quantity=5, start_date=date.today().isoformat())
    add_schedule(client, patient, m["id"], start_date=date.today().isoformat())
    client.put(f"/medicines/{m['id']}", headers=patient, json=medicine_body(total_quantity=90, start_date=date.today().isoformat()))
    assert client.get(f"/medicines/{m['id']}", headers=patient).json()["remaining"] == 90


def test_medicine_list_shows_remaining_and_days_left(client, patient):
    m = add_med(client, patient, total_quantity=20, start_date=date.today().isoformat())
    add_schedule(client, patient, m["id"], start_date=date.today().isoformat())
    row = client.get("/medicines", headers=patient).json()[0]
    assert row["remaining"] == 20 and row["days_left"] == 20 and row["refill_status"] == "ok"


def test_stock_settings_override_units(client, patient):
    m = add_med(client, patient, total_quantity=30, start_date=date.today().isoformat())
    add_schedule(client, patient, m["id"], start_date=date.today().isoformat(), dose_amount="500 mg")
    r = client.put(f"/refills/{m['id']}/settings", headers=patient, json={"units_per_dose": 2, "refill_lead_days": 20}).json()
    assert r["days_left"] == 15 and r["lead_days"] == 20 and r["status"] == "low"


def test_refills_summary_endpoint(client, patient):
    m = add_med(client, patient, total_quantity=3, start_date=date.today().isoformat())
    add_schedule(client, patient, m["id"], start_date=date.today().isoformat())
    r = client.get("/refills", headers=patient).json()
    assert r["summary"]["critical"] + r["summary"]["low"] == 1 and len(r["consumption"]) == 14


# ---------------------------------------------------------------- alerts
def _link_caregiver(client, patient):
    register(client, "Ram Kumar", "ram@example.com", "caregiver")
    cg = auth(client, "ram@example.com")
    code = client.get("/patients/me/invite", headers=patient) if False else None
    return cg


def _assign(client, patient_email="asha@example.com", cg_email="ram@example.com"):
    from app.models import CaregiverAssignment, CaregiverProfile, PatientProfile, User
    from sqlalchemy import select

    with client.Session() as db:
        pu = db.scalar(select(User).where(User.email == patient_email))
        cu = db.scalar(select(User).where(User.email == cg_email))
        db.add(CaregiverAssignment(patient_id=pu.patient_profile.id, caregiver_id=cu.caregiver_profile.id))
        db.commit()


def test_refill_alert_goes_to_patient_and_caregiver_once_a_day(client, patient):
    m = add_med(client, patient, total_quantity=4, start_date=date.today().isoformat(), name="Telmisartan")
    add_schedule(client, patient, m["id"], start_date=date.today().isoformat())
    register(client, "Ram Kumar", "ram@example.com", "caregiver")
    cg = auth(client, "ram@example.com")
    _assign(client)
    with client.Session() as db:
        assert refill.process_refill_alerts(db) == 1
        assert refill.process_refill_alerts(db) == 0  # same day: no duplicate
    mine = [n for n in client.get("/notifications", headers=patient).json() if n["type"] == "refill_alert"]
    assert len(mine) == 1 and "Telmisartan" in mine[0]["title"] and "finish in 4 days" in mine[0]["body"]
    theirs = [n for n in client.get("/notifications", headers=cg).json() if n["type"] == "refill_alert"]
    assert len(theirs) == 1 and "Asha Verma" in theirs[0]["title"]
    with client.Session() as db:
        assert refill.process_refill_alerts(db, utcnow() + timedelta(days=1)) == 1  # next day: reminded again


def test_prescription_expiry_alerts(client, patient):
    soon = (utcnow().astimezone(TZ).date() + timedelta(days=3)).isoformat()
    client.post("/ocr/confirm", headers=patient, json={"items": [{"name": "Metformin"}], "doctor_name": "Dr. A", "valid_until": soon})
    far = (utcnow().astimezone(TZ).date() + timedelta(days=40)).isoformat()
    client.post("/ocr/confirm", headers=patient, json={"items": [{"name": "Aspirin"}], "valid_until": far})
    with client.Session() as db:
        assert refill.process_prescription_expiry(db) == 1
        assert refill.process_prescription_expiry(db) == 0
    n = [x for x in client.get("/notifications", headers=patient).json() if x["type"] == "prescription_expiry"]
    assert len(n) == 1 and "expires in 3 days" in n[0]["title"]
    states = {p["doctor_name"]: p["state"] for p in client.get("/prescriptions", headers=patient).json()}
    assert states["Dr. A"] == "expiring"


def test_periodic_runner_is_throttled(client, patient):
    with client.Session() as db:
        refill.run_periodic(db, force=True)
        assert refill.run_periodic(db)["skipped"] is True


def test_caregiver_is_told_about_missed_dose_and_emergency(client, patient):
    register(client, "Ram Kumar", "ram@example.com", "caregiver")
    cg = auth(client, "ram@example.com")
    _assign(client)
    m = add_med(client, patient, total_quantity=60)
    add_schedule(client, patient, m["id"], times=("08:00", "10:00", "12:00"))
    with client.Session() as db:
        process_reminders(db, at("08:00", plus_min=1))
        process_reminders(db, at("10:00", plus_min=1))
        process_reminders(db, at("12:00", plus_min=1))
        process_reminders(db, at("13:30"))
    types = [n["type"] for n in client.get("/notifications", headers=cg).json()]
    assert types.count("missed_dose") == 3 and types.count("emergency_alert") == 1
    again = [n for n in client.get("/notifications", headers=cg).json() if n["type"] == "emergency_alert"]
    assert "Urgent" in again[0]["title"]


# ---------------------------------------------------------------- channels
def test_channel_status_and_test_endpoint(client, patient):
    ch = client.get("/notifications/channels", headers=patient).json()
    assert ch["in_app"]["ready"] and ch["browser"]["ready"] and ch["push"]["ready"] is False and ch["email"]["configured"] is False
    r = client.post("/notifications/test", headers=patient, json={"channel": "all"}).json()["results"]
    assert r["in_app"]["status"] == "sent" and r["email"]["status"] == "skipped" and "not set up" in r["email"]["detail"].lower()
    assert r["push"]["status"] == "no_token" and r["sms"]["status"] == "skipped"
    assert any(n["type"] == "test" for n in client.get("/notifications", headers=patient).json())
    assert client.post("/notifications/test", headers=patient, json={"channel": "pigeon"}).status_code == 422


def test_email_goes_out_via_smtp_when_configured(client, patient, monkeypatch):
    from app import config
    from app.services import channels

    sent = {}
    monkeypatch.setattr(config, "SMTP_HOST", "smtp.test"); monkeypatch.setattr(config, "SMTP_USER", "u@test"); monkeypatch.setattr(config, "SMTP_PASSWORD", "pw")
    monkeypatch.setattr(channels, "_send_smtp", lambda to, subj, body: sent.update(to=to, subj=subj) or ("sent", ""))
    r = client.post("/notifications/test", headers=patient, json={"channel": "email"}).json()["results"]["email"]
    assert r["status"] == "sent" and sent["to"] == "asha@example.com"
    assert client.get("/notifications/channels", headers=patient).json()["email"]["target"].startswith("as")
