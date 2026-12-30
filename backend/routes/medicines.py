from datetime import date, datetime, time, timedelta
from io import BytesIO
from pathlib import Path
from typing import Literal
from uuid import UUID, uuid4
from zipfile import BadZipFile, ZipFile

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import DoseRecord, Medicine, PatientDevice, PatientProfile, ReminderDelivery, User
from backend.schemas.api import DoseStatusUpdate, MedicineWrite, RefillRequest
from backend.services.medications import (
    get_schedule_for_day,
    medicine_payload,
    summarize_medicine_adherence,
)
from backend.services.refills import refill_prediction, sync_refill_notifications
from backend.utils.dependencies import require_roles

router = APIRouter(prefix="/medicines", tags=["medicines"])
UPLOAD_ROOT = Path(__file__).resolve().parents[1] / "uploads"
ASSET_TYPES = {
    "image/png": ("png", b"\x89PNG\r\n\x1a\n"),
    "image/jpeg": ("jpg", b"\xff\xd8\xff"),
    "image/webp": ("webp", b"RIFF"),
    "application/pdf": ("pdf", b"%PDF"),
    "application/msword": ("doc", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ("docx", b"PK\x03\x04"),
}


def get_patient_id(database: Session, user_id: UUID) -> UUID:
    profile = database.query(PatientProfile).filter(
        PatientProfile.user_id == user_id,
        PatientProfile.user.has(User.is_active.is_(True)),
    ).first()
    if profile is None:
        raise HTTPException(status_code=404, detail="Patient profile not found")
    return profile.patient_id


def get_owned_medicine(database: Session, patient_id: UUID, medicine_id: UUID) -> Medicine:
    medicine = database.query(Medicine).filter(
        Medicine.medicine_id == medicine_id,
        Medicine.patient_id == patient_id,
        Medicine.archived_at.is_(None),
    ).first()
    if medicine is None:
        raise HTTPException(status_code=404, detail="Medicine not found")
    return medicine


def store_upload(file: UploadFile, patient_id: UUID, kind: str) -> str:
    content_type = file.content_type or ""
    if content_type not in ASSET_TYPES:
        raise HTTPException(status_code=415, detail="Upload a PNG, JPEG, WebP image, PDF, DOC, or DOCX document")
    if kind == "image" and content_type not in {"image/png", "image/jpeg", "image/webp"}:
        raise HTTPException(status_code=415, detail="Medicine image must be PNG, JPEG, or WebP")
    extension, signature = ASSET_TYPES[content_type]
    max_bytes = 10 * 1024 * 1024 if kind == "prescription" else 5 * 1024 * 1024
    contents = file.file.read(max_bytes + 1)
    if not contents or len(contents) > max_bytes:
        raise HTTPException(status_code=413, detail="File is empty or exceeds the upload size limit")
    if not contents.startswith(signature) or (content_type == "image/webp" and contents[8:12] != b"WEBP"):
        raise HTTPException(status_code=415, detail="File contents do not match the selected file type")
    if content_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        try:
            with ZipFile(BytesIO(contents)) as document:
                is_docx = "[Content_Types].xml" in document.namelist() and "word/document.xml" in document.namelist()
        except BadZipFile:
            is_docx = False
        if not is_docx:
            raise HTTPException(status_code=415, detail="File contents are not a valid DOCX document")
    storage_name = f"{uuid4().hex}.{extension}"
    folder = UPLOAD_ROOT / str(patient_id)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / storage_name).write_bytes(contents)
    return storage_name


def remove_asset(patient_id: UUID, storage_name: str | None) -> None:
    if storage_name:
        (UPLOAD_ROOT / str(patient_id) / storage_name).unlink(missing_ok=True)


def apply_medicine_values(medicine: Medicine, payload: MedicineWrite, *, creating: bool = False) -> None:
    values = payload.model_dump()
    values["timing_slots"] = [slot.model_dump(mode="json") for slot in payload.timing_slots]
    if creating:
        values["current_stock"] = payload.current_stock if payload.current_stock is not None else payload.initial_quantity
    else:
        values["current_stock"] = payload.current_stock if payload.current_stock is not None else medicine.current_stock
    if values["current_stock"] > values["initial_quantity"]:
        raise HTTPException(status_code=422, detail="Current stock cannot exceed the initial quantity")
    values["status"] = "completed" if payload.end_date < date.today() else "active"
    for key, value in values.items():
        setattr(medicine, key, value)


