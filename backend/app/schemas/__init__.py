from datetime import date, datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


DISEASE_CATEGORIES = [
    "Blood Pressure",
    "Diabetes",
    "Thyroid",
    "Antibiotics",
    "Vitamins",
    "Heart Medications",
    "Other",
]


# --- Auth & Sessions ---
class UserRegister(BaseModel):
    email: str
    full_name: str
    password: str = Field(min_length=6)
    phone: str | None = None
    role: Literal["patient", "caregiver", "admin"] = "patient"
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None


class UserLogin(BaseModel):
    email: str
    password: str


class OAuthLoginRequest(BaseModel):
    provider: Literal["google", "github"]
    email: str
    full_name: str
    oauth_sub: str
    role: Literal["patient", "caregiver"] = "patient"


class GoogleCallbackRequest(BaseModel):
    code: str
    state: str


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6)


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    phone: str | None = None
    role: str
    oauth_provider: str | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class UserUpdate(BaseModel):
    full_name: str | None = None
    phone: str | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


class SessionResponse(BaseModel):
    id: int
    user_agent: str | None = None
    ip_address: str | None = None
    revoked: bool
    expires_at: datetime
    created_at: datetime
    last_active_at: datetime

    model_config = {"from_attributes": True}


# --- Patient Profiles & Caregivers ---
class PatientProfileCreate(BaseModel):
    full_name: str
    relationship_label: str = "Self"
    age: int | None = None
    gender: str | None = None
    blood_group: str | None = None
    chronic_conditions: list[str] = Field(default_factory=list)
    allergies: str | None = None
    emergency_contact: str | None = None


class PatientProfileUpdate(BaseModel):
    full_name: str | None = None
    relationship_label: str | None = None
    age: int | None = None
    gender: str | None = None
    blood_group: str | None = None
    chronic_conditions: list[str] | None = None
    allergies: str | None = None
    emergency_contact: str | None = None


class PatientProfileResponse(BaseModel):
    id: int
    owner_user_id: int
    full_name: str
    relationship_label: str
    age: int | None = None
    gender: str | None = None
    blood_group: str | None = None
    chronic_conditions: list[str] = Field(default_factory=list)
    allergies: str | None = None
    emergency_contact: str | None = None
    created_at: datetime


class CaregiverAssignmentCreate(BaseModel):
    caregiver_email: str
    patient_profile_id: int
    permission_level: Literal["full", "view"] = "full"
    notify_missed_dose: bool = True
    notify_low_stock: bool = True
    notify_emergency: bool = True


class CaregiverAssignmentResponse(BaseModel):
    id: int
    caregiver_id: int
    caregiver_name: str
    caregiver_email: str
    patient_profile_id: int
    patient_name: str
    permission_level: str
    notify_missed_dose: bool
    notify_low_stock: bool
    notify_emergency: bool
    status: str
    created_at: datetime


# --- Medicines, Schedules & Prescriptions ---
class DosageScheduleCreate(BaseModel):
    time_slot: Literal["morning", "afternoon", "night", "custom"]
    scheduled_time: str = "08:00"
    days_of_week: list[str] = Field(
        default_factory=lambda: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
    )
    repeat_interval_minutes: int = 15
    max_repeats: int = 3
    is_active: bool = True


class DosageScheduleResponse(BaseModel):
    id: int
    medicine_id: int
    time_slot: str
    scheduled_time: str
    days_of_week: list[str]
    repeat_interval_minutes: int
    max_repeats: int
    is_active: bool


class MedicineCreate(BaseModel):
    patient_profile_id: int
    prescription_id: int | None = None
    name: str
    generic_name: str | None = None
    dosage: str
    form: str = "tablet"
    disease_category: str = "Other"
    initial_quantity: float = Field(gt=0, default=30.0)
    current_stock: float | None = None
    quantity_per_dose: float = Field(gt=0, default=1.0)
    low_stock_threshold_days: int = Field(ge=1, default=5)
    instructions: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    schedules: list[DosageScheduleCreate] = Field(default_factory=list)


class MedicineUpdate(BaseModel):
    name: str | None = None
    generic_name: str | None = None
    dosage: str | None = None
    form: str | None = None
    disease_category: str | None = None
    current_stock: float | None = None
    quantity_per_dose: float | None = None
    low_stock_threshold_days: int | None = None
    instructions: str | None = None
    end_date: date | None = None
    is_active: bool | None = None


class StockUpdateRequest(BaseModel):
    quantity_added: float
    notes: str | None = None


class MedicineResponse(BaseModel):
    id: int
    patient_profile_id: int
    prescription_id: int | None = None
    name: str
    generic_name: str | None = None
    dosage: str
    form: str
    disease_category: str
    initial_quantity: float
    current_stock: float
    quantity_per_dose: float
    low_stock_threshold_days: int
    instructions: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    is_active: bool
    schedules: list[DosageScheduleResponse] = Field(default_factory=list)
    created_at: datetime


class PrescriptionCreate(BaseModel):
    patient_profile_id: int
    doctor_name: str | None = None
    clinic_name: str | None = None
    issued_date: date | None = None
    expiry_date: date | None = None
    notes: str | None = None


class PrescriptionResponse(BaseModel):
    id: int
    patient_profile_id: int
    doctor_name: str | None = None
    clinic_name: str | None = None
    issued_date: date | None = None
    expiry_date: date | None = None
    image_path: str | None = None
    raw_ocr_text: str | None = None
    extracted_json: Any = None
    ocr_engine_used: str | None = None
    notes: str | None = None
    created_at: datetime


# --- OCR ---
class OCRExtractTextRequest(BaseModel):
    raw_text: str
    patient_profile_id: int | None = None


class OCRExtractedMedicine(BaseModel):
    medicine_name: str
    dosage: str
    quantity: float
    frequency: str
    time_slots: list[str]
    disease_category: str
    instructions: str | None = None


class OCRExtractResponse(BaseModel):
    engine_used: str
    confidence: float
    raw_text: str
    doctor_name: str | None = None
    clinic_name: str | None = None
    expiry_date: str | None = None
    medicines: list[OCRExtractedMedicine]
    prescription_id: int | None = None


# --- Reminders & Adherence ---
class ReminderActionRequest(BaseModel):
    action: Literal["taken", "missed", "snooze"]
    snooze_minutes: int = 15
    notes: str | None = None


class ReminderLogResponse(BaseModel):
    id: int
    schedule_id: int
    medicine_id: int
    medicine_name: str
    dosage: str
    disease_category: str
    time_slot: str
    scheduled_time: str
    quantity_per_dose: float
    patient_profile_id: int
    scheduled_for: datetime
    status: str
    snoozed_until: datetime | None = None
    repeat_count: int
    action_at: datetime | None = None
    notes: str | None = None


class ManualDoseLogRequest(BaseModel):
    patient_profile_id: int
    medicine_id: int
    status: Literal["taken", "missed", "skipped"]
    notes: str | None = None


# --- Notifications ---
class NotificationPreferenceUpdate(BaseModel):
    push_enabled: bool | None = None
    email_enabled: bool | None = None
    sms_enabled: bool | None = None
    whatsapp_enabled: bool | None = None
    quiet_hours_start: str | None = None
    quiet_hours_end: str | None = None
    reminder_advance_minutes: int | None = None
    low_stock_alert_days: int | None = None


class NotificationPreferenceResponse(BaseModel):
    push_enabled: bool
    email_enabled: bool
    sms_enabled: bool
    whatsapp_enabled: bool
    quiet_hours_start: str | None = None
    quiet_hours_end: str | None = None
    reminder_advance_minutes: int
    low_stock_alert_days: int

    model_config = {"from_attributes": True}


class NotificationResponse(BaseModel):
    id: int
    user_id: int
    patient_profile_id: int | None = None
    medicine_id: int | None = None
    category: str
    channel: str
    title: str
    message: str
    delivery_status: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class EmergencyAlertRequest(BaseModel):
    patient_profile_id: int
    message: str = "Patient requires urgent medication assistance."


class EmailSettingsUpdate(BaseModel):
    recipient_email: str | None = None
    smtp_host: str | None = None
    smtp_port: int | None = None
    smtp_username: str | None = None
    smtp_password: str | None = None
    from_email: str | None = None
    use_tls: bool | None = None
    notify_medicine_due: bool | None = None
    notify_refill_request: bool | None = None


class EmailSettingsResponse(BaseModel):
    recipient_email: str | None = None
    smtp_host: str
    smtp_port: int
    smtp_username: str | None = None
    has_smtp_password: bool = False
    from_email: str | None = None
    use_tls: bool
    notify_medicine_due: bool
    notify_refill_request: bool
    smtp_configured: bool = False


class RefillEmailRequest(BaseModel):
    recipient_email: str | None = None
    notes: str | None = None
