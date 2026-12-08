from typing import Optional, List
from pydantic import BaseModel, Field

class ConfidenceField(BaseModel):
    value: Optional[str] = None
    confidence: Optional[float] = None

class MedicineFields(BaseModel):
    medicine_name: ConfidenceField = ConfidenceField(default_factory=ConfidenceField)
    strength: ConfidenceField = ConfidenceField(default_factory=ConfidenceField)
    dosage: ConfidenceField = ConfidenceField(default_factory=ConfidenceField)
    frequency: ConfidenceField = ConfidenceField(default_factory=ConfidenceField)
    quantity: ConfidenceField = ConfidenceField(default_factory=ConfidenceField)
    instructions: ConfidenceField = ConfidenceField(default_factory=ConfidenceField)
    usage: Optional[str] = None

class ExtractionResponse(BaseModel):
    status: str = "partial"
    medicines: List[MedicineFields] = Field(default_factory=list)
    requires_review: bool = True
    extractionNotes: Optional[str] = "OCR processed. Citizen verification required before activation."
