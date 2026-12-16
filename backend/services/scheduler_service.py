
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy.exc import IntegrityError

from backend.database import SessionLocal
from backend.models import (
    Medication,
    MedicationSchedule,
    MedicationDose,
    DoseStatus,
    DoseNotificationLog,
)
from backend.services.dose_service import generate_doses_for_date
from backend.services.notification_service import send_push_notification


TIMEZONE = ZoneInfo("Asia/Kolkata")
MISSED_GRACE_PERIOD_MINUTES = 30

scheduler = BackgroundScheduler(timezone=TIMEZONE)


# ==========================================================
# AUTOMATIC DAILY DOSE GENERATION
# ==========================================================

def automatic_dose_generation():
    db = SessionLocal()

    try:
        today = datetime.now(TIMEZONE).date()

        patient_ids = (
            db.query(Medication.patient_id)
            .filter(Medication.start_date <= today)
            .distinct()
            .all()
        )

        for patient_row in patient_ids:
            patient_id = patient_row[0]

            result = generate_doses_for_date(
                db=db,
                patient_id=patient_id,
                target_date=today
            )

            print(
                f"[PillSync Scheduler] Patient ID: {patient_id} | "
                f"Generated: {result['generated_count']} | "
                f"Skipped: {result['skipped_count']}"
            )

    except Exception as error:
        db.rollback()
        print(f"[PillSync Scheduler] Dose generation failed: {error}")

    finally:
        db.close()


# ==========================================================
# FIREBASE MEDICATION REMINDERS
# ==========================================================

def send_due_medication_reminders():
    db = SessionLocal()

    try:
        # Database timestamps are stored as naive datetimes.
        now = datetime.now(TIMEZONE).replace(tzinfo=None)

        pending_doses = (
            db.query(MedicationDose, Medication, MedicationSchedule)
            .join(
                Medication,
                MedicationDose.medication_id == Medication.id
            )
            .join(
                MedicationSchedule,
                MedicationDose.schedule_id == MedicationSchedule.id
            )
            .filter(
                MedicationDose.status == DoseStatus.PENDING,
                MedicationSchedule.is_active == True,
                Medication.start_date <= now.date()
            )
            .all()
        )

        sent_count = 0
        skipped_count = 0
        failed_count = 0

        for dose, medication, schedule in pending_doses:

            # Do not notify for medicines whose end date has passed.
            if (
                medication.end_date is not None
                and medication.end_date < dose.scheduled_datetime.date()
            ):
                skipped_count += 1
                continue

            event_type = None
            event_time = None

             # Never send a reminder before its original scheduled time.
            if now < dose.scheduled_datetime:
                skipped_count += 1
                continue

            # Send a snoozed reminder only when its snooze time
            # is later than the original scheduled time.
            if (
                dose.snoozed_until is not None
                and dose.snoozed_until > dose.scheduled_datetime
            ):
                if now >= dose.snoozed_until:
                    event_type = "snoozed"
                    event_time = dose.snoozed_until
                else:
                    skipped_count += 1
                    continue

            else:
                event_type = "scheduled"
                event_time = dose.scheduled_datetime

            # Check whether this exact notification was already delivered.
            existing_log = (
                db.query(DoseNotificationLog)
                .filter(
                    DoseNotificationLog.dose_id == dose.id,
                    DoseNotificationLog.event_type == event_type,
                    DoseNotificationLog.scheduled_for == event_time
                )
                .first()
            )

            if existing_log:
                skipped_count += 1
                continue

            title = (
                "PillSync Medication Reminder"
                if event_type == "scheduled"
                else "PillSync Snoozed Reminder"
            )

            body = (
                f"It's time for {medication.medicine_name}. "
                f"Prescribed dose: {medication.dosage}."
            )

            try:
                result = send_push_notification(
                    db=db,
                    user_id=dose.patient_id,
                    title=title,
                    body=body,
                    data={
                        "type": "medication_reminder",
                        "event_type": event_type,
                        "dose_id": str(dose.id),
                        "medication_id": str(medication.id)
                    }
                )

                if not result.get("success"):
                    failed_count += 1

                    print(
                        f"[PillSync FCM] Dose {dose.id}: "
                        f"{result.get('message', 'Notification delivery failed.')}"
                    )

                    continue

                # Record the event only after Firebase reports success.
                notification_log = DoseNotificationLog(
                    dose_id=dose.id,
                    event_type=event_type,
                    scheduled_for=event_time
                )

                db.add(notification_log)
                db.commit()

                sent_count += 1

                print(
                    f"[PillSync FCM] Reminder sent | "
                    f"Dose ID: {dose.id} | "
                    f"Event: {event_type} | "
                    f"Medicine: {medication.medicine_name}"
                )

            except IntegrityError:
                # Another scheduler execution may have recorded this event.
                db.rollback()
                skipped_count += 1

            except Exception as error:
                db.rollback()
                failed_count += 1

                print(
                    f"[PillSync FCM] Notification failed for "
                    f"Dose ID {dose.id}: {error}"
                )

        print(
            f"[PillSync FCM] Reminder check completed | "
            f"Sent: {sent_count} | "
            f"Skipped: {skipped_count} | "
            f"Failed: {failed_count}"
        )

    except Exception as error:
        db.rollback()
        print(f"[PillSync FCM] Reminder scheduler failed: {error}")

    finally:
        db.close()


# ==========================================================
# AUTOMATIC MISSED-DOSE DETECTION
# ==========================================================



