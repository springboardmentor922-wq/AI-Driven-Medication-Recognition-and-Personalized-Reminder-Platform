from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class DeviceTokenCreate(BaseModel):
    token: str = Field(min_length=20, max_length=4096)
    platform: Literal["web", "android", "ios"] = "web"


class DeviceTokenUnregister(BaseModel):
    token: str = Field(min_length=20, max_length=4096)


class DeviceTokenResponse(BaseModel):
    id: int
    platform: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}
