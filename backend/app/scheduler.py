
import calendar
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy.orm import Session

from .database import SessionLocal
from .models import (
    Dose,
    Schedule,
    Medicine,
    Notification,
    NotificationDelivery,
    User,
    CalendarReminder,
)
from .firebase_service import send_push_notification


scheduler = BackgroundScheduler(timezone="UTC")

MISSED_DOSE_DELAY_MINUTES = 30
GENERATION_DAYS = 30

LOCAL_TIMEZONE = ZoneInfo("Asia/Kolkata")


# =====================================================
# DATETIME HELPERS
# =====================================================

def utc_datetime(value):
    """Convert a database datetime into timezone-aware UTC."""

    if value is None:
        return None

    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)

    return value.astimezone(timezone.utc)


# =====================================================
# CREATE NOTIFICATION
# =====================================================

def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notification_type: str,
):
    """Create a notification only if it does not already exist."""

    existing = db.query(Notification).filter(
        Notification.user_id == user_id,
        Notification.title == title,
        Notification.notification_type == notification_type,
    ).first()

    if existing:
        return existing, False

    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        notification_type=notification_type,
        is_read=False,
    )

    db.add(notification)
    db.flush()

    return notification, True

def reminder_occurs_on(reminder, current_date):
    """Check whether a reminder repeats on the given date."""

    if current_date < reminder.reminder_date:
        return False

    repeat = (reminder.repeat or "none").lower()
    days_difference = (current_date - reminder.reminder_date).days

    if repeat == "none":
        return days_difference == 0

    if repeat == "daily":
        return True

    if repeat == "weekly":
        return days_difference % 7 == 0

    if repeat == "monthly":
        if current_date.year == reminder.reminder_date.year:
            months_difference = (
                current_date.month - reminder.reminder_date.month
            )
        else:
            months_difference = (
                (current_date.year - reminder.reminder_date.year) * 12
                + current_date.month
                - reminder.reminder_date.month
            )

        if months_difference < 0:
            return False

        last_day = calendar.monthrange(
            current_date.year,
            current_date.month
        )[1]

        expected_day = min(reminder.reminder_date.day, last_day)

        return (
            current_date.day == expected_day
            and months_difference >= 0
        )

    return False


def check_calendar_reminders(db, pending_pushes):
    """Create notifications for personal calendar reminders."""

    now = datetime.now(LOCAL_TIMEZONE)
    current_date = now.date()

    reminders = db.query(CalendarReminder).filter(
        CalendarReminder.is_active == True
    ).all()

    for reminder in reminders:

        if not reminder_occurs_on(reminder, current_date):
            continue

        try:
            reminder_time = datetime.strptime(
                reminder.reminder_time,
                "%H:%M"
            ).time()

            event_datetime = datetime.combine(
                current_date,
                reminder_time
            ).replace(tzinfo=LOCAL_TIMEZONE)

        except (ValueError, TypeError):
            print(
                f"Invalid time for calendar reminder {reminder.id}"
            )
            continue

        notify_before = reminder.notify_before_minutes or 0

        if notify_before > 0:
            notification_time = event_datetime - timedelta(
                minutes=notify_before
            )

            if not (notification_time <= now < event_datetime):
                continue

            notification_title = (
                f"Personal Reminder #{reminder.id} {current_date}"
            )

            reminder.advance_notification_for = current_date

            message = (
                f"{reminder.title} is coming up in "
                f"{notify_before} minutes."
            )

        else:
            if now < event_datetime:
                continue

            notification_title = (
                f"Personal Reminder #{reminder.id} {current_date}"
            )

            reminder.due_notification_for = current_date

            message = (
                f"Your reminder is due: {reminder.title}"
            )

        notification, created = create_notification(
            db=db,
            user_id=reminder.user_id,
            title=notification_title,
            message=message,
            notification_type="calendar_reminder",
        )

        user = db.query(User).filter(
            User.id == reminder.user_id
        ).first()

        if user:
            # Include existing notifications too, so failed push
            # deliveries can be retried by the existing delivery logic.
            pending_pushes.append({
    "notification": notification,
    "user": user,
})

    db.flush()
