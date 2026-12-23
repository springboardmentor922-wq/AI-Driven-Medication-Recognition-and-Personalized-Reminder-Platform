from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.user import UserResponse


class ProfileFields(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    phone: str | None = Field(default=None, max_length=32)


class PatientProfileUpdate(ProfileFields):
    date_of_birth: date | None = None
    address: str | None = Field(default=None, max_length=1000)
    emergency_contact_name: str | None = Field(default=None, max_length=100)
    emergency_contact_phone: str | None = Field(default=None, max_length=32)


class CaregiverProfileUpdate(ProfileFields):
    relationship_to_patient: str | None = Field(default=None, max_length=100)
    professional_license: str | None = Field(default=None, max_length=100)
    bio: str | None = Field(default=None, max_length=2000)


class PatientProfileResponse(PatientProfileUpdate):
    user_id: int
    created_at: datetime
    updated_at: datetime


class CaregiverProfileResponse(CaregiverProfileUpdate):
    user_id: int
    created_at: datetime
    updated_at: datetime


class ProfileMe(BaseModel):
    user: UserResponse
    patient_profile: PatientProfileResponse | None = None
    caregiver_profile: CaregiverProfileResponse | None = None


class PatientDetail(BaseModel):
    user: UserResponse
    profile: PatientProfileResponse | None = None


class AssignmentCreate(BaseModel):
    patient_id: int = Field(gt=0)


class AssignmentDecision(BaseModel):
    decision: Literal["accept", "reject"]


class AdminAssignmentUpdate(BaseModel):
    status: Literal["rejected"]


class AssignmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    caregiver_id: int
    patient_id: int
    status: Literal["pending", "active", "rejected"]
    created_at: datetime
    updated_at: datetime
