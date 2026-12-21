from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import AdherenceRecord, Medicine, ReminderLog, StockTransaction, User
from app.schemas import ManualDoseLogRequest, ReminderActionRequest, ReminderLogResponse
from app.services.access_service import get_accessible_profile_ids, verify_profile_access
from app.services.refill_engine_service import evaluate_and_notify_low_stock
from app.services.reminder_service import (
    apply_reminder_action,
    check_prescription_expiries,
    generate_daily_reminders,
    list_reminders,
)

router = APIRouter(prefix="/reminders", tags=["Smart Reminders"])


@router.get("", response_model=list[ReminderLogResponse])
def get_reminders(
    patient_profile_id: int | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    time_slot: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)
    return list_reminders(db, profile_ids, status_filter=status_filter, time_slot=time_slot)


@router.post("/generate")
def trigger_daily_generation(
    patient_profile_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id, require_write=True)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)
    created = generate_daily_reminders(db, profile_ids)
    return {"generated_count": created}


@router.post("/{reminder_id}/action")
def reminder_action(
    reminder_id: int,
    payload: ReminderActionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    log = db.query(ReminderLog).filter(ReminderLog.id == reminder_id).first()
    if not log:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found")
    verify_profile_access(db, current_user, log.patient_profile_id, require_write=True)
    return apply_reminder_action(
        db=db,
        reminder_id=reminder_id,
        action=payload.action,
        acting_user=current_user,
        snooze_minutes=payload.snooze_minutes,
        notes=payload.notes,
    )


@router.post("/manual-log")
def manual_dose_log(
    payload: ManualDoseLogRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_profile_access(db, current_user, payload.patient_profile_id, require_write=True)
    med = db.query(Medicine).filter(Medicine.id == payload.medicine_id).first()
    if not med or med.patient_profile_id != payload.patient_profile_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found for profile")

    now = datetime.now(timezone.utc)
    qty = med.quantity_per_dose if payload.status == "taken" else 0.0
    record = AdherenceRecord(
        patient_profile_id=payload.patient_profile_id,
        medicine_id=med.id,
        status=payload.status,
        quantity_consumed=qty,
        recorded_at=now,
        recorded_by_user_id=current_user.id,
        notes=payload.notes,
    )
    db.add(record)

    prediction = None
    if payload.status == "taken":
        med.current_stock = round(max(0.0, med.current_stock - qty), 2)
        db.add(
            StockTransaction(
                medicine_id=med.id,
                change_amount=-qty,
                reason="dose_taken",
                balance_after=med.current_stock,
                recorded_by_user_id=current_user.id,
                notes="Manual dose intake logged",
            )
        )
        db.flush()
        prediction = evaluate_and_notify_low_stock(db, med)

    db.commit()
    return {
        "message": f"Dose logged as {payload.status}",
        "remaining_stock": med.current_stock,
        "refill_prediction": prediction,
    }


@router.get("/prescription-expiries")
def prescription_expiries(
    patient_profile_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)
    return {"expiring_prescriptions": check_prescription_expiries(db, profile_ids)}
