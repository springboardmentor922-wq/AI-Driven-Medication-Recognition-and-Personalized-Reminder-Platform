from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class FCMDeviceTokenRegistration(BaseModel):
    model_config = ConfigDict(extra="forbid")

    device_id: str = Field(min_length=8, max_length=128)
    fcm_token: str = Field(min_length=1, max_length=4096)

    @field_validator("device_id")
    @classmethod
    def normalize_device_id(cls, value: str) -> str:
        normalized = value.strip()
        if not 8 <= len(normalized) <= 128:
            raise ValueError("Device ID must contain between 8 and 128 characters.")
        return normalized

    @field_validator("fcm_token")
    @classmethod
    def normalize_fcm_token(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("FCM token cannot be blank.")
        if len(normalized) > 4096:
            raise ValueError("FCM token cannot exceed 4096 characters.")
        return normalized


class FCMDeviceTokenResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    device_id: str
    created_at: datetime
    updated_at: datetime
    push_enabled: bool
