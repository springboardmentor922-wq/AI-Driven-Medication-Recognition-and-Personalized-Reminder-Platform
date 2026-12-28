
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .database import get_db
from .models import Dose, Schedule, Medicine, User
from .auth import get_current_user


router = APIRouter(
    prefix="/analytics",
    tags=["Adherence Analytics"]
)


def get_dose_summary(doses):
    total = len(doses)
    taken = sum(1 for dose in doses if dose.status == "taken")
    missed = sum(1 for dose in doses if dose.status == "missed")
    pending = sum(1 for dose in doses if dose.status == "pending")
    snoozed = sum(1 for dose in doses if dose.status == "snoozed")

    completed = taken + missed

    adherence = (
        round((taken / completed) * 100, 2)
        if completed > 0 else 0
    )

    return {
        "total_doses": total,
        "taken": taken,
        "missed": missed,
        "pending": pending,
        "snoozed": snoozed,
        "adherence_percentage": adherence
    }


def get_period_doses(start, end, user_id, db):
    return db.query(Dose).filter(
        Dose.user_id == user_id,
        Dose.scheduled_at >= start,
        Dose.scheduled_at < end
    ).all()


def utc_day_start():
    now = datetime.now(timezone.utc)
    return now.replace(hour=0, minute=0, second=0, microsecond=0)



@router.get("/daily")
def daily_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    start = utc_day_start()
    end = start + timedelta(days=1)

    doses = get_period_doses(
        start, end, current_user.id, db
    )

    return {
        "date": start.date(),
        **get_dose_summary(doses)
    }



@router.get("/weekly")
def weekly_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    today = utc_day_start()
    start = today - timedelta(days=today.weekday())
    end = start + timedelta(days=7)

    doses = get_period_doses(
        start, end, current_user.id, db
    )

    return {
        "week_start": start.date(),
        "week_end": (end - timedelta(days=1)).date(),
        **get_dose_summary(doses)
    }



@router.get("/monthly")
def monthly_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    today = utc_day_start()
    start = today.replace(day=1)

    if start.month == 12:
        end = start.replace(
            year=start.year + 1,
            month=1
        )
    else:
        end = start.replace(month=start.month + 1)

    doses = get_period_doses(
        start, end, current_user.id, db
    )

    return {
        "month": start.strftime("%B"),
        "year": start.year,
        **get_dose_summary(doses)
    }



@router.get("/history")
def dose_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    doses = db.query(Dose).filter(
        Dose.user_id == current_user.id
    ).order_by(
        Dose.scheduled_at.desc()
    ).all()

    return [
        {
            "dose_id": dose.id,
            "schedule_id": dose.schedule_id,
            "scheduled_at": dose.scheduled_at,
            "taken_at": dose.taken_at,
            "status": dose.status
        }
        for dose in doses
    ]



@router.get("/by-medicine")
def analytics_by_medicine(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    medicines = db.query(Medicine).filter(
        Medicine.user_id == current_user.id
    ).all()

    results = []

    for medicine in medicines:
        doses = (
            db.query(Dose)
            .join(Schedule, Dose.schedule_id == Schedule.id)
            .filter(
                Schedule.medicine_id == medicine.id,
                Dose.user_id == current_user.id
            )
            .all()
        )

        results.append({
            "medicine_id": medicine.id,
            "medicine_name": medicine.name,
            **get_dose_summary(doses)
        })

    return results



@router.get("/missed")
def missed_dose_analysis(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    missed_doses = db.query(Dose).filter(
        Dose.user_id == current_user.id,
        Dose.status == "missed"
    ).order_by(
        Dose.scheduled_at.desc()
    ).all()

    return {
        "total_missed": len(missed_doses),
        "missed_doses": [
            {
                "dose_id": dose.id,
                "schedule_id": dose.schedule_id,
                "scheduled_at": dose.scheduled_at,
                "status": dose.status
            }
            for dose in missed_doses
        ]
    }



@router.get("/report")
def adherence_report(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    doses = db.query(Dose).filter(
        Dose.user_id == current_user.id
    ).all()

    return {
        "user_id": current_user.id,
        "generated_at": datetime.now(timezone.utc),
        **get_dose_summary(doses)
    }
