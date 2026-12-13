from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class MedicationRefillCreate(BaseModel):
    quantity_added: int = Field(gt=0, le=100000)
    notes: Optional[str] = Field(default=None, max_length=500)

    @field_validator("notes", mode="before")
    @classmethod
    def normalize_notes(cls, value):
        if value is None:
            return None

        if isinstance(value, str):
            cleaned = value.strip()
            return cleaned or None

        return value


class MedicationRefillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    medication_id: int
    patient_id: int
    quantity_before: int
    quantity_added: int
    quantity_after: int
    notes: Optional[str]
    recorded_at: datetime
    created_at: datetime


class MedicationStockStatus(BaseModel):
    medication_id: int
    medication_name: str
    quantity: Optional[int]
    quantity_recorded: bool
    low_stock: bool
    warning_threshold: int
