"""Milestone 3: OCR scanning, prescriptions, and the refill endpoints."""
import os
import uuid
from datetime import date, datetime, time as dtime

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..database import get_db
from ..deps import require_roles
from ..models import ROLE_PATIENT, Medicine, Prescription, PrescriptionMedicine, Schedule, ScheduleTime, StockEvent, User
from ..services import ocr, refill
from ..services.notifier import notify
from ..services.prescription_parser import CONDITIONS, parse_medicine_label, parse_prescription
from ..timeutil import TZ, utcnow
from .medicines import own_medicine

router = APIRouter(tags=["ocr"])
patient_only = require_roles(ROLE_PATIENT)


def _jsonable(res: dict) -> dict:
    return {k: (v.isoformat() if isinstance(v, date) else v) for k, v in res.items()}


@router.get("/ocr/status")
def ocr_status(user: User = Depends(patient_only)):
    return {**ocr.status(), "conditions": CONDITIONS}


def _parse(text: str, kind: str) -> dict:
    res = parse_medicine_label(text) if kind == "medicine" else parse_prescription(text)
    ai = ocr.refine_with_openai(text) if res["items"] == [] or kind == "prescription" else None
    engine_note = "rules"
    if ai and ai.get("items") and not res["items"]:
        from ..services.prescription_parser import FREQ, match_drug, DRUGS
        for it in ai["items"]:
            name, _ = match_drug(it.get("name", ""))
            f = it.get("frequency")
            res["items"].append({
                "name": it.get("name", "").strip().title(), "medicine_type": "tablet", "dosage": it.get("dosage", ""), "dose_amount": "1 tablet",
                "frequency": f, "times": FREQ.get(f, (0, []))[1], "duration_days": it.get("duration_days"),
                "total_quantity": None, "instructions": it.get("instructions", ""), "health_condition": DRUGS.get(name, "Other"),
                "known": bool(name), "as_needed": f == "SOS", "confidence": 0.5, "source_line": "",
            })
        res["doctor_name"] = res["doctor_name"] or ai.get("doctor_name")
        engine_note = "openai"
    res["parser"] = engine_note
    return res


@router.post("/ocr/scan")
async def scan(
    file: UploadFile = File(...), kind: str = Form("prescription"),
    user: User = Depends(patient_only), db: Session = Depends(get_db),
):
    """Upload a prescription or a medicine photo/PDF. Returns the text Tesseract read and the medicines found in it."""
    kind = "medicine" if kind == "medicine" else "prescription"
    data = await file.read()
    try:
        text = ocr.extract_text(data, file.filename or "upload.png")
    except ocr.OcrUnavailable as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc))
    os.makedirs(config.UPLOAD_DIR, exist_ok=True)
    ext = (file.filename or "x.png").rsplit(".", 1)[-1].lower()
    stored = f"{user.patient_profile.id}-{uuid.uuid4().hex}.{ext}"
    with open(os.path.join(config.UPLOAD_DIR, stored), "wb") as fh:
        fh.write(data)
    res = _parse(text, kind)
    return {"text": text, "engine": "tesseract", "kind": kind, "upload_id": stored, "original_name": file.filename, **_jsonable(res)}


class TextIn(BaseModel):
    text: str = Field(min_length=3, max_length=20000)
    kind: str = "prescription"


@router.post("/ocr/parse-text")
def parse_text(data: TextIn, user: User = Depends(patient_only)):
    """Same parser for text that was typed/pasted, or read by the browser when the server has no Tesseract."""
    return {"text": data.text, "engine": "browser-or-manual", "kind": data.kind, **_jsonable(_parse(data.text, data.kind))}


