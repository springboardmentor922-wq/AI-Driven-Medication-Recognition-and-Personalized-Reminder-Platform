from app.push_outbox_worker import process_pending_pushes
import os
import asyncio
from datetime import datetime, timezone, time
from zoneinfo import ZoneInfo
SCHEDULER_TZ = ZoneInfo("Asia/Kolkata")
from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy.dialects.postgresql import insert
from app.database import SessionLocal
from app.models.reminder import Reminder
from app.models.medication import Medication
from app.models.medication_schedule import MedicationSchedule
from app.models.dose import Dose
from app.models.patient_profile import PatientProfile
from app.models.user import User
from app.models.notification import Notification
from app.outbox_queue import queue_reminder_email
from app.push_outbox_queue import queue_reminder_push
from app.email_service import send_medication_email
from app.outbox_worker import process_pending_outbox
from app.refill_alert_service import queue_refill_alerts
def generate_scheduled_doses(db, today):
    schedules = (
        db.query(MedicationSchedule, Medication)
        .join(
            Medication,
            Medication.medication_id == MedicationSchedule.medication_id
        )
        .filter(
            MedicationSchedule.is_active.is_(True),
            Medication.is_active.is_(True),
            MedicationSchedule.day_of_week == today.weekday(),
            Medication.start_date <= today
        )
        .all()
    )

    for schedule, medication in schedules:
        if medication.end_date and today > medication.end_date:
            continue
        statement = insert(Dose).values(
            medication_id=medication.medication_id,
            patient_id=medication.patient_id,
            schedule_id=schedule.schedule_id,
            scheduled_date=today,
            scheduled_time=schedule.scheduled_time,
            status="Pending"
        ).on_conflict_do_nothing()

        db.execute(statement)

    db.commit()
def generate_dose_reminders(db, today):
    dose_ids = (
        db.query(Dose.dose_id)
        .filter(
            Dose.scheduled_date == today,
            Dose.status == "Pending"
        )
        .all()
    )

    db.commit()

    for (dose_id,) in dose_ids:
        dose = (
            db.query(Dose)
            .filter(
                Dose.dose_id == dose_id,
                Dose.scheduled_date == today,
                Dose.status == "Pending"
            )
            .with_for_update(skip_locked=True)
            .populate_existing()
            .first()
        )

        if not dose:
            db.rollback()
            continue

        existing_reminder = (
            db.query(Reminder)
            .filter(
                Reminder.medication_id == dose.medication_id,
                Reminder.patient_id == dose.patient_id,
                Reminder.reminder_date == dose.scheduled_date,
                Reminder.reminder_time == dose.scheduled_time,
                Reminder.status != "Cancelled"
            )
            .with_for_update()
            .populate_existing()
            .first()
        )

        if existing_reminder:
            if existing_reminder.dose_id is None:
                existing_reminder.dose_id = dose.dose_id
                db.commit()
            else:
                db.rollback()
            continue

        statement = insert(Reminder).values(
            medication_id=dose.medication_id,
            patient_id=dose.patient_id,
            dose_id=dose.dose_id,
            reminder_date=dose.scheduled_date,
            reminder_time=dose.scheduled_time,
            status="Pending",
            message="Time to take your medication."
        ).on_conflict_do_nothing()

        db.execute(statement)
        db.commit()
