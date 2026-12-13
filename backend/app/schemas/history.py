from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


HistoryStatus = Literal["pending", "taken", "missed", "snoozed"]
HistoryPeriod = Literal["daily", "weekly", "monthly"]


class DoseHistoryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    reminder_id: int | None
    patient_id: int
    medication_id: int | None
    schedule_id: int | None
    medication_name: str
    dosage: str | None
    scheduled_for: datetime
    status: HistoryStatus
    actual_action_at: datetime | None
    snooze_until: datetime | None
    snooze_count: int
    created_at: datetime
    updated_at: datetime


class DoseHistoryEvent(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    history_id: int
    event_type: Literal[
        "generated", "taken", "snoozed", "missed", "reopened"
    ]
    occurred_at: datetime
    snooze_until: datetime | None
    snooze_minutes: int | None
    event_metadata: dict


class DoseHistoryDetail(DoseHistoryItem):
    events: list[DoseHistoryEvent]


class DoseHistoryListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[DoseHistoryItem]


class DoseHistorySummaryBucket(BaseModel):
    period: str
    total: int
    taken: int
    missed: int
    pending: int
    snoozed: int


class DoseHistorySummaryResponse(BaseModel):
    period_type: HistoryPeriod
    start_date: str
    end_date: str
    total: int
    taken: int
    missed: int
    pending: int
    snoozed: int
    buckets: list[DoseHistorySummaryBucket]
