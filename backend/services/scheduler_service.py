
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy.exc import IntegrityError

from backend.database import SessionLocal
from backend.models import (
    User,
    Medication,
    MedicationSchedule,
    MedicationDose,
    DoseStatus,
    DoseNotificationLog,
    LowStockNotificationLog,
)
from backend.services.dose_service import generate_doses_for_date
from backend.services.notification_service import send_push_notification
from backend.services.email_service import send_email_notification


TIMEZONE = ZoneInfo("Asia/Kolkata")
MISSED_GRACE_PERIOD_MINUTES = 30

scheduler = BackgroundScheduler(timezone=TIMEZONE)
def send_email_once(db, dose, medication, event_type, event_time):
    """
    Send one email per dose event.
    Successful email deliveries are tracked separately from Firebase.
    """

    email_event_type = f"email_{event_type}"

    existing_log = (
        db.query(DoseNotificationLog)
        .filter(
            DoseNotificationLog.dose_id == dose.id,
            DoseNotificationLog.event_type == email_event_type,
            DoseNotificationLog.scheduled_for == event_time
        )
        .first()
    )

    if existing_log:
        return

    patient = (
        db.query(User)
        .filter(User.id == dose.patient_id)
        .first()
    )

    if not patient or not patient.email:
        print(
            f"[PillSync Email] Patient email unavailable "
            f"for Dose ID {dose.id}"
        )
        return

    if event_type == "scheduled":
        subject = "PillSync - Medication Dose Reminder"
        message = (
            f"Hello {patient.full_name},\n\n"
            f"It's time for your medication: "
            f"{medication.medicine_name}.\n"
            f"Prescribed dose: {medication.dosage}.\n\n"
            "Please check your medication instructions "
            "and record your dose in PillSync.\n\n"
            "Regards,\nPillSync"
        )

    elif event_type == "snoozed":
        subject = "PillSync - Snoozed Medication Reminder"
        message = (
            f"Hello {patient.full_name},\n\n"
            f"This is your snoozed reminder for: "
            f"{medication.medicine_name}.\n"
            f"Prescribed dose: {medication.dosage}.\n\n"
            "Please check your medication instructions "
            "and record your dose in PillSync.\n\n"
            "Regards,\nPillSync"
        )

    elif event_type == "missed":
        subject = "PillSync - Missed Medication Alert"
        message = (
            f"Hello {patient.full_name},\n\n"
            f"Our system recorded a missed dose for: "
            f"{medication.medicine_name}.\n"
            f"Prescribed dose: {medication.dosage}.\n\n"
            "Please check your dose history in PillSync.\n\n"
            "Regards,\nPillSync"
        )

    else:
        return

    try:
        result = send_email_notification(
            recipient_email=patient.email,
            subject=subject,
            body=message
        )

        if not result.get("success"):
            print(
                f"[PillSync Email] Dose {dose.id} "
                f"({event_type}): "
                f"{result.get('message')}"
            )
            return

        db.add(
            DoseNotificationLog(
                dose_id=dose.id,
                event_type=email_event_type,
                scheduled_for=event_time
            )
        )
        db.commit()

        print(
            f"[PillSync Email] Email sent | "
            f"Dose ID: {dose.id} | "
            f"Event: {event_type} | "
            f"Recipient: {patient.email}"
        )

    except IntegrityError:
        db.rollback()
        print(
            f"[PillSync Email] Duplicate email event "
            f"prevented for Dose ID {dose.id}"
        )

    except Exception as error:
        db.rollback()
        print(
            f"[PillSync Email] Failed for Dose ID "
            f"{dose.id}: {error}"
        )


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
                MedicationSchedule.is_active.is_(True),
                Medication.start_date <= now.date()
            )
            .all()
        )

        sent_count = 0
        skipped_count = 0
        failed_count = 0

        for dose, medication, schedule in pending_doses:

            if (
                medication.end_date is not None
                and medication.end_date < dose.scheduled_datetime.date()
            ):
                skipped_count += 1
                continue

            if now < dose.scheduled_datetime:
                skipped_count += 1
                continue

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

            title = (
                "PillSync Medication Reminder"
                if event_type == "scheduled"
                else "PillSync Snoozed Reminder"
            )

            body = (
                f"It's time for {medication.medicine_name}. "
                f"Prescribed dose: {medication.dosage}."
            )

            existing_log = (
                db.query(DoseNotificationLog)
                .filter(
                    DoseNotificationLog.dose_id == dose.id,
                    DoseNotificationLog.event_type == event_type,
                    DoseNotificationLog.scheduled_for == event_time
                )
                .first()
            )

            # Firebase delivery is independent of email delivery.
            if not existing_log:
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

                    if result.get("success"):
                        db.add(
                            DoseNotificationLog(
                                dose_id=dose.id,
                                event_type=event_type,
                                scheduled_for=event_time
                            )
                        )
                        db.commit()
                        sent_count += 1

                        print(
                            f"[PillSync FCM] Reminder sent | "
                            f"Dose ID: {dose.id} | Event: {event_type}"
                        )
                    else:
                        failed_count += 1
                        print(
                            f"[PillSync FCM] Dose {dose.id}: "
                            f"{result.get('message')}"
                        )

                except IntegrityError:
                    db.rollback()
                    skipped_count += 1

                except Exception as error:
                    db.rollback()
                    failed_count += 1
                    print(
                        f"[PillSync FCM] Failed for Dose "
                        f"{dose.id}: {error}"
                    )

            # Email is attempted even if Firebase already sent
            # or Firebase delivery failed.
            send_email_once(
                db=db,
                dose=dose,
                medication=medication,
                event_type=event_type,
                event_time=event_time
            )

        print(
            f"[PillSync FCM] Reminder check completed | "
            f"Sent: {sent_count} | "
            f"Skipped: {skipped_count} | "
            f"Failed: {failed_count}"
        )

    except Exception as error:
        db.rollback()
        print(f"[PillSync Scheduler] Reminder scheduler failed: {error}")

    finally:
        db.close()

