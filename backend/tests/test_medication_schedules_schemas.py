from datetime import date, time

import pytest
from pydantic import ValidationError

from app.models.medication_schedule import MedicationSchedule
from app.schemas.medication_schedules import (
    MedicationScheduleCreate,
    MedicationScheduleResponse,
    MedicationScheduleUpdate,
)


def test_schedule_create_normalizes_time_and_repeat_values() -> None:
    schedule = MedicationScheduleCreate(
        medicine_id=7,
        dosage_per_dose=" 1 tablet ",
        frequency="three_times_daily",
        scheduled_times=["08:00", "14:00", "21:00"],
        start_date=date(2026, 12, 1),
        repeat_type="selected_days",
        repeat_days=["monday", "wednesday", "friday"],
    )

    assert schedule.dosage_per_dose == "1 tablet"
    assert schedule.scheduled_times == [
        time(8, 0),
        time(14, 0),
        time(21, 0),
    ]
    assert schedule.repeat_days == ["monday", "wednesday", "friday"]


@pytest.mark.parametrize(
    "values",
    [
        {
            "frequency": "twice",
            "scheduled_times": ["08:00"],
        },
        {
            "repeat_type": "selected_days",
            "repeat_days": [],
        },
        {
            "repeat_type": "daily",
            "repeat_days": ["monday"],
        },
        {
            "frequency": "custom",
            "scheduled_times": ["08:00", "08:00"],
        },
    ],
)
def test_schedule_create_rejects_inconsistent_values(values) -> None:
    payload = {
        "medicine_id": 7,
        "dosage_per_dose": "1 tablet",
        "frequency": "once",
        "scheduled_times": ["08:00"],
        "start_date": "2026-12-01",
        "repeat_type": "daily",
        "repeat_days": [],
    }
    payload.update(values)

    with pytest.raises(ValidationError):
        MedicationScheduleCreate.model_validate(payload)


def test_schedule_update_and_response_validate_stored_time_strings() -> None:
    update = MedicationScheduleUpdate(
        scheduled_times=["08:00", "20:00"],
        frequency="twice",
    )
    assert update.scheduled_times == [time(8, 0), time(20, 0)]

    schedule = MedicationSchedule(
        id=1,
        patient_id=2,
        medicine_id=7,
        dosage_per_dose="1 tablet",
        frequency="twice",
        scheduled_times=["08:00:00", "20:00:00"],
        start_date=date(2026, 12, 1),
        end_date=None,
        repeat_type="daily",
        repeat_days=[],
        is_active=True,
    )
    response = MedicationScheduleResponse.model_validate(schedule)
    assert response.scheduled_times == [time(8, 0), time(20, 0)]
