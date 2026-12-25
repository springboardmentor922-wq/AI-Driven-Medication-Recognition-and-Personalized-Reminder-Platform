from datetime import date, datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    phone = Column(String(50), nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), default="patient", nullable=False)  # patient | caregiver | admin
    oauth_provider = Column(String(64), nullable=True)
    oauth_sub = Column(String(255), nullable=True)
    emergency_contact_name = Column(String(255), nullable=True)
    emergency_contact_phone = Column(String(50), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    sessions = relationship("UserSession", back_populates="user", cascade="all, delete-orphan")
    patient_profiles = relationship("PatientProfile", back_populates="owner", cascade="all, delete-orphan")
    caregiver_assignments = relationship(
        "CaregiverAssignment",
        back_populates="caregiver",
        foreign_keys="CaregiverAssignment.caregiver_id",
        cascade="all, delete-orphan",
    )
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    notification_preference = relationship(
        "NotificationPreference",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )


class UserSession(Base):
    __tablename__ = "user_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    refresh_token_jti = Column(String(128), unique=True, nullable=False, index=True)
    user_agent = Column(String(255), nullable=True)
    ip_address = Column(String(64), nullable=True)
    revoked = Column(Boolean, default=False, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_active_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="sessions")


class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    full_name = Column(String(255), nullable=False)
    relationship_label = Column(String(64), default="Self", nullable=False)
    age = Column(Integer, nullable=True)
    gender = Column(String(32), nullable=True)
    blood_group = Column(String(16), nullable=True)
    chronic_conditions_json = Column(Text, default="[]", nullable=False)
    allergies = Column(Text, nullable=True)
    emergency_contact = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    owner = relationship("User", back_populates="patient_profiles")
    medicines = relationship("Medicine", back_populates="patient_profile", cascade="all, delete-orphan")
    prescriptions = relationship("Prescription", back_populates="patient_profile", cascade="all, delete-orphan")
    caregiver_links = relationship(
        "CaregiverAssignment", back_populates="patient_profile", cascade="all, delete-orphan"
    )
    adherence_records = relationship(
        "AdherenceRecord", back_populates="patient_profile", cascade="all, delete-orphan"
    )


class CaregiverAssignment(Base):
    __tablename__ = "caregiver_assignments"

    id = Column(Integer, primary_key=True, index=True)
    caregiver_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_profile_id = Column(
        Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    permission_level = Column(String(32), default="full", nullable=False)
    notify_missed_dose = Column(Boolean, default=True, nullable=False)
    notify_low_stock = Column(Boolean, default=True, nullable=False)
    notify_emergency = Column(Boolean, default=True, nullable=False)
    status = Column(String(32), default="active", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    caregiver = relationship("User", back_populates="caregiver_assignments", foreign_keys=[caregiver_id])
    patient_profile = relationship("PatientProfile", back_populates="caregiver_links")


class Prescription(Base):
    __tablename__ = "prescriptions"

    id = Column(Integer, primary_key=True, index=True)
    patient_profile_id = Column(
        Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    uploaded_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    doctor_name = Column(String(255), nullable=True)
    clinic_name = Column(String(255), nullable=True)
    issued_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=True)
    image_path = Column(String(512), nullable=True)
    raw_ocr_text = Column(Text, nullable=True)
    extracted_json = Column(Text, nullable=True)
    ocr_engine_used = Column(String(64), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient_profile = relationship("PatientProfile", back_populates="prescriptions")
    medicines = relationship("Medicine", back_populates="prescription")


class Medicine(Base):
    __tablename__ = "medicines"

    id = Column(Integer, primary_key=True, index=True)
    patient_profile_id = Column(
        Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    prescription_id = Column(Integer, ForeignKey("prescriptions.id", ondelete="SET NULL"), nullable=True)
    name = Column(String(255), nullable=False)
    generic_name = Column(String(255), nullable=True)
    dosage = Column(String(128), nullable=False)
    form = Column(String(64), default="tablet", nullable=False)
    disease_category = Column(String(64), default="Other", nullable=False)
    initial_quantity = Column(Float, default=30.0, nullable=False)
    current_stock = Column(Float, default=30.0, nullable=False)
    quantity_per_dose = Column(Float, default=1.0, nullable=False)
    low_stock_threshold_days = Column(Integer, default=5, nullable=False)
    instructions = Column(Text, nullable=True)
    start_date = Column(Date, default=date.today, nullable=True)
    end_date = Column(Date, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    image_path = Column(String(512), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    patient_profile = relationship("PatientProfile", back_populates="medicines")
    prescription = relationship("Prescription", back_populates="medicines")
    schedules = relationship("DosageSchedule", back_populates="medicine", cascade="all, delete-orphan")
    reminder_logs = relationship("ReminderLog", back_populates="medicine", cascade="all, delete-orphan")
    adherence_records = relationship("AdherenceRecord", back_populates="medicine", cascade="all, delete-orphan")
    stock_transactions = relationship(
        "StockTransaction", back_populates="medicine", cascade="all, delete-orphan"
    )


class DosageSchedule(Base):
    __tablename__ = "dosage_schedules"

    id = Column(Integer, primary_key=True, index=True)
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False, index=True)
    time_slot = Column(String(32), nullable=False)  # morning | afternoon | night | custom
    scheduled_time = Column(String(16), nullable=False)  # HH:MM
    days_of_week_json = Column(
        Text, default='["mon","tue","wed","thu","fri","sat","sun"]', nullable=False
    )
    repeat_interval_minutes = Column(Integer, default=15, nullable=False)
    max_repeats = Column(Integer, default=3, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    medicine = relationship("Medicine", back_populates="schedules")
    reminder_logs = relationship("ReminderLog", back_populates="schedule", cascade="all, delete-orphan")


class ReminderLog(Base):
    __tablename__ = "reminder_logs"

    id = Column(Integer, primary_key=True, index=True)
    schedule_id = Column(Integer, ForeignKey("dosage_schedules.id", ondelete="CASCADE"), nullable=False)
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_profile_id = Column(
        Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scheduled_for = Column(DateTime(timezone=True), nullable=False, index=True)
    status = Column(String(32), default="pending", nullable=False)  # pending|sent|snoozed|taken|missed
    snoozed_until = Column(DateTime(timezone=True), nullable=True)
    repeat_count = Column(Integer, default=0, nullable=False)
    action_at = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    schedule = relationship("DosageSchedule", back_populates="reminder_logs")
    medicine = relationship("Medicine", back_populates="reminder_logs")


class AdherenceRecord(Base):
    __tablename__ = "adherence_records"

    id = Column(Integer, primary_key=True, index=True)
    patient_profile_id = Column(
        Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False, index=True)
    reminder_log_id = Column(Integer, ForeignKey("reminder_logs.id", ondelete="SET NULL"), nullable=True)
    status = Column(String(32), nullable=False)  # taken | missed | skipped
    quantity_consumed = Column(Float, default=0.0, nullable=False)
    recorded_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    recorded_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    notes = Column(Text, nullable=True)

    patient_profile = relationship("PatientProfile", back_populates="adherence_records")
    medicine = relationship("Medicine", back_populates="adherence_records")


class StockTransaction(Base):
    __tablename__ = "stock_transactions"

    id = Column(Integer, primary_key=True, index=True)
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False, index=True)
    change_amount = Column(Float, nullable=False)
    reason = Column(String(64), nullable=False)
    balance_after = Column(Float, nullable=False)
    recorded_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    medicine = relationship("Medicine", back_populates="stock_transactions")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_profile_id = Column(
        Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=True
    )
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="SET NULL"), nullable=True)
    category = Column(String(64), nullable=False)
    channel = Column(String(32), default="in_app", nullable=False)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    delivery_status = Column(String(32), default="sent", nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    metadata_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    user = relationship("User", back_populates="notifications")


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    push_enabled = Column(Boolean, default=True, nullable=False)
    email_enabled = Column(Boolean, default=True, nullable=False)
    sms_enabled = Column(Boolean, default=False, nullable=False)
    whatsapp_enabled = Column(Boolean, default=False, nullable=False)
    quiet_hours_start = Column(String(16), nullable=True)
    quiet_hours_end = Column(String(16), nullable=True)
    reminder_advance_minutes = Column(Integer, default=10, nullable=False)
    low_stock_alert_days = Column(Integer, default=5, nullable=False)

    user = relationship("User", back_populates="notification_preference")


class UserEmailSettings(Base):
    __tablename__ = "user_email_settings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    recipient_email = Column(String(255), nullable=True)
    smtp_host = Column(String(255), default="smtp.gmail.com", nullable=False)
    smtp_port = Column(Integer, default=587, nullable=False)
    smtp_username = Column(String(255), nullable=True)
    smtp_password = Column(String(255), nullable=True)
    from_email = Column(String(255), nullable=True)
    use_tls = Column(Boolean, default=True, nullable=False)
    notify_medicine_due = Column(Boolean, default=True, nullable=False)
    notify_refill_request = Column(Boolean, default=True, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(128), nullable=False)
    resource_type = Column(String(64), nullable=False)
    resource_id = Column(String(64), nullable=True)
    details_json = Column(Text, nullable=True)
    ip_address = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
