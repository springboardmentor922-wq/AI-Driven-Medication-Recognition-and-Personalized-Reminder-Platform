from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.user import UserRole


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    role: UserRole
    created_at: datetime | None


class UserUpdate(BaseModel):
    email: EmailStr | None = Field(default=None, max_length=150)
    full_name: str | None = Field(default=None, min_length=1, max_length=100)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: Any) -> Any:
        if value is None:
            raise ValueError("Email cannot be null.")
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str | None) -> str | None:
        if value is None:
            raise ValueError("Full name cannot be null.")
        normalized = value.strip()
        if not normalized:
            raise ValueError("Full name cannot be blank.")
        return normalized


class ProfileIdentityUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr | None = Field(default=None, max_length=150)
    full_name: str | None = Field(default=None, min_length=1, max_length=100)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: Any) -> Any:
        if value is None:
            raise ValueError("Email cannot be null.")
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str | None) -> str | None:
        if value is None:
            raise ValueError("Full name cannot be null.")
        normalized = value.strip()
        if not normalized:
            raise ValueError("Full name cannot be blank.")
        return normalized


class AdminUserUpdate(UserUpdate):
    is_active: bool | None = None

    @field_validator("is_active", mode="before")
    @classmethod
    def reject_null_active_status(cls, value: Any) -> Any:
        if value is None:
            raise ValueError("Account status cannot be null.")
        return value
