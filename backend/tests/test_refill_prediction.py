from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from app.models.medication_history import MedicationHistory
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.services.refill_prediction import predict_medicine_refill


def medicine(*, quantity="10", unit="tablet", active=True, now=None):
    now = now or datetime.now(timezone.utc)
    return Medicine(
        id=1,
        patient_id=1,
        medicine_name="Test medicine",
        medicine_type="tablet",
        dosage="10 mg",
        total_quantity=Decimal(quantity),
        quantity_unit=unit,
        quantity_updated_at=now - timedelta(days=1),
        frequency="once daily",
        start_date=now.date(),
        is_active=active,
    )


def schedule(*, dose="2 tablets", days=None, now=None):
    now = now or datetime.now(timezone.utc)
    repeat_type = "selected_days" if days is not None else "daily"
    return MedicationSchedule(
        id=1,
        patient_id=1,
        medicine_id=1,
        dosage_per_dose=dose,
        frequency="once",
        scheduled_times=["08:00"],
        start_date=now.date() - timedelta(days=1),
        end_date=None,
        repeat_type=repeat_type,
        repeat_days=days or [],
        is_active=True,
    )


def history(status, dose="2 tablets", *, when=None, now=None):
    now = now or datetime.now(timezone.utc)
    return MedicationHistory(
        id=1,
        patient_id=1,
        medicine_id=1,
        schedule_id=1,
        reminder_id=1,
        scheduled_at=when or now - timedelta(hours=1),
        medicine_name="Test medicine",
        dosage_snapshot=dose,
        status=status,
        action_at=now - timedelta(minutes=1),
    )


def test_only_confirmed_taken_doses_reduce_available_stock() -> None:
    now = datetime.now(timezone.utc)
    result = predict_medicine_refill(
        medicine(quantity="10", now=now),
        [schedule(now=now)],
        [
            history("taken", now=now),
            history("missed", now=now),
            history("pending", now=now),
        ],
        now=now,
    )

    assert result["confirmed_consumed_quantity"] == Decimal("2")
    assert result["missed_doses_since_quantity_update"] == 1
    assert result["available_quantity"] == Decimal("8")
    assert result["estimated_daily_consumption"] == Decimal("2")
    assert result["remaining_days"] == 4.0
    assert result["refill_status"] == "running_low"


def test_selected_days_are_used_for_average_daily_consumption() -> None:
    now = datetime.now(timezone.utc)
    result = predict_medicine_refill(
        medicine(quantity="14", unit="ml", now=now),
        [schedule(dose="2 ml", days=["monday", "wednesday", "friday"], now=now)],
        [],
        now=now,
    )

    assert result["estimated_daily_consumption"] == Decimal(6) / Decimal(7)
    assert abs(float(result["remaining_days"]) - 14 / (6 / 7)) < 1e-9
    assert result["refill_status"] == "sufficient_stock"


def test_zero_estimated_stock_is_reported_as_out_of_stock() -> None:
    now = datetime.now(timezone.utc)
    result = predict_medicine_refill(
        medicine(quantity="2", now=now),
        [schedule(dose="2 tablets", now=now)],
        [history("taken", dose="2 tablets", now=now)],
        now=now,
    )

    assert result["available_quantity"] == Decimal("0")
    assert result["remaining_days"] == 0.0
    assert result["estimated_depletion_date"] == now.astimezone().date()
    assert result["refill_status"] == "out_of_stock"


def test_missing_or_incompatible_units_do_not_create_a_prediction() -> None:
    now = datetime.now(timezone.utc)
    no_unit = predict_medicine_refill(
        medicine(unit=None, now=now), [schedule(now=now)], [], now=now
    )
    mismatch = predict_medicine_refill(
        medicine(unit="ml", now=now), [schedule(now=now)], [], now=now
    )

    assert no_unit["refill_status"] == "unavailable"
    assert no_unit["available_quantity"] is None
    assert mismatch["refill_status"] == "unavailable"
    assert mismatch["estimated_depletion_date"] is None


def test_discontinued_medicine_has_no_future_depletion_prediction() -> None:
    now = datetime.now(timezone.utc)
    result = predict_medicine_refill(
        medicine(active=False, now=now), [schedule(now=now)], [], now=now
    )

    assert result["refill_status"] == "discontinued"
    assert result["remaining_days"] is None
    assert result["estimated_depletion_date"] is None
