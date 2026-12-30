from datetime import date
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.schemas.users import ProfileIdentityUpdate


class PatientProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    patient_id: int
    email: EmailStr
    full_name: str
    date_of_birth: date | None
    phone_number: str | None


class PatientProfileUpdate(ProfileIdentityUpdate):
    date_of_birth: date | None = None
    phone_number: str | None = Field(default=None, max_length=20)

    @field_validator("phone_number")
    @classmethod
    def strip_optional_text(cls, value: Any) -> Any:
        if isinstance(value, str):
            return value.strip() or None
        return value

    @field_validator("date_of_birth")
    @classmethod
    def date_of_birth_not_in_future(cls, value: date | None) -> date | None:
        if value is not None and value > date.today():
            raise ValueError("Date of birth cannot be in the future.")
        return value
