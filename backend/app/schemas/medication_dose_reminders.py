from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

DoseReminderStatus = Literal["pending", "taken", "missed", "snoozed"]


class MedicationDoseReminderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    medicine_id: int
    schedule_id: int
    scheduled_at: datetime
    generated_at: datetime
    snoozed_until: datetime | None
    snooze_count: int
    status: DoseReminderStatus
    action_at: datetime | None
    medicine_name: str
    dosage_per_dose: str


class MedicationDoseReminderSnooze(BaseModel):
    model_config = ConfigDict(extra="forbid")

    minutes: Literal[10, 15] = 10
