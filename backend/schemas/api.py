from datetime import date, datetime, time
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    role: Literal["patient", "caregiver"]

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Full name cannot be blank")
        return value


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ConditionInput(BaseModel):
    condition_name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("condition_name")
    @classmethod
    def clean_condition_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Condition name cannot be blank")
        return value


class PatientUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    email: EmailStr | None = None
    date_of_birth: date | None = None
    contact_number: str | None = Field(default=None, max_length=32)
    health_conditions: list[ConditionInput] | None = None

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("Full name cannot be blank")
        return value.strip() if value is not None else None

    @field_validator("contact_number")
    @classmethod
    def clean_contact_number(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None

    @model_validator(mode="after")
    def validate_birth_date(self) -> "PatientUpdate":
        if self.date_of_birth and self.date_of_birth > date.today():
            raise ValueError("Date of birth cannot be in the future")
        return self


class CaregiverUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    email: EmailStr | None = None
    contact_number: str | None = Field(default=None, max_length=32)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("Full name cannot be blank")
        return value.strip() if value is not None else None

    @field_validator("contact_number")
    @classmethod
    def clean_contact_number(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None


class AdminUserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    email: EmailStr | None = None
    is_active: bool | None = None
    role: Literal["patient", "caregiver", "admin"] | None = None

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("Full name cannot be blank")
        return value.strip() if value is not None else None


class AssignmentCreate(BaseModel):
    caregiver_id: UUID
    patient_id: UUID


class AssignmentUpdate(BaseModel):
    caregiver_id: UUID


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: UUID
    full_name: str
    email: EmailStr
    role: str
    is_active: bool
    created_at: datetime
    patient_id: UUID | None = None
    caregiver_id: UUID | None = None


class MedicineTiming(BaseModel):
    period: str = Field(min_length=1, max_length=32)
    time: str = Field(pattern=r"^\d{2}:\d{2}(:\d{2})?$")

    @field_validator("time")
    @classmethod
    def normalize_time(cls, value: str) -> str:
        try:
            parsed = time.fromisoformat(value)
        except ValueError:
            raise ValueError("Dose time must be a valid 24-hour time") from None
        if parsed.second or parsed.microsecond:
            raise ValueError("Dose times must be set to the minute")
        return parsed.strftime("%H:%M")


class MedicineWrite(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    brand_name: str | None = Field(default=None, max_length=120)
    generic_name: str | None = Field(default=None, max_length=160)
    medicine_type: str = Field(default="Tablet", min_length=1, max_length=40)
    strength: str | None = Field(default=None, max_length=80)
    category: str | None = Field(default="Prescription", max_length=80)
    dosage_amount: str = Field(default="1 tablet", min_length=1, max_length=100)
    dosage_unit: str | None = Field(default=None, max_length=40)
    units_per_dose: float = Field(gt=0, default=1.0)
    frequency: str = Field(default="once_daily", max_length=24)
    duration_days: int = Field(gt=0, default=30)
    start_date: date
    end_date: date
    timing_slots: list[MedicineTiming]
    food_instruction: str = Field(default="none", max_length=32)
    instructions: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=1000)
    prescriber_name: str | None = Field(default=None, max_length=120)
    prescriber_contact: str | None = Field(default=None, max_length=240)
    initial_quantity: float = Field(ge=0, default=30.0)
    current_stock: float | None = Field(default=None, ge=0)
    quantity_unit: str = Field(default="tablets", max_length=32)
    low_stock_threshold: float = Field(ge=0, default=5.0)
    reminders_enabled: bool = Field(default=True)
    notification_preference: str = Field(default="in_app", max_length=16)
    snooze_minutes: int = Field(ge=1, le=120, default=10)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Medicine name cannot be blank")
        return value

    @field_validator("brand_name", "generic_name", "dosage_unit", "instructions", "notes", "prescriber_name", "prescriber_contact")
    @classmethod
    def clean_optional_medicine_text(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None

    @model_validator(mode="after")
    def validate_dates(self) -> "MedicineWrite":
        if self.end_date < self.start_date:
            raise ValueError("End date must be on or after the start date")
        if self.duration_days != (self.end_date - self.start_date).days + 1:
            raise ValueError("Duration must match the inclusive start and end dates")
        if not self.timing_slots:
            raise ValueError("Add at least one exact medication time")
        times = [slot.time for slot in self.timing_slots]
        if len(set(times)) != len(times):
            raise ValueError("Each scheduled dose needs a different time")
        expected_slots = {"once_daily": 1, "twice_daily": 2, "three_daily": 3, "four_daily": 4}
        if self.frequency not in {*expected_slots, "custom"}:
            raise ValueError("Choose a supported medication frequency")
        if self.frequency in expected_slots and len(self.timing_slots) != expected_slots[self.frequency]:
            raise ValueError("The number of medication times must match the prescribed frequency")
        return self


class DoseStatusUpdate(BaseModel):
    scheduled_for: datetime
    status: Literal["taken", "missed", "snoozed", "upcoming"]
    snooze_minutes: int | None = Field(default=None, ge=1, le=120)


class RefillRequest(BaseModel):
    added_quantity: float = Field(gt=0)
    new_low_stock_threshold: float | None = Field(default=None, ge=0)


class DeviceTokenWrite(BaseModel):
    token: str = Field(min_length=1, max_length=4096)

    @field_validator("token")
    @classmethod
    def clean_token(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Device token cannot be blank")
        return value