def generate_snooze_reminders(db):
    now = datetime.now(timezone.utc)

    dose_ids = (
        db.query(Dose.dose_id)
        .filter(
            Dose.status == "Snoozed",
            Dose.snooze_until.isnot(None),
            Dose.snooze_until <= now
        )
        .all()
    )

    db.commit()

    for (dose_id,) in dose_ids:
        dose = (
            db.query(Dose)
            .filter(
                Dose.dose_id == dose_id,
                Dose.status == "Snoozed",
                Dose.snooze_until.isnot(None),
                Dose.snooze_until <= now
            )
            .with_for_update(skip_locked=True)
            .populate_existing()
            .first()
        )

        if not dose:
            db.rollback()
            continue

        existing_reminder = db.query(Reminder).filter(
            Reminder.dose_id == dose.dose_id,
            Reminder.status == "Pending",
            Reminder.sent_at.is_(None)
        ).first()

        if existing_reminder:
            db.rollback()
            continue

        local_deadline = dose.snooze_until.astimezone(SCHEDULER_TZ)
        local_time = local_deadline.time().replace(tzinfo=None)

        existing_snooze = db.query(Reminder).filter(
            Reminder.dose_id == dose.dose_id,
            Reminder.reminder_date == local_deadline.date(),
            Reminder.reminder_time == local_time,
            Reminder.status != "Cancelled"
        ).first()

        if existing_snooze:
            db.rollback()
            continue

        statement = insert(Reminder).values(
            medication_id=dose.medication_id,
            patient_id=dose.patient_id,
            dose_id=dose.dose_id,
            reminder_date=local_deadline.date(),
            reminder_time=local_time,
            status="Pending",
            message="Your snoozed medication reminder is due."
        ).on_conflict_do_nothing()

        db.execute(statement)
        db.commit()
def check_due_reminders():
    db = SessionLocal()

    try:
        now = datetime.now(SCHEDULER_TZ)
        generate_scheduled_doses(db, now.date())
        generate_dose_reminders(db, now.date())
        generate_snooze_reminders(db)
        reminders = db.query(Reminder.reminder_id).filter(
            Reminder.status == "Pending",
            Reminder.sent_at.is_(None),
            Reminder.reminder_date <= now.date()
        ).all()
        db.commit()

        for candidate in reminders:
            dose = None
            dose_id = db.query(Reminder.dose_id).filter(
                Reminder.reminder_id == candidate.reminder_id
            ).scalar()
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
                .filter(
                    Reminder.reminder_id == candidate.reminder_id,
                    Reminder.status == "Pending",
                    Reminder.sent_at.is_(None)
                )
                .with_for_update(skip_locked=True)
                .populate_existing()
                .first()
            )
            if not reminder:
                db.rollback()
                continue
            locked_dose_id = dose.dose_id if dose is not None else None
            if reminder.dose_id != locked_dose_id:
                db.rollback()
                continue
            if reminder.dose_id is not None:
                if dose.status in ("Taken", "Missed", "Skipped"):
                    reminder.status = "Cancelled"
                    db.commit()
                    continue
                if dose.status == "Snoozed" and dose.snooze_until is not None:
                    local_deadline = dose.snooze_until.astimezone(SCHEDULER_TZ)
                    reminder_datetime = datetime.combine(
                        reminder.reminder_date,
                        reminder.reminder_time,
                        tzinfo=SCHEDULER_TZ
                    )

                    snooze_datetime = local_deadline

                    if reminder_datetime != snooze_datetime:
                        reminder.status = "Cancelled"
                        db.commit()
                        continue
                    if datetime.now(timezone.utc) < dose.snooze_until:
                        db.rollback()
                        continue
            scheduled_datetime = datetime.combine(
                reminder.reminder_date,
                reminder.reminder_time,
                tzinfo=SCHEDULER_TZ
            )

            if scheduled_datetime > now:
                db.rollback()
                continue

            medication = db.query(Medication).filter(
                Medication.medication_id == reminder.medication_id
            ).first()

            patient = db.query(PatientProfile).filter(
                PatientProfile.patient_id == reminder.patient_id
            ).first()

            if (
                not medication
                or not patient
                or medication.patient_id != reminder.patient_id
                or not medication.is_active
            ):
                reminder.status = "Cancelled"
                db.commit()
                continue

            user = db.query(User).filter(
                User.user_id == patient.user_id
            ).first()

            if not user:
                db.rollback()
                continue

            try:
                reminder.message = (
                    f"Time to take {medication.medication_name} "
                    f"({medication.dosage})."
                )

                existing_notification = (
                    db.query(Notification)
                    .filter(
                        Notification.reminder_id
                        == reminder.reminder_id
                    )
                    .first()
                )

                is_new_notification = existing_notification is None


                if existing_notification is None:
                    db.add(
                        Notification(
                            user_id=user.user_id,
                            reminder_id=reminder.reminder_id,
                            title="Medication Reminder",
                            message=reminder.message,
                            notification_type="Medication Reminder",
                            is_read="Unread",
                        )
                    )

                # Persist notification and push intent atomically.
                if os.getenv(
                    "PILLSYNC_PUSH_ENABLED", ""
                ).lower() == "true":
                    queue_reminder_push(
                        db=db,
                        reminder_id=reminder.reminder_id,
                        user_id=user.user_id,
                        title="Medication Reminder",
                        message=(
                            f"{reminder.message} "
                            f"Scheduled time: {reminder.reminder_time}"
                        ),
                    )

                # Commit before email processing; no Firebase network call here.
                db.commit()

                try:
                    with db.begin_nested():
                        outbox, created = queue_reminder_email(
                            db=db,
                            reminder=reminder,
                            recipient=user.email,
                            medication_name=medication.medication_name,
                            dosage=medication.dosage,
                            reminder_time=(
                                reminder.reminder_time.strftime("%I:%M %p")
                            )
                        )

                except Exception as queue_error:
                    db.commit()

                    print(
                        f"Email queue failed for reminder "
                        f"{reminder.reminder_id}; "
                        f"notification preserved: {queue_error}"
                    )
                    continue

                reminder.status = "Queued"
                db.commit()



                print(
                    f"Reminder {reminder.reminder_id} queued "
                    f"for email delivery"
                )

            except Exception as error:
                db.rollback()
                print(
                    f"Failed to queue reminder "
                    f"{reminder.reminder_id}: {error}"
                )
    finally:
        db.close()
