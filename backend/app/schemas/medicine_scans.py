from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    PositiveInt,
    field_validator,
    model_validator,
)

from app.schemas.medicines import MedicineCreate, MedicineResponse


class MedicineScanConfirmationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    medicine: MedicineCreate
    scan_source: Literal["camera", "upload", "manual"]
    brand_name: str | None = Field(default=None, max_length=150)
    expiry_date: date | None = None
    batch_number: str | None = Field(default=None, max_length=100)
    manufacturer: str | None = Field(default=None, max_length=150)
    generic_name: str | None = Field(default=None, max_length=150)
    dosage_form: str | None = Field(default=None, max_length=50)
    total_quantity_detail: str | None = Field(default=None, max_length=100)
    manufacturing_date: date | None = None
    storage_instructions: str | None = Field(default=None, max_length=4000)
    usage_instructions: str | None = Field(default=None, max_length=4000)
    indications: str | None = Field(default=None, max_length=4000)
    raw_ocr_text: str | None = Field(default=None, max_length=20000)
    confidence: dict[str, float] | None = None
    existing_medicine_id: PositiveInt | None = None
    allow_duplicate: bool = False

    @field_validator(
        "brand_name",
        "batch_number",
        "manufacturer",
        "generic_name",
        "dosage_form",
        "storage_instructions",
        "usage_instructions",
        "indications",
    )
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None

    @model_validator(mode="after")
    def validate_duplicate_choice(self) -> "MedicineScanConfirmationRequest":
        if self.existing_medicine_id is not None and self.allow_duplicate:
            raise ValueError(
                "Choose either an existing medicine or a separate medicine record."
            )
        return self


class MedicineScanTextExtractionRequest(BaseModel):
    """Bound OCR input before running the CPU-bound extraction rules."""

    model_config = ConfigDict(extra="forbid")

    raw_text: str = Field(default="", max_length=20000)


class MedicineScanHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    medicine_id: int
    medicine_name_snapshot: str
    medicine_type_snapshot: str
    strength_snapshot: str
    brand_name: str | None
    expiry_date: date | None
    batch_number: str | None
    manufacturer: str | None
    generic_name: str | None
    dosage_form: str | None
    total_quantity: Decimal | None
    manufacturing_date: date | None
    storage_instructions: str | None
    usage_instructions: str | None
    indications: str | None
    raw_ocr_text: str | None
    confidence: str | None
    scan_source: Literal["camera", "upload", "manual"]
    scanned_at: datetime


class MedicineScanConfirmationResponse(BaseModel):
    medicine: MedicineResponse
    scan: MedicineScanHistoryResponse | None = None
    duplicate_detected: bool = False
    existing_medicine: MedicineResponse | None = None
    message: str
