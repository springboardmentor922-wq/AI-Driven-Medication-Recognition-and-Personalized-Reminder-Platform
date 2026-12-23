import asyncio
import re
from datetime import timedelta
from io import BytesIO

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from PIL import Image, UnidentifiedImageError
import pytesseract
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import (
    LOW_STOCK_DAYS,
    OCR_MAX_IMAGE_DIMENSION,
    OCR_MAX_UPLOAD_BYTES,
    TESSERACT_CMD,
)
from app.core.dependencies import get_current_user
from app.database.connection import get_db
from app.models.medication import (
    MedicationHistory,
    MedicationLog,
    MedicationSchedule,
    Medicine,
    Notification,
    Reminder,
)
from app.models.user import User
from app.schemas.medications import (
    AdherenceSummary,
    DashboardResponse,
    MedicationLogResponse,
    MedicineCreate,
    MedicineResponse,
    MedicineUpdate,
    NotificationResponse,
    OCRDraft,
    RefillPrediction,
    ReminderResponse,
    ScheduleCreate,
    ScheduleResponse,
    ScheduleUpdate,
    SnoozeRequest,
)
from app.services.medications import (
    adherence_for_patient,
    accessible_patient_ids,
    ensure_patient_access,
    local_now,
    medicine_snapshot,
    predict_refills,
    record_medicine_history,
    sync_today_reminders,
)

router = APIRouter(tags=["Medication management"])


def _medicine_or_404(db: Session, medicine_id: int, current_user: User) -> Medicine:
    medicine = db.get(Medicine, medicine_id)
    if medicine is None:
        raise HTTPException(status_code=404, detail="Medicine not found")
    ensure_patient_access(db, current_user, medicine.patient_id)
    return medicine


def _schedule_or_404(
    db: Session, schedule_id: int, current_user: User
) -> MedicationSchedule:
    schedule = db.get(MedicationSchedule, schedule_id)
    if schedule is None:
        raise HTTPException(status_code=404, detail="Schedule not found")
    ensure_patient_access(db, current_user, schedule.patient_id)
    return schedule


def _patient_id_for_create(
    db: Session, current_user: User, requested_id: int | None
) -> int:
    if requested_id is None:
        if current_user.role != "patient":
            raise HTTPException(
                status_code=422, detail="patient_id is required for this account"
            )
        return current_user.id
    patient = db.get(User, requested_id)
    if patient is None or patient.role != "patient":
        raise HTTPException(status_code=404, detail="Patient not found")
    ensure_patient_access(db, current_user, requested_id)
    return requested_id


