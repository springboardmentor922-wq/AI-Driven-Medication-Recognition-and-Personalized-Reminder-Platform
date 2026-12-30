import uuid
from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Index, JSON, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from backend.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Role(Base):
    __tablename__ = "roles"

    role_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    role_name: Mapped[str] = mapped_column(String(24), nullable=False, unique=True)
    users: Mapped[list["User"]] = relationship(back_populates="role")


class User(Base):
    __tablename__ = "users"
    __table_args__ = (Index("ix_users_role_id", "role_id"),)

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False, unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("roles.role_id", ondelete="RESTRICT"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    role: Mapped[Role] = relationship(back_populates="users")
    patient_profile: Mapped["PatientProfile | None"] = relationship(back_populates="user", uselist=False)
    caregiver_profile: Mapped["CaregiverProfile | None"] = relationship(back_populates="user", uselist=False)


class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    patient_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id", ondelete="RESTRICT"), nullable=False, unique=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    contact_number: Mapped[str | None] = mapped_column(String(32), nullable=True)

    user: Mapped[User] = relationship(back_populates="patient_profile")
    assignments: Mapped[list["CaregiverAssignment"]] = relationship(back_populates="patient")
    health_conditions: Mapped[list["HealthCondition"]] = relationship(back_populates="patient", cascade="all, delete-orphan")
    medicines: Mapped[list["Medicine"]] = relationship(back_populates="patient", cascade="all, delete-orphan")


class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"

    caregiver_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id", ondelete="RESTRICT"), nullable=False, unique=True)
    contact_number: Mapped[str | None] = mapped_column(String(32), nullable=True)

    user: Mapped[User] = relationship(back_populates="caregiver_profile")
    assignments: Mapped[list["CaregiverAssignment"]] = relationship(back_populates="caregiver")


class CaregiverAssignment(Base):
    __tablename__ = "caregiver_assignments"
    __table_args__ = (
        UniqueConstraint("caregiver_id", "patient_id", name="uq_caregiver_patient_assignment"),
        Index("ix_assignments_caregiver_assigned", "caregiver_id", "assigned_at"),
        Index("ix_assignments_patient_assigned", "patient_id", "assigned_at"),
    )

    assignment_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    caregiver_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("caregiver_profiles.caregiver_id", ondelete="RESTRICT"), nullable=False)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("patient_profiles.patient_id", ondelete="RESTRICT"), nullable=False)
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    caregiver: Mapped[CaregiverProfile] = relationship(back_populates="assignments")
    patient: Mapped[PatientProfile] = relationship(back_populates="assignments")


class HealthCondition(Base):
    __tablename__ = "health_conditions"
    __table_args__ = (Index("ix_health_conditions_patient_id", "patient_id"),)

    condition_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("patient_profiles.patient_id", ondelete="RESTRICT"), nullable=False)
    condition_name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    patient: Mapped[PatientProfile] = relationship(back_populates="health_conditions")


