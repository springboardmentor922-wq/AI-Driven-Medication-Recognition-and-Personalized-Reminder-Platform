from datetime import date
from typing import Optional
from pydantic import BaseModel, EmailStr

class UserRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: str  # "patient" leka "caregiver"

class UserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: str

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

class ProfileUpdate(BaseModel):
    phone: Optional[str] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    relationship_to_patient: Optional[str] = None

class ProfileOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: str
    phone: Optional[str] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    relationship_to_patient: Optional[str] = None

class HealthConditionCreate(BaseModel):
    condition_name: str
    notes: Optional[str] = None

class HealthConditionOut(BaseModel):
    id: int
    condition_name: str
    notes: Optional[str] = None
    model_config = {"from_attributes": True}

class AssignCaregiver(BaseModel):
    caregiver_email: EmailStr