def detect_missed_doses():
    db = SessionLocal()

    try:
        now = datetime.now(TIMEZONE).replace(tzinfo=None)

        # Step 1: Find pending doses linked to active schedules
        # and their corresponding medications.
        pending_doses = (
            db.query(MedicationDose, Medication, MedicationSchedule)
            .join(
                Medication,
                MedicationDose.medication_id == Medication.id
            )
            .join(
                MedicationSchedule,
                MedicationDose.schedule_id == MedicationSchedule.id
            )
            .filter(
                MedicationDose.status == DoseStatus.PENDING,
                MedicationSchedule.is_active.is_(True),
                MedicationDose.patient_id == Medication.patient_id,
                MedicationSchedule.medication_id == Medication.id
            )
            .all()
        )

        newly_missed_count = 0

        # Step 2: Mark eligible overdue doses as missed.
        for dose, medication, schedule in pending_doses:
            scheduled_date = dose.scheduled_datetime.date()

            # Ignore doses outside the medication's prescribed dates.
            if scheduled_date < medication.start_date:
                continue

            if (
                medication.end_date is not None
                and scheduled_date > medication.end_date
            ):
                continue

            reference_time = dose.scheduled_datetime

            # A snooze extends the missed-dose deadline.
            if (
                dose.snoozed_until is not None
                and dose.snoozed_until > reference_time
            ):
                reference_time = dose.snoozed_until

            missed_deadline = (
                reference_time
                + timedelta(minutes=MISSED_GRACE_PERIOD_MINUTES)
            )

            if now >= missed_deadline:
                dose.status = DoseStatus.MISSED
                newly_missed_count += 1

        # Save status changes before attempting push delivery.
        if newly_missed_count:
            db.commit()
        else:
            db.rollback()

        # Step 3: Find missed doses without a successful
        # missed-notification log. This allows failed pushes
        # to be retried on the next scheduler run.
        missed_doses = (
            db.query(MedicationDose, Medication)
            .join(
                Medication,
                MedicationDose.medication_id == Medication.id
            )
            .join(
                MedicationSchedule,
                MedicationDose.schedule_id == MedicationSchedule.id
            )
            .filter(
                MedicationDose.status == DoseStatus.MISSED,
                MedicationSchedule.is_active.is_(True),
                MedicationDose.patient_id == Medication.patient_id,
                MedicationSchedule.medication_id == Medication.id,
                Medication.start_date <= now.date()
            )
            .all()
        )
        sent_count = 0
        skipped_count = 0
        failed_count = 0
        for dose, medication in missed_doses:
            try:
                scheduled_date = dose.scheduled_datetime.date()

                if (
                    scheduled_date < medication.start_date
                    or (
                        medication.end_date is not None
                        and scheduled_date > medication.end_date
                    )
                ):
                    skipped_count += 1
                    continue

                existing_log = (
                    db.query(DoseNotificationLog)
                    .filter(
                        DoseNotificationLog.dose_id == dose.id,
                        DoseNotificationLog.event_type == "missed",
                        DoseNotificationLog.scheduled_for
                        == dose.scheduled_datetime
                    )
                    .first()
                )

                if existing_log:
                    skipped_count += 1
                    continue

                result = send_push_notification(
                    db=db,
                    user_id=dose.patient_id,
                    title="PillSync Missed Medication Alert",
                    body=(
                        f"You missed your scheduled dose of "
                        f"{medication.medicine_name}. "
                        f"Prescribed dose: {medication.dosage}."
                    ),
                    data={
                        "type": "medication_reminder",
                        "event_type": "missed",
                        "dose_id": str(dose.id),
                        "medication_id": str(medication.id)
                    }
                )

                if not result.get("success"):
                    failed_count += 1
                    print(
                        f"[PillSync FCM] Missed notification failed "
                        f"for Dose ID {dose.id}: "
                        f"{result.get('message')}"
                    )
                    continue

                notification_log = DoseNotificationLog(
                    dose_id=dose.id,
                    event_type="missed",
                    scheduled_for=dose.scheduled_datetime
                )

                db.add(notification_log)
                db.commit()

                sent_count += 1

                print(
                    f"[PillSync FCM] Missed-dose notification sent "
                    f"| Dose ID: {dose.id} "
                    f"| Medicine: {medication.medicine_name}"
                )

            except IntegrityError:
                db.rollback()
                skipped_count += 1

            except Exception as error:
                db.rollback()
                failed_count += 1
                print(
                    f"[PillSync FCM] Missed notification error "
                    f"for Dose ID {dose.id}: {error}"
                )

        print(
            f"[PillSync Scheduler] Missed-dose check completed | "
            f"Newly marked missed: {newly_missed_count}"
        )

        print(
            f"[PillSync FCM] Missed notifications | "
            f"Sent: {sent_count} | "
            f"Skipped: {skipped_count} | "
            f"Failed: {failed_count}"
        )

    except Exception as error:
        db.rollback()
        print(
            f"[PillSync Scheduler] Missed-dose detection failed: {error}"
        )

    finally:
        db.close()



# ==========================================================
# START AND STOP BACKGROUND SCHEDULER
# ==========================================================

def start_scheduler():

    if scheduler.running:
        return

    scheduler.add_job(
        automatic_dose_generation,
        trigger="interval",
        minutes=1,
        id="automatic_dose_generation",
        replace_existing=True,
        max_instances=1,
        coalesce=True
    )

    scheduler.add_job(
        send_due_medication_reminders,
        trigger="interval",
        minutes=1,
        id="automatic_medication_reminders",
        replace_existing=True,
        max_instances=1,
        coalesce=True
    )

    scheduler.add_job(
        detect_missed_doses,
        trigger="interval",
        minutes=1,
        id="automatic_missed_dose_detection",
        replace_existing=True,
        max_instances=1,
        coalesce=True
    )

    scheduler.start()

    print("[PillSync Scheduler] Background scheduler started.")


def stop_scheduler():

    if scheduler.running:
        scheduler.shutdown(wait=False)

        print("[PillSync Scheduler] Background scheduler stopped.")
