from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


ReminderStatus = Literal["pending", "taken", "missed", "snoozed"]


class SnoozeRequest(BaseModel):
    snooze_minutes: int = Field(default=10, ge=1, le=120)


class ReminderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    medication_id: int
    schedule_id: int
    scheduled_for: datetime
    status: ReminderStatus
    actual_action_at: datetime | None
    snooze_until: datetime | None
    snooze_count: int
    delivered_at: datetime | None
    created_at: datetime
    updated_at: datetime
