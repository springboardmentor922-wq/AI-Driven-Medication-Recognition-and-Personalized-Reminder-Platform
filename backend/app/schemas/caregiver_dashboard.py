from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class CaregiverDashboardCondition(BaseModel):
    id: int
    name: str
    details: str | None


class CaregiverDashboardMedicineScan(BaseModel):
    id: int
    brand_name: str | None
    strength: str
    expiry_date: date | None
    batch_number: str | None
    manufacturer: str | None
    scan_source: Literal["camera", "upload", "manual"]
    scanned_at: datetime


class CaregiverDashboardMedicine(BaseModel):
    id: int
    medicine_name: str
    medicine_type: str
    dosage: str
    total_quantity: float
    quantity_unit: str | None
    is_active: bool
    available_quantity: float | None
    confirmed_consumed_quantity: float
    estimated_daily_consumption: float | None
    remaining_days: float | None
    estimated_depletion_date: date | None
    refill_status: Literal[
        "sufficient_stock", "running_low", "refill_required", "out_of_stock",
        "unavailable", "discontinued",
    ]
    prediction_note: str | None
    scan_history: list[CaregiverDashboardMedicineScan] = Field(
        default_factory=list,
    )


class CaregiverDashboardSchedule(BaseModel):
    id: int
    medicine_id: int
    dosage_per_dose: str
    frequency: str
    scheduled_times: list[time]
    start_date: date
    end_date: date | None
    repeat_type: str
    repeat_days: list[str]
    is_active: bool


class CaregiverDashboardPatient(BaseModel):
    patient_id: int
    full_name: str
    email: EmailStr
    age: int | None
    conditions: list[CaregiverDashboardCondition]
    medicines: list[CaregiverDashboardMedicine]
    schedules: list[CaregiverDashboardSchedule]


class CaregiverDashboardDose(BaseModel):
    id: str
    patient_id: int
    patient_name: str
    schedule_id: int
    medicine_id: int
    medicine_name: str
    dosage: str
    scheduled_at: datetime
    status: Literal["taken", "missed", "pending"]
    action_at: datetime | None


class CaregiverDashboardRefillAlert(BaseModel):
    patient_id: int
    patient_name: str
    medicine_id: int
    medicine_name: str
    total_quantity: float
    remaining_days: float
    available_quantity: float
    quantity_unit: str
    estimated_depletion_date: date
    refill_status: Literal["running_low", "refill_required", "out_of_stock"]


class CaregiverDashboardSummary(BaseModel):
    assigned_patients: int
    doses_taken_today: int
    missed_doses_today: int
    total_doses_today: int
    refill_alerts: int


class CaregiverDashboardResponse(BaseModel):
    patients: list[CaregiverDashboardPatient]
    today_schedules: list[CaregiverDashboardDose]
    refill_alerts: list[CaregiverDashboardRefillAlert]
    summary: CaregiverDashboardSummary
