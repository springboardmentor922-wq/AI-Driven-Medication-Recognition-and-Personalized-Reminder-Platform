from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict


RefillReminderStatus = Literal["pending", "acknowledged", "resolved"]
RefillDeliveryStatus = Literal[
    "pending", "sent", "failed", "not_configured", "no_devices"
]


class RefillReminderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    medicine_id: int
    event_key: str
    lead_days: int
    quantity_as_of: datetime
    medicine_name: str
    estimated_depletion_date: date
    remaining_days: Decimal
    available_quantity: Decimal
    quantity_unit: str
    status: RefillReminderStatus
    delivery_status: RefillDeliveryStatus
    delivery_attempts: int
    delivery_note: str | None
    created_at: datetime
    updated_at: datetime
    acknowledged_at: datetime | None
