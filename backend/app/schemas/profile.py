from datetime import date

from pydantic import BaseModel, EmailStr, Field
from pydantic import field_validator, ConfigDict


class ProfileUpdate(BaseModel):
    full_name: str = Field(
        min_length=2,
        max_length=100
    )

    contact_number: str | None = Field(
        default=None,
        max_length=20
    )

    @field_validator("full_name")
    @classmethod
    def validate_name(cls, value):
        value = value.strip()

        if len(value) < 2:
            raise ValueError("Please enter a valid name")

        return value


class PatientProfileUpdate(ProfileUpdate):
    date_of_birth: date | None = None

    @field_validator("date_of_birth")
    @classmethod
    def validate_date_of_birth(cls, value):
        if value is not None and value > date.today():
            raise ValueError(
                "Date of birth cannot be in the future"
            )

        return value


class CaregiverProfileUpdate(ProfileUpdate):
    pass


class PatientProfileResponse(BaseModel):
    profile_id: int
    user_id: int
    full_name: str
    email: EmailStr
    contact_number: str | None
    date_of_birth: date | None

    model_config = ConfigDict(from_attributes=True)


class CaregiverProfileResponse(BaseModel):
    profile_id: int
    user_id: int
    full_name: str
    email: EmailStr
    contact_number: str | None

    model_config = ConfigDict(from_attributes=True)