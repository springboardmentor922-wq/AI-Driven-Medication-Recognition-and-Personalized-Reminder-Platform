from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Iterable

from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.services.refill_prediction import normalize_unit, parse_dose


def _days(schedule: MedicationSchedule) -> set[str]:
    if schedule.repeat_type == "daily":
        return {"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"}
    return set(schedule.repeat_days or [])


def _overlapping_dates(first: MedicationSchedule, second: MedicationSchedule) -> bool:
    first_end = first.end_date or date.max
    second_end = second.end_date or date.max
    return max(first.start_date, second.start_date, date.today()) <= min(first_end, second_end)


def analyze_dosage(
    medicine: Medicine,
    schedules: Iterable[MedicationSchedule],
    *,
    available_quantity: Decimal | None,
    now: datetime | None = None,
) -> dict[str, object]:
    current = now or datetime.now(timezone.utc)
    today = current.astimezone().date()
    medicine_schedules = [schedule for schedule in schedules if schedule.medicine_id == medicine.id]
    warnings: list[str] = []
    schedule_rows: list[dict[str, object]] = []
    daily_by_unit: dict[str, Decimal] = {}
    applicable_schedule_count = 0

    if not medicine.is_active:
        warnings.append("Medicine is discontinued; no future consumption is projected.")
    elif not medicine_schedules or not any(schedule.is_active for schedule in medicine_schedules):
        warnings.append("No active dosage schedule is recorded. Expected daily use cannot be calculated.")

    if medicine.quantity_unit is None:
        warnings.append("Stock unit is missing; available stock cannot be compared with prescribed use.")
    if not medicine.dosage.strip():
        warnings.append("Medicine dosage details are missing.")

    for schedule in medicine_schedules:
        row_warnings: list[str] = []
        parsed = parse_dose(schedule.dosage_per_dose)
        active_today = (
            medicine.is_active and schedule.is_active and schedule.start_date <= today
            and (schedule.end_date is None or schedule.end_date >= today)
            and bool(_days(schedule))
        )
        expected: Decimal | None = None
        dose_unit = parsed[1] if parsed else None
        if parsed is None:
            row_warnings.append("Dosage amount or unit is missing or not understood; no estimate was made.")
        elif not schedule.scheduled_times:
            row_warnings.append("Scheduled timing is missing; expected daily use cannot be calculated.")
        elif active_today:
            expected = parsed[0] * Decimal(len(schedule.scheduled_times)) * Decimal(len(_days(schedule))) / Decimal(7)
            daily_by_unit[dose_unit] = daily_by_unit.get(dose_unit, Decimal(0)) + expected

        if active_today:
            applicable_schedule_count += 1
        if active_today and dose_unit and normalize_unit(medicine.quantity_unit) != dose_unit:
            row_warnings.append("Schedule dose unit does not match the recorded stock unit; stock comparison is unavailable.")
        for warning in row_warnings:
            warnings.append(f"Schedule {schedule.id}: {warning}")
        schedule_rows.append({
            "schedule_id": schedule.id,
            "prescribed_quantity": schedule.dosage_per_dose,
            "frequency": schedule.frequency,
            "scheduled_times": list(schedule.scheduled_times or []),
            "repeat_type": schedule.repeat_type,
            "repeat_days": list(schedule.repeat_days or []),
            "is_active": schedule.is_active,
            "applies_today": active_today,
            "expected_daily_consumption": expected,
            "consumption_unit": dose_unit,
            "warnings": row_warnings,
        })

    if (
        medicine.is_active
        and medicine_schedules
        and any(schedule.is_active for schedule in medicine_schedules)
        and applicable_schedule_count == 0
    ):
        warnings.append("No active schedule applies today; expected daily use cannot be calculated.")

    if len(daily_by_unit) > 1:
        warnings.append("Active schedules use different dose units; total expected daily consumption cannot be combined.")
    expected_daily = next(iter(daily_by_unit.values())) if len(daily_by_unit) == 1 else None
    expected_unit = next(iter(daily_by_unit.keys())) if len(daily_by_unit) == 1 else None
    stock_comparison = "unavailable"
    if available_quantity is not None and expected_daily is not None and expected_unit == normalize_unit(medicine.quantity_unit):
        stock_comparison = "no_scheduled_consumption" if expected_daily <= 0 else "comparable"
    elif available_quantity is not None and expected_daily is not None:
        warnings.append("Expected use and stock use different units; the stock comparison is unavailable.")

    duplicates: list[str] = []
    if expected_daily is not None and expected_daily > 0 and available_quantity is not None and stock_comparison == "comparable":
        if available_quantity < expected_daily:
            warnings.append("Available stock is less than one estimated day of scheduled use.")
        elif available_quantity < expected_daily * Decimal(8):
            warnings.append("Available stock is estimated to cover 7 days or less at the recorded schedule.")

    return {
        "prescribed_dosage": medicine.dosage,
        "expected_daily_consumption": expected_daily,
        "consumption_unit": expected_unit,
        "stock_comparison": stock_comparison,
        "schedules": schedule_rows,
        "warnings": warnings,
        "potential_conflicts": duplicates,
    }


def add_schedule_review_warnings(
    medicines: Iterable[Medicine],
    schedules: Iterable[MedicationSchedule],
    analyses: dict[int, dict[str, object]],
) -> None:
    medicine_list = list(medicines)
    schedule_list = list(schedules)
    names: dict[str, list[Medicine]] = {}
    for medicine in medicine_list:
        if medicine.is_active:
            names.setdefault(" ".join(medicine.medicine_name.casefold().split()), []).append(medicine)
    for matching in names.values():
        if len(matching) > 1:
            ids = ", ".join(str(item.id) for item in matching)
            for medicine in matching:
                analyses[medicine.id]["potential_conflicts"].append(
                    f"Possible duplicate medicine entry (records {ids}); review before changing anything."
                )

    active_medicine_ids = {item.id for item in medicine_list if item.is_active}
    for index, first in enumerate(schedule_list):
        if not first.is_active or first.medicine_id not in active_medicine_ids:
            continue
        for second in schedule_list[index + 1:]:
            if not second.is_active or second.medicine_id not in active_medicine_ids:
                continue
            if not _overlapping_dates(first, second) or not (_days(first) & _days(second)):
                continue
            shared_times = set(first.scheduled_times or []) & set(second.scheduled_times or [])
            if not shared_times:
                continue
            time_text = ", ".join(sorted(str(value) for value in shared_times))
            if first.medicine_id == second.medicine_id:
                warning = (
                    f"Two active schedules for this medicine overlap at {time_text}; "
                    "review for a possible duplicate dose. No schedule was changed."
                )
                analyses[first.medicine_id]["potential_conflicts"].append(warning)
                continue
            warning = (
                f"Another medicine is scheduled at {time_text}; review timing with your care team. "
                "This is a timing overlap only, not an interaction assessment."
            )
            analyses[first.medicine_id]["potential_conflicts"].append(warning)
            analyses[second.medicine_id]["potential_conflicts"].append(warning)
