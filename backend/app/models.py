from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

ROLE_PATIENT = "patient"
ROLE_CAREGIVER = "caregiver"
ROLE_ADMIN = "admin"


def _now():
    return datetime.now(timezone.utc)


class Role(Base):
    __tablename__ = "roles"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(20), unique=True)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    role: Mapped[Role] = relationship()
    patient_profile: Mapped["PatientProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    caregiver_profile: Mapped["CaregiverProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )


class PatientProfile(Base):
    __tablename__ = "patient_profiles"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    contact_number: Mapped[str | None] = mapped_column(String(30), nullable=True)

    user: Mapped[User] = relationship(back_populates="patient_profile")
    conditions: Mapped[list["HealthCondition"]] = relationship(
        back_populates="patient", cascade="all, delete-orphan"
    )
    assignments: Mapped[list["CaregiverAssignment"]] = relationship(
        back_populates="patient", cascade="all, delete-orphan"
    )


class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    contact_number: Mapped[str | None] = mapped_column(String(30), nullable=True)

    user: Mapped[User] = relationship(back_populates="caregiver_profile")
    assignments: Mapped[list["CaregiverAssignment"]] = relationship(
        back_populates="caregiver", cascade="all, delete-orphan"
    )


class CaregiverAssignment(Base):
    __tablename__ = "caregiver_assignments"
    __table_args__ = (UniqueConstraint("caregiver_id", "patient_id", name="uq_caregiver_patient"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    caregiver_id: Mapped[int] = mapped_column(ForeignKey("caregiver_profiles.id"))
    patient_id: Mapped[int] = mapped_column(ForeignKey("patient_profiles.id"))
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    caregiver: Mapped[CaregiverProfile] = relationship(back_populates="assignments")
    patient: Mapped[PatientProfile] = relationship(back_populates="assignments")


class HealthCondition(Base):
    __tablename__ = "health_conditions"
    id: Mapped[int] = mapped_column(primary_key=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patient_profiles.id"))
    name: Mapped[str] = mapped_column(String(100))

    patient: Mapped[PatientProfile] = relationship(back_populates="conditions")


# ---------------------------------------------------------------------------
# Milestone 2: medicines, schedules, dose history, notifications
# ---------------------------------------------------------------------------
from sqlalchemy import Integer, Text, Time, DateTime as _DT  # noqa: E402
from datetime import time  # noqa: E402


class Medicine(Base):
    __tablename__ = "medicines"
    id: Mapped[int] = mapped_column(primary_key=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patient_profiles.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    medicine_type: Mapped[str] = mapped_column(String(30))
    dosage: Mapped[str] = mapped_column(String(60))
    total_quantity: Mapped[int] = mapped_column(Integer, default=0)
    frequency: Mapped[int] = mapped_column(Integer, default=1)
    health_condition: Mapped[str | None] = mapped_column(String(100), nullable=True)
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | discontinued
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    schedules: Mapped[list["Schedule"]] = relationship(back_populates="medicine", cascade="all, delete-orphan")
    stock: Mapped["MedicineStock | None"] = relationship(uselist=False, cascade="all, delete-orphan")
    stock_events: Mapped[list["StockEvent"]] = relationship(cascade="all, delete-orphan", order_by="StockEvent.id")
    prescription_links: Mapped[list["PrescriptionMedicine"]] = relationship(cascade="all, delete-orphan")


class Schedule(Base):
    __tablename__ = "schedules"
    id: Mapped[int] = mapped_column(primary_key=True)
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id"))
    patient_id: Mapped[int] = mapped_column(ForeignKey("patient_profiles.id"), index=True)
    dose_amount: Mapped[str] = mapped_column(String(60))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    repeat_type: Mapped[str] = mapped_column(String(10), default="daily")  # daily | weekly
    repeat_days: Mapped[str | None] = mapped_column(String(20), nullable=True)  # "0,2,4" (Mon=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Doses before this moment are never generated, so a schedule created at 3 PM
    # does not instantly create a "missed" 8 AM dose.
    effective_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    medicine: Mapped[Medicine] = relationship(back_populates="schedules")
    times: Mapped[list["ScheduleTime"]] = relationship(
        back_populates="schedule", cascade="all, delete-orphan", order_by="ScheduleTime.time"
    )


class ScheduleTime(Base):
    __tablename__ = "schedule_times"
    id: Mapped[int] = mapped_column(primary_key=True)
    schedule_id: Mapped[int] = mapped_column(ForeignKey("schedules.id"))
    time: Mapped[time] = mapped_column(Time)

    schedule: Mapped[Schedule] = relationship(back_populates="times")


class DoseLog(Base):
    """One row per scheduled dose. This is the medication history."""

    __tablename__ = "dose_logs"
    __table_args__ = (UniqueConstraint("schedule_id", "scheduled_at", name="uq_dose_schedule_time"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patient_profiles.id"), index=True)
    medicine_id: Mapped[int | None] = mapped_column(ForeignKey("medicines.id", ondelete="SET NULL"), nullable=True)
    schedule_id: Mapped[int | None] = mapped_column(ForeignKey("schedules.id", ondelete="SET NULL"), nullable=True)
    medicine_name: Mapped[str] = mapped_column(String(120))  # snapshot, so history survives edits
    dose_amount: Mapped[str] = mapped_column(String(60))
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending | taken | missed
    reminder_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    action_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    snooze_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    snooze_count: Mapped[int] = mapped_column(Integer, default=0)
    auto_missed: Mapped[bool] = mapped_column(Boolean, default=False)


class DeviceToken(Base):
    __tablename__ = "device_tokens"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    token: Mapped[str] = mapped_column(String(512), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(30))  # medicine_reminder | missed_dose | snoozed_reminder | schedule_update
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(String(400))
    dose_id: Mapped[int | None] = mapped_column(ForeignKey("dose_logs.id", ondelete="SET NULL"), nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    push_status: Mapped[str] = mapped_column(String(20), default="skipped")  # sent | failed | skipped | no_token
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


# ---------------------------------------------------------------------------
# Milestone 3 and 4: stock and refills, prescriptions, runtime settings
# (all new tables, so databases created for Milestone 2 only gain tables, never change)
# ---------------------------------------------------------------------------
from sqlalchemy import Float  # noqa: E402


class MedicineStock(Base):
    """Stock counting for one medicine. remaining = stock_base - units taken since stock_set_at."""

    __tablename__ = "medicine_stock"
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id", ondelete="CASCADE"), primary_key=True)
    stock_base: Mapped[float] = mapped_column(Float, default=0)
    stock_set_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    units_per_dose: Mapped[float | None] = mapped_column(Float, nullable=True)  # null = read it from each dose
    refill_lead_days: Mapped[int | None] = mapped_column(Integer, nullable=True)  # null = platform default


class StockEvent(Base):
    __tablename__ = "stock_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # initial | refill | count
    quantity: Mapped[float] = mapped_column(Float)  # units added (refill) or counted (count / initial)
    remaining_after: Mapped[float] = mapped_column(Float)
    note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Prescription(Base):
    __tablename__ = "prescriptions"
    id: Mapped[int] = mapped_column(primary_key=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patient_profiles.id"), index=True)
    doctor_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    issued_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    stored_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    original_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    links: Mapped[list["PrescriptionMedicine"]] = relationship(cascade="all, delete-orphan")


class PrescriptionMedicine(Base):
    __tablename__ = "prescription_medicines"
    prescription_id: Mapped[int] = mapped_column(ForeignKey("prescriptions.id", ondelete="CASCADE"), primary_key=True)
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id", ondelete="CASCADE"), primary_key=True)

    medicine: Mapped["Medicine"] = relationship(viewonly=True)


class AppSetting(Base):
    """Settings the admin can change at runtime (Module 1: configure notification settings)."""

    __tablename__ = "app_settings"
    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[str] = mapped_column(String(200))
