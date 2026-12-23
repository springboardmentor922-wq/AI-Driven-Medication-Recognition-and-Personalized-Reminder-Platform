import logging
import smtplib
from datetime import datetime, time, timedelta
from email.message import EmailMessage
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import (
    SMTP_FROM,
    SMTP_HOST,
    SMTP_PASSWORD,
    SMTP_PORT,
    SMTP_USERNAME,
    SMTP_USE_TLS,
    TIME_ZONE,
)
from app.models.medication import (
    MedicationHistory,
    MedicationLog,
    MedicationSchedule,
    Medicine,
    Notification,
    Reminder,
)
from app.models.profiles import CaregiverAssignment
from app.models.user import User

logger = logging.getLogger(__name__)


def local_now() -> datetime:
    return datetime.now(ZoneInfo(TIME_ZONE))


def _aware(value: datetime, tz: ZoneInfo) -> datetime:
    return value.replace(tzinfo=tz) if value.tzinfo is None else value


def ensure_patient_access(db: Session, current_user: User, patient_id: int) -> None:
    if current_user.role == "admin":
        return
    if current_user.role == "patient" and current_user.id == patient_id:
        return
    if current_user.role == "caregiver":
        patient = db.get(User, patient_id)
        if patient is None or patient.role != "patient" or not patient.is_active:
            raise HTTPException(status_code=404, detail="Patient not found")
        assignment = db.scalar(
            select(CaregiverAssignment.id).where(
                CaregiverAssignment.caregiver_id == current_user.id,
                CaregiverAssignment.patient_id == patient_id,
                CaregiverAssignment.status == "active",
            )
        )
        if assignment is not None:
            return
    raise HTTPException(status_code=404, detail="Patient not found")


def accessible_patient_ids(
    db: Session, current_user: User, requested_id: int | None = None
) -> list[int]:
    if requested_id is not None:
        ensure_patient_access(db, current_user, requested_id)
        return [requested_id]
    if current_user.role == "patient":
        return [current_user.id]
    if current_user.role == "caregiver":
        return list(
            db.scalars(
                select(CaregiverAssignment.patient_id)
                .join(User, User.id == CaregiverAssignment.patient_id)
                .where(
                    CaregiverAssignment.caregiver_id == current_user.id,
                    CaregiverAssignment.status == "active",
                    User.role == "patient",
                    User.is_active.is_(True),
                )
            ).all()
        )
    if current_user.role == "admin":
        return list(db.scalars(select(User.id).where(User.role == "patient")).all())
    return []


def medicine_snapshot(medicine: Medicine) -> dict[str, object]:
    return {
        "id": medicine.id,
        "name": medicine.name,
        "description": medicine.description,
        "dosage": medicine.dosage,
        "quantity": medicine.quantity,
        "stock_unit": medicine.stock_unit,
        "expiry_date": medicine.expiry_date.isoformat() if medicine.expiry_date else None,
        "start_date": medicine.start_date.isoformat() if medicine.start_date else None,
        "end_date": medicine.end_date.isoformat() if medicine.end_date else None,
        "disease": medicine.disease,
        "source": medicine.source,
        "details_confirmed_by_user": medicine.details_confirmed_by_user,
    }


def record_medicine_history(
    db: Session, medicine: Medicine, changed_by: int, event_type: str
) -> None:
    db.add(
        MedicationHistory(
            medicine_id=medicine.id,
            patient_id=medicine.patient_id,
            changed_by=changed_by,
            event_type=event_type,
            snapshot=medicine_snapshot(medicine),
        )
    )


def create_notification(
    db: Session,
    *,
    user_id: int,
    title: str,
    message: str,
    category: str,
    dedupe_key: str,
    medicine_id: int | None = None,
    reminder_id: int | None = None,
    channel: str = "in_app",
) -> Notification | None:
    existing = db.scalar(
        select(Notification.id).where(Notification.dedupe_key == dedupe_key)
    )
    if existing is not None:
        return None
    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        category=category,
        channel=channel,
        related_medicine_id=medicine_id,
        related_reminder_id=reminder_id,
        dedupe_key=dedupe_key,
    )
    db.add(notification)
    return notification