# =====================================================
# LOW-STOCK NOTIFICATIONS
# =====================================================



def check_low_stock_notifications(db: Session):
    """
    Check active medicines and queue both low-stock
    and low-stock-resolved notifications for Firebase delivery.
    """

    pending_pushes = []

    medicines = db.query(Medicine).filter(
        Medicine.status == "active"
    ).all()

    for medicine in medicines:

        if medicine.patient_id is None:
            continue

        if medicine.current_stock is None:
            continue

        threshold = (
            medicine.low_stock_threshold
            if medicine.low_stock_threshold is not None
            else 5
        )

        title = f"Low Stock Alert - Medicine #{medicine.id}"

        latest_notification = db.query(Notification).filter(
            Notification.user_id == medicine.patient_id,
            Notification.title == title,
            Notification.notification_type.in_([
                "low_stock",
                "low_stock_resolved",
            ]),
        ).order_by(
            Notification.created_at.desc(),
            Notification.id.desc(),
        ).first()

        user = db.query(User).filter(
            User.id == medicine.patient_id
        ).first()

        if not user:
            continue

        # -----------------------------------------
        # STOCK IS LOW
        # -----------------------------------------

        if medicine.current_stock <= threshold:

            if (
                latest_notification is None
                or latest_notification.notification_type
                == "low_stock_resolved"
            ):

                notification, created = create_notification(
                    db=db,
                    user_id=medicine.patient_id,
                    title=title,
                    message=(
                        f"The recorded stock for {medicine.name} "
                        f"is {medicine.current_stock}. "
                        f"The configured low-stock threshold is "
                        f"{threshold}. Please review the stock record."
                    ),
                    notification_type="low_stock",
                )

            else:
                notification = latest_notification

            if notification:
                pending_pushes.append({
                    "notification": notification,
                    "user": user,
                })

        # -----------------------------------------
        # STOCK IS RESTORED
        # -----------------------------------------

        else:

            if (
                latest_notification is not None
                and latest_notification.notification_type == "low_stock"
            ):

                resolved = Notification(
                    user_id=medicine.patient_id,
                    title=title,
                    message=(
                        f"The recorded stock for {medicine.name} "
                        "is now above the configured low-stock threshold."
                    ),
                    notification_type="low_stock_resolved",
                    is_read=False,
                )

                db.add(resolved)
                db.flush()

                # Queue resolved notification for Firebase.
                pending_pushes.append({
                    "notification": resolved,
                    "user": user,
                })

            elif (
                latest_notification is not None
                and latest_notification.notification_type
                == "low_stock_resolved"
            ):

                # Retry delivery if it has not been sent successfully.
                pending_pushes.append({
                    "notification": latest_notification,
                    "user": user,
                })

    return pending_pushes


# =====================================================
# FIREBASE PUSH DELIVERY
# =====================================================

def deliver_push_notifications(db: Session, pending_pushes):
    """Send notifications that have not been delivered successfully."""

    for item in pending_pushes:

        notification = item["notification"]
        user = item["user"]

        if not user or not user.fcm_token:
            print(f"No FCM token for user {notification.user_id}")
            continue

        successful_delivery = db.query(NotificationDelivery).filter(
            NotificationDelivery.notification_id == notification.id,
            NotificationDelivery.channel == "fcm",
            NotificationDelivery.status == "sent",
        ).first()

        if successful_delivery:
            continue

        try:
            success = send_push_notification(
                device_token=user.fcm_token,
                title=notification.title,
                message=notification.message or "",
                notification_type=notification.notification_type,
            )

            delivery = NotificationDelivery(
                notification_id=notification.id,
                user_id=user.id,
                channel="fcm",
                status="sent" if success else "failed",
                sent_at=datetime.utcnow() if success else None,
                error_message=(
                    None if success else "Firebase delivery failed"
                ),
            )

            db.add(delivery)
            db.commit()

            print(
                f"Push delivery for notification {notification.id}: "
                f"{'sent' if success else 'failed'}"
            )

        except Exception as error:
            db.rollback()
            print(
                f"Push delivery error for notification "
                f"{notification.id}: {error}"
            )


