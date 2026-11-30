from datetime import date, datetime, timedelta
from django.utils import timezone

from apps.caregivers.models import CaregiverAssignment
from apps.medicines.models import Medicine
from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.schedules.models import DoseRecord, MedicationSchedule

# Caregiver reminder becomes eligible 5 minutes after scheduled dose time
CAREGIVER_REMINDER_DELAY_MINUTES = 5
# Pending dose transitions to missed after configured cutoff (120 min after scheduled time, or prior day)
MISSED_CUTOFF_MINUTES = 120


def _schedule_applies_on_date(schedule: MedicationSchedule, target_date: date) -> bool:
    if not schedule.is_active:
        return False
    if schedule.medicine.status != Medicine.ACTIVE:
        return False
    if schedule.frequency == MedicationSchedule.AS_NEEDED:
        return False
    if target_date < schedule.start_date:
        return False
    if schedule.end_date and target_date > schedule.end_date:
        return False
    if schedule.medicine.start_date and target_date < schedule.medicine.start_date:
        return False
    if schedule.medicine.end_date and target_date > schedule.medicine.end_date:
        return False

    if schedule.frequency == MedicationSchedule.ALTERNATE_DAYS:
        return (target_date - schedule.start_date).days % 2 == 0
    if schedule.frequency == MedicationSchedule.WEEKLY:
        return target_date.weekday() == schedule.start_date.weekday()
    return True


def _make_scheduled_datetime(target_date: date, scheduled_time) -> datetime:
    naive = datetime.combine(target_date, scheduled_time)
    tz = timezone.get_current_timezone()
    return timezone.make_aware(naive, tz)


def ensure_dose_records_for_patient(patient, target_date: date) -> None:
    """Create missing DoseRecord entries for active schedules on target_date without duplicating."""
    schedules = MedicationSchedule.objects.filter(
        medicine__patient=patient,
        medicine__status=Medicine.ACTIVE,
        is_active=True,
    ).select_related("medicine")

    for sched in schedules:
        if not _schedule_applies_on_date(sched, target_date):
            continue
        scheduled_dt = _make_scheduled_datetime(target_date, sched.scheduled_time)
        DoseRecord.objects.get_or_create(
            schedule=sched,
            scheduled_for=target_date,
            defaults={
                "scheduled_datetime": scheduled_dt,
                "status": DoseRecord.PENDING,
            },
        )


def sync_dose_statuses_and_alerts(patient) -> None:
    """
    1. Trigger 5-minute pending-dose caregiver notifications (without marking dose missed).
    2. Transition doses past the missed-cutoff window to 'missed' and notify patient/caregivers.
    """
    now = timezone.localtime()
    today = now.date()
    ensure_dose_records_for_patient(patient, today)

    pending_doses = DoseRecord.objects.filter(
        schedule__medicine__patient=patient,
        status=DoseRecord.PENDING,
    ).select_related("schedule__medicine")

    assignments = list(
        CaregiverAssignment.objects.filter(
            patient=patient,
            status=CaregiverAssignment.ACTIVE,
        ).select_related("caregiver__user", "caregiver")
    )

    for dose in pending_doses:
        reminder_threshold = dose.scheduled_datetime + timedelta(minutes=CAREGIVER_REMINDER_DELAY_MINUTES)
        cutoff_threshold = dose.scheduled_datetime + timedelta(minutes=MISSED_CUTOFF_MINUTES)

        is_past_day = dose.scheduled_for < today
        if is_past_day or now >= cutoff_threshold:
            dose.status = DoseRecord.MISSED
            dose.save(update_fields=["status"])
            med_name = dose.schedule.medicine.medicine_name
            time_str = timezone.localtime(dose.scheduled_datetime).strftime("%I:%M %p")
            if getattr(patient, "missed_dose_alerts", True):
                create_notification(
                    user=patient.user,
                    notification_type=Notification.MISSED_DOSE,
                    message=f"Missed dose: {med_name} scheduled at {time_str} on {dose.scheduled_for}.",
                    related_url="/patient/schedule",
                    dedupe_key=f"missed_dose_{dose.id}",
                )
            for assignment in assignments:
                if getattr(assignment.caregiver, "missed_dose_alerts", True):
                    create_notification(
                        user=assignment.caregiver.user,
                        notification_type=Notification.MISSED_DOSE,
                        message=(
                            f"Missed dose for {patient.user.name}: {med_name} "
                            f"scheduled at {time_str} on {dose.scheduled_for}."
                        ),
                        related_url="/caregiver/schedule",
                        dedupe_key=f"missed_dose_{dose.id}_cg_{assignment.caregiver_id}",
                    )
        elif now >= reminder_threshold:
            med_name = dose.schedule.medicine.medicine_name
            time_str = timezone.localtime(dose.scheduled_datetime).strftime("%I:%M %p")
            for assignment in assignments:
                if getattr(assignment.caregiver, "missed_dose_alerts", True):
                    create_notification(
                        user=assignment.caregiver.user,
                        notification_type=Notification.PENDING_REMINDER,
                        message=(
                            f"Reminder available: {patient.user.name}'s {med_name} dose ({time_str}) "
                            f"has been pending for over 5 minutes."
                        ),
                        related_url="/caregiver/schedule",
                        dedupe_key=f"pending_5m_{dose.id}_cg_{assignment.caregiver_id}",
                    )
