from datetime import date, datetime, time
from typing import Literal, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


class MedicationScheduleCreate(BaseModel):
    medication_id: int = Field(gt=0)

    dosage: str = Field(min_length=1, max_length=100)

    frequency_type: Literal["daily", "selected_days"] = "daily"

    weekdays: list[int] = Field(default_factory=list)

    reminder_time: time

    start_date: date
    end_date: Optional[date] = None

    timezone: str = "Asia/Kolkata"

    instructions: Optional[str] = Field(default=None, max_length=500)

    is_active: bool = True

    @field_validator("weekdays")
    @classmethod
    def validate_weekdays(cls, value):
        if len(value) != len(set(value)):
            raise ValueError("Duplicate weekdays are not allowed.")

        if any(day < 0 or day > 6 for day in value):
            raise ValueError("Weekdays must be between 0 and 6.")

        return sorted(value)

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value):
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("A valid IANA timezone is required.")

        return value

    @model_validator(mode="after")
    def validate_schedule(self):
        if self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("End date cannot be earlier than start date.")

        if self.frequency_type == "selected_days" and not self.weekdays:
            raise ValueError("Select at least one weekday.")

        if self.frequency_type == "daily" and self.weekdays:
            raise ValueError("Daily schedules should not specify weekdays.")

        return self


class MedicationScheduleUpdate(BaseModel):
    dosage: Optional[str] = Field(default=None, min_length=1, max_length=100)

    frequency_type: Optional[Literal["daily", "selected_days"]] = None

    weekdays: list[int] = Field(default_factory=list)

    reminder_time: Optional[time] = None

    start_date: Optional[date] = None
    end_date: Optional[date] = None

    timezone: Optional[str] = None

    instructions: Optional[str] = Field(default=None, max_length=500)

    is_active: Optional[bool] = None

    @field_validator("weekdays")
    @classmethod
    def validate_weekdays(cls, value):
        if value is None:
            return value

        if len(value) != len(set(value)):
            raise ValueError("Duplicate weekdays are not allowed.")

        if any(day < 0 or day > 6 for day in value):
            raise ValueError("Weekdays must be between 0 and 6.")

        return sorted(value)

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value):
        if value is None:
            return value

        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("A valid IANA timezone is required.")

        return value

    @model_validator(mode="after")
    def validate_non_nullable_fields(self):
        non_nullable_fields = (
            "dosage",
            "frequency_type",
            "weekdays",
            "reminder_time",
            "start_date",
            "timezone",
            "is_active",
        )

        for field in non_nullable_fields:
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null.")

        return self


class MedicationScheduleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    medication_id: int
    patient_id: int
    dosage: str
    frequency_type: str
    weekdays: list[int]
    reminder_time: time
    start_date: date
    end_date: Optional[date]
    timezone: str
    instructions: Optional[str]
    is_active: bool
    created_at: datetime
    updated_at: datetime