# =====================================================
# SCHEDULE REPETITION
# =====================================================

def should_generate_dose(schedule, target_date):
    """Check whether a date matches the schedule repetition rule."""

    start_date = schedule.start_date

    if not start_date:
        return False

    if target_date < start_date:
        return False

    if schedule.end_date and target_date > schedule.end_date:
        return False

    repeat = (schedule.repeat or "daily").lower()

    difference = (target_date - start_date).days

    if repeat == "daily":
        return True

    if repeat == "weekly":
        return difference % 7 == 0

    if repeat == "monthly":

        month_difference = (
            (target_date.year - start_date.year) * 12
            + target_date.month
            - start_date.month
        )

        if month_difference < 0:
            return False

        last_day = calendar.monthrange(
            target_date.year,
            target_date.month,
        )[1]

        expected_day = min(start_date.day, last_day)

        return target_date.day == expected_day

    return False


# =====================================================
# GENERATE UPCOMING DOSES
# =====================================================

def generate_upcoming_doses(db: Session):
    """
    Generate dose records for the next 30 days.

    Daily: every day.
    Weekly: every 7 days from the start date.
    Monthly: same calendar day, or the month's last day.
    """

    now_local = datetime.now(LOCAL_TIMEZONE)

    today = now_local.date()
    last_date = today + timedelta(days=GENERATION_DAYS)

    schedules = db.query(Schedule).filter(
        Schedule.is_active.is_(True),
        Schedule.start_date <= last_date,
    ).all()

    created_count = 0

    for schedule in schedules:

        if not schedule.start_date:
            continue

        if schedule.end_date and schedule.end_date < today:
            continue

        medicine = schedule.medicine

        if not medicine:
            continue

        # Do not generate doses for archived medicines.
        if medicine.status != "active":
            continue

        times = schedule.times or []

        if isinstance(times, str):
            times = [times]

        if not isinstance(times, list):
            continue

        first_date = max(schedule.start_date, today)

        target_date = first_date

        while target_date <= last_date:

            if should_generate_dose(schedule, target_date):

                for time_value in times:

                    try:
                        parsed_time = datetime.strptime(
                            time_value,
                            "%H:%M",
                        ).time()

                    except (ValueError, TypeError):
                        print(
                            f"Invalid time for schedule {schedule.id}: "
                            f"{time_value}"
                        )
                        continue

                    local_scheduled = datetime.combine(
                        target_date,
                        parsed_time,
                        tzinfo=LOCAL_TIMEZONE,
                    )

                    utc_scheduled = local_scheduled.astimezone(
                        timezone.utc
                    ).replace(tzinfo=None)

                    existing = db.query(Dose).filter(
                        Dose.schedule_id == schedule.id,
                        Dose.scheduled_time == utc_scheduled,
                    ).first()

                    if existing:
                        continue

                    dose = Dose(
                        medicine_id=medicine.id,
                        patient_id=schedule.patient_id,
                        schedule_id=schedule.id,
                        scheduled_time=utc_scheduled,
                        medicine_name=medicine.name,
                        dosage=schedule.dosage or medicine.dosage,
                        status="pending",
                    )

                    db.add(dose)
                    created_count += 1

            target_date += timedelta(days=1)

    if created_count:
        db.commit()
        print(
            f"Generated {created_count} upcoming dose records."
        )


# =====================================================
# PROCESS DOSE REMINDERS
# =====================================================