def adherence_for_patient(
    db: Session, patient_id: int, period: str
) -> dict[str, object]:
    now = local_now()
    today = now.date()
    if period == "day":
        start = today
    elif period == "week":
        start = today - timedelta(days=today.weekday())
    else:
        start = today.replace(day=1)
    start_at = datetime.combine(start, time.min, tzinfo=now.tzinfo)
    end_at = datetime.combine(today + timedelta(days=1), time.min, tzinfo=now.tzinfo)
    logs = db.scalars(
        select(MedicationLog).where(
            MedicationLog.patient_id == patient_id,
            MedicationLog.scheduled_for >= start_at,
            MedicationLog.scheduled_for < end_at,
        )
    ).all()
    taken = sum(log.status == "taken" for log in logs)
    missed = sum(log.status == "missed" for log in logs)
    total = taken + missed
    return {
        "period": period,
        "start_date": start,
        "end_date": today,
        "scheduled_doses": total,
        "taken_doses": taken,
        "missed_doses": missed,
        "adherence_percentage": round(taken * 100 / total, 1) if total else 0.0,
    }


def predict_refills(
    db: Session, patient_ids: list[int], low_stock_days: int = 7
) -> list[dict[str, object]]:
    if not patient_ids:
        return []
    now = local_now()
    since = now - timedelta(days=30)
    medicines = db.scalars(
        select(Medicine)
        .where(Medicine.patient_id.in_(patient_ids))
        .order_by(Medicine.patient_id, Medicine.name)
    ).all()
    predictions: list[dict[str, object]] = []
    for medicine in medicines:
        schedules = db.scalars(
            select(MedicationSchedule).where(
                MedicationSchedule.medicine_id == medicine.id,
                MedicationSchedule.is_active.is_(True),
            )
        ).all()
        planned_daily_units = sum(
            schedule.units_per_dose * len(schedule.days_of_week)
            for schedule in schedules
        ) / 7
        recent_logs = db.scalars(
            select(MedicationLog).where(
                MedicationLog.medicine_id == medicine.id,
                MedicationLog.scheduled_for >= since,
                MedicationLog.status.in_(("taken", "missed")),
            )
        ).all()
        recorded = len(recent_logs)
        adherence = (
            sum(log.status == "taken" for log in recent_logs) / recorded
            if recorded
            else 1.0
        )
        daily_consumption = planned_daily_units * adherence
        remaining_days = (
            medicine.quantity / daily_consumption if daily_consumption > 0 else None
        )
        depletion_date = (
            (now + timedelta(days=remaining_days)).date()
            if remaining_days is not None
            else None
        )
        low_stock = remaining_days is not None and remaining_days <= low_stock_days
        if low_stock:
            create_notification(
                db,
                user_id=medicine.patient_id,
                title="Low medicine stock",
                message=(
                    f"{medicine.name} may run low in about "
                    f"{max(0, round(remaining_days))} days. This is an estimate."
                ),
                category="low_stock",
                dedupe_key=f"low-stock:{medicine.id}:{depletion_date}",
                medicine_id=medicine.id,
            )
        predictions.append(
            {
                "medicine_id": medicine.id,
                "medicine_name": medicine.name,
                "quantity_remaining": medicine.quantity,
                "stock_unit": medicine.stock_unit,
                "estimated_daily_consumption": (
                    round(daily_consumption, 3) if daily_consumption else None
                ),
                "estimated_days_remaining": (
                    round(remaining_days, 1) if remaining_days is not None else None
                ),
                "estimated_depletion_date": depletion_date,
                "low_stock": low_stock,
                "is_estimate": True,
            }
        )
    db.commit()
    return predictions


def _record_missed_dose(db: Session, reminder: Reminder, actor_id: int) -> None:
    existing = db.scalar(
        select(MedicationLog.id).where(MedicationLog.reminder_id == reminder.id)
    )
    if existing is None:
        db.add(
            MedicationLog(
                reminder_id=reminder.id,
                medicine_id=reminder.medicine_id,
                patient_id=reminder.patient_id,
                status="missed",
                scheduled_for=reminder.scheduled_for,
                recorded_by=actor_id,
            )
        )


