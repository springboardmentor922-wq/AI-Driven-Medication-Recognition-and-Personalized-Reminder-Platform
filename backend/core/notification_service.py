
import logging

from django.conf import settings
from django.core.mail import send_mail
from django.db import IntegrityError, transaction

from .firebase_service import send_push_to_user
from .models import (
    CaregiverAssignment,
    NotificationEvent,
    PlatformNotificationSettings,
)

logger = logging.getLogger(__name__)


# Map each notification type to its Admin-controlled category flag.
NOTIFICATION_CATEGORY_FLAGS = {
    "medicine_reminder": "medicine_reminders_enabled",
    "missed_dose": "missed_dose_enabled",
    "snoozed_reminder": "snoozed_reminders_enabled",
    "dose_taken": "dose_status_updates_enabled",
    "dose_skipped": "dose_status_updates_enabled",
    "caregiver_alert": "caregiver_alerts_enabled",
    "low_stock": "low_stock_alerts_enabled",
    "refill_reminder": "refill_reminders_enabled",
    "schedule_update": "schedule_updates_enabled",
}


def get_platform_notification_settings():
    """
    Return the global notification settings.

    If the singleton record does not exist, return None.
    Model defaults are treated as enabled in that case.
    """
    try:
        return PlatformNotificationSettings.objects.filter(pk=1).first()
    except Exception:
        logger.exception("Could not retrieve platform notification settings.")
        return None


def is_notification_category_enabled(notification_type, settings_obj=None):
    """
    Check whether the Admin has enabled this notification category.
    """
    flag_name = NOTIFICATION_CATEGORY_FLAGS.get(notification_type)

    # Unknown categories retain the existing default behaviour.
    if not flag_name:
        return True

    if settings_obj is None:
        settings_obj = get_platform_notification_settings()

    # Missing settings record: preserve the model's enabled defaults.
    if settings_obj is None:
        return True

    return bool(getattr(settings_obj, flag_name, True))


def create_notification_event(
    user,
    notification_type,
    title,
    message,
    data=None,
    related_dose=None,
    dedupe_key=None,
):
    """
    Create an in-app notification when its category is enabled.

    Email and push delivery are independently controlled by the
    global Admin settings. Existing deduplication behaviour is preserved.
    """
    settings_obj = get_platform_notification_settings()

    # A disabled category prevents creation of the event itself.
    if not is_notification_category_enabled(
        notification_type,
        settings_obj,
    ):
        logger.info(
            "Notification suppressed because category is disabled: %s",
            notification_type,
        )
        return None, False

    notification_data = data or {}

    defaults = {
        "title": title,
        "message": message,
        "data": notification_data,
        "related_dose": related_dose,
    }

    try:
        if dedupe_key:
            event, created = NotificationEvent.objects.get_or_create(
                dedupe_key=dedupe_key,
                defaults={
                    "user": user,
                    "notification_type": notification_type,
                    **defaults,
                },
            )
        else:
            event = NotificationEvent.objects.create(
                user=user,
                notification_type=notification_type,
                **defaults,
            )
            created = True

    except IntegrityError:
        if not dedupe_key:
            raise

        event = NotificationEvent.objects.get(
            dedupe_key=dedupe_key
        )
        created = False

    if created:
        def send_after_commit():
            # Read the latest settings at dispatch time, not just
            # the values that existed when the event was created.
            current_settings = get_platform_notification_settings()

            if not is_notification_category_enabled(
                notification_type,
                current_settings,
            ):
                logger.info(
                    "Notification delivery suppressed; category is now disabled: %s",
                    notification_type,
                )
                return

            email_enabled = (
                current_settings.email_enabled
                if current_settings is not None
                else True
            )

            push_enabled = (
                current_settings.push_enabled
                if current_settings is not None
                else True
            )

            # Email delivery
            if email_enabled and user.email:
                try:
                    if getattr(settings, "EMAIL_HOST_USER", ""):
                        send_mail(
                            subject=title,
                            message=message,
                            from_email=settings.DEFAULT_FROM_EMAIL,
                            recipient_list=[user.email],
                            fail_silently=False,
                        )
                except Exception:
                    logger.exception(
                        "Email notification failed for user %s.",
                        user.pk,
                    )

            # Push delivery
            if push_enabled:
                try:
                    send_push_to_user(
                        user,
                        title,
                        message,
                        notification_data,
                    )
                except Exception:
                    logger.exception(
                        "Push notification failed for user %s.",
                        user.pk,
                    )

        transaction.on_commit(send_after_commit)

    return event, created


