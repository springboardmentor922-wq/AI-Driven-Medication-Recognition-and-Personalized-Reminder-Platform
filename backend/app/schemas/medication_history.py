from datetime import datetime
from typing import Literal

from pydantic import BaseModel

MedicationHistoryStatus = Literal["taken", "missed", "pending"]


class MedicationHistoryEntry(BaseModel):
    id: int
    patient_id: int
    medicine_id: int
    schedule_id: int
    reminder_id: int
    scheduled_at: datetime
    medicine_name: str
    dosage_snapshot: str
    status: MedicationHistoryStatus
    action_at: datetime | None
    notes: str | None
    postponed: bool = False


class MedicationHistorySummary(BaseModel):
    total: int
    taken: int
    missed: int
    pending: int
    postponed: int = 0


class MedicationHistoryResponse(BaseModel):
    items: list[MedicationHistoryEntry]
    summary: MedicationHistorySummary
