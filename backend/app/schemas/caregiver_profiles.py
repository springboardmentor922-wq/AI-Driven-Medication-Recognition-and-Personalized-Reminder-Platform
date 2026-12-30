from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.schemas.users import ProfileIdentityUpdate


class AssignedPatientRead(BaseModel):
    patient_id: int
    full_name: str
    email: EmailStr


class CaregiverProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    caregiver_id: int
    email: EmailStr
    full_name: str
    phone_number: str | None
    assigned_patients: list[AssignedPatientRead] = Field(default_factory=list)


class CaregiverProfileUpdate(ProfileIdentityUpdate):
    phone_number: str | None = Field(default=None, max_length=20)

    @field_validator("phone_number")
    @classmethod
    def strip_optional_text(cls, value: Any) -> Any:
        if isinstance(value, str):
            return value.strip() or None
        return value