class RevokedToken(Base):
    __tablename__ = "revoked_tokens"

    jti: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    revoked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class AdminAuditEvent(Base):
    __tablename__ = "admin_audit_events"
    __table_args__ = (Index("ix_admin_audit_actor_created", "actor_user_id", "created_at"),)

    event_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    actor_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id", ondelete="RESTRICT"), nullable=False)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.user_id", ondelete="SET NULL"), nullable=True)
    event_metadata: Mapped[dict] = mapped_column("metadata", JSON().with_variant(JSONB, "postgresql"), nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class Medicine(Base):
    __tablename__ = "medicines"
    __table_args__ = (
        Index("ix_medicines_patient_status", "patient_id", "status"),
        Index("ix_medicines_patient_dates", "patient_id", "start_date", "end_date"),
    )

    medicine_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("patient_profiles.patient_id", ondelete="RESTRICT"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    brand_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    generic_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    medicine_type: Mapped[str] = mapped_column(String(40), nullable=False, default="Tablet")
    strength: Mapped[str | None] = mapped_column(String(80), nullable=True)
    category: Mapped[str | None] = mapped_column(String(80), nullable=True)
    image_storage_name: Mapped[str | None] = mapped_column(String(180), nullable=True)
    prescription_storage_name: Mapped[str | None] = mapped_column(String(180), nullable=True)
    dosage_amount: Mapped[str] = mapped_column(String(100), nullable=False)
    dosage_unit: Mapped[str | None] = mapped_column(String(40), nullable=True)
    units_per_dose: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    frequency: Mapped[str] = mapped_column(String(24), nullable=False, default="once_daily")
    duration_days: Mapped[int] = mapped_column(nullable=False, default=30)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    timing_slots: Mapped[list[dict]] = mapped_column(JSON().with_variant(JSONB, "postgresql"), nullable=False)
    food_instruction: Mapped[str] = mapped_column(String(32), nullable=False, default="none")
    instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    prescriber_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    prescriber_contact: Mapped[str | None] = mapped_column(String(240), nullable=True)
    initial_quantity: Mapped[float] = mapped_column(Float, nullable=False, default=30.0)
    current_stock: Mapped[float] = mapped_column(Float, nullable=False, default=30.0)
    quantity_unit: Mapped[str] = mapped_column(String(32), nullable=False, default="tablets")
    low_stock_threshold: Mapped[float] = mapped_column(Float, nullable=False, default=5.0)
    refill_cycle: Mapped[int] = mapped_column(nullable=False, default=0, server_default="0")
    reminders_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    notification_preference: Mapped[str] = mapped_column(String(16), nullable=False, default="in_app")
    snooze_minutes: Mapped[int] = mapped_column(nullable=False, default=10)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="active")
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    patient: Mapped[PatientProfile] = relationship(back_populates="medicines")
    doses: Mapped[list["DoseRecord"]] = relationship(back_populates="medicine", cascade="all, delete-orphan")


class DoseRecord(Base):
    __tablename__ = "dose_records"
    __table_args__ = (
        UniqueConstraint("medicine_id", "scheduled_for", name="uq_dose_medicine_schedule"),
        Index("ix_dose_records_scheduled_for", "scheduled_for"),
    )

    dose_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    medicine_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("medicines.medicine_id", ondelete="CASCADE"), nullable=False)
    scheduled_for: Mapped[datetime] = mapped_column(DateTime(timezone=False), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    snoozed_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=False), nullable=True)
    taken_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=False), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    medicine: Mapped[Medicine] = relationship(back_populates="doses")


class RefillNotification(Base):
    __tablename__ = "refill_notifications"
    __table_args__ = (
        UniqueConstraint("medicine_id", "event_key", name="uq_refill_notification_event"),
        Index("ix_refill_notifications_patient_resolved_created", "patient_id", "resolved_at", "created_at"),
    )

    notification_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("patient_profiles.patient_id", ondelete="CASCADE"), nullable=False)
    medicine_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("medicines.medicine_id", ondelete="CASCADE"), nullable=False)
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    event_key: Mapped[str] = mapped_column(String(64), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    remaining_quantity: Mapped[float] = mapped_column(Float, nullable=False)
    quantity_unit: Mapped[str] = mapped_column(String(32), nullable=False)
    expected_refill_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    medicine: Mapped[Medicine] = relationship()


class PatientDevice(Base):
    __tablename__ = "patient_devices"
    __table_args__ = (
        UniqueConstraint("token", name="uq_patient_devices_token"),
        Index("ix_patient_devices_patient_id", "patient_id"),
    )

    device_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("patient_profiles.patient_id", ondelete="CASCADE"), nullable=False)
    token: Mapped[str] = mapped_column(String(4096), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class ReminderDelivery(Base):
    __tablename__ = "reminder_deliveries"
    __table_args__ = (
        UniqueConstraint("dose_id", "device_id", "trigger_for", name="uq_reminder_delivery_trigger"),
        Index("ix_reminder_deliveries_status_attempted", "status", "attempted_at"),
    )

    delivery_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dose_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("dose_records.dose_id", ondelete="CASCADE"), nullable=False)
    device_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("patient_devices.device_id", ondelete="CASCADE"), nullable=False)
    trigger_for: Mapped[datetime] = mapped_column(DateTime(timezone=False), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="sending")
    attempted_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), nullable=False, default=datetime.now)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=False), nullable=True)