@router.post(
    "/medicines",
    response_model=MedicineResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_medicine(
    medicine_data: MedicineCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Medicine:
    patient_id = _patient_id_for_create(db, current_user, medicine_data.patient_id)
    medicine = Medicine(
        patient_id=patient_id,
        created_by=current_user.id,
        **medicine_data.model_dump(exclude={"patient_id"}),
    )
    db.add(medicine)
    db.flush()
    record_medicine_history(db, medicine, current_user.id, "created")
    db.commit()
    db.refresh(medicine)
    return medicine


@router.get("/medicines", response_model=list[MedicineResponse])
def list_medicines(
    patient_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Medicine]:
    patient_ids = accessible_patient_ids(db, current_user, patient_id)
    if not patient_ids:
        return []
    return list(
        db.scalars(
            select(Medicine)
            .where(Medicine.patient_id.in_(patient_ids))
            .order_by(Medicine.name, Medicine.id)
        ).all()
    )


@router.get("/medicines/{medicine_id}", response_model=MedicineResponse)
def get_medicine(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Medicine:
    return _medicine_or_404(db, medicine_id, current_user)


@router.patch("/medicines/{medicine_id}", response_model=MedicineResponse)
def update_medicine(
    medicine_id: int,
    medicine_data: MedicineUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Medicine:
    medicine = _medicine_or_404(db, medicine_id, current_user)
    before = medicine_snapshot(medicine)
    for field, value in medicine_data.model_dump(exclude_unset=True).items():
        setattr(medicine, field, value)
    if medicine.start_date and medicine.end_date and medicine.end_date < medicine.start_date:
        raise HTTPException(
            status_code=422, detail="End date cannot be before start date"
        )
    db.add(
        MedicationHistory(
            medicine_id=medicine.id,
            patient_id=medicine.patient_id,
            changed_by=current_user.id,
            event_type="updated",
            snapshot={"before": before, "after": medicine_snapshot(medicine)},
        )
    )
    db.commit()
    db.refresh(medicine)
    return medicine


@router.delete("/medicines/{medicine_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_medicine(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    medicine = _medicine_or_404(db, medicine_id, current_user)
    record_medicine_history(db, medicine, current_user.id, "deleted")
    db.delete(medicine)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/medicines/{medicine_id}/history")
def medicine_history(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    history_match = or_(
        MedicationHistory.snapshot["id"].as_integer() == medicine_id,
        MedicationHistory.snapshot["before"]["id"].as_integer() == medicine_id,
        MedicationHistory.snapshot["after"]["id"].as_integer() == medicine_id,
    )
    medicine = db.get(Medicine, medicine_id)
    if medicine is not None:
        ensure_patient_access(db, current_user, medicine.patient_id)
        patient_id = medicine.patient_id
    else:
        history = db.scalar(
            select(MedicationHistory)
            .where(history_match)
            .order_by(MedicationHistory.created_at.desc())
        )
        if history is None:
            raise HTTPException(status_code=404, detail="Medicine history not found")
        ensure_patient_access(db, current_user, history.patient_id)
        patient_id = history.patient_id
    entries = db.scalars(
        select(MedicationHistory)
        .where(
            MedicationHistory.patient_id == patient_id,
            history_match,
        )
        .order_by(MedicationHistory.created_at.desc())
    ).all()
    return [
        {
            "id": entry.id,
            "event_type": entry.event_type,
            "snapshot": entry.snapshot,
            "created_at": entry.created_at,
            "changed_by": entry.changed_by,
        }
        for entry in entries
    ]


def _extract_ocr_text(contents: bytes) -> str:
    """Validate, downscale if oversized, and run Tesseract OCR off the event loop."""
    stream = BytesIO(contents)
    with Image.open(stream) as uploaded_image:
        if uploaded_image.format not in {"JPEG", "PNG", "WEBP", "TIFF"}:
            raise HTTPException(
                status_code=415, detail="Upload a JPEG, PNG, WEBP, or TIFF image"
            )
        uploaded_image.verify()
    stream.seek(0)
    with Image.open(stream) as uploaded_image:
        image_for_ocr = uploaded_image.convert("RGB")
        if max(image_for_ocr.size) > OCR_MAX_IMAGE_DIMENSION:
            image_for_ocr.thumbnail(
                (OCR_MAX_IMAGE_DIMENSION, OCR_MAX_IMAGE_DIMENSION),
                Image.Resampling.LANCZOS,
            )
        if TESSERACT_CMD:
            pytesseract.pytesseract.tesseract_cmd = TESSERACT_CMD
        return pytesseract.image_to_string(image_for_ocr).strip()


@router.post(
    "/medicines/recognize",
    response_model=OCRDraft,
    dependencies=[Depends(get_current_user)],
)
async def recognize_medicine(
    image: UploadFile = File(...),
) -> OCRDraft:
    contents = await image.read(OCR_MAX_UPLOAD_BYTES + 1)
    if len(contents) > OCR_MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds the upload limit")
    if not contents:
        raise HTTPException(status_code=422, detail="Uploaded image is empty")
    try:
        extracted_text = await asyncio.to_thread(_extract_ocr_text, contents)
    except UnidentifiedImageError as error:
        raise HTTPException(status_code=422, detail="Uploaded file is not a valid image") from error
    except Image.DecompressionBombError as error:
        raise HTTPException(status_code=413, detail="Image dimensions exceed the safe limit") from error
    except pytesseract.TesseractNotFoundError as error:
        raise HTTPException(
            status_code=503,
            detail="Tesseract OCR is unavailable; install it and configure TESSERACT_CMD",
        ) from error
    except OSError as error:
        raise HTTPException(status_code=422, detail="Uploaded image could not be decoded") from error

    lines = [line.strip() for line in extracted_text.splitlines() if line.strip()]
    dosage_match = re.search(
        r"\b\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|iu|units?)\b",
        extracted_text,
        flags=re.IGNORECASE,
    )
    suggested_name = next(
        (line for line in lines if re.search(r"[A-Za-z]", line) and not re.search(r"\d+\s?(?:mg|mcg|g|ml)\b", line, re.I)),
        None,
    )
    return OCRDraft(
        extracted_text=extracted_text,
        suggested_name=suggested_name[:160] if suggested_name else None,
        suggested_dosage=dosage_match.group(0) if dosage_match else None,
    )


@router.post(
    "/schedules",
    response_model=ScheduleResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_schedule(
    schedule_data: ScheduleCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MedicationSchedule:
    medicine = _medicine_or_404(db, schedule_data.medicine_id, current_user)
    schedule = MedicationSchedule(
        patient_id=medicine.patient_id,
        **schedule_data.model_dump(),
    )
    db.add(schedule)
    db.commit()
    db.refresh(schedule)
    return schedule


@router.get("/schedules", response_model=list[ScheduleResponse])
def list_schedules(
    patient_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MedicationSchedule]:
    patient_ids = accessible_patient_ids(db, current_user, patient_id)
    if not patient_ids:
        return []
    return list(
        db.scalars(
            select(MedicationSchedule)
            .where(MedicationSchedule.patient_id.in_(patient_ids))
            .order_by(MedicationSchedule.scheduled_time)
        ).all()
    )


@router.patch("/schedules/{schedule_id}", response_model=ScheduleResponse)
def update_schedule(
    schedule_id: int,
    schedule_data: ScheduleUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MedicationSchedule:
    schedule = _schedule_or_404(db, schedule_id, current_user)
    for field, value in schedule_data.model_dump(exclude_unset=True).items():
        setattr(schedule, field, value)
    db.commit()
    db.refresh(schedule)
    return schedule


@router.delete("/schedules/{schedule_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_schedule(
    schedule_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    schedule = _schedule_or_404(db, schedule_id, current_user)
    schedule.is_active = False
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/reminders/today", response_model=list[ReminderResponse])
def today_reminders(
    patient_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Reminder]:
    patient_ids = accessible_patient_ids(db, current_user, patient_id)
    return sync_today_reminders(db, patient_ids)


@router.get("/reminders", response_model=list[ReminderResponse])
def list_reminders(
    patient_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Reminder]:
    patient_ids = accessible_patient_ids(db, current_user, patient_id)
    if not patient_ids:
        return []
    return list(
        db.scalars(
            select(Reminder)
            .where(Reminder.patient_id.in_(patient_ids))
            .order_by(Reminder.scheduled_for.desc())
            .limit(500)
        ).all()
    )


def _reminder_for_user(db: Session, reminder_id: int, current_user: User) -> Reminder:
    reminder = db.get(Reminder, reminder_id)
    if reminder is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    ensure_patient_access(db, current_user, reminder.patient_id)
    return reminder


def _get_or_create_log(
    db: Session, reminder: Reminder, current_user: User
) -> MedicationLog:
    log = db.scalar(
        select(MedicationLog).where(MedicationLog.reminder_id == reminder.id)
    )
    if log is None:
        log = MedicationLog(
            reminder_id=reminder.id,
            medicine_id=reminder.medicine_id,
            patient_id=reminder.patient_id,
            status="missed",
            scheduled_for=reminder.scheduled_for,
            recorded_by=current_user.id,
        )
        db.add(log)
    return log


@router.post("/reminders/{reminder_id}/taken", response_model=MedicationLogResponse)
def mark_reminder_taken(
    reminder_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MedicationLog:
    reminder = db.scalar(
        select(Reminder).where(Reminder.id == reminder_id).with_for_update()
    )
    if reminder is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    ensure_patient_access(db, current_user, reminder.patient_id)
    if reminder.status == "taken":
        raise HTTPException(status_code=409, detail="Dose is already recorded as taken")
    log = _get_or_create_log(db, reminder, current_user)
    dose_quantity = 0.0
    medicine = db.get(Medicine, reminder.medicine_id) if reminder.medicine_id else None
    if medicine is not None:
        dose_quantity = reminder.dose_quantity
        if dose_quantity <= 0 and reminder.schedule_id is not None:
            schedule = db.get(MedicationSchedule, reminder.schedule_id)
            if schedule is not None:
                dose_quantity = schedule.units_per_dose
        if dose_quantity > 0:
            medicine.quantity = max(0.0, medicine.quantity - dose_quantity)
            record_medicine_history(db, medicine, current_user.id, "updated")
    now = local_now()
    reminder.status = "taken"
    reminder.snoozed_until = None
    log.status = "taken"
    log.taken_at = now
    log.dose_quantity = dose_quantity
    log.recorded_by = current_user.id
    db.commit()
    db.refresh(log)
    return log


@router.post("/reminders/{reminder_id}/missed", response_model=MedicationLogResponse)
def mark_reminder_missed(
    reminder_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MedicationLog:
    reminder = _reminder_for_user(db, reminder_id, current_user)
    if reminder.status == "taken":
        raise HTTPException(status_code=409, detail="Taken dose cannot be marked missed")
    log = _get_or_create_log(db, reminder, current_user)
    reminder.status = "missed"
    reminder.snoozed_until = None
    log.status = "missed"
    log.taken_at = None
    log.recorded_by = current_user.id
    db.commit()
    db.refresh(log)
    return log


@router.post("/reminders/{reminder_id}/snooze", response_model=ReminderResponse)
def snooze_reminder(
    reminder_id: int,
    snooze_data: SnoozeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Reminder:
    reminder = _reminder_for_user(db, reminder_id, current_user)
    if reminder.status not in {"pending", "snoozed"}:
        raise HTTPException(status_code=409, detail="Only pending reminders can be snoozed")
    now = local_now()
    scheduled_for = reminder.scheduled_for
    if scheduled_for.tzinfo is None:
        scheduled_for = scheduled_for.replace(tzinfo=now.tzinfo)
    reminder.status = "snoozed"
    reminder.snoozed_until = max(now, scheduled_for) + timedelta(
        minutes=snooze_data.minutes
    )
    db.commit()
    db.refresh(reminder)
    return reminder


@router.get("/medication-logs", response_model=list[MedicationLogResponse])
def medication_logs(
    patient_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MedicationLog]:
    patient_ids = accessible_patient_ids(db, current_user, patient_id)
    if not patient_ids:
        return []
    return list(
        db.scalars(
            select(MedicationLog)
            .where(MedicationLog.patient_id.in_(patient_ids))
            .order_by(MedicationLog.scheduled_for.desc())
            .limit(1000)
        ).all()
    )


@router.get("/analytics/adherence", response_model=AdherenceSummary)
def adherence_analytics(
    period: str = Query(default="week", pattern="^(day|week|month)$"),
    patient_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    patient_ids = accessible_patient_ids(db, current_user, patient_id)
    if len(patient_ids) != 1:
        raise HTTPException(
            status_code=422,
            detail="Select one patient to view adherence analytics",
        )
    return adherence_for_patient(db, patient_ids[0], period)


@router.get("/refills", response_model=list[RefillPrediction])
def refill_predictions(
    patient_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    return predict_refills(
        db,
        accessible_patient_ids(db, current_user, patient_id),
        low_stock_days=LOW_STOCK_DAYS,
    )


@router.get("/notifications", response_model=list[NotificationResponse])
def list_notifications(
    unread_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Notification]:
    statement = select(Notification).where(Notification.user_id == current_user.id)
    if unread_only:
        statement = statement.where(Notification.read_at.is_(None))
    return list(
        db.scalars(
            statement.order_by(Notification.created_at.desc()).limit(100)
        ).all()
    )


@router.post("/notifications/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Notification:
    notification = db.get(Notification, notification_id)
    if notification is None or notification.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Notification not found")
    if notification.read_at is None:
        notification.read_at = local_now()
        db.commit()
        db.refresh(notification)
    return notification


@router.get("/dashboard", response_model=DashboardResponse)
def dashboard(
    patient_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    patient_ids = accessible_patient_ids(db, current_user, patient_id)
    today_reminders_list = sync_today_reminders(db, patient_ids)
    now = local_now()
    today = now.date()
    today_reminders_list = [
        reminder for reminder in today_reminders_list if reminder.scheduled_date == today
    ]
    total = sum(
        reminder.status in {"taken", "missed"} for reminder in today_reminders_list
    )
    taken = sum(reminder.status == "taken" for reminder in today_reminders_list)
    missed = sum(reminder.status == "missed" for reminder in today_reminders_list)
    medicines = db.scalars(
        select(Medicine).where(Medicine.patient_id.in_(patient_ids))
    ).all() if patient_ids else []
    predictions = predict_refills(db, patient_ids, low_stock_days=LOW_STOCK_DAYS)
    upcoming = [
        reminder
        for reminder in today_reminders_list
        if reminder.status in {"pending", "snoozed"}
    ]
    return {
        "total_medicines": len(medicines),
        "reminders_today": len(today_reminders_list),
        "taken_today": taken,
        "missed_today": missed,
        "adherence_percentage": round(taken * 100 / total, 1) if total else 0.0,
        "upcoming_reminders": upcoming,
        "low_stock_count": sum(prediction["low_stock"] for prediction in predictions),
        "refill_predictions": predictions,
    }
