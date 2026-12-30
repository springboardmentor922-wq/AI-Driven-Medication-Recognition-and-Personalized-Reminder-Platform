from datetime import date, datetime, time
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


MedicationForm = Literal["tablet", "capsule", "liquid", "injection", "cream", "inhaler", "other"]


class MedicationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    dosage: str | None = Field(default=None, max_length=80)
    form: MedicationForm = "tablet"
    instructions: str | None = Field(default=None, max_length=4000)
    start_date: date
    end_date: date | None = None

    @field_validator("name", "dosage", "instructions")
    @classmethod
    def normalize_optional_strings(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None

    @field_validator("name")
    @classmethod
    def reject_blank_name(cls, value: str | None) -> str:
        if value is None or not value:
            raise ValueError("Medication name cannot be blank.")
        return value

    @model_validator(mode="after")
    def validate_dates(self) -> "MedicationCreate":
        if self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("End date cannot be before start date.")
        return self


class MedicationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    dosage: str | None = Field(default=None, max_length=80)
    form: MedicationForm | None = None
    instructions: str | None = Field(default=None, max_length=4000)
    start_date: date | None = None
    end_date: date | None = None
    is_active: bool | None = None

    @model_validator(mode="after")
    def validate_dates(self) -> "MedicationUpdate":
        if self.start_date is not None and self.end_date is not None:
            if self.end_date < self.start_date:
                raise ValueError("End date cannot be before start date.")
        return self


class MedicationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    patient_id: UUID
    name: str
    dosage: str | None
    form: str
    instructions: str | None
    start_date: date
    end_date: date | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class MedicationReminderCreate(BaseModel):
    scheduled_time: time
    timezone_name: str = Field(default="UTC", min_length=1, max_length=50)
    days_of_week: list[int] = Field(min_length=1, max_length=7)

    @field_validator("timezone_name")
    @classmethod
    def normalize_timezone(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Timezone cannot be blank.")
        return normalized

    @field_validator("days_of_week")
    @classmethod
    def validate_days(cls, value: list[int]) -> list[int]:
        if len(set(value)) != len(value):
            raise ValueError("Days of week cannot contain duplicates.")
        if any(day not in range(1, 8) for day in value):
            raise ValueError("Days of week must use ISO values from 1 to 7.")
        return sorted(value)


class MedicationReminderUpdate(BaseModel):
    scheduled_time: time | None = None
    timezone_name: str | None = Field(default=None, min_length=1, max_length=50)
    days_of_week: list[int] | None = Field(default=None, min_length=1, max_length=7)
    is_active: bool | None = None

    @field_validator("days_of_week")
    @classmethod
    def validate_days(cls, value: list[int] | None) -> list[int] | None:
        if value is None:
            return None
        if len(set(value)) != len(value):
            raise ValueError("Days of week cannot contain duplicates.")
        if any(day not in range(1, 8) for day in value):
            raise ValueError("Days of week must use ISO values from 1 to 7.")
        return sorted(value)


class MedicationReminderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    medication_id: UUID
    patient_id: UUID
    scheduled_time: time
    timezone_name: str
    days_of_week: list[int]
    is_active: bool
    created_at: datetime
