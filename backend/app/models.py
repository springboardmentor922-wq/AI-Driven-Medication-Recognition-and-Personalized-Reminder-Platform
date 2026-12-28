
from datetime import datetime

from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    Date,
    DateTime,
    Text,
    Float,
    ForeignKey,
    JSON,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship, synonym
from sqlalchemy.ext.hybrid import hybrid_property
from sqlalchemy import select

from .database import Base


# =====================================================
# ROLE
# =====================================================

class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)

    users = relationship("User", back_populates="role_record")


# =====================================================
# USER
# =====================================================

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(100))
    name = Column(String(100))
    email = Column(String(100), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role_id = Column(Integer, ForeignKey("roles.id"))
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    fcm_token = Column(Text)

    hashed_password = synonym("password_hash")

    role_record = relationship("Role", back_populates="users")

    patient_profile = relationship(
        "PatientProfile",
        back_populates="user",
        uselist=False
    )

    caregiver_profile = relationship(
        "CaregiverProfile",
        back_populates="user",
        uselist=False
    )

    @hybrid_property
    def role(self):
        return self.role_record.name if self.role_record else None

    @role.setter
    def role(self, value):
        # Role changes must be resolved through the roles table.
        self._pending_role_name = value

    @role.expression
    def role(cls):
        return (
            select(Role.name)
            .where(Role.id == cls.role_id)
            .scalar_subquery()
        )


# =====================================================
# PATIENT PROFILE
# =====================================================

class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    date_of_birth = Column(Date)
    gender = Column(String(20))
    phone = Column(String(20))
    address = Column(String(255))

    user = relationship("User", back_populates="patient_profile")


# Compatibility alias for the existing profiles module.
Profile = PatientProfile


# =====================================================
# CAREGIVER PROFILE
# =====================================================

class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    phone = Column(String(20))
    relationship_type = Column("relationship", String(50))
    notes = Column(Text)

    user = relationship("User", back_populates="caregiver_profile")


# =====================================================
# CAREGIVER ASSIGNMENT
# =====================================================

class CaregiverAssignment(Base):
    __tablename__ = "caregiver_assignments"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id"))
    caregiver_id = Column(Integer, ForeignKey("users.id"))
    status = Column(String(20), default="pending")
    created_at = Column(DateTime, default=datetime.utcnow)
    responded_at = Column(DateTime)


# =====================================================
# HEALTH CONDITIONS
# =====================================================

class HealthCondition(Base):
    __tablename__ = "health_conditions"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id"))
    name = Column(String(100), nullable=False)
    notes = Column(String(255))
    diagnosed_date = Column(Date)


# =====================================================
# MEDICINES
# =====================================================

class Medicine(Base):
    __tablename__ = "medicines"

    id = Column(Integer, primary_key=True, index=True)

    patient_id = Column(Integer, ForeignKey("users.id"))
    name = Column(String(150), nullable=False)
    medicine_type = Column(String(30))
    dosage = Column(String(100))
    total_quantity = Column(Integer)
    frequency = Column(Integer, default=1)
    health_condition = Column(String(150))
    start_date = Column(Date)
    end_date = Column(Date)
    expiry_date = Column(Date)
    instructions = Column(Text)
    status = Column(String(20), default="active")
    created_at = Column(DateTime, default=datetime.utcnow)

    current_stock = Column(Float, default=0)
    quantity_per_dose = Column(Float, default=1)
    low_stock_threshold = Column(Float, default=5)

    # Compatibility names used by existing API modules.
    user_id = synonym("patient_id")
    quantity = synonym("current_stock")
    units_per_dose = synonym("quantity_per_dose")
    disease = synonym("health_condition")


# =====================================================
# MEDICATION RECORDS
# =====================================================

class MedicationRecord(Base):
    __tablename__ = "medication_records"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id"))
    created_by_id = Column(Integer, ForeignKey("users.id"))
    name = Column(String(150), nullable=False)
    dosage = Column(String(100))
    frequency = Column(String(100))
    reminder_times = Column(Text)
    notes = Column(Text)
    active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)


# =====================================================
# SCHEDULES
# =====================================================

class Schedule(Base):
    __tablename__ = "schedules"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id"))
    medicine_id = Column(Integer, ForeignKey("medicines.id"))

    dosage = Column(String(100))
    frequency = Column(Integer, default=1)

    times = Column(JSON)
    repeat = Column(String(10), default="daily")
    days = Column(JSON)

    start_date = Column(Date)
    end_date = Column(Date)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user_id = synonym("patient_id")

    medicine = relationship("Medicine")


# =====================================================
# DOSE LOGS
# =====================================================

class Dose(Base):
    __tablename__ = "dose_logs"

    id = Column(Integer, primary_key=True, index=True)

    medicine_id = Column(Integer, ForeignKey("medicines.id"))
    patient_id = Column(Integer, ForeignKey("users.id"))

    scheduled_time = Column(DateTime)
    status = Column(String(20), default="pending")
    action_time = Column(DateTime)

    schedule_id = Column(Integer, ForeignKey("schedules.id"))

    medicine_name = Column(String(150))
    dosage = Column(String(100))

    reminder_sent_at = Column(DateTime)
    snooze_until = Column(DateTime)
    snooze_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    user_id = synonym("patient_id")
    scheduled_at = synonym("scheduled_time")
    taken_at = synonym("action_time")

    medicine = relationship("Medicine")
    schedule = relationship("Schedule")


# =====================================================
# REMINDER EMAIL LOGS
# =====================================================

class ReminderEmailLog(Base):
    __tablename__ = "reminder_email_logs"

    id = Column(Integer, primary_key=True, index=True)
    dose_id = Column(Integer, ForeignKey("dose_logs.id"))
    sent_at = Column(DateTime, default=datetime.utcnow)


# =====================================================
# NOTIFICATIONS
# New table: created by create_all when missing.
# =====================================================

class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(200), nullable=False)
    message = Column(Text)
    notification_type = Column(String(50), default="general")
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class NotificationDelivery(Base):
    __tablename__ = "notification_deliveries"

    id = Column(Integer, primary_key=True, index=True)
    notification_id = Column(Integer, ForeignKey("notifications.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    channel = Column(String(50))
    status = Column(String(30), default="pending")
    sent_at = Column(DateTime)
    error_message = Column(Text)


class DeviceToken(Base):
    __tablename__ = "device_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    token = Column(Text, nullable=False)
    device_type = Column(String(50))
    created_at = Column(DateTime, default=datetime.utcnow)


# =====================================================
# PRESCRIPTIONS / OCR
# =====================================================

class Prescription(Base):
    __tablename__ = "prescriptions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    medicine_id = Column(Integer, ForeignKey("medicines.id"))
    file_path = Column(Text)
    extracted_text = Column(Text)
    uploaded_at = Column(DateTime, default=datetime.utcnow)


# =====================================================
# ADHERENCE REPORTS
# =====================================================

class AdherenceReport(Base):
    __tablename__ = "adherence_reports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    report_type = Column(String(50))
    start_date = Column(Date)
    end_date = Column(Date)
    total_doses = Column(Integer, default=0)
    taken_doses = Column(Integer, default=0)
    missed_doses = Column(Integer, default=0)
    adherence_percentage = Column(Float, default=0)


# =====================================================
# REFILL PREDICTIONS
# =====================================================

class RefillPrediction(Base):
    __tablename__ = "refill_predictions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    medicine_id = Column(Integer, ForeignKey("medicines.id"))
    current_stock = Column(Float, default=0)
    daily_consumption = Column(Float, default=0)
    estimated_days_remaining = Column(Float)
    predicted_refill_date = Column(Date)
    created_at = Column(DateTime, default=datetime.utcnow)

# =====================================================
# PERSONAL CALENDAR REMINDERS
# =====================================================

class CalendarReminder(Base):
    __tablename__ = "calendar_reminders"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    title = Column(String(200), nullable=False)
    description = Column(Text)

    reminder_date = Column(Date, nullable=False)
    reminder_time = Column(String(5), nullable=False)

    repeat = Column(String(20), default="none")

    notify_before_minutes = Column(Integer, default=10)

    is_active = Column(Boolean, default=True)

    advance_notification_sent = Column(Boolean, default=False)
    due_notification_sent = Column(Boolean, default=False)

    # Track notification dates for recurring reminders.
    advance_notification_for = Column(Date, nullable=True)
    due_notification_for = Column(Date, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )

    user = relationship("User")
# =====================================================
# CALENDAR INTEGRATION
# =====================================================

class CalendarIntegration(Base):
    __tablename__ = "calendar_integrations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    provider = Column(String(50), default="google")
    calendar_id = Column(String(255))
    access_token = Column(Text)
    refresh_token = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


class CalendarEvent(Base):
    __tablename__ = "calendar_events"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    schedule_id = Column(Integer, ForeignKey("schedules.id"))
    event_title = Column(String(200), nullable=False)
    external_event_id = Column(String(255))
    event_start = Column(DateTime, nullable=False)
    event_end = Column(DateTime)
    sync_status = Column(String(30))
    created_at = Column(DateTime, default=datetime.utcnow)


# =====================================================
# AUDIT LOGS
# =====================================================

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    action = Column(String(100), nullable=False)
    details = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


# =====================================================
# REFRESH TOKENS
# =====================================================

class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    token_hash = Column(String(255), nullable=False, unique=True)
    expires_at = Column(DateTime, nullable=False)
    revoked = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


# =====================================================
# PASSWORD RESET TOKENS
# =====================================================

class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    token_hash = Column(String(255), nullable=False, unique=True)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


# =====================================================
# OAUTH ACCOUNTS
# =====================================================

class OAuthAccount(Base):
    __tablename__ = "oauth_accounts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    provider = Column(String(50), nullable=False)
    provider_user_id = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint(
            "provider",
            "provider_user_id",
            name="uq_oauth_provider_user"
        ),
    )
