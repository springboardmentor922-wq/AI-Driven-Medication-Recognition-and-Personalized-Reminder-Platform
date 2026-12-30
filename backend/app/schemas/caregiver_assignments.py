from datetime import datetime

from pydantic import BaseModel, ConfigDict


class CaregiverAssignmentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    caregiver_id: int
    patient_id: int


class CaregiverAssignmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    caregiver_id: int
    assigned_at: datetime | None
