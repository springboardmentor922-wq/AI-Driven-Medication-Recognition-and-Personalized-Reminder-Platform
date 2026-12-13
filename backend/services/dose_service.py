
import calendar
from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session

from backend.models import (
    Medication,
    MedicationSchedule,
    MedicationRecurrence,
    MedicationDose,
    DoseStatus
)


def is_recurrence_due(
    recurrence: MedicationRecurrence,
    target_date: date
) -> bool:
    """
    Check whether a medication recurrence is eligible
    on the selected date.
    """

    anchor_date = recurrence.anchor_date

    # No doses before the medication's recurrence start date.
    if target_date < anchor_date:
        return False

    recurrence_type = recurrence.recurrence_type
    interval_value = max(recurrence.interval_value or 1, 1)

    # DAILY
    if recurrence_type == "daily":
        return True

    # WEEKLY
    if recurrence_type == "weekly":

        weekdays = recurrence.weekdays or []

        if target_date.weekday() not in weekdays:
            return False

        anchor_week = anchor_date - timedelta(
            days=anchor_date.weekday()
        )

        target_week = target_date - timedelta(
            days=target_date.weekday()
        )

        week_difference = (
            target_week - anchor_week
        ).days // 7

        return week_difference % interval_value == 0

    # MONTHLY
    if recurrence_type == "monthly":

        month_difference = (
            (target_date.year - anchor_date.year) * 12
            + target_date.month - anchor_date.month
        )

        if month_difference % interval_value != 0:
            return False

        selected_day = recurrence.day_of_month

        if selected_day is None:
            return False

        last_day = calendar.monthrange(
            target_date.year,
            target_date.month
        )[1]

        effective_day = min(selected_day, last_day)

        return target_date.day == effective_day

    # CUSTOM INTERVAL
    if recurrence_type == "interval":

        interval_unit = recurrence.interval_unit

        # Every N days
        if interval_unit == "days":

            day_difference = (
                target_date - anchor_date
            ).days

            return day_difference % interval_value == 0

        # Every N weeks, on the anchor date's weekday
        elif interval_unit == "weeks":

            day_difference = (
                target_date - anchor_date
            ).days

            week_difference = day_difference // 7

            return (
                target_date.weekday() == anchor_date.weekday()
                and week_difference % interval_value == 0
            )

        # Every N months, on the anchor date's day
        elif interval_unit == "months":

            month_difference = (
                (target_date.year - anchor_date.year) * 12
                + target_date.month - anchor_date.month
            )

            if month_difference % interval_value != 0:
                return False

            last_day = calendar.monthrange(
                target_date.year,
                target_date.month
            )[1]

            effective_day = min(anchor_date.day, last_day)

            return target_date.day == effective_day

    # Unknown or invalid recurrence configuration.
    return False


def generate_doses_for_date(
    db: Session,
    patient_id: int,
    target_date: date
):
    """
    Generate pending dose records only for the specified patient
    and date, respecting medication recurrence settings.
    """

    generated_count = 0
    skipped_count = 0

    active_schedules = (
        db.query(
            MedicationSchedule,
            Medication,
            MedicationRecurrence
        )
        .join(
            Medication,
            MedicationSchedule.medication_id == Medication.id
        )
        .outerjoin(
            MedicationRecurrence,
            MedicationRecurrence.medication_id == Medication.id
        )
        .filter(
            Medication.patient_id == patient_id,
            MedicationSchedule.is_active == True,
            Medication.start_date <= target_date
        )
        .all()
    )

    try:

        for schedule, medication, recurrence in active_schedules:

            # Respect medication end date.
            if (
                medication.end_date is not None
                and medication.end_date < target_date
            ):
                continue

            # Preserve daily behavior if a medication has no
            # recurrence record.
            if recurrence is not None:

                if not is_recurrence_due(
                    recurrence,
                    target_date
                ):
                    continue

            scheduled_datetime = datetime.combine(
                target_date,
                schedule.scheduled_time
            )

            # Prevent duplicate dose generation.
            existing_dose = (
                db.query(MedicationDose)
                .filter(
                    MedicationDose.schedule_id == schedule.id,
                    MedicationDose.scheduled_datetime == scheduled_datetime
                )
                .first()
            )

            if existing_dose:
                skipped_count += 1
                continue

            new_dose = MedicationDose(
                medication_id=medication.id,
                patient_id=patient_id,
                schedule_id=schedule.id,
                scheduled_datetime=scheduled_datetime,
                status=DoseStatus.PENDING
            )

            db.add(new_dose)
            generated_count += 1

        db.commit()

    except Exception:
        db.rollback()
        raise

    return {
        "target_date": target_date.isoformat(),
        "generated_count": generated_count,
        "skipped_count": skipped_count,
        "message": "Dose generation completed successfully."
    }
