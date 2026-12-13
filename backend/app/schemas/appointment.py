from datetime import datetime
from typing import Literal, Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


AppointmentStatus = Literal["scheduled", "completed", "cancelled"]


def validate_timezone_aware(value):
    if value is not None:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError(
                "Appointment date and time must include a timezone."
            )
    return value


class AppointmentCreate(BaseModel):
    doctor_name: str = Field(min_length=1, max_length=150)
    specialty: Optional[str] = Field(default=None, max_length=120)
    clinic_name: str = Field(min_length=1, max_length=200)

    appointment_datetime: datetime

    location: Optional[str] = None
    notes: Optional[str] = None

    @field_validator("appointment_datetime")
    @classmethod
    def validate_appointment_datetime(cls, value):
        return validate_timezone_aware(value)

    @field_validator("doctor_name", "clinic_name")
    @classmethod
    def validate_required_text(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be empty.")
        return value

    @field_validator("specialty", "location", "notes")
    @classmethod
    def normalize_optional_text(cls, value):
        if value is not None:
            value = value.strip()
            return value or None
        return value


class AppointmentUpdate(BaseModel):
    doctor_name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    specialty: Optional[str] = Field(default=None, max_length=120)
    clinic_name: Optional[str] = Field(default=None, min_length=1, max_length=200)

    appointment_datetime: Optional[datetime] = None

    location: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[AppointmentStatus] = None

    @field_validator("appointment_datetime")
    @classmethod
    def validate_appointment_datetime(cls, value):
        return validate_timezone_aware(value)

    @field_validator("doctor_name", "clinic_name")
    @classmethod
    def validate_required_text(cls, value):
        if value is None:
            return value
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be empty.")
        return value

    @field_validator("specialty", "location", "notes")
    @classmethod
    def normalize_optional_text(cls, value):
        if value is not None:
            value = value.strip()
            return value or None
        return value

    @model_validator(mode="after")
    def validate_nonempty_update(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        return self


class AppointmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    doctor_name: str
    specialty: Optional[str]
    clinic_name: str
    appointment_datetime: datetime
    location: Optional[str]
    notes: Optional[str]
    status: AppointmentStatus
    created_at: datetime
    updated_at: datetime
