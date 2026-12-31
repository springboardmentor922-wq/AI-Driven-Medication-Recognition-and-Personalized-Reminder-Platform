from app.models.email_outbox import EmailOutbox
from app.models.reminder import Reminder
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

SCHEDULER_TZ = ZoneInfo("Asia/Kolkata")
from app.email_service import send_medication_email
from app.models.notification import Notification
from app.models.patient_profile import PatientProfile
from app.database import SessionLocal
from app.models.dose import Dose
from app.models.medication import Medication
from app.models.medication_schedule import MedicationSchedule
def claim_outbox(db, outbox_id):
    try:
        reminder_id = (
            db.query(EmailOutbox.reminder_id)
            .filter(EmailOutbox.outbox_id == outbox_id)
            .scalar()
        )

        if reminder_id is None:
            db.rollback()
            return False

        dose_id = (
            db.query(Reminder.dose_id)
            .filter(Reminder.reminder_id == reminder_id)
            .scalar()
        )

        dose = None

        if dose_id is not None:
            dose = (
                db.query(Dose)
                .filter(Dose.dose_id == dose_id)
                .with_for_update()
                .populate_existing()
                .first()
            )

        reminder = (
            db.query(Reminder)
            .filter(Reminder.reminder_id == reminder_id)
            .with_for_update()
            .populate_existing()
            .first()
        )

        if reminder is None or reminder.dose_id != dose_id:
            db.rollback()
            return False

        outbox = (
            db.query(EmailOutbox)
            .filter(
                EmailOutbox.outbox_id == outbox_id,
                EmailOutbox.status == "Pending"
            )
            .with_for_update(skip_locked=True)
            .populate_existing()
            .first()
        )

        if outbox is None:
            db.rollback()
            return False

        snooze_matches = False

        if (
            dose is not None
            and dose.status == "Snoozed"
            and dose.snooze_until is not None
        ):
            reminder_datetime = datetime.combine(
                reminder.reminder_date,
                reminder.reminder_time,
                tzinfo=SCHEDULER_TZ
            )

            snooze_matches = (
                reminder_datetime == dose.snooze_until
                and dose.snooze_until <= datetime.now(timezone.utc)
            )
    
        invalid_dose = (
            dose_id is not None
            and (
                dose is None
                or not (
                    dose.status == "Pending"
                    or snooze_matches
                )
            )
        )
        medication = (
            db.query(Medication)
            .filter(
                Medication.medication_id == reminder.medication_id
            )
            .with_for_update()
            .populate_existing()
            .first()
        )

        invalid_medication = (
            medication is None
            or medication.patient_id != reminder.patient_id
            or not medication.is_active
        )
        if reminder.status != "Queued" or invalid_dose or invalid_medication:
            if reminder.status == "Queued":
                reminder.status = "Cancelled"

            outbox.status = "Failed"
            outbox.last_error = "Reminder no longer eligible"

            db.commit()
            return False

        outbox.status = "Sending"
        outbox.attempts += 1

        db.commit()
        return True

    except Exception:
        db.rollback()
        raise
def mark_outbox_sent(db, outbox_id):
    try:
        reminder_id = (
            db.query(EmailOutbox.reminder_id)
            .filter(EmailOutbox.outbox_id == outbox_id)
            .scalar()
        )

        if reminder_id is None:
            db.rollback()
            return False

        reminder = (
            db.query(Reminder)
            .filter(
                Reminder.reminder_id == reminder_id,
                Reminder.status == "Queued",
            )
            .with_for_update()
            .populate_existing()
            .first()
        )

        if reminder is None:
            db.rollback()
            return False

        outbox = (
            db.query(EmailOutbox)
            .filter(
                EmailOutbox.outbox_id == outbox_id,
                EmailOutbox.status == "Sending",
            )
            .with_for_update()
            .populate_existing()
            .first()
        )

        if outbox is None:
            db.rollback()
            return False

        patient = db.get(PatientProfile, reminder.patient_id)

        if patient is None:
            raise ValueError("Patient profile not found")

        now = datetime.now(timezone.utc)

        existing_notification = (
            db.query(Notification)
            .filter(Notification.reminder_id == reminder_id)
            .first()
        )

        if existing_notification is None:
            db.add(
                Notification(
                    user_id=patient.user_id,
                    reminder_id=reminder_id,
                    title="Medication Reminder",
                    message=reminder.message,
                    notification_type="Medication Reminder",
                    is_read="Unread",
                )
            )

        reminder.status = "Sent"
        reminder.sent_at = now

        outbox.status = "Sent"
        outbox.sent_at = now
        outbox.last_error = None

        db.commit()
        return True

    except Exception:
        db.rollback()
        raise
def mark_outbox_failed(db, outbox_id, error):
    try:
        outbox = (
            db.query(EmailOutbox)
            .filter(
                EmailOutbox.outbox_id == outbox_id,
                EmailOutbox.status == "Sending"
            )
            .with_for_update()
            .populate_existing()
            .first()
        )

        if outbox is None:
            db.rollback()
            return False

        outbox.status = "Failed"
        outbox.last_error = type(error).__name__

        db.commit()
        return True

    except Exception:
        db.rollback()
        raise
async def deliver_outbox(db, outbox_id):
    if not claim_outbox(db, outbox_id):
        return False

    outbox = db.get(EmailOutbox, outbox_id)

    if outbox is None:
        return False

    try:
        await send_medication_email(
            recipient=outbox.recipient,
            medication_name=outbox.medication_name,
            dosage=outbox.dosage,
            reminder_time=outbox.reminder_time
        )
    except Exception as error:
        mark_outbox_failed(db, outbox_id, error)
        return False

    return mark_outbox_sent(db, outbox_id)
def process_pending_outbox(batch_size=20):
    db = SessionLocal()

    try:
        outbox_ids = [
            row[0]
            for row in (
                db.query(EmailOutbox.outbox_id)
                .filter(EmailOutbox.status == "Pending")
                .order_by(EmailOutbox.outbox_id)
                .limit(batch_size)
                .all()
            )
        ]

        db.commit()

        for outbox_id in outbox_ids:
            try:
                import asyncio
                asyncio.run(deliver_outbox(db, outbox_id))
            except Exception as error:
                db.rollback()
                print(
                    f"Outbox delivery error "
                    f"for {outbox_id}: {error}"
                )

    finally:
        db.close()