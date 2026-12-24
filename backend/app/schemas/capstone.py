from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class CarePlanMedicationItem(BaseModel):
    name: str
    dosage: str = "500 mg"
    form: str = "Tablet"
    frequency: str = "Once daily"
    meal_relation: str = "After Meal"
    schedule_times: List[str] = ["08:00"]
    quantity: int = 30
    instructions: Optional[str] = None


class CarePlanGenerateRequest(BaseModel):
    patient_id: Optional[int] = None
    title: Optional[str] = "Post-Consultation Care Plan"
    consultation_notes: str = Field(..., min_length=10)
    use_ai_refinement: bool = False


class CarePlanUpdateRequest(BaseModel):
    title: Optional[str] = None
    patient_summary: Optional[str] = None
    medications: Optional[List[CarePlanMedicationItem]] = None
    follow_up_date: Optional[str] = None
    lifestyle_recommendations: Optional[List[str]] = None
    red_flag_symptoms: Optional[List[str]] = None


class CarePlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_user_id: int
    patient_name: Optional[str] = None
    author_user_id: int
    title: str
    raw_consultation_notes: str
    patient_summary: str
    medications: List[CarePlanMedicationItem] = []
    follow_up_date: Optional[str] = None
    lifestyle_recommendations: List[str] = []
    red_flag_symptoms: List[str] = []
    status: str
    edit_count: int
    estimated_minutes_saved: float
    approved_by_email: Optional[str] = None
    approved_at: Optional[datetime] = None
    imported_to_tracker: bool = False
    created_at: datetime


class CarePlanMetricsResponse(BaseModel):
    total_plans: int
    draft_count: int
    approved_count: int
    approval_rate_pct: float
    avg_edits_per_plan: float
    total_estimated_minutes_saved: float


class DrugInteractionItem(BaseModel):
    interaction_type: str  # "DRUG_DRUG" | "FOOD_DRUG"
    severity: str  # "HIGH" | "MODERATE" | "LOW"
    primary_drug: str
    interacting_with: str
    clinical_effect: str
    recommendation: str
    source: str = "Clinical Safety Knowledge Base"


class SafetyCheckCandidateRequest(BaseModel):
    candidate_drug: str = Field(..., min_length=2)
    patient_id: Optional[int] = None


class SafetyReportResponse(BaseModel):
    patient_user_id: int
    checked_medicines: List[str]
    polypharmacy_risk: str  # "LOW" | "MODERATE" | "HIGH"
    total_interactions: int
    drug_drug_interactions: List[DrugInteractionItem] = []
    food_drug_interactions: List[DrugInteractionItem] = []
    openfda_status: str = "offline_verified"


class EmergencySOSRequest(BaseModel):
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_label: Optional[str] = None
    note: Optional[str] = "Urgent medication / patient emergency SOS triggered."


class EmergencySOSResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_user_id: int
    patient_name: Optional[str] = None
    emergency_contact: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_label: Optional[str] = None
    note: Optional[str] = None
    caregivers_notified_count: int
    status: str
    created_at: datetime