def sync_today_reminders(db: Session, patient_ids: list[int]) -> list[Reminder]:
    if not patient_ids:
        return []
    now = local_now()
    tz = ZoneInfo(TIME_ZONE)
    today = now.date()
    schedules = db.scalars(
        select(MedicationSchedule).where(
            MedicationSchedule.patient_id.in_(patient_ids),
            MedicationSchedule.is_active.is_(True),
        )
    ).all()
    for schedule in schedules:
        if today.weekday() not in schedule.days_of_week:
            continue
        scheduled_for = datetime.combine(today, schedule.scheduled_time, tzinfo=tz)
        existing = db.scalar(
            select(Reminder.id).where(
                Reminder.schedule_id == schedule.id,
                Reminder.scheduled_date == today,
            )
        )
        if existing is None:
            try:
                with db.begin_nested():
                    db.add(
                        Reminder(
                            schedule_id=schedule.id,
                            medicine_id=schedule.medicine_id,
                            patient_id=schedule.patient_id,
                            scheduled_date=today,
                            scheduled_for=scheduled_for,
                            dose_quantity=schedule.units_per_dose,
                        )
                    )
                    db.flush()
            except IntegrityError:
                pass
    db.flush()
    reminders = db.scalars(
        select(Reminder)
        .where(
            Reminder.patient_id.in_(patient_ids),
            Reminder.scheduled_date == today,
        )
        .order_by(Reminder.scheduled_for)
    ).all()
    for reminder in reminders:
        due_at = _aware(reminder.scheduled_for, tz)
        effective_due_at = (
            _aware(reminder.snoozed_until, tz)
            if reminder.status == "snoozed" and reminder.snoozed_until is not None
            else due_at
        )
        notification_due = (
            reminder.status == "pending" and effective_due_at <= now
        ) or (
            reminder.status == "snoozed"
            and reminder.snoozed_until is not None
            and effective_due_at <= now
        )
        if (
            reminder.status in {"pending", "snoozed"}
            and effective_due_at + timedelta(hours=2) <= now
        ):
            reminder.status = "missed"
            _record_missed_dose(db, reminder, reminder.patient_id)
            create_notification(
                db,
                user_id=reminder.patient_id,
                title="Missed medication dose",
                message="A scheduled dose was not recorded as taken.",
                category="missed_dose",
                dedupe_key=f"missed-reminder:{reminder.id}",
                medicine_id=reminder.medicine_id,
                reminder_id=reminder.id,
            )
        elif notification_due:
            create_notification(
                db,
                user_id=reminder.patient_id,
                title="Medication reminder",
                message="It is time for a scheduled medication dose.",
                category="reminder",
                dedupe_key=f"reminder:{reminder.id}",
                medicine_id=reminder.medicine_id,
                reminder_id=reminder.id,
            )
    db.commit()
    return reminders


def send_due_reminder_emails(db: Session) -> int:
    if not SMTP_HOST or not SMTP_FROM:
        return 0
    now = local_now()
    reminders = db.scalars(
        select(Reminder).where(
            Reminder.status.in_(("pending", "snoozed")),
            or_(
                Reminder.status == "pending",
                Reminder.snoozed_until <= now,
            ),
            Reminder.scheduled_for <= now,
        )
    ).all()
    sent = 0
    for reminder in reminders:
        dedupe_key = f"reminder-email:{reminder.id}"
        if db.scalar(
            select(Notification.id).where(Notification.dedupe_key == dedupe_key)
        ):
            continue
        user = db.get(User, reminder.patient_id)
        medicine = db.get(Medicine, reminder.medicine_id) if reminder.medicine_id else None
        if user is None:
            continue
        notification = create_notification(
            db,
            user_id=user.id,
            title="Email reminder sent",
            message="A scheduled medication reminder was sent to your email.",
            category="reminder",
            dedupe_key=dedupe_key,
            medicine_id=reminder.medicine_id,
            reminder_id=reminder.id,
            channel="email",
        )
        if notification is None:
            continue
        try:
            with db.begin_nested():
                db.flush()
        except IntegrityError:
            continue
        message = EmailMessage()
        message["Subject"] = "PillSync medication reminder"
        message["From"] = SMTP_FROM
        message["To"] = user.email
        message.set_content(
            f"It is time for your scheduled dose"
            f"{' of ' + medicine.name if medicine else ''}.\n"
            "Follow your clinician's instructions. This reminder is not medical advice."
        )
        try:
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as smtp:
                if SMTP_USE_TLS:
                    smtp.starttls()
                if SMTP_USERNAME:
                    smtp.login(SMTP_USERNAME, SMTP_PASSWORD or "")
                smtp.send_message(message)
        except Exception:
            db.rollback()
            raise
        db.commit()
        sent += 1
    return sent
