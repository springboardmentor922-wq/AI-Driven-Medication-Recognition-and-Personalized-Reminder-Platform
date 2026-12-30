import pytest
from pydantic import ValidationError

from app.schemas.medication_dose_reminders import (
    MedicationDoseReminderSnooze,
)


@pytest.mark.parametrize("minutes", [10, 15])
def test_snooze_schema_accepts_configured_intervals(minutes: int) -> None:
    assert MedicationDoseReminderSnooze(minutes=minutes).minutes == minutes


def test_snooze_schema_defaults_and_rejects_unsupported_intervals() -> None:
    assert MedicationDoseReminderSnooze().minutes == 10
    with pytest.raises(ValidationError):
        MedicationDoseReminderSnooze(minutes=12)