@router.get("")
def list_medicines(
    _: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    patient_id = get_patient_id(database, _.user_id)
    medicines = database.query(Medicine).filter(
        Medicine.patient_id == patient_id,
        Medicine.archived_at.is_(None),
    ).order_by(Medicine.created_at.desc()).all()
    return {"items": [medicine_payload(item) for item in medicines]}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_medicine(
    payload: MedicineWrite,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    medicine = Medicine(patient_id=get_patient_id(database, user.user_id))
    apply_medicine_values(medicine, payload, creating=True)
    database.add(medicine)
    database.commit()
    database.refresh(medicine)
    sync_refill_notifications(database, medicine.patient_id)
    return medicine_payload(medicine)


@router.get("/dashboard")
def medicine_dashboard(
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    patient_id = get_patient_id(database, user.user_id)
    today = date.today()
    medicines = database.query(Medicine).filter(
        Medicine.patient_id == patient_id,
        Medicine.archived_at.is_(None),
    ).order_by(Medicine.name).all()
    today_slots = get_schedule_for_day(database, patient_id, today)
    weekly = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        slots = get_schedule_for_day(database, patient_id, day)
        weekly.append({
            "date": day.isoformat(),
            "label": day.strftime("%a"),
            "scheduled": len(slots),
            "taken": sum(slot["status"] == "taken" for slot in slots),
        })
    return {
        "active_medicines": sum(item.status == "active" and item.end_date >= today for item in medicines),
        "today": {
            "scheduled": len(today_slots),
            "taken": sum(item["status"] == "taken" for item in today_slots),
            "missed": sum(item["status"] == "missed" for item in today_slots),
            "upcoming": sum(item["status"] == "upcoming" for item in today_slots),
        },
        "low_stock": sum(
            refill_prediction(item, today)["stock_status"] != "sufficient"
            for item in medicines
            if item.status == "active" and item.end_date >= today
        ),
        "weekly_adherence": weekly,
        "upcoming_doses": [item for item in today_slots if item["status"] == "upcoming"][:4],
    }


@router.get("/schedule")
def daily_schedule(
    selected_day: date = Query(default_factory=date.today, alias="date"),
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    return {"date": selected_day.isoformat(), "items": get_schedule_for_day(database, get_patient_id(database, user.user_id), selected_day)}


@router.get("/history")
def medication_history(
    limit: int = Query(default=50, ge=1, le=200),
    period: Literal["all", "daily", "weekly", "monthly"] = Query(default="all"),
    selected_day: date = Query(default_factory=date.today, alias="date"),
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    patient_id = get_patient_id(database, user.user_id)
    query = database.query(DoseRecord).join(DoseRecord.medicine).options(joinedload(DoseRecord.medicine)).filter(
        Medicine.patient_id == patient_id,
    )
    if period != "all":
        days = {"daily": 1, "weekly": 7, "monthly": 30}[period]
        start_day = selected_day - timedelta(days=days - 1)
        query = query.filter(
            DoseRecord.scheduled_for >= datetime.combine(start_day, time.min),
            DoseRecord.scheduled_for < datetime.combine(selected_day + timedelta(days=1), time.min),
        )
    rows = query.order_by(DoseRecord.scheduled_for.desc()).limit(limit).all()
    return {"items": [{
        "dose_id": str(row.dose_id),
        "medicine_id": str(row.medicine_id),
        "medicine_name": row.medicine.name,
        "brand_name": row.medicine.brand_name,
        "generic_name": row.medicine.generic_name,
        "medicine_type": row.medicine.medicine_type,
        "strength": row.medicine.strength,
        "dosage_amount": row.medicine.dosage_amount,
        "dosage_unit": row.medicine.dosage_unit,
        "scheduled_for": row.scheduled_for.isoformat(timespec="minutes"),
        "status": row.status,
        "taken_at": row.taken_at.isoformat(timespec="minutes") if row.taken_at else None,
        "snoozed_until": row.snoozed_until.isoformat(timespec="minutes") if row.snoozed_until else None,
    } for row in rows]}


@router.get("/{medicine_id}")
def get_medicine(
    medicine_id: UUID,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    medicine = get_owned_medicine(database, get_patient_id(database, user.user_id), medicine_id)
    history = database.query(DoseRecord).filter(
        DoseRecord.medicine_id == medicine.medicine_id,
    ).order_by(DoseRecord.scheduled_for.desc()).limit(20).all()
    return {
        **medicine_payload(medicine),
        "history": [{
            "dose_id": str(record.dose_id),
            "scheduled_for": record.scheduled_for.isoformat(timespec="minutes"),
            "status": record.status,
            "taken_at": record.taken_at.isoformat(timespec="minutes") if record.taken_at else None,
            "snoozed_until": record.snoozed_until.isoformat(timespec="minutes") if record.snoozed_until else None,
        } for record in history],
    }


@router.post("/{medicine_id}/assets", status_code=status.HTTP_200_OK)
def upload_medicine_assets(
    medicine_id: UUID,
    image: UploadFile | None = File(default=None),
    prescription: UploadFile | None = File(default=None),
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    patient_id = get_patient_id(database, user.user_id)
    medicine = get_owned_medicine(database, patient_id, medicine_id)
    if image is None and prescription is None:
        raise HTTPException(status_code=422, detail="Select an image or prescription file")
    stored_names: list[str] = []
    try:
        image_name = store_upload(image, patient_id, "image") if image else None
        if image_name:
            stored_names.append(image_name)
        prescription_name = store_upload(prescription, patient_id, "prescription") if prescription else None
        if prescription_name:
            stored_names.append(prescription_name)
        if image_name:
            old_name = medicine.image_storage_name
            medicine.image_storage_name = image_name
        else:
            old_name = None
        if prescription_name:
            old_prescription = medicine.prescription_storage_name
            medicine.prescription_storage_name = prescription_name
        else:
            old_prescription = None
        database.commit()
    except Exception:
        database.rollback()
        for storage_name in stored_names:
            remove_asset(patient_id, storage_name)
        raise
    remove_asset(patient_id, old_name)
    remove_asset(patient_id, old_prescription)
    return medicine_payload(medicine)


@router.get("/{medicine_id}/assets/{kind}")
def read_medicine_asset(
    medicine_id: UUID,
    kind: str,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> FileResponse:
    if kind not in {"image", "prescription"}:
        raise HTTPException(status_code=404, detail="File not found")
    patient_id = get_patient_id(database, user.user_id)
    medicine = get_owned_medicine(database, patient_id, medicine_id)
    storage_name = medicine.image_storage_name if kind == "image" else medicine.prescription_storage_name
    if not storage_name:
        raise HTTPException(status_code=404, detail="File not found")
    path = UPLOAD_ROOT / str(patient_id) / storage_name
    if not path.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    media_type = {
        ".pdf": "application/pdf",
        ".doc": "application/msword",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".jpg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
    }[path.suffix]
    return FileResponse(path, media_type=media_type, content_disposition_type="inline", headers={"Cache-Control": "private, no-store"})


@router.put("/{medicine_id}")
def update_medicine(
    medicine_id: UUID,
    payload: MedicineWrite,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    medicine = get_owned_medicine(database, get_patient_id(database, user.user_id), medicine_id)
    previous_stock = medicine.current_stock
    apply_medicine_values(medicine, payload)
    if medicine.current_stock > previous_stock:
        medicine.refill_cycle += 1
    database.commit()
    database.refresh(medicine)
    sync_refill_notifications(database, medicine.patient_id)
    return medicine_payload(medicine)


@router.delete("/{medicine_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_medicine(
    medicine_id: UUID,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> Response:
    medicine = get_owned_medicine(database, get_patient_id(database, user.user_id), medicine_id)
    medicine.archived_at = datetime.now().astimezone()
    database.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{medicine_id}/doses", status_code=status.HTTP_200_OK)
def update_dose_status(
    medicine_id: UUID,
    payload: DoseStatusUpdate,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    patient_id = get_patient_id(database, user.user_id)
    medicine = get_owned_medicine(database, patient_id, medicine_id)
    scheduled_for = payload.scheduled_for.replace(tzinfo=None, second=0, microsecond=0)
    valid_slot = any(
        datetime.combine(scheduled_for.date(), time.fromisoformat(slot["time"])) == scheduled_for
        for slot in medicine.timing_slots
    )
    if not valid_slot or not medicine.start_date <= scheduled_for.date() <= medicine.end_date:
        raise HTTPException(status_code=422, detail="This time is not a scheduled dose for the medicine")

    record = database.query(DoseRecord).filter(
        DoseRecord.medicine_id == medicine.medicine_id,
        DoseRecord.scheduled_for == scheduled_for,
    ).with_for_update().first()
    previous_status = record.status if record else None
    now = datetime.now()
    if payload.status == "taken" and previous_status != "taken":
        if medicine.current_stock < medicine.units_per_dose:
            raise HTTPException(status_code=409, detail="Not enough stock to record this dose as taken")
        medicine.current_stock -= medicine.units_per_dose
    elif previous_status == "taken" and payload.status != "taken":
        medicine.current_stock = min(medicine.initial_quantity, medicine.current_stock + medicine.units_per_dose)

    if record is None:
        record = DoseRecord(
            dose_id=uuid4(),
            medicine_id=medicine.medicine_id,
            scheduled_for=scheduled_for,
            status=payload.status,
        )
        database.add(record)
    else:
        record.status = payload.status
    trigger_for = record.snoozed_until or scheduled_for
    record.taken_at = now if payload.status == "taken" else None
    snooze_min = payload.snooze_minutes or medicine.snooze_minutes or 10
    record.snoozed_until = now + timedelta(minutes=snooze_min) if payload.status == "snoozed" else None
    if payload.status == "missed":
        devices = database.query(PatientDevice).filter(PatientDevice.patient_id == patient_id).all()
        for device in devices:
            delivery = database.query(ReminderDelivery).filter(
                ReminderDelivery.dose_id == record.dose_id,
                ReminderDelivery.device_id == device.device_id,
                ReminderDelivery.trigger_for == trigger_for,
            ).first()
            if delivery is None:
                delivery = ReminderDelivery(
                    dose_id=record.dose_id,
                    device_id=device.device_id,
                    trigger_for=trigger_for,
                    status="cancelled",
                    attempted_at=now,
                )
                database.add(delivery)
            elif delivery.status != "sent":
                delivery.status = "cancelled"
                delivery.attempted_at = now
    try:
        database.commit()
    except IntegrityError:
        database.rollback()
        raise HTTPException(status_code=409, detail="A dose record already exists for this scheduled time") from None
    database.refresh(record)
    sync_refill_notifications(database, patient_id)
    return {
        "dose_id": str(record.dose_id),
        "medicine_id": str(medicine.medicine_id),
        "medicine_name": medicine.name,
        "strength": medicine.strength,
        "scheduled_for": record.scheduled_for.isoformat(timespec="minutes"),
        "status": record.status,
        "taken_at": record.taken_at.isoformat(timespec="minutes") if record.taken_at else None,
        "snoozed_until": record.snoozed_until.isoformat(timespec="minutes") if record.snoozed_until else None,
        "current_stock": medicine.current_stock,
    }


@router.post("/{medicine_id}/refill", status_code=status.HTTP_200_OK)
def refill_medicine(
    medicine_id: UUID,
    payload: RefillRequest,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    patient_id = get_patient_id(database, user.user_id)
    medicine = get_owned_medicine(database, patient_id, medicine_id)
    medicine.current_stock += payload.added_quantity
    medicine.initial_quantity = max(medicine.initial_quantity, medicine.current_stock)
    medicine.refill_cycle += 1
    if payload.new_low_stock_threshold is not None:
        medicine.low_stock_threshold = payload.new_low_stock_threshold
    database.commit()
    database.refresh(medicine)
    sync_refill_notifications(database, patient_id)
    return medicine_payload(medicine)


@router.get("/reports/adherence")
def get_adherence_report(
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    patient_id = get_patient_id(database, user.user_id)
    today = date.today()

    def calc_period(days_count: int):
        day_stats = []
        period_slots = []
        tot_sched = 0
        tot_taken = 0
        tot_missed = 0
        tot_pending = 0
        for i in range(days_count - 1, -1, -1):
            d = today - timedelta(days=i)
            slots = get_schedule_for_day(database, patient_id, d)
            period_slots.extend(slots)
            s_count = len(slots)
            t_count = sum(s["status"] == "taken" for s in slots)
            m_count = sum(s["status"] == "missed" for s in slots)
            p_count = sum(s["status"] in {"upcoming", "snoozed"} for s in slots)
            tot_sched += s_count
            tot_taken += t_count
            tot_missed += m_count
            tot_pending += p_count
            day_stats.append({
                "date": d.isoformat(),
                "label": d.strftime("%b %d"),
                "scheduled": s_count,
                "taken": t_count,
                "missed": m_count,
                "pending": p_count,
            })
        total_due = tot_taken + tot_missed
        pct = round((tot_taken / total_due) * 100) if total_due > 0 else 0
        return {
            "days": day_stats,
            "medicines": summarize_medicine_adherence(period_slots),
            "total_scheduled": tot_sched,
            "total_due": total_due,
            "total_taken": tot_taken,
            "total_missed": tot_missed,
            "total_pending": tot_pending,
            "adherence_percentage": pct,
        }

    return {
        "daily": calc_period(1),
        "weekly": calc_period(7),
        "monthly": calc_period(30),
    }