from datetime import date, time
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    PositiveInt,
    field_validator,
    model_validator,
)

Frequency = Literal["once", "twice", "three_times_daily", "custom"]
RepeatType = Literal["daily", "selected_days"]
Weekday = Literal[
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
]

_FREQUENCY_COUNTS = {
    "once": 1,
    "twice": 2,
    "three_times_daily": 3,
}


def _validate_times(value: list[time]) -> list[time]:
    if not value:
        raise ValueError("Provide at least one scheduled time.")
    if len(set(value)) != len(value):
        raise ValueError("Scheduled times must not contain duplicates.")
    if any(item.tzinfo is not None and item.utcoffset() is not None for item in value):
        raise ValueError("Scheduled times must be local times without a timezone.")
    return value


def _validate_repeat_pattern(
    repeat_type: RepeatType | None,
    repeat_days: list[Weekday] | None,
) -> None:
    if repeat_type == "daily" and repeat_days:
        raise ValueError("Repeat days must be empty for a daily schedule.")
    if repeat_type == "selected_days" and repeat_days is not None and not repeat_days:
        raise ValueError("Select at least one day for a selected-days schedule.")
    if repeat_days is not None and len(set(repeat_days)) != len(repeat_days):
        raise ValueError("Repeat days must not contain duplicates.")


def _validate_frequency_times(
    frequency: Frequency | None,
    scheduled_times: list[time] | None,
) -> None:
    if (
        frequency in _FREQUENCY_COUNTS
        and scheduled_times is not None
        and len(scheduled_times) != _FREQUENCY_COUNTS[frequency]
    ):
        raise ValueError(
            f"{frequency} frequency requires "
            f"{_FREQUENCY_COUNTS[frequency]} scheduled time(s)."
        )


class MedicationScheduleCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    medicine_id: PositiveInt
    dosage_per_dose: str = Field(min_length=1, max_length=100)
    frequency: Frequency
    scheduled_times: list[time] = Field(min_length=1)
    start_date: date
    end_date: date | None = None
    repeat_type: RepeatType = "daily"
    repeat_days: list[Weekday] = Field(default_factory=list)
    food_instructions: str | None = Field(default=None, max_length=300)
    is_active: bool = True

    @field_validator("dosage_per_dose")
    @classmethod
    def normalize_dosage(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Dosage per dose cannot be blank.")
        return normalized

    @field_validator("scheduled_times")
    @classmethod
    def validate_scheduled_times(cls, value: list[time]) -> list[time]:
        return _validate_times(value)

    @field_validator("repeat_days")
    @classmethod
    def validate_repeat_days(cls, value: list[Weekday]) -> list[Weekday]:
        if len(set(value)) != len(value):
            raise ValueError("Repeat days must not contain duplicates.")
        return value

    @model_validator(mode="after")
    def validate_schedule(self) -> "MedicationScheduleCreate":
        if self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("End date must be on or after start date.")
        _validate_repeat_pattern(self.repeat_type, self.repeat_days)
        _validate_frequency_times(self.frequency, self.scheduled_times)
        return self


class MedicationScheduleUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    medicine_id: PositiveInt | None = None
    dosage_per_dose: str | None = Field(default=None, min_length=1, max_length=100)
    frequency: Frequency | None = None
    scheduled_times: list[time] | None = Field(default=None, min_length=1)
    start_date: date | None = None
    end_date: date | None = None
    repeat_type: RepeatType | None = None
    repeat_days: list[Weekday] | None = None
    food_instructions: str | None = Field(default=None, max_length=300)
    is_active: bool | None = None

    @field_validator(
        "medicine_id",
        "dosage_per_dose",
        "frequency",
        "scheduled_times",
        "start_date",
        "repeat_type",
        "repeat_days",
        "is_active",
        mode="before",
    )
    @classmethod
    def reject_null_for_non_nullable_fields(cls, value: object) -> object:
        if value is None:
            raise ValueError("This field cannot be null.")
        return value

    @field_validator("dosage_per_dose")
    @classmethod
    def normalize_dosage(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            raise ValueError("Dosage per dose cannot be blank.")
        return normalized

    @field_validator("scheduled_times")
    @classmethod
    def validate_scheduled_times(
        cls,
        value: list[time] | None,
    ) -> list[time] | None:
        return _validate_times(value) if value is not None else None

    @field_validator("repeat_days")
    @classmethod
    def validate_repeat_days(
        cls,
        value: list[Weekday] | None,
    ) -> list[Weekday] | None:
        if value is not None and len(set(value)) != len(value):
            raise ValueError("Repeat days must not contain duplicates.")
        return value

    @model_validator(mode="after")
    def validate_schedule(self) -> "MedicationScheduleUpdate":
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date < self.start_date
        ):
            raise ValueError("End date must be on or after start date.")
        _validate_repeat_pattern(self.repeat_type, self.repeat_days)
        _validate_frequency_times(self.frequency, self.scheduled_times)
        return self


class MedicationScheduleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    medicine_id: int
    dosage_per_dose: str
    frequency: Frequency
    scheduled_times: list[time]
    start_date: date
    end_date: date | None
    repeat_type: RepeatType
    repeat_days: list[Weekday]
    food_instructions: str | None
    is_active: bool
