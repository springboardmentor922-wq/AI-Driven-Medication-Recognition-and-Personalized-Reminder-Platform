from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


# Schedule Schemas
class ScheduleBase(BaseModel):
    time_str: str = Field(..., example="08:00")
    label: Optional[str] = Field(None, example="Morning Dose")
    dosage: Optional[str] = Field(None, example="500 mg")
    frequency: Optional[str] = Field("Daily", example="Daily")
    start_date: Optional[str] = Field(None, example="2026-05-01")
    end_date: Optional[str] = Field(None, example="2026-06-01")
    repeat_days: Optional[str] = Field("Daily", example="Daily")


class ScheduleCreate(ScheduleBase):
    pass


class ScheduleCreateRequest(ScheduleBase):
    medicine_id: int = Field(..., example=1)


class ScheduleUpdateRequest(BaseModel):
    time_str: Optional[str] = None
    label: Optional[str] = None
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    repeat_days: Optional[str] = None
    is_active: Optional[bool] = None


class ScheduleResponse(ScheduleBase):
    id: int
    medicine_id: int
    is_active: bool

    class Config:
        from_attributes = True


class ScheduleDetailResponse(ScheduleResponse):
    medicine_name: Optional[str] = None
    form: Optional[str] = None
    health_condition: Optional[str] = None
    time_period: Optional[str] = None

    class Config:
        from_attributes = True


# Medicine Schemas
class MedicineBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, example="Metformin")
    dosage: str = Field(..., min_length=1, max_length=100, example="500 mg")
    form: str = Field("Tablet", max_length=50, example="Tablet")
    disease_category: str = Field("General", max_length=100, example="Diabetes")
    health_condition: Optional[str] = Field(None, max_length=100, example="Type 2 Diabetes")
    frequency: str = Field("Once daily", max_length=50, example="Twice daily")
    meal_relation: str = Field("After Meal", max_length=50, example="After Meal")
    current_stock: int = Field(30, ge=0, example=30)
    low_stock_threshold: int = Field(5, ge=0, example=5)
    start_date: Optional[str] = Field(None, example="2026-05-01")
    end_date: Optional[str] = Field(None, example="2026-06-01")
    instructions: Optional[str] = Field(None, example="Take with a full glass of water after meals.")


class MedicineCreate(MedicineBase):
    schedule_times: List[str] = Field(default=["08:00"], example=["08:00", "20:00"])
    family_member_id: Optional[int] = None


class MedicineUpdate(BaseModel):
    name: Optional[str] = None
    dosage: Optional[str] = None
    form: Optional[str] = None
    disease_category: Optional[str] = None
    health_condition: Optional[str] = None
    frequency: Optional[str] = None
    meal_relation: Optional[str] = None
    current_stock: Optional[int] = None
    low_stock_threshold: Optional[int] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    instructions: Optional[str] = None
    is_active: Optional[bool] = None
    schedule_times: Optional[List[str]] = None


class MedicineRefill(BaseModel):
    quantity: int = Field(30, gt=0, example=30)


class MedicineResponse(MedicineBase):
    id: int
    user_id: int
    family_member_id: Optional[int] = None
    is_active: bool
    is_low_stock: bool = False
    schedules: List[ScheduleResponse] = []
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# Dose Action & Timeline Schemas
class DoseActionRequest(BaseModel):
    medicine_id: int
    schedule_id: Optional[int] = None
    scheduled_time: str = Field(..., example="08:00")
    action: str = Field("TAKEN", example="TAKEN")  # TAKEN, MISSED, SNOOZED
    snooze_minutes: Optional[int] = Field(15, example=15)
    notes: Optional[str] = Field(None, example="Taken after breakfast")


class DoseLogResponse(BaseModel):
    id: int
    medicine_id: int
    schedule_id: Optional[int] = None
    scheduled_time: str
    log_date: str
    action: str
    taken_at: datetime
    snooze_until: Optional[datetime] = None
    snooze_count: Optional[int] = 0
    notes: Optional[str] = None

    class Config:
        from_attributes = True


class TodayTimelineItem(BaseModel):
    timeline_id: str
    medicine_id: int
    medicine_name: str
    dosage: str
    form: str
    disease_category: str
    health_condition: Optional[str] = None
    meal_relation: str
    instructions: Optional[str] = None
    schedule_id: Optional[int] = None
    scheduled_time: str
    time_period: str  # "Morning", "Afternoon", "Evening", "Night"
    current_stock: int
    is_low_stock: bool
    status: str  # "PENDING", "DUE_NOW", "TAKEN", "MISSED", "SNOOZED"
    taken_at: Optional[datetime] = None
    snooze_until: Optional[datetime] = None
    snooze_count: int = 0


class TodaySummaryResponse(BaseModel):
    total_medicines: int
    today_scheduled_doses: int
    taken_doses: int
    missed_doses: int = 0
    snoozed_doses: int = 0
    pending_doses: int
    adherence_percentage: float
    low_stock_count: int
    timeline: List[TodayTimelineItem]


# Reminder & History Schemas
class DueReminderItem(BaseModel):
    medicine_id: int
    medicine_name: str
    dosage: str
    form: str
    health_condition: Optional[str] = None
    schedule_id: Optional[int] = None
    scheduled_time: str
    time_period: str
    instructions: Optional[str] = None
    current_stock: int
    is_snoozed: bool = False
    snooze_count: int = 0
    due_time_str: str


class MedicationHistoryItem(BaseModel):
    id: int
    medicine_id: int
    medicine_name: str
    dosage: str
    form: str
    health_condition: Optional[str] = None
    schedule_id: Optional[int] = None
    scheduled_time: str
    action: str  # TAKEN, MISSED, SNOOZED
    log_date: str
    taken_at: datetime
    snooze_until: Optional[datetime] = None
    snooze_count: int = 0
    notes: Optional[str] = None


class MedicationHistorySummary(BaseModel):
    interval: str  # "daily", "weekly", "monthly"
    start_date: str
    end_date: str
    total_doses: int
    taken_doses: int
    missed_doses: int
    snoozed_doses: int
    adherence_percentage: float
    items: List[MedicationHistoryItem]
