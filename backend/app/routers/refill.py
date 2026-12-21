from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import Medicine, PatientProfile, User
from app.schemas import RefillEmailRequest
from app.services.access_service import get_accessible_profile_ids, verify_profile_access
from app.services.notification_service import send_refill_request_email_for_medicine
from app.services.refill_engine_service import (
    compute_medicine_refill_prediction,
    evaluate_and_notify_low_stock,
)

router = APIRouter(prefix="/refill", tags=["AI Refill Prediction Engine"])


@router.get("/predictions")
def list_refill_predictions(
    patient_profile_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)

    if not profile_ids:
        return {"predictions": [], "low_stock_count": 0}

    meds = (
        db.query(Medicine)
        .filter(Medicine.patient_profile_id.in_(profile_ids), Medicine.is_active.is_(True))
        .all()
    )
    predictions = [compute_medicine_refill_prediction(db, m) for m in meds]
    predictions.sort(key=lambda x: x["days_remaining"])
    return {
        "predictions": predictions,
        "low_stock_count": sum(1 for p in predictions if p["needs_refill"]),
    }


@router.get("/predictions/{medicine_id}")
def get_medicine_prediction(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")
    verify_profile_access(db, current_user, med.patient_profile_id)
    return compute_medicine_refill_prediction(db, med)


@router.post("/evaluate-alerts")
def evaluate_refill_alerts(
    patient_profile_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)

    meds = (
        db.query(Medicine)
        .filter(Medicine.patient_profile_id.in_(profile_ids), Medicine.is_active.is_(True))
        .all()
    )
    evaluated = [evaluate_and_notify_low_stock(db, m) for m in meds]
    db.commit()
    return {
        "evaluated_count": len(evaluated),
        "alerts_triggered": sum(1 for e in evaluated if e["needs_refill"]),
        "predictions": evaluated,
    }


@router.post("/request-email/{medicine_id}")
def send_refill_request_email(
    medicine_id: int,
    payload: RefillEmailRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")
    profile = verify_profile_access(db, current_user, med.patient_profile_id)
    prediction = compute_medicine_refill_prediction(db, med)

    sent = send_refill_request_email_for_medicine(
        db=db,
        user=current_user,
        medicine=med,
        prediction=prediction,
        profile=profile,
        custom_recipient=payload.recipient_email if payload else None,
        notes=payload.notes if payload else None,
    )
    email_notif = next((n for n in sent if n.channel == "email"), None)
    return {
        "message": f"Refill request dispatched for {med.name}",
        "delivery_status": email_notif.delivery_status if email_notif else "sent",
        "prediction": prediction,
    }