class ConfirmItem(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    medicine_type: str = "tablet"
    dosage: str = Field(default="-", max_length=60)
    dose_amount: str = Field(default="1 tablet", max_length=60)
    total_quantity: int = Field(default=0, ge=0, le=100000)
    health_condition: str | None = None
    instructions: str | None = None
    times: list[str] = []
    duration_days: int | None = Field(default=None, ge=1, le=800)
    create_schedule: bool = True


class ConfirmIn(BaseModel):
    items: list[ConfirmItem] = Field(min_length=1, max_length=30)
    doctor_name: str | None = None
    issued_date: date | None = None
    valid_until: date | None = None
    notes: str | None = None
    extracted_text: str | None = None
    upload_id: str | None = None
    original_name: str | None = None


@router.post("/ocr/confirm", status_code=status.HTTP_201_CREATED)
def confirm(data: ConfirmIn, user: User = Depends(patient_only), db: Session = Depends(get_db)):
    """After the patient has checked/edited the scanned medicines: save the prescription, medicines, stock and schedules."""
    patient = user.patient_profile
    if data.upload_id and (not data.upload_id.startswith(f"{patient.id}-") or "/" in data.upload_id or "\\" in data.upload_id):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown upload")
    today = utcnow().astimezone(TZ).date()
    pres = Prescription(patient_id=patient.id, doctor_name=data.doctor_name, issued_date=data.issued_date, valid_until=data.valid_until,
                        notes=data.notes, extracted_text=data.extracted_text, stored_name=data.upload_id, original_name=data.original_name)
    db.add(pres)
    db.flush()
    created = []
    for it in data.items:
        from datetime import timedelta
        days = it.duration_days
        mtype = it.medicine_type.lower() if it.medicine_type.lower() in ("tablet", "capsule", "syrup", "injection", "drops", "ointment", "inhaler", "other") else "other"
        m = Medicine(patient_id=patient.id, name=it.name.strip(), medicine_type=mtype, dosage=it.dosage or "-", total_quantity=it.total_quantity,
                     frequency=max(1, min(6, len(it.times) or 1)), health_condition=it.health_condition, start_date=today,
                     end_date=(today + timedelta(days=days - 1)) if days else None, instructions=it.instructions)
        db.add(m)
        db.flush()
        refill.ensure_stock(db, m)
        db.add(PrescriptionMedicine(prescription_id=pres.id, medicine_id=m.id))
        sched = None
        if it.create_schedule and it.times:
            tl = sorted({t for t in it.times if len(t) == 5 and t[2] == ":"})
            if tl:
                sched = Schedule(medicine_id=m.id, patient_id=patient.id, dose_amount=it.dose_amount or "1 tablet", start_date=today,
                                 end_date=m.end_date, repeat_type="daily", repeat_days=None, is_active=True, effective_from=utcnow())
                sched.times = [ScheduleTime(time=dtime(int(t[:2]), int(t[3:]))) for t in tl]
                db.add(sched)
                db.flush()
                notify(db, patient, "schedule_update", "Schedule created", f"{m.name}: {', '.join(tl)}")
        created.append({"medicine_id": m.id, "name": m.name, "schedule_id": sched.id if sched else None})
    db.commit()
    return {"prescription_id": pres.id, "medicines": created}


def _pres_out(p: Prescription, today: date) -> dict:
    state, left = refill.prescription_state(p, today)
    return {"id": p.id, "doctor_name": p.doctor_name, "issued_date": p.issued_date, "valid_until": p.valid_until, "notes": p.notes,
            "has_file": bool(p.stored_name), "original_name": p.original_name, "state": state, "days_left": left,
            "created_at": p.created_at, "medicines": [{"id": l.medicine_id, "name": l.medicine.name} for l in p.links],
            "extracted_text": p.extracted_text}


@router.get("/prescriptions")
def list_prescriptions(user: User = Depends(patient_only), db: Session = Depends(get_db)):
    today = utcnow().astimezone(TZ).date()
    rows = db.scalars(select(Prescription).where(Prescription.patient_id == user.patient_profile.id).order_by(Prescription.id.desc()))
    return [_pres_out(p, today) for p in rows]


class PresUpdate(BaseModel):
    doctor_name: str | None = None
    issued_date: date | None = None
    valid_until: date | None = None
    notes: str | None = None


def _own_pres(db, user, pid) -> Prescription:
    p = db.get(Prescription, pid)
    if p is None or p.patient_id != user.patient_profile.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prescription not found")
    return p


@router.put("/prescriptions/{pid}")
def update_prescription(pid: int, data: PresUpdate, user: User = Depends(patient_only), db: Session = Depends(get_db)):
    p = _own_pres(db, user, pid)
    for k, v in data.model_dump().items():
        setattr(p, k, v)
    db.commit()
    return _pres_out(p, utcnow().astimezone(TZ).date())


@router.delete("/prescriptions/{pid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_prescription(pid: int, user: User = Depends(patient_only), db: Session = Depends(get_db)):
    p = _own_pres(db, user, pid)
    if p.stored_name:
        try:
            os.remove(os.path.join(config.UPLOAD_DIR, p.stored_name))
        except OSError:
            pass
    db.delete(p)
    db.commit()


@router.get("/prescriptions/{pid}/file")
def prescription_file(pid: int, user: User = Depends(patient_only), db: Session = Depends(get_db)):
    p = _own_pres(db, user, pid)
    path = os.path.join(config.UPLOAD_DIR, p.stored_name or "")
    if not p.stored_name or not os.path.isfile(path):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No file was kept for this prescription")
    return FileResponse(path, filename=p.original_name or p.stored_name)


# ------------------------------------------------------------------ refills
@router.get("/refills")
def refills(user: User = Depends(patient_only), db: Session = Depends(get_db)):
    items = refill.patient_refills(db, user.patient_profile.id)
    counts = {k: sum(1 for i in items if i["status"] == k) for k in ("out", "critical", "low", "ok", "no_schedule")}
    return {"summary": counts, "items": items, "consumption": refill.daily_consumption(db, user.patient_profile.id)}


@router.get("/refills/{medicine_id}")
def refill_detail(medicine_id: int, user: User = Depends(patient_only), db: Session = Depends(get_db)):
    m = own_medicine(db, user, medicine_id)
    events = db.scalars(select(StockEvent).where(StockEvent.medicine_id == m.id).order_by(StockEvent.id.desc()).limit(20))
    return {**refill.refill_info(db, m), "events": [{"id": e.id, "kind": e.kind, "quantity": e.quantity, "remaining_after": e.remaining_after,
                                                      "note": e.note, "created_at": e.created_at} for e in events]}


class StockIn(BaseModel):
    kind: str = Field(pattern="^(refill|count)$")
    quantity: float = Field(ge=0, le=100000)
    note: str | None = Field(default=None, max_length=200)


@router.post("/refills/{medicine_id}/stock")
def update_stock(medicine_id: int, data: StockIn, user: User = Depends(patient_only), db: Session = Depends(get_db)):
    m = own_medicine(db, user, medicine_id)
    if data.kind == "refill" and data.quantity <= 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Enter how many units you bought")
    refill.set_count(db, m, data.quantity, data.kind, data.note)
    db.commit()
    db.refresh(m)
    return refill.refill_info(db, m)


class StockSettings(BaseModel):
    units_per_dose: float | None = Field(default=None, gt=0, le=50)
    refill_lead_days: int | None = Field(default=None, ge=1, le=60)


@router.put("/refills/{medicine_id}/settings")
def stock_settings(medicine_id: int, data: StockSettings, user: User = Depends(patient_only), db: Session = Depends(get_db)):
    m = own_medicine(db, user, medicine_id)
    st = refill.ensure_stock(db, m)
    st.units_per_dose, st.refill_lead_days = data.units_per_dose, data.refill_lead_days
    db.commit()
    db.refresh(m)
    return refill.refill_info(db, m)
