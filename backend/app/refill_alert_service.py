from datetime import date

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.medication import Medication
from app.models.patient_profile import PatientProfile
from app.models.notification import Notification

from app.refill_service import calculate_refill
from app.push_outbox_queue import queue_refill_push


def queue_refill_alerts(
    db: Session,
    today: date,
    push_enabled: bool = False,
) -> dict:
    medications = (
        db.query(
            Medication,
            PatientProfile.user_id,
        )
        .join(
            PatientProfile,
            PatientProfile.patient_id
            == Medication.patient_id,
        )
        .filter(
            Medication.is_active.is_(True),
            Medication.remaining_quantity.isnot(None),
            Medication.daily_consumption.isnot(None),
        )
        .all()
    )

    notifications_created = 0
    pushes_queued = 0

    for medication, user_id in medications:
        prediction = calculate_refill(
            remaining_quantity=medication.remaining_quantity,
            daily_consumption=medication.daily_consumption,
            reminder_days=3,
            today=today,
        )

        if not prediction["refill_alert"]:
            continue

        alert_key = (
            f"refill:{medication.medication_id}:"
            f"{today.isoformat()}"
        )

        title = "Medicine Refill Reminder"

        message = (
            f"{medication.medication_name} is estimated "
            f"to run out on "
            f"{prediction['estimated_runout_date']}. "
            f"Remaining stock: "
            f"{medication.remaining_quantity}. "
            f"Please check your supply and arrange "
            f"a refill if needed."
        )

        stmt = (
            insert(Notification)
            .values(
                user_id=user_id,
                reminder_id=None,
                refill_alert_key=alert_key,
                title=title,
                message=message,
                notification_type="Refill Reminder",
                is_read="Unread",
            )
            .on_conflict_do_nothing(
                index_elements=["refill_alert_key"]
            )
            .returning(Notification.notification_id)
        )

        notification_id = (
            db.execute(stmt).scalar_one_or_none()
        )

        if notification_id is not None:
            notifications_created += 1

        if push_enabled:
            push_id = queue_refill_push(
                db=db,
                refill_alert_key=alert_key,
                user_id=user_id,
                title=title,
                message=message,
            )

            if push_id is not None:
                pushes_queued += 1

    return {
        "medications_checked": len(medications),
        "notifications_created": notifications_created,
        "pushes_queued": pushes_queued,
    }