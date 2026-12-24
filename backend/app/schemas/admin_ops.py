from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class UserStatusUpdate(BaseModel):
    is_active: bool


class SystemNotificationSettingsUpdate(BaseModel):
    push_notifications_enabled: bool = True
    email_reminders_enabled: bool = True
    sms_reminders_enabled: bool = False
    caregiver_escalation_enabled: bool = True
    default_refill_lead_days: int = Field(5, ge=1, le=30)
    quiet_hours_start: str = Field("22:00", pattern=r"^\d{2}:\d{2}$")
    quiet_hours_end: str = Field("07:00", pattern=r"^\d{2}:\d{2}$")


class SystemNotificationSettingsResponse(SystemNotificationSettingsUpdate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    updated_by_email: Optional[str] = None
    updated_at: Optional[datetime] = None


class AuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_user_id: Optional[int] = None
    actor_email: str
    actor_role: str
    action: str
    target_type: str
    target_id: Optional[str] = None
    details: Optional[str] = None
    created_at: datetime
