from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional
from datetime import date, datetime, time
from decimal import Decimal

# User Registration
class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8)
    role: str

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value):
        value = value.strip()

        if len(value) < 2:
            raise ValueError("Full name must contain at least 2 non-space characters.")

        return value


# User Login
class UserLogin(BaseModel):
    email: EmailStr
    password: str


# User Response
class UserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: str

    model_config = {"from_attributes": True}


# Patient Profile
class PatientProfileCreate(BaseModel):
    phone: Optional[str] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None


# Caregiver Profile
class CaregiverProfileCreate(BaseModel):
    phone: Optional[str] = None
    address: Optional[str] = None
    relationship: Optional[str] = None


# Authentication Response
class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


# Assigned Patient Response
class AssignedPatientResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    phone: Optional[str] = None
    address: Optional[str] = None

    model_config = {"from_attributes": True}

# Patient-Caregiver Assignment
class PatientCaregiverAssignmentCreate(BaseModel):
    patient_id: int
    caregiver_id: int




# Medication Creation
class MedicationCreate(BaseModel):
    medicine_name: str = Field(min_length=1, max_length=150)
    dosage: str = Field(min_length=1, max_length=100)
    frequency: str = Field(min_length=1, max_length=100)
    start_date: date
    end_date: Optional[date] = None
    instructions: Optional[str] = Field(default=None, max_length=500)

    @field_validator("medicine_name", "dosage", "frequency")
    @classmethod
    def validate_required_text_fields(cls, value):
        value = value.strip()

        if not value:
            raise ValueError("This field cannot contain only spaces.")

        return value

    @field_validator("instructions")
    @classmethod
    def clean_instructions(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                return None

        return value


# Medication Response
class MedicationResponse(BaseModel):
    id: int
    patient_id: int
    medicine_name: str
    dosage: str
    frequency: str
    start_date: date
    end_date: Optional[date] = None
    instructions: Optional[str] = None

    model_config = {"from_attributes": True}


# ==========================================================
# MILESTONE 3 - MEDICATION STOCK SCHEMAS
# ==========================================================

class MedicationStockUpdate(BaseModel):
    stock_quantity: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    stock_unit: str = Field(min_length=1, max_length=30)
    quantity_per_dose: Decimal = Field(gt=0, max_digits=10, decimal_places=2)

    @field_validator("stock_unit")
    @classmethod
    def validate_stock_unit(cls, value):
        value = value.strip()

        if not value:
            raise ValueError("Stock unit cannot be empty.")

        return value


class MedicationStockAdjustment(BaseModel):
    action: str
    quantity: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    note: Optional[str] = Field(default=None, max_length=255)

    @field_validator("action")
    @classmethod
    def validate_action(cls, value):
        value = value.strip().lower()

        if value not in ("add", "remove"):
            raise ValueError("Action must be 'add' or 'remove'.")

        return value

    @field_validator("note")
    @classmethod
    def clean_note(cls, value):
        if value is not None:
            value = value.strip()
            return value or None

        return value


class MedicationStockResponse(BaseModel):
    medication_id: int
    stock_quantity: Optional[Decimal] = None
    stock_unit: Optional[str] = None
    quantity_per_dose: Optional[Decimal] = None
    low_stock_threshold: Optional[Decimal] = None

    model_config = {"from_attributes": True}

class CaregiverMedicationStockResponse(BaseModel):
    medication_id: int
    medicine_name: str
    stock_quantity: Optional[Decimal] = None
    stock_unit: Optional[str] = None
    low_stock_threshold: Optional[Decimal] = None
    is_low_stock: bool


class MedicationLowStockThresholdUpdate(BaseModel):
    low_stock_threshold: Decimal = Field(
        ge=0,
        max_digits=10,
        decimal_places=2
    )


class MedicationLowStockThresholdResponse(BaseModel):
    medication_id: int
    low_stock_threshold: Optional[Decimal] = None
    stock_quantity: Optional[Decimal] = None
    stock_unit: Optional[str] = None

class MedicationStockTransactionResponse(BaseModel):
    id: int
    medication_id: int
    patient_id: int
    dose_id: Optional[int] = None
    transaction_type: str
    quantity_change: Decimal
    previous_quantity: Decimal
    new_quantity: Decimal
    note: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


# Health Condition Creation
class HealthConditionCreate(BaseModel):
    condition_name: str = Field(min_length=1, max_length=150)
    diagnosis_date: Optional[date] = None
    description: Optional[str] = Field(default=None, max_length=500)

    @field_validator("condition_name")
    @classmethod
    def validate_condition_name(cls, value):
        value = value.strip()

        if not value:
            raise ValueError("Condition name cannot contain only spaces.")

        return value

    @field_validator("description")
    @classmethod
    def clean_description(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                return None

        return value



# Health Condition Response
class HealthConditionResponse(BaseModel):
    id: int
    patient_id: int
    condition_name: str
    diagnosis_date: Optional[date] = None
    description: Optional[str] = None

    model_config = {"from_attributes": True}

    # Admin User Management

class AdminUserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: str
    is_active: bool

    model_config = {"from_attributes": True}


class UserStatusUpdate(BaseModel):
    is_active: bool

# ==============================
# MILESTONE 2: MEDICATION SCHEDULES
# ==============================

class MedicationScheduleCreate(BaseModel):
    scheduled_time: time


class MedicationScheduleResponse(BaseModel):
    id: int
    medication_id: int
    scheduled_time: time
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}

class CaregiverMedicationScheduleResponse(BaseModel):
    medication_id: int
    medicine_name: str
    dosage: str
    scheduled_time: time
    is_active: bool

# ==============================
# MILESTONE 2: MEDICATION DOSES
# ==============================

class MedicationDoseResponse(BaseModel):
    id: int
    medication_id: int
    patient_id: int
    schedule_id: int

    # Medication details for dashboard and dose history
    medicine_name: Optional[str] = None
    dosage: Optional[str] = None
    frequency: Optional[str] = None

    scheduled_datetime: datetime
    status: str
    taken_at: Optional[datetime] = None
    snoozed_until: Optional[datetime] = None

    model_config = {"from_attributes": True}





class DoseActionRequest(BaseModel):
    action: str
    snooze_minutes: Optional[int] = Field(
        default=None,
        ge=1,
        le=1440
    )

    @field_validator("action")
    @classmethod
    def validate_action(cls, value):
        allowed_actions = ["taken", "missed", "snooze"]

        if value not in allowed_actions:
            raise ValueError(
                "Action must be taken, missed, or snooze."
            )

        return value

    @field_validator("snooze_minutes")
    @classmethod
    def validate_snooze_minutes(cls, value, info):
        if info.data.get("action") == "snooze" and value is None:
            raise ValueError(
                "Snooze duration is required for snooze action."
            )

        return value


# ==============================
# MILESTONE 2: MEDICATION RECURRENCE
# ==============================

class MedicationRecurrenceCreate(BaseModel):
    recurrence_type: str = Field(
        min_length=1,
        max_length=20
    )

    interval_value: int = Field(
        default=1,
        ge=1,
        le=365
    )

    interval_unit: Optional[str] = None

    weekdays: Optional[list[int]] = None

    day_of_month: Optional[int] = Field(
        default=None,
        ge=1,
        le=31
    )

    @field_validator("recurrence_type")
    @classmethod
    def validate_recurrence_type(cls, value):
        value = value.strip().lower()

        allowed_types = [
            "daily",
            "weekly",
            "monthly",
            "interval"
        ]

        if value not in allowed_types:
            raise ValueError(
                "Recurrence type must be daily, weekly, monthly, or interval."
            )

        return value

    @field_validator("interval_unit")
    @classmethod
    def validate_interval_unit(cls, value):
        if value is not None:
            value = value.strip().lower()

            if value not in ["days", "weeks", "months"]:
                raise ValueError(
                    "Interval unit must be days, weeks, or months."
                )

        return value

    @field_validator("weekdays")
    @classmethod
    def validate_weekdays(cls, value):
        if value is not None:
            if not value:
                raise ValueError("Select at least one weekday.")

            if any(day < 0 or day > 6 for day in value):
                raise ValueError(
                    "Weekdays must use values from 0 (Monday) to 6 (Sunday)."
                )

            if len(value) != len(set(value)):
                raise ValueError("Duplicate weekdays are not allowed.")

            return sorted(value)

        return value

    @field_validator("recurrence_type")
    @classmethod
    def validate_recurrence_configuration(cls, value, info):
        # Additional cross-field validation is handled below.
        return value

    def model_post_init(self, context):
        if self.recurrence_type == "daily":
            if self.interval_unit not in [None, "days"]:
                raise ValueError("Daily recurrence must use days.")
            if self.weekdays is not None or self.day_of_month is not None:
                raise ValueError(
                    "Daily recurrence cannot include weekdays or day_of_month."
                )

        elif self.recurrence_type == "weekly":
            if not self.weekdays:
                raise ValueError(
                    "Select at least one weekday for weekly recurrence."
                )
            if self.interval_unit not in [None, "weeks"]:
                raise ValueError("Weekly recurrence must use weeks.")
            if self.day_of_month is not None:
                raise ValueError(
                    "Weekly recurrence cannot include day_of_month."
                )

        elif self.recurrence_type == "monthly":
            if self.day_of_month is None:
                raise ValueError(
                    "day_of_month is required for monthly recurrence."
                )
            if self.interval_unit not in [None, "months"]:
                raise ValueError("Monthly recurrence must use months.")
            if self.weekdays is not None:
                raise ValueError(
                    "Monthly recurrence cannot include weekdays."
                )

        elif self.recurrence_type == "interval":
            if self.interval_unit not in ["days", "weeks", "months"]:
                raise ValueError(
                    "Custom interval requires days, weeks, or months."
                )
            if self.weekdays is not None or self.day_of_month is not None:
                raise ValueError(
                    "Custom interval cannot include weekdays or day_of_month."
                )


class MedicationRecurrenceResponse(BaseModel):
    id: int
    medication_id: int
    recurrence_type: str
    interval_value: int
    interval_unit: Optional[str] = None
    weekdays: Optional[list[int]] = None
    day_of_month: Optional[int] = None
    anchor_date: date
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

# ==========================================
# MILESTONE 3 - REFILL PREDICTION
# ==========================================

class MedicationRefillPredictionResponse(BaseModel):
    medication_id: int
    medicine_name: str
    current_stock: Decimal
    stock_unit: str
    average_daily_consumption: Optional[Decimal] = None
    estimated_days_remaining: Optional[int] = None
    predicted_depletion_date: Optional[date] = None
    recommended_refill_date: Optional[date] = None
    analysis_period_days: int = 30
    prediction_status: str
    message: str

# ==========================================
# MILESTONE 3: ADHERENCE ANALYTICS
# ==========================================

class MedicationAdherenceResponse(BaseModel):
    patient_id: int
    period: str
    start_date: date
    end_date: date

    total_doses: int
    taken_doses: int
    missed_doses: int
    pending_doses: int

    adherence_percentage: float
    completed_doses: int
    message: str