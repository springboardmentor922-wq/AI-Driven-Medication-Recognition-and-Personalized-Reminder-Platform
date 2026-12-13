from datetime import datetime

from pydantic import BaseModel, Field
from pydantic import ConfigDict, field_validator


class HealthConditionCreate(BaseModel):
    condition_name: str = Field(
        min_length=2,
        max_length=150
    )

    description: str | None = Field(
        default=None,
        max_length=2000
    )

    @field_validator("condition_name")
    @classmethod
    def validate_condition_name(cls, value):
        value = value.strip()

        if len(value) < 2:
            raise ValueError(
                "Please enter a valid condition name"
            )

        return value


class HealthConditionUpdate(HealthConditionCreate):
    pass


class HealthConditionResponse(BaseModel):
    id: int
    patient_id: int
    condition_name: str
    description: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)