def check_refill_alerts():
    db = SessionLocal()

    try:
        today = datetime.now(SCHEDULER_TZ).date()

        push_enabled = os.getenv(
            "PILLSYNC_PUSH_ENABLED", ""
        ).lower() == "true"

        queue_refill_alerts(
            db=db,
            today=today,
            push_enabled=push_enabled,
        )

        db.commit()

        print(
            f"Refill alert check completed: {today}"
        )

    except Exception as error:
        db.rollback()
        print(f"Refill alert check failed: {error}")

    finally:
        db.close()

scheduler = BackgroundScheduler(
    timezone=SCHEDULER_TZ
)

def start_reminder_scheduler():
    if not scheduler.running:
        scheduler.add_job(
            check_due_reminders,
            trigger="interval",
            minutes=1,
            id="medication_reminder_job",
            replace_existing=True
        )
        if os.getenv("PILLSYNC_EMAIL_WORKER_ENABLED", "").lower() == "true":
            scheduler.add_job(
                process_pending_outbox,
                trigger="interval",
                minutes=1,
                id="email_outbox_job",
                replace_existing=True
            )
        else:
            print("Email outbox worker disabled")
        if os.getenv("PILLSYNC_PUSH_ENABLED", "").lower() == "true":
            scheduler.add_job(
                process_pending_pushes,
                trigger="interval",
                minutes=1,
                id="push_outbox_job",
                replace_existing=True
            )
        else:
            print("Push outbox worker disabled")
        scheduler.add_job(
            check_refill_alerts,
            trigger="interval",
            minutes=60,
            id="refill_alert_job",
            replace_existing=True,
            max_instances=1,
            coalesce=True,
        )
        scheduler.start()
        print("PillSync reminder scheduler started!")

def stop_reminder_scheduler():
    if scheduler.running:
        scheduler.shutdown()
        print("PillSync reminder scheduler stopped!")