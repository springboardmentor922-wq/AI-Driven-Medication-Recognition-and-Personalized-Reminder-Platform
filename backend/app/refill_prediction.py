
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .database import get_db
from .models import Medicine, Schedule, RefillPrediction, User
from .auth import get_current_user


router = APIRouter(
    prefix="/refill",
    tags=["Refill Prediction"]
)


def calculate_refill(medicine, db):
    if medicine.quantity is None or medicine.quantity < 0:
        raise HTTPException(
            status_code=400,
            detail="Invalid medicine stock quantity"
        )

    schedules = db.query(Schedule).filter(
        Schedule.medicine_id == medicine.id,
        Schedule.user_id == medicine.user_id,
        Schedule.is_active.is_(True)
    ).all()

    daily_consumption = 0.0

    for schedule in schedules:
        units = medicine.units_per_dose or 1
        frequency = schedule.frequency or 0

        daily_consumption += units * frequency

    if daily_consumption <= 0:
        return {
            "daily_consumption": 0,
            "estimated_days_remaining": None,
            "predicted_refill_date": None,
            "status": "No active daily schedule"
        }

    days_remaining = medicine.quantity / daily_consumption

    refill_date = (
        datetime.now(timezone.utc)
        + timedelta(days=days_remaining)
    ).date()

    return {
        "daily_consumption": round(daily_consumption, 2),
        "estimated_days_remaining": round(days_remaining, 2),
        "predicted_refill_date": refill_date,
        "status": (
            "Low stock"
            if days_remaining <= 5
            else "Stock available"
        )
    }


def save_prediction(medicine, user_id, result, db):
    prediction = RefillPrediction(
        user_id=user_id,
        medicine_id=medicine.id,
        current_stock=medicine.quantity,
        daily_consumption=result["daily_consumption"],
        estimated_days_remaining=result["estimated_days_remaining"],
        predicted_refill_date=result["predicted_refill_date"]
    )

    db.add(prediction)

    return prediction


@router.get("/predict/{medicine_id}")
def predict_refill(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    medicine = db.query(Medicine).filter(
        Medicine.id == medicine_id,
        Medicine.user_id == current_user.id
    ).first()

    if not medicine:
        raise HTTPException(
            status_code=404,
            detail="Medicine not found"
        )

    result = calculate_refill(medicine, db)

    save_prediction(
        medicine,
        current_user.id,
        result,
        db
    )

    db.commit()

    return {
        "medicine_id": medicine.id,
        "medicine_name": medicine.name,
        "current_stock": medicine.quantity,
        **result,
        "prediction_type": "rule_based_estimate",
        "note": (
            "This is an estimate based on recorded stock and "
            "schedules. Verify the information before relying "
            "on the estimate."
        )
    }


@router.get("/predictions")
def get_all_predictions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    medicines = db.query(Medicine).filter(
        Medicine.user_id == current_user.id
    ).all()

    results = []

    for medicine in medicines:
        result = calculate_refill(medicine, db)

        results.append({
            "medicine_id": medicine.id,
            "medicine_name": medicine.name,
            "current_stock": medicine.quantity,
            **result
        })

    return results


@router.get("/low-stock")
def get_low_stock(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    medicines = db.query(Medicine).filter(
        Medicine.user_id == current_user.id,
        Medicine.quantity <= 5
    ).all()

    return [
        {
            "medicine_id": medicine.id,
            "medicine_name": medicine.name,
            "current_stock": medicine.quantity
        }
        for medicine in medicines
    ]


@router.get("/history/{medicine_id}")
def get_refill_history(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    medicine = db.query(Medicine).filter(
        Medicine.id == medicine_id,
        Medicine.user_id == current_user.id
    ).first()

    if not medicine:
        raise HTTPException(
            status_code=404,
            detail="Medicine not found"
        )

    return db.query(RefillPrediction).filter(
        RefillPrediction.medicine_id == medicine_id,
        RefillPrediction.user_id == current_user.id
    ).order_by(
        RefillPrediction.created_at.desc()
    ).all()


@router.post("/refresh-all")
def refresh_all_predictions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    medicines = db.query(Medicine).filter(
        Medicine.user_id == current_user.id
    ).all()

    results = []

    try:
        for medicine in medicines:
            result = calculate_refill(medicine, db)

            save_prediction(
                medicine,
                current_user.id,
                result,
                db
            )

            results.append({
                "medicine_id": medicine.id,
                "medicine_name": medicine.name,
                **result
            })

        db.commit()

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Refill estimates refreshed successfully",
        "predictions": results
    }
