from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field, ConfigDict


# ==============================================================================
# MILESTONE 3: OCR RECOGNITION SCHEMAS
# ==============================================================================

class ExtractedMedicineItem(BaseModel):
    name: str
    dosage: str = "500 mg"
    form: str = "Tablet"
    quantity: int = 30
    frequency: str = "Once daily"
    disease_category: str = "General"
    health_condition: Optional[str] = None
    meal_relation: str = "After Meal"
    instructions: Optional[str] = None
    schedule_times: List[str] = ["08:00"]
    confidence: float = 0.92
    source_line: Optional[str] = None


class OCRExtractRequest(BaseModel):
    raw_text: str = Field(..., min_length=2)
    filename: Optional[str] = "prescription.txt"
    file_type: Optional[str] = "text"
    ocr_engine: Optional[str] = "Clinical NLP Parser"


class OCRExtractResponse(BaseModel):
    scan_id: int
    filename: str
    file_type: str
    ocr_engine: str
    raw_text: str
    overall_confidence: float
    extracted_medicines: List[ExtractedMedicineItem]
    warnings: List[str] = []
    created_at: datetime


class OCRImportRequest(BaseModel):
    scan_id: Optional[int] = None
    medicines: List[ExtractedMedicineItem]
    patient_id: Optional[int] = None


class OCRImportResponse(BaseModel):
    imported_count: int
    medicine_ids: List[int]
    message: str


class PrescriptionScanSummary(BaseModel):
    id: int
    filename: str
    file_type: str
    ocr_engine: str
    overall_confidence: float
    medicines_imported_count: int
    extracted_count: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# MILESTONE 3 & 4: REFILL PREDICTION SCHEMAS
# ==============================================================================

class RefillForecastItem(BaseModel):
    medicine_id: int
    medicine_name: str
    dosage: str
    form: str
    disease_category: str
    health_condition: Optional[str] = None
    frequency: str
    current_stock: int
    low_stock_threshold: int
    scheduled_doses_per_day: float
    actual_avg_daily_consumption: float
    effective_daily_burn_rate: float
    days_remaining: Optional[float] = None
    estimated_depletion_date: Optional[str] = None
    recommended_refill_date: Optional[str] = None
    risk_level: str  # "CRITICAL", "LOW_SOON", "HEALTHY"
    alert_message: str


class RefillForecastSummaryResponse(BaseModel):
    patient_id: int
    total_active_medicines: int
    critical_refill_count: int
    upcoming_refill_count: int
    healthy_count: int
    forecasts: List[RefillForecastItem]


class RefillAlertTriggerResponse(BaseModel):
    alerts_sent: int
    critical_medicines: List[str]
    message: str


# ==============================================================================
# MILESTONE 3 & 4: ADHERENCE & ANALYTICS SCHEMAS
# ==============================================================================

class DailyAdherencePoint(BaseModel):
    date: str
    label: str
    taken: int
    missed: int
    snoozed: int
    total: int
    adherence_rate: float


class CategoryAdherenceItem(BaseModel):
    category: str
    medicine_count: int
    taken: int
    missed: int
    total_logs: int
    adherence_rate: float


class PeriodAdherenceItem(BaseModel):
    period: str
    taken: int
    missed: int
    snoozed: int
    total: int
    adherence_rate: float


class AdherenceAnalyticsResponse(BaseModel):
    patient_id: int
    days: int
    overall_adherence_rate: float
    consistency_score: float
    current_streak_days: int
    total_taken: int
    total_missed: int
    total_snoozed: int
    total_logs: int
    daily_trend: List[DailyAdherencePoint]
    by_disease_category: List[CategoryAdherenceItem]
    by_time_period: List[PeriodAdherenceItem]


class PlatformAnalyticsResponse(BaseModel):
    total_users: int
    total_patients: int
    total_caregivers: int
    total_active_medicines: int
    total_dose_logs: int
    platform_adherence_rate: float
    low_stock_alerts_count: int
    total_ocr_scans: int
    total_notifications_sent: int
