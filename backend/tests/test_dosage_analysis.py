from datetime import date, datetime, timezone
from decimal import Decimal

from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.services.dosage_analysis import add_schedule_review_warnings, analyze_dosage


def make_medicine(identifier: int, name: str = "Sample") -> Medicine:
    return Medicine(
        id=identifier,
        patient_id=1,
        medicine_name=name,
        medicine_type="tablet",
        dosage="1 tablet",
        total_quantity=Decimal("20"),
        quantity_unit="tablet",
        quantity_updated_at=datetime.now(timezone.utc),
        frequency="once daily",
        start_date=date.today(),
        is_active=True,
    )


def make_schedule(identifier: int, medicine_id: int, time: str = "08:00") -> MedicationSchedule:
    return MedicationSchedule(
        id=identifier,
        patient_id=1,
        medicine_id=medicine_id,
        dosage_per_dose="2 tablets",
        frequency="once",
        scheduled_times=[time],
        start_date=date.today(),
        end_date=None,
        repeat_type="daily",
        repeat_days=[],
        is_active=True,
    )


def test_analysis_calculates_schedule_use_and_compares_stock() -> None:
    medicine = make_medicine(1)
    result = analyze_dosage(
        medicine,
        [make_schedule(1, 1)],
        available_quantity=Decimal("20"),
    )

    assert result["expected_daily_consumption"] == Decimal("2")
    assert result["consumption_unit"] == "tablet"
    assert result["stock_comparison"] == "comparable"
    assert result["schedules"][0]["prescribed_quantity"] == "2 tablets"


def test_analysis_explains_missing_schedule_and_unit_information() -> None:
    medicine = make_medicine(1)
    medicine.quantity_unit = None
    result = analyze_dosage(medicine, [], available_quantity=None)

    assert result["expected_daily_consumption"] is None
    assert any("No active dosage schedule" in warning for warning in result["warnings"])
    assert any("Stock unit is missing" in warning for warning in result["warnings"])


def test_duplicate_medicines_and_overlapping_times_are_review_only() -> None:
    first = make_medicine(1)
    second = make_medicine(2, " sample ")
    first_schedule = make_schedule(1, 1)
    duplicate_same_medicine_schedule = make_schedule(2, 1)
    second_medicine_schedule = make_schedule(3, 2)
    analyses = {
        item.id: analyze_dosage(
            item,
            [schedule for schedule in (first_schedule, duplicate_same_medicine_schedule, second_medicine_schedule)
             if schedule.medicine_id == item.id],
            available_quantity=Decimal("20"),
        )
        for item in (first, second)
    }

    add_schedule_review_warnings(
        [first, second],
        [first_schedule, duplicate_same_medicine_schedule, second_medicine_schedule],
        analyses,
    )

    assert any("Possible duplicate medicine" in item for item in analyses[1]["potential_conflicts"])
    assert any("possible duplicate dose" in item for item in analyses[1]["potential_conflicts"])
    assert any("not an interaction assessment" in item for item in analyses[2]["potential_conflicts"])
    assert first.dosage == "1 tablet"

