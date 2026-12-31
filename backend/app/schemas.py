from datetime import date

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    role: str = Field(pattern="^(patient|caregiver)$")

    @field_validator("password")
    @classmethod
    def has_letter_and_digit(cls, v: str) -> str:
        if not any(c.isalpha() for c in v) or not any(c.isdigit() for c in v):
            raise ValueError("Password must contain letters and numbers")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str
    email: EmailStr
    role: str
    is_active: bool


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class PatientProfileIn(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    date_of_birth: date | None = None
    contact_number: str | None = Field(default=None, max_length=30)
    conditions: list[str] | None = None


class PatientProfileOut(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: EmailStr
    date_of_birth: date | None
    contact_number: str | None
    conditions: list[str]


class CaregiverProfileIn(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    contact_number: str | None = Field(default=None, max_length=30)


class CaregiverProfileOut(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: EmailStr
    contact_number: str | None
    patients: list[PatientProfileOut]


class AssignmentIn(BaseModel):
    caregiver_id: int  # caregiver profile id
    patient_id: int  # patient profile id


class AssignmentOut(BaseModel):
    id: int
    caregiver_id: int
    caregiver_name: str
    patient_id: int
    patient_name: str


class ActiveIn(BaseModel):
    is_active: bool


# ---------------------------------------------------------------------------
# Milestone 2
# ---------------------------------------------------------------------------
import re  # noqa: E402
from datetime import datetime, time  # noqa: E402
from typing import Literal  # noqa: E402

from pydantic import model_validator  # noqa: E402

MedicineType = Literal["tablet", "capsule", "syrup", "injection", "drops", "inhaler", "ointment", "other"]
HHMM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


class MedicineIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    medicine_type: MedicineType
    dosage: str = Field(min_length=1, max_length=60)
    total_quantity: int = Field(ge=0, le=100000)
    frequency: int = Field(ge=1, le=6)
    health_condition: str | None = Field(default=None, max_length=100)
    start_date: date
    end_date: date | None = None
    instructions: str | None = Field(default=None, max_length=1000)
    status: Literal["active", "discontinued"] = "active"

    @model_validator(mode="after")
    def check_dates(self):
        if self.end_date and self.end_date < self.start_date:
            raise ValueError("End date cannot be before the start date")
        self.name = self.name.strip()
        if not self.name:
            raise ValueError("Medicine name is required")
        return self


class MedicineOut(MedicineIn):
    id: int
    schedule_count: int = 0
    remaining: float | None = None
    days_left: int | None = None
    refill_status: str | None = None


class ScheduleIn(BaseModel):
    medicine_id: int
    dose_amount: str = Field(min_length=1, max_length=60)
    times: list[str] = Field(min_length=1, max_length=6)
    start_date: date
    end_date: date | None = None
    repeat_type: Literal["daily", "weekly"] = "daily"
    repeat_days: list[int] | None = None
    is_active: bool = True

    @model_validator(mode="after")
    def check(self):
        for t in self.times:
            if not HHMM.match(t):
                raise ValueError("Times must look like 08:00 (24-hour)")
        if len(set(self.times)) != len(self.times):
            raise ValueError("Each dose time must be different")
        self.times = sorted(self.times)
        if self.end_date and self.end_date < self.start_date:
            raise ValueError("End date cannot be before the start date")
        if self.repeat_type == "weekly":
            if not self.repeat_days or any(d < 0 or d > 6 for d in self.repeat_days):
                raise ValueError("Choose at least one day of the week")
            self.repeat_days = sorted(set(self.repeat_days))
        else:
            self.repeat_days = None
        return self


class ScheduleOut(BaseModel):
    id: int
    medicine_id: int
    medicine_name: str
    dose_amount: str
    frequency: int
    times: list[str]
    start_date: date
    end_date: date | None
    repeat_type: str
    repeat_days: list[int] | None
    is_active: bool


class DoseOut(BaseModel):
    id: int | None  # null for a dose that is planned but not due yet
    schedule_id: int | None
    medicine_id: int | None
    medicine_name: str
    dose_amount: str
    scheduled_at: datetime
    date: date
    time: str
    period: str
    status: str  # taken | missed | pending | snoozed | upcoming
    reminder_sent_at: datetime | None = None
    action_at: datetime | None = None
    snooze_until: datetime | None = None
    snooze_count: int = 0
    auto_missed: bool = False


class DoseActionIn(BaseModel):
    action: Literal["taken", "missed", "snooze"]


class DayCount(BaseModel):
    date: date
    taken: int
    missed: int
    pending: int


class HistorySummary(BaseModel):
    taken: int
    missed: int
    pending: int
    adherence: int | None  # percent, null when nothing is recorded yet


class HistoryOut(BaseModel):
    range: str
    start: date
    end: date
    summary: HistorySummary
    days: list[DayCount]
    items: list[DoseOut]


class DashboardOut(BaseModel):
    medicines_active: int
    today: list[DoseOut]
    taken_today: int
    missed_today: int
    total_today: int
    next_dose: DoseOut | None
    week: list[DayCount]
    week_adherence: int | None
    streak: int


class DeviceIn(BaseModel):
    token: str = Field(min_length=20, max_length=512)


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    type: str
    title: str
    body: str
    dose_id: int | None
    is_read: bool
    push_status: str
    created_at: datetime
