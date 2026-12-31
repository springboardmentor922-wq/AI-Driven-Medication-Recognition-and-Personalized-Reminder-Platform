
from pydantic import BaseModel, EmailStr, Field, field_validator


class UserRegister(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    user_id: int
    full_name: str
    email: EmailStr
    role: str
class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
from datetime import date, time
from pydantic import BaseModel, Field


class PatientProfileUpdate(BaseModel):
    date_of_birth: date | None = None
    contact_number: str | None = Field(default=None, max_length=20)


class PatientProfileResponse(BaseModel):
    user_id: int
    full_name: str
    email: str
    date_of_birth: date | None = None
    contact_number: str | None = None

class CaregiverProfileUpdate(BaseModel):
    contact_number: str | None = Field(default=None, max_length=20)


class CaregiverProfileResponse(BaseModel):
    user_id: int
    full_name: str
    email: str
    contact_number: str | None = None

from datetime import date, time
from pydantic import BaseModel, Field


class MedicationCreate(BaseModel):
    medication_name: str = Field(min_length=1, max_length=150)
    medication_type: str | None = Field(default=None, max_length=50)
    dosage: str = Field(min_length=1, max_length=100)
    total_quantity: int | None = Field(default=None, ge=0)
    frequency: str = Field(min_length=1, max_length=100)
    health_condition: str | None = Field(default=None, max_length=150)
    instructions: str | None = None
    start_date: date
    end_date: date | None = None
    scheduled_time: time | None = None


class MedicationUpdate(BaseModel):
    medication_name: str | None = Field(default=None, max_length=150)
    medication_type: str | None = Field(default=None, max_length=50)
    dosage: str | None = Field(default=None, max_length=100)
    total_quantity: int | None = Field(default=None, ge=0)
    frequency: str | None = Field(default=None, max_length=100)
    health_condition: str | None = Field(default=None, max_length=150)
    instructions: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    scheduled_time: time | None = None
    is_active: bool | None = None

class MedicationResponse(BaseModel):
    medication_id: int
    patient_id: int
    medication_name: str
    medication_type: str | None = None
    dosage: str
    total_quantity: int | None = None
    frequency: str
    health_condition: str | None = None
    instructions: str | None = None
    start_date: date
    end_date: date | None = None
    scheduled_time: time | None = None
    is_active: bool


class MedicationScheduleCreate(BaseModel):
    scheduled_times: list[time] = Field(min_length=1, max_length=24)
    days_of_week: list[int] = Field(
        min_length=1,
        max_length=7
    )

    @field_validator("days_of_week", mode="before")
    @classmethod
    def validate_weekdays(cls, value):
        if not isinstance(value, list):
            raise ValueError("Weekdays must be a list.")

        if any(type(day) is not int or not 0 <= day <= 6 for day in value):
            raise ValueError(
                "Weekdays must be integers between 0 and 6."
            )

        return value


class MedicationScheduleResponse(BaseModel):
    schedule_id: int
    medication_id: int
    scheduled_time: time
    day_of_week: int
    is_active: bool