def notify_patient_and_active_caregivers(
    patient_user,
    notification_type,
    title,
    message,
    data=None,
    related_dose=None,
):
    """
    Notify the patient and all currently active caregivers.
    """
    recipients = [patient_user]

    assignments = CaregiverAssignment.objects.filter(
        patient__user=patient_user,
        status="active",
    ).select_related("caregiver__user")

    for assignment in assignments:
        caregiver_user = assignment.caregiver.user

        if caregiver_user not in recipients:
            recipients.append(caregiver_user)

    created_events = []

    for recipient in recipients:
        event, created = create_notification_event(
            user=recipient,
            notification_type=notification_type,
            title=title,
            message=message,
            data=data,
            related_dose=related_dose,
            dedupe_key=(
                f"dose:{related_dose.id}:"
                f"{notification_type}:user:{recipient.id}"
                if related_dose
                else None
            ),
        )

        if created and event:
            created_events.append(event)

    return created_events


def notify_dose_reminder(dose):
    medicine = dose.schedule.medicine
    patient_user = medicine.owner

    return notify_patient_and_active_caregivers(
        patient_user=patient_user,
        notification_type="medicine_reminder",
        title="Medicine Reminder",
        message=(
            f"It's time to take {medicine.name}."
        ),
        data={
            "dose_id": dose.id,
            "medicine_id": medicine.id,
            "medicine_name": medicine.name,
            "due_at": dose.due_at.isoformat(),
        },
        related_dose=dose,
    )


def notify_dose_missed(dose):
    medicine = dose.schedule.medicine
    patient_user = medicine.owner

    return notify_patient_and_active_caregivers(
        patient_user=patient_user,
        notification_type="missed_dose",
        title="Missed Medicine Dose",
        message=(
            f"The scheduled dose of {medicine.name} "
            "has been marked as missed."
        ),
        data={
            "dose_id": dose.id,
            "medicine_id": medicine.id,
            "medicine_name": medicine.name,
            "due_at": dose.due_at.isoformat(),
        },
        related_dose=dose,
    )


def notify_snoozed_dose(dose):
    medicine = dose.schedule.medicine
    patient_user = medicine.owner

    return notify_patient_and_active_caregivers(
        patient_user=patient_user,
        notification_type="snoozed_reminder",
        title="Medicine Reminder Snoozed",
        message=(
            f"The reminder for {medicine.name} "
            "has been snoozed."
        ),
        data={
            "dose_id": dose.id,
            "medicine_id": medicine.id,
            "medicine_name": medicine.name,
            "snooze_count": dose.snooze_count,
            "snoozed_until": (
                dose.snoozed_until.isoformat()
                if dose.snoozed_until
                else None
            ),
        },
        related_dose=dose,
    )


def notify_dose_status_change(dose):
    medicine = dose.schedule.medicine
    patient_user = medicine.owner

    if dose.status == "taken":
        notification_type = "dose_taken"
        title = "Medicine Taken"
        message = f"{medicine.name} has been marked as taken."

    elif dose.status == "skipped":
        notification_type = "dose_skipped"
        title = "Medicine Dose Skipped"
        message = f"The scheduled dose of {medicine.name} was skipped."

    else:
        return []

    return notify_patient_and_active_caregivers(
        patient_user=patient_user,
        notification_type=notification_type,
        title=title,
        message=message,
        data={
            "dose_id": dose.id,
            "medicine_id": medicine.id,
            "medicine_name": medicine.name,
            "status": dose.status,
            "due_at": dose.due_at.isoformat(),
        },
        related_dose=dose,
    )


def notify_patient_and_active_caregivers_about_medicine(
    medicine,
    notification_type,
    title,
    message,
    data=None,
    dedupe_reference=None,
):
    """
    Notify a patient and active caregivers about a medicine-level event,
    such as low stock or a refill reminder.
    """
    patient_user = medicine.owner
    recipients = [patient_user]

    assignments = CaregiverAssignment.objects.filter(
        patient__user=patient_user,
        status="active",
    ).select_related("caregiver__user")

    for assignment in assignments:
        caregiver_user = assignment.caregiver.user

        if caregiver_user not in recipients:
            recipients.append(caregiver_user)

    created_events = []

    for recipient in recipients:
        dedupe_key = None

        if dedupe_reference is not None:
            dedupe_key = (
                f"medicine:{medicine.id}:"
                f"{notification_type}:"
                f"{dedupe_reference}:"
                f"user:{recipient.id}"
            )

        event, created = create_notification_event(
            user=recipient,
            notification_type=notification_type,
            title=title,
            message=message,
            data=data,
            dedupe_key=dedupe_key,
        )

        if created and event:
            created_events.append(event)

    return created_events
