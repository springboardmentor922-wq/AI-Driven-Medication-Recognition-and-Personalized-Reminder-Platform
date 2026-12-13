from datetime import date, datetime
from typing import Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)


class MedicationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    medicine_type: Optional[str] = Field(default=None, max_length=60)
    dosage: str = Field(min_length=1, max_length=100)
    quantity: Optional[int] = Field(default=None, ge=0)
    frequency: str = Field(min_length=1, max_length=100)
    health_condition: Optional[str] = Field(default=None, max_length=200)
    start_date: date
    end_date: Optional[date] = None
    instructions: Optional[str] = None

    @field_validator(
        "name",
        "dosage",
        "frequency",
        mode="before",
    )
    @classmethod
    def normalize_required_text(cls, value):
        if isinstance(value, str):
            cleaned = value.strip()

            if not cleaned:
                raise ValueError("This field cannot be blank.")

            return cleaned

        return value

    @field_validator(
        "medicine_type",
        "health_condition",
        "instructions",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value):
        if value is None:
            return None

        if isinstance(value, str):
            cleaned = value.strip()
            return cleaned or None

        return value


class MedicationUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    medicine_type: Optional[str] = Field(default=None, max_length=60)
    dosage: Optional[str] = Field(default=None, min_length=1, max_length=100)
    quantity: Optional[int] = Field(default=None, ge=0)
    frequency: Optional[str] = Field(default=None, min_length=1, max_length=100)
    health_condition: Optional[str] = Field(default=None, max_length=200)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    instructions: Optional[str] = None
    is_active: Optional[bool] = None

    @field_validator(
        "name",
        "dosage",
        "frequency",
        mode="before",
    )
    @classmethod
    def normalize_required_text(cls, value):
        if value is None:
            return None

        if isinstance(value, str):
            cleaned = value.strip()

            if not cleaned:
                raise ValueError("This field cannot be blank.")

            return cleaned

        return value

    @field_validator(
        "medicine_type",
        "health_condition",
        "instructions",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value):
        if value is None:
            return None

        if isinstance(value, str):
            cleaned = value.strip()
            return cleaned or None

        return value


class MedicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    name: str
    medicine_type: Optional[str]
    dosage: str
    quantity: Optional[int]
    frequency: str
    health_condition: Optional[str]
    start_date: date
    end_date: Optional[date]
    instructions: Optional[str]
    is_active: bool
    created_at: datetime
    updated_at: datetime