# ==========================================================
# AUTOMATIC MISSED-DOSE DETECTION
# ==========================================================

def detect_missed_doses():
    db = SessionLocal()

    try:
        now = datetime.now(TIMEZONE).replace(tzinfo=None)

        # Step 1: Find pending doses linked to active schedules.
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
        newly_missed_ids = set()

        # Step 2: Mark overdue pending doses as missed.
        for dose, medication, schedule in pending_doses:
            scheduled_date = dose.scheduled_datetime.date()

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
                newly_missed_ids.add(dose.id)
                newly_missed_count += 1

        # Save status changes before sending notifications.
        if newly_missed_count:
            db.commit()
        else:
            db.rollback()

        # Step 3: Find missed doses for Firebase notification handling.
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

            # Send email only for doses newly marked missed
            # during this scheduler run.
            if dose.id in newly_missed_ids:
                send_email_once(
                    db=db,
                    dose=dose,
                    medication=medication,
                    event_type="missed",
                    event_time=dose.scheduled_datetime
                )

            # Preserve existing Firebase duplicate prevention.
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

            try:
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

                db.add(
                    DoseNotificationLog(
                        dose_id=dose.id,
                        event_type="missed",
                        scheduled_for=dose.scheduled_datetime
                    )
                )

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
# MILESTONE 3 - LOW STOCK NOTIFICATIONS
# ==========================================================

LOW_STOCK_RETRY_MINUTES = 15


def check_low_stock_levels():
    """
    Check medication stock and send low-stock notifications.

    Push and email delivery are tracked independently.
    Failed channels are retried after 15 minutes.
    """

    db = SessionLocal()

    try:
        now = datetime.now(TIMEZONE).replace(tzinfo=None)

        medications = (
            db.query(Medication)
            .filter(
                Medication.stock_quantity.isnot(None),
                Medication.low_stock_threshold.isnot(None)
            )
            .all()
        )

        for medication in medications:

            try:
                log = (
                    db.query(LowStockNotificationLog)
                    .filter(
                        LowStockNotificationLog.medication_id
                        == medication.id
                    )
                    .first()
                )

                # --------------------------------------------------
                # STOCK REPLENISHED: RESET NOTIFICATION CYCLE
                # --------------------------------------------------

                if medication.stock_quantity > medication.low_stock_threshold:

                    if log and log.is_active:
                        log.is_active = False
                        log.push_sent = False
                        log.email_sent = False
                        log.last_attempt_at = None

                        db.commit()

                        print(
                            f"[PillSync Low Stock] Notification cycle reset "
                            f"| Medicine: {medication.medicine_name}"
                        )

                    continue

                # --------------------------------------------------
                # STOCK IS LOW: CREATE OR ACTIVATE NOTIFICATION CYCLE
                # --------------------------------------------------

                if not log:
                    log = LowStockNotificationLog(
                        medication_id=medication.id,
                        patient_id=medication.patient_id,
                        is_active=True,
                        push_sent=False,
                        email_sent=False
                    )

                    db.add(log)
                    db.commit()
                    db.refresh(log)

                elif not log.is_active:
                    log.is_active = True
                    log.push_sent = False
                    log.email_sent = False
                    log.last_attempt_at = None

                    db.commit()

                # Both channels already delivered successfully
                if log.push_sent and log.email_sent:
                    continue

                # --------------------------------------------------
                # RETRY COOLDOWN
                # --------------------------------------------------

                if log.last_attempt_at:
                    elapsed = now - log.last_attempt_at

                    if elapsed.total_seconds() < (
                        LOW_STOCK_RETRY_MINUTES * 60
                    ):
                        continue

                patient = (
                    db.query(User)
                    .filter(User.id == medication.patient_id)
                    .first()
                )

                # Save attempt time before sending notifications
                log.last_attempt_at = now
                db.commit()

                stock_message = (
                    f"Low stock alert for {medication.medicine_name}. "
                    f"Remaining stock: {medication.stock_quantity} "
                    f"{medication.stock_unit}. "
                    f"Please arrange a refill."
                )

                # --------------------------------------------------
                # FIREBASE PUSH NOTIFICATION
                # --------------------------------------------------

                if not log.push_sent:
                    try:
                        push_result = send_push_notification(
                            db=db,
                            user_id=medication.patient_id,
                            title="PillSync - Low Medicine Stock",
                            body=stock_message,
                            data={
                                "type": "low_stock",
                                "medication_id": str(medication.id)
                            }
                        )

                        if push_result and push_result.get("success"):
                            log.push_sent = True
                            log.notified_at = now
                            db.commit()

                            print(
                                f"[PillSync Low Stock] Push sent "
                                f"| Medicine: {medication.medicine_name}"
                            )
                        else:
                            print(
                                f"[PillSync Low Stock] Push delivery failed "
                                f"| Medicine: {medication.medicine_name}"
                            )

                    except Exception as error:
                        db.rollback()
                        print(
                            f"[PillSync Low Stock] Push error "
                            f"| Medicine: {medication.medicine_name} "
                            f"| {error}"
                        )

                # --------------------------------------------------
                # GMAIL EMAIL NOTIFICATION
                # --------------------------------------------------

                if not log.email_sent:
                    if patient and patient.email:
                        try:
                            email_result = send_email_notification(
                                recipient_email=patient.email,
                                subject=(
                                    "PillSync - Low Medicine Stock Alert"
                                ),
                                body=(
                                    f"Hello {patient.full_name},\n\n"
                                    f"{stock_message}\n\n"
                                    f"Current stock: "
                                    f"{medication.stock_quantity} "
                                    f"{medication.stock_unit}\n"
                                    f"Configured alert threshold: "
                                    f"{medication.low_stock_threshold} "
                                    f"{medication.stock_unit}\n\n"
                                    f"Please arrange a refill in time.\n\n"
                                    f"Regards,\nPillSync Team"
                                )
                            )

                            if email_result and email_result.get("success"):
                                log.email_sent = True
                                log.notified_at = now
                                db.commit()

                                print(
                                    f"[PillSync Low Stock] Email sent "
                                    f"| Medicine: {medication.medicine_name}"
                                )
                            else:
                                print(
                                    f"[PillSync Low Stock] Email delivery failed "
                                    f"| Medicine: {medication.medicine_name}"
                                )

                        except Exception as error:
                            db.rollback()
                            print(
                                f"[PillSync Low Stock] Email error "
                                f"| Medicine: {medication.medicine_name} "
                                f"| {error}"
                            )

                    else:
                        print(
                            f"[PillSync Low Stock] Patient email unavailable "
                            f"| Medicine: {medication.medicine_name}"
                        )

            except Exception as error:
                db.rollback()
                print(
                    f"[PillSync Low Stock] Processing error "
                    f"| Medication ID: {medication.id} "
                    f"| {error}"
                )

    except Exception as error:
        db.rollback()
        print(
            f"[PillSync Low Stock] Scheduler check failed: {error}"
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
        check_low_stock_levels,
        trigger="interval",
        minutes=1,
        id="automatic_low_stock_notifications",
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
