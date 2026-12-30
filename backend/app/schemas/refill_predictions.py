from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel


RefillStatus = Literal[
    "sufficient_stock",
    "running_low",
    "refill_required",
    "out_of_stock",
    "unavailable",
    "discontinued",
]


class DosageScheduleAnalysis(BaseModel):
    schedule_id: int
    prescribed_quantity: str
    frequency: str
    scheduled_times: list[str]
    repeat_type: str
    repeat_days: list[str]
    is_active: bool
    applies_today: bool
    expected_daily_consumption: Decimal | None
    consumption_unit: str | None
    warnings: list[str]


class RefillPredictionResponse(BaseModel):
    medicine_id: int
    medicine_name: str
    is_active: bool
    quantity_as_of: datetime
    starting_quantity: Decimal
    quantity_unit: str | None
    available_quantity: Decimal | None
    confirmed_consumed_quantity: Decimal
    confirmed_consumption_last_30_days: Decimal
    missed_doses_since_quantity_update: int
    estimated_daily_consumption: Decimal | None
    remaining_days: float | None
    estimated_depletion_date: date | None
    refill_status: RefillStatus
    prediction_note: str | None
    prescribed_dosage: str
    dosage_schedules: list[DosageScheduleAnalysis]
    expected_daily_consumption: Decimal | None
    consumption_unit: str | None
    stock_comparison: Literal["comparable", "unavailable", "no_scheduled_consumption"]
    dosage_warnings: list[str]
    potential_conflicts: list[str]
