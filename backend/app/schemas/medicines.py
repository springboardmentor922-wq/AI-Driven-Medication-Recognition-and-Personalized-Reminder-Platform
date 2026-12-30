from datetime import date, datetime
from decimal import Decimal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    PositiveInt,
    field_validator,
    model_validator,
)


class MedicineCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    medicine_name: str = Field(min_length=1, max_length=150)
    medicine_type: str = Field(min_length=1, max_length=50)
    dosage: str = Field(min_length=1, max_length=100)
    total_quantity: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    quantity_unit: str | None = Field(default=None, max_length=20)
    refill_reminder_lead_days: int | None = Field(default=None, ge=1, le=30)
    frequency: str = Field(min_length=1, max_length=100)
    health_condition: PositiveInt | None = Field(
        default=None,
        description="ID of the linked health condition, if any.",
    )
    start_date: date
    end_date: date | None = None
    instructions: str | None = Field(default=None, max_length=4000)
    is_active: bool = True

    @field_validator("quantity_unit")
    @classmethod
    def normalize_quantity_unit(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip().lower()
        if not normalized:
            return None
        if normalized not in {
            "tablet", "capsule", "ml", "mg", "mcg", "g", "iu", "dose", "patch",
            "puff", "drop", "sachet", "unit",
        }:
            raise ValueError("Choose a supported medicine stock unit.")
        return normalized

    @field_validator("medicine_name", "medicine_type", "dosage", "frequency")
    @classmethod
    def normalize_required_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("instructions")
    @classmethod
    def normalize_instructions(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None

    @model_validator(mode="after")
    def validate_date_range(self) -> "MedicineCreate":
        if self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("End date must be on or after start date.")
        return self


class MedicineUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    medicine_name: str | None = Field(default=None, min_length=1, max_length=150)
    medicine_type: str | None = Field(default=None, min_length=1, max_length=50)
    dosage: str | None = Field(default=None, min_length=1, max_length=100)
    quantity_unit: str | None = Field(default=None, max_length=20)
    refill_reminder_lead_days: int | None = Field(default=None, ge=1, le=30)
    total_quantity: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=10,
        decimal_places=2,
    )
    frequency: str | None = Field(default=None, min_length=1, max_length=100)
    health_condition: PositiveInt | None = Field(
        default=None,
        description="ID of the linked health condition, or null to clear it.",
    )
    start_date: date | None = None
    end_date: date | None = None
    instructions: str | None = Field(default=None, max_length=4000)
    is_active: bool | None = None

    @field_validator(
        "medicine_name",
        "medicine_type",
        "dosage",
        "total_quantity",
        "frequency",
        "start_date",
        "is_active",
        mode="before",
    )
    @classmethod
    def reject_null_for_non_nullable_fields(cls, value: object) -> object:
        if value is None:
            raise ValueError("This field cannot be null.")
        return value

    @field_validator("quantity_unit")
    @classmethod
    def normalize_optional_quantity_unit(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        normalized = value.strip().lower()
        if normalized not in {
            "tablet", "capsule", "ml", "mg", "mcg", "g", "iu", "dose", "patch",
            "puff", "drop", "sachet", "unit",
        }:
            raise ValueError("Choose a supported medicine stock unit.")
        return normalized

    @field_validator("medicine_name", "medicine_type", "dosage", "frequency")
    @classmethod
    def normalize_required_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("instructions")
    @classmethod
    def normalize_instructions(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None

    @model_validator(mode="after")
    def validate_date_range(self) -> "MedicineUpdate":
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date < self.start_date
        ):
            raise ValueError("End date must be on or after start date.")
        return self


class MedicineResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    medicine_name: str
    medicine_type: str
    dosage: str
    total_quantity: Decimal
    quantity_unit: str | None
    quantity_updated_at: datetime
    refill_reminder_lead_days: int | None
    frequency: str
    health_condition: int | None
    start_date: date
    end_date: date | None
    instructions: str | None
    is_active: bool
