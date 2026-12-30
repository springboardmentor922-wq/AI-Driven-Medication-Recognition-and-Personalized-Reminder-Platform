from datetime import date
from typing import Literal

from pydantic import BaseModel


AdherencePeriod = Literal["daily", "weekly", "monthly", "custom"]
AdherenceState = Literal["taken", "missed", "postponed", "pending"]


class AdherenceCounts(BaseModel):
    total_scheduled_doses: int
    taken_doses: int
    missed_doses: int
    postponed_doses: int
    pending_doses: int
    postponed_events: int
    adherence_percentage: float | None


class AdherenceTrendPoint(AdherenceCounts):
    date: date


class MedicineAdherence(BaseModel):
    medicine_id: int
    medicine_name: str
    total_scheduled_doses: int
    taken_doses: int
    missed_doses: int
    postponed_doses: int
    pending_doses: int
    postponed_events: int
    adherence_percentage: float | None


class MissedDosePattern(BaseModel):
    label: str
    count: int


class MedicationAdherenceReport(BaseModel):
    period: AdherencePeriod
    start_date: date
    end_date: date
    eligible_through: date
    summary: AdherenceCounts
    trend: list[AdherenceTrendPoint]
    medicine_analysis: list[MedicineAdherence]
    missed_by_weekday: list[MissedDosePattern]
    missed_by_time_of_day: list[MissedDosePattern]
    adherence_definition: str
    postponed_definition: str
