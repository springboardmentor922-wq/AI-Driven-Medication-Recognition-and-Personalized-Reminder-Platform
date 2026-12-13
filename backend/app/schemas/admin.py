from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class AdminUserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: str
    is_active: bool
    created_at: datetime


class UserStatusUpdate(BaseModel):
    is_active: bool


class AssignmentCreate(BaseModel):
    patient_id: int = Field(gt=0)
    caregiver_id: int = Field(gt=0)


class AssignmentResponse(BaseModel):
    id: int
    patient_id: int
    patient_name: str
    caregiver_id: int
    caregiver_name: str
    assigned_at: datetime


class ProfileSummary(BaseModel):
    profile_id: int
    user_id: int
    full_name: str
    email: EmailStr
    is_active: bool