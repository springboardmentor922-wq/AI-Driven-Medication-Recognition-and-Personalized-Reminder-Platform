
from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, ConfigDict, Field, model_validator


class BaseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ==========================================
# AUTHENTICATION
# ==========================================

class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=8)
    role: str = "patient"


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseSchema):
    id: int
    name: str
    email: EmailStr
    role: str
    is_active: bool


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str = Field(min_length=8)


# ==========================================
# PROFILE
# ==========================================

class ProfileCreate(BaseModel):
    full_name: Optional[str] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None


class ProfileResponse(BaseSchema):
    id: int
    user_id: int
    full_name: Optional[str] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None

# ==========================================
# CAREGIVER
# ==========================================

class CaregiverAssignmentCreate(BaseModel):
    patient_id: int


class CaregiverAssignmentResponse(BaseSchema):
    id: int
    caregiver_id: int
    patient_id: int
    status: str


# ==========================================
# MEDICINES
# ==========================================

class MedicineCreate(BaseModel):
    name: str
    dosage: Optional[str] = None
    medicine_type: Optional[str] = "Tablet"
    quantity: float = 0
    units_per_dose: float = 1
    frequency: int = 1
    instructions: Optional[str] = None
    disease: Optional[str] = None
    expiry_date: Optional[date] = None


class MedicineUpdate(BaseModel):
    name: Optional[str] = None
    dosage: Optional[str] = None
    medicine_type: Optional[str] = None
    quantity: Optional[float] = None
    units_per_dose: Optional[float] = None
    frequency: Optional[int] = None
    instructions: Optional[str] = None
    disease: Optional[str] = None
    expiry_date: Optional[date] = None


class MedicineResponse(BaseSchema):
    id: int
    user_id: int
    name: str
    dosage: Optional[str] = None
    medicine_type: Optional[str] = None
    quantity: float
    units_per_dose: float
    frequency: int
    instructions: Optional[str] = None
    disease: Optional[str] = None
    expiry_date: Optional[date] = None


# ==========================================
# PRESCRIPTION
# ==========================================

class PrescriptionResponse(BaseSchema):
    id: int
    user_id: int
    medicine_id: Optional[int] = None
    file_path: Optional[str] = None
    extracted_text: Optional[str] = None
    uploaded_at: Optional[datetime] = None




# ==========================================
# SCHEDULES
# ==========================================

class ScheduleCreate(BaseModel):
    medicine_id: int
    time: str
    frequency: str = "Daily"
    start_date: date
    end_date: Optional[date] = None


class ScheduleUpdate(BaseModel):
    medicine_id: Optional[int] = None
    time: Optional[str] = None
    frequency: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    is_active: Optional[bool] = None


class ScheduleResponse(BaseSchema):
    id: int
    user_id: int
    medicine_id: int
    time: str
    frequency: str
    start_date: date
    end_date: Optional[date] = None
    is_active: bool

    @model_validator(mode="before")
    @classmethod
    def map_schedule_fields(cls, value):
        if isinstance(value, dict):
            data = value.copy()
        else:
            data = {
                "id": value.id,
                "user_id": value.user_id,
                "medicine_id": value.medicine_id,
                "times": value.times,
                "repeat": value.repeat,
                "start_date": value.start_date,
                "end_date": value.end_date,
                "is_active": value.is_active,
            }

        times = data.get("times") or []
        repeat = data.get("repeat") or "daily"

        data["time"] = data.get("time") or (
            times[0] if times else "08:00"
        )
        data["frequency"] = str(repeat).capitalize()

        return data
# ==========================================
# DOSES
# ==========================================

class DoseAction(BaseModel):
    snooze_minutes: Optional[int] = 10


class DoseResponse(BaseSchema):
    id: int
    user_id: int
    schedule_id: Optional[int] = None
    scheduled_at: datetime
    taken_at: Optional[datetime] = None
    status: str
    medicine_name: Optional[str] = None
    dosage: Optional[str] = None
    snooze_until: Optional[datetime] = None
# ==========================================
# NOTIFICATIONS
# ==========================================

class NotificationCreate(BaseModel):
    title: str
    message: str
    notification_type: str = "general"


class NotificationResponse(BaseSchema):
    id: int
    user_id: int
    title: str
    message: str
    notification_type: str
    is_read: bool
    created_at: Optional[datetime] = None


class DeviceTokenCreate(BaseModel):
    token: str
    device_type: Optional[str] = None


# ==========================================
# ADHERENCE ANALYTICS
# ==========================================

class AdherenceReportResponse(BaseSchema):
    id: int
    user_id: int
    report_type: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    total_doses: int
    taken_doses: int
    missed_doses: int
    adherence_percentage: float


# ==========================================
# REFILL PREDICTION
# ==========================================

class RefillPredictionResponse(BaseSchema):
    id: int
    user_id: int
    medicine_id: int
    current_stock: float
    daily_consumption: float
    estimated_days_remaining: Optional[float] = None
    predicted_refill_date: Optional[date] = None


# ==========================================
# CALENDAR
# ==========================================

class CalendarIntegrationCreate(BaseModel):
    provider: str = "google"
    calendar_id: Optional[str] = None


class CalendarEventResponse(BaseSchema):
    id: int
    user_id: int
    schedule_id: Optional[int] = None
    event_title: str
    external_event_id: Optional[str] = None
    event_start: datetime
    event_end: Optional[datetime] = None
    sync_status: Optional[str] = None
    created_at: Optional[datetime] = None
# ==========================================
# PERSONAL CALENDAR REMINDERS
# ==========================================

class CalendarReminderCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None

    reminder_date: date
    reminder_time: str

    repeat: str = "none"

    notify_before_minutes: int = Field(
        default=10,
        ge=0,
        le=1440
    )


class CalendarReminderUpdate(BaseModel):
    title: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=200
    )
    description: Optional[str] = None

    reminder_date: Optional[date] = None
    reminder_time: Optional[str] = None

    repeat: Optional[str] = None

    notify_before_minutes: Optional[int] = Field(
        default=None,
        ge=0,
        le=1440
    )

    is_active: Optional[bool] = None


class CalendarReminderResponse(BaseSchema):
    id: int
    user_id: int

    title: str
    description: Optional[str] = None

    reminder_date: date
    reminder_time: str

    repeat: str
    notify_before_minutes: int

    is_active: bool

    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
