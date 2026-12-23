from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class MedicineCreate(BaseModel):
    patient_id: int | None = Field(default=None, gt=0)
    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=4000)
    dosage: str = Field(min_length=1, max_length=120)
    quantity: float = Field(ge=0)
    stock_unit: str = Field(default="unit", min_length=1, max_length=32)
    expiry_date: date | None = None
    start_date: date | None = None
    end_date: date | None = None
    disease: str | None = Field(default=None, max_length=160)
    source: Literal["manual", "ocr"] = "manual"
    ocr_text: str | None = Field(default=None, max_length=10000)
    details_confirmed_by_user: bool = False

    @model_validator(mode="after")
    def validate_date_order(self) -> "MedicineCreate":
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("End date cannot be before start date")
        return self


class MedicineUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=4000)
    dosage: str | None = Field(default=None, min_length=1, max_length=120)
    quantity: float | None = Field(default=None, ge=0)
    stock_unit: str | None = Field(default=None, min_length=1, max_length=32)
    expiry_date: date | None = None
    start_date: date | None = None
    end_date: date | None = None
    disease: str | None = Field(default=None, max_length=160)
    details_confirmed_by_user: bool | None = None

    @model_validator(mode="after")
    def require_fields(self) -> "MedicineUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one medicine field must be provided")
        return self


class MedicineResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    name: str
    description: str | None
    dosage: str
    quantity: float
    stock_unit: str
    expiry_date: date | None
    start_date: date | None
    end_date: date | None
    disease: str | None
    source: str
    ocr_text: str | None
    details_confirmed_by_user: bool
    created_at: datetime
    updated_at: datetime


class ScheduleCreate(BaseModel):
    medicine_id: int = Field(gt=0)
    time_of_day: Literal["morning", "afternoon", "night", "custom"]
    scheduled_time: time
    units_per_dose: float = Field(gt=0)
    days_of_week: list[int] = Field(default_factory=lambda: list(range(7)))

    @model_validator(mode="after")
    def validate_weekdays(self) -> "ScheduleCreate":
        if not self.days_of_week or any(day < 0 or day > 6 for day in self.days_of_week):
            raise ValueError("days_of_week must contain values from 0 to 6")
        self.days_of_week = sorted(set(self.days_of_week))
        return self


class ScheduleUpdate(BaseModel):
    time_of_day: Literal["morning", "afternoon", "night", "custom"] | None = None
    scheduled_time: time | None = None
    units_per_dose: float | None = Field(default=None, gt=0)
    days_of_week: list[int] | None = None
    is_active: bool | None = None

    @model_validator(mode="after")
    def validate_fields(self) -> "ScheduleUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one schedule field must be provided")
        if self.days_of_week is not None:
            if not self.days_of_week or any(day < 0 or day > 6 for day in self.days_of_week):
                raise ValueError("days_of_week must contain values from 0 to 6")
            self.days_of_week = sorted(set(self.days_of_week))
        return self


class ScheduleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    medicine_id: int
    patient_id: int
    time_of_day: str
    scheduled_time: time
    units_per_dose: float
    days_of_week: list[int]
    is_active: bool
    created_at: datetime
    updated_at: datetime


class ReminderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    schedule_id: int | None
    medicine_id: int | None
    patient_id: int
    scheduled_date: date
    scheduled_for: datetime
    dose_quantity: float
    status: str
    snoozed_until: datetime | None
    created_at: datetime


class MedicationLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    reminder_id: int | None
    medicine_id: int | None
    patient_id: int
    status: str
    scheduled_for: datetime
    dose_quantity: float
    taken_at: datetime | None
    recorded_by: int
    created_at: datetime


class SnoozeRequest(BaseModel):
    minutes: int = Field(default=15, ge=5, le=240)


class OCRDraft(BaseModel):
    extracted_text: str
    suggested_name: str | None
    suggested_dosage: str | None
    details_confirmed_by_user: bool = False
    instructions: str = (
        "OCR output is unverified. Review and correct every field; "
        "do not use it as medical advice or a prescription."
    )


class RefillPrediction(BaseModel):
    medicine_id: int
    medicine_name: str
    quantity_remaining: float
    stock_unit: str
    estimated_daily_consumption: float | None
    estimated_days_remaining: float | None
    estimated_depletion_date: date | None
    low_stock: bool
    is_estimate: bool = True
    disclaimer: str = (
        "This is a stock estimate from recorded schedules and adherence, "
        "not a prescription or a medical recommendation."
    )


class AdherenceSummary(BaseModel):
    period: str
    start_date: date
    end_date: date
    scheduled_doses: int
    taken_doses: int
    missed_doses: int
    adherence_percentage: float


class DashboardResponse(BaseModel):
    total_medicines: int
    reminders_today: int
    taken_today: int
    missed_today: int
    adherence_percentage: float
    upcoming_reminders: list[ReminderResponse]
    low_stock_count: int
    refill_predictions: list[RefillPrediction]


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    message: str
    category: str
    channel: str
    related_medicine_id: int | None
    related_reminder_id: int | None
    read_at: datetime | None
    created_at: datetime
