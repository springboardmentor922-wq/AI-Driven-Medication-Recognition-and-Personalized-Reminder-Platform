import logging
from datetime import datetime, timezone

from app.core.config import settings
from app.models.device_token import DeviceToken
from app.models.notification_preference import NotificationPreference
from app.models.medication import Medication
from app.models.medication_schedule import MedicationSchedule
from app.models.reminder import Reminder
from app.services.firebase_service import send_push_notification

logger = logging.getLogger("pillsync.notification_dispatcher")


def _send_to_user(db, user_id, title, body, data=None):
    """Send to active devices. Return the number accepted by Firebase."""
    if not settings.FIREBASE_ENABLED:
        return 0

    preference = db.query(NotificationPreference).filter(
        NotificationPreference.user_id == user_id
    ).first()
    if preference is not None and not preference.firebase_enabled:
        return 0

    tokens = (
        db.query(DeviceToken)
        .filter(
            DeviceToken.user_id == user_id,
            DeviceToken.is_active.is_(True),
        )
        .all()
    )

    sent = 0
    for device in tokens:
        try:
            result = send_push_notification(
                token=device.token,
                title=title,
                body=body,
                data=data or {},
            )
            if result:
                sent += 1
        except Exception:
            logger.exception(
                "Push notification failed for device token record %s.",
                device.id,
            )

    return sent


def dispatch_missed_reminders(db, reminder_ids, now_utc=None):
    """Send Missed Dose notifications for reminders just marked missed."""
    if not settings.FIREBASE_ENABLED or not reminder_ids:
        return 0

    now_utc = now_utc or datetime.now(timezone.utc)
    reminders = (
        db.query(Reminder, Medication)
        .join(Medication, Medication.id == Reminder.medication_id)
        .filter(
            Reminder.id.in_(list(reminder_ids)),
            Reminder.status == "missed",
            Medication.is_active.is_(True),
            Medication.patient_id == Reminder.patient_id,
        )
        .all()
    )

    sent = 0
    for reminder, medication in reminders:
        sent += _send_to_user(
            db,
            reminder.patient_id,
            "Missed Dose",
            f"You missed your scheduled dose of {medication.name}.",
            {
                "type": "missed_dose",
                "reminder_id": str(reminder.id),
                "medication_id": str(medication.id),
            },
        )

    return sent


def dispatch_due_reminders(db, now_utc=None):
    """
    Send due Medicine Reminder or Snoozed Reminder notifications once.
    A reminder is marked delivered only if Firebase accepts at least
    one active device notification.
    """
    if not settings.FIREBASE_ENABLED:
        return 0

    now_utc = now_utc or datetime.now(timezone.utc)

    query = (
        db.query(Reminder, Medication)
        .join(Medication, Medication.id == Reminder.medication_id)
        .join(
            MedicationSchedule,
            MedicationSchedule.id == Reminder.schedule_id,
        )
        .filter(
            Reminder.status == "pending",
            Reminder.delivered_at.is_(None),
            Reminder.scheduled_for <= now_utc,
            Medication.is_active.is_(True),
            MedicationSchedule.is_active.is_(True),
            Medication.patient_id == Reminder.patient_id,
            MedicationSchedule.patient_id == Reminder.patient_id,
            MedicationSchedule.medication_id == Reminder.medication_id,
        )
        .order_by(Reminder.scheduled_for.asc())
        .with_for_update(of=Reminder, skip_locked=True)
    )

    due_rows = query.all()
    delivered = 0

    for reminder, medication in due_rows:
        is_snoozed = (reminder.snooze_count or 0) > 0
        title = "Snoozed Reminder" if is_snoozed else "Medicine Reminder"
        body = (
            f"It's time to take your snoozed dose of {medication.name}."
            if is_snoozed
            else f"It's time to take {medication.name}."
        )

        accepted = _send_to_user(
            db,
            reminder.patient_id,
            title,
            body,
            {
                "type": "snoozed_reminder" if is_snoozed else "medicine_reminder",
                "reminder_id": str(reminder.id),
                "medication_id": str(medication.id),
            },
        )

        if accepted:
            reminder.delivered_at = now_utc
            delivered += 1

    if delivered:
        db.commit()

    return delivered


def notify_schedule_update(db, patient_id, schedule, action):
    """Send the Schedule Update notification after a schedule change."""
    if not settings.FIREBASE_ENABLED:
        return 0

    medication = (
        db.query(Medication)
        .filter(
            Medication.id == schedule.medication_id,
            Medication.patient_id == patient_id,
        )
        .first()
    )

    if medication is None:
        logger.warning(
            "Schedule update notification skipped: medication not found."
        )
        return 0

    action_text = {
        "created": "created",
        "updated": "updated",
        "deactivated": "deactivated",
    }.get(action, "changed")

    return _send_to_user(
        db,
        patient_id,
        "Schedule Update",
        f"The schedule for {medication.name} was {action_text}.",
        {
            "type": "schedule_update",
            "schedule_id": str(schedule.id),
            "medication_id": str(medication.id),
            "action": action_text,
        },
    )