def process_dose_reminders():
    """
    1. Generate upcoming doses.
    2. Check low-stock medicines.
    3. Create due notifications.
    4. Create missed-dose notifications.
    5. Send Firebase push notifications.
    6. Respect snooze times.
    7. Mark overdue doses as missed after 30 minutes.
    """

    db = SessionLocal()

    try:

        generate_upcoming_doses(db)

        pending_pushes = []

        # -----------------------------------------
        # CHECK LOW-STOCK MEDICINES
        # -----------------------------------------

        low_stock_pushes = check_low_stock_notifications(db)

        pending_pushes.extend(low_stock_pushes)


        check_calendar_reminders(db, pending_pushes)

        now = datetime.now(timezone.utc)

        doses = db.query(Dose).filter(
            Dose.status.in_(["pending", "snoozed"])
        ).all()

        for dose in doses:

            scheduled_time = utc_datetime(dose.scheduled_time)

            if scheduled_time is None:
                continue

            # -----------------------------------------
            # HANDLE SNOOZED DOSES
            # -----------------------------------------

            if dose.status == "snoozed":

                if dose.snooze_until is None:
                    effective_time = scheduled_time
                    dose.status = "pending"

                else:
                    effective_time = utc_datetime(
                        dose.snooze_until
                    )

                    if effective_time is None:
                        dose.status = "pending"
                        effective_time = scheduled_time

                    elif now < effective_time:
                        continue

                    else:
                        dose.status = "pending"
                        dose.snooze_until = None

            else:
                effective_time = scheduled_time

            # -----------------------------------------
            # CHECK WHETHER DOSE IS DUE
            # -----------------------------------------

            if now < effective_time:
                continue

            medicine_name = (
                dose.medicine.name
                if dose.medicine
                else dose.medicine_name or "your scheduled medicine"
            )

            user = db.query(User).filter(
                User.id == dose.patient_id
            ).first()

            if not user:
                continue

            missed_limit = effective_time + timedelta(
                minutes=MISSED_DOSE_DELAY_MINUTES
            )

            # -----------------------------------------
            # MARK OVERDUE DOSE AS MISSED
            # -----------------------------------------

            if now >= missed_limit:

                dose.status = "missed"
                dose.snooze_until = None

                notification, created = create_notification(
                    db=db,
                    user_id=dose.patient_id,
                    title=f"Missed Dose #{dose.id}",
                    message=(
                        f"Your scheduled dose of {medicine_name} "
                        "is overdue. Please review your dose history."
                    ),
                    notification_type="missed_dose",
                )

                if notification:
                    pending_pushes.append({
                        "notification": notification,
                        "user": user,
                    })

                continue

            # -----------------------------------------
            # CREATE DUE REMINDER
            # -----------------------------------------

            due_reference = scheduled_time.isoformat()

            notification, created = create_notification(
                db=db,
                user_id=dose.patient_id,
                title=f"Dose Reminder #{dose.id} {due_reference}",
                message=(
                    f"Your scheduled dose of {medicine_name} "
                    "is due. Please review your medication schedule."
                ),
                notification_type="dose_reminder",
            )

            if notification:
                pending_pushes.append({
    "notification": notification,
    "user": user,
})

        # Save database changes before push delivery.
        db.commit()

        deliver_push_notifications(db, pending_pushes)

    except Exception as error:

        db.rollback()

        print(
            "PillSync reminder scheduler error:",
            repr(error),
        )

    finally:
        db.close()


# =====================================================
# START SCHEDULER
# =====================================================

def start_scheduler():

    if not scheduler.running:

        scheduler.add_job(
            process_dose_reminders,
            trigger="interval",
            minutes=1,
            id="dose_reminder_checker",
            replace_existing=True,
            max_instances=1,
            coalesce=True,
            misfire_grace_time=60,
        )

        scheduler.start()

        print("PillSync reminder scheduler started.")


# =====================================================
# STOP SCHEDULER
# =====================================================

def stop_scheduler():

    if scheduler.running:
        scheduler.shutdown(wait=False)

        print("PillSync reminder scheduler stopped.")
