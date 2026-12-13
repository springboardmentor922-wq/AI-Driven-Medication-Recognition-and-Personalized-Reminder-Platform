from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


TicketCategory = Literal[
    "general",
    "account",
    "technical",
    "medication",
    "other",
]

TicketPriority = Literal["low", "normal", "high"]

TicketStatus = Literal[
    "open",
    "in_progress",
    "resolved",
    "closed",
]


class SupportTicketCreate(BaseModel):
    subject: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=10, max_length=5000)
    category: TicketCategory = "general"
    priority: TicketPriority = "normal"


class SupportTicketUpdate(BaseModel):
    status: TicketStatus | None = None
    admin_response: str | None = Field(default=None, max_length=5000)


class SupportTicketResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    user_email: str | None = None

    subject: str
    description: str
    category: str
    priority: str
    status: str

    admin_response: str | None = None
    responded_by_admin_id: int | None = None
    responded_at: datetime | None = None

    created_at: datetime
    updated_at: datetime
