from datetime import datetime
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from database import Base


class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(32), unique=True, nullable=False)  # patient | caregiver | admin
    description = Column(String(200), nullable=True)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, default="patient")  # patient | caregiver | admin
    phone = Column(String(40), nullable=True)
    avatar_color = Column(String(24), nullable=False, default="#0F766E")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    patient_profiles = relationship(
        "PatientProfile",
        foreign_keys="PatientProfile.user_id",
        back_populates="user",
    )
    assigned_patients = relationship(
        "PatientProfile",
        foreign_keys="PatientProfile.caregiver_id",
        back_populates="caregiver",
    )
    caregiver_profile = relationship(
        "CaregiverProfile",
        back_populates="user",
        uselist=False,
    )
    notification_setting = relationship(
        "NotificationSetting",
        back_populates="user",
        uselist=False,
    )


class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    full_name = Column(String(120), nullable=False)
    email = Column(String(180), nullable=False)
    phone = Column(String(40), nullable=True)
    specialization = Column(String(120), nullable=True, default="Medication Care")
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="caregiver_profile")


class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    caregiver_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    full_name = Column(String(120), nullable=False)
    age = Column(Integer, nullable=True)
    date_of_birth = Column(String(24), nullable=True)
    phone = Column(String(40), nullable=True)
    email = Column(String(180), nullable=True)
    relationship_label = Column(String(64), nullable=False, default="Self")
    primary_condition = Column(String(120), nullable=False, default="General Wellness")
    emergency_contact = Column(String(160), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", foreign_keys=[user_id], back_populates="patient_profiles")
    caregiver = relationship("User", foreign_keys=[caregiver_id], back_populates="assigned_patients")
    health_conditions = relationship("HealthCondition", back_populates="patient", cascade="all, delete-orphan")
    medications = relationship("Medication", back_populates="patient", cascade="all, delete-orphan")
    dose_logs = relationship("DoseLog", back_populates="patient", cascade="all, delete-orphan")
    notifications = relationship("NotificationLog", back_populates="patient", cascade="all, delete-orphan")


class HealthCondition(Base):
    __tablename__ = "health_conditions"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id"), nullable=False, index=True)
    condition_name = Column(String(140), nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    patient = relationship("PatientProfile", back_populates="health_conditions")


class Medication(Base):
    __tablename__ = "medications"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id"), nullable=False, index=True)
    name = Column(String(140), nullable=False)
    medicine_type = Column(String(40), nullable=False, default="Tablet")
    dosage = Column(String(64), nullable=False)
    condition_category = Column(String(64), nullable=False, default="General Wellness")
    initial_quantity = Column(Float, nullable=False, default=30.0)
    remaining_stock = Column(Float, nullable=False, default=30.0)
    unit = Column(String(32), nullable=False, default="tablets")
    qty_per_dose = Column(Float, nullable=False, default=1.0)
    frequency_per_day = Column(Integer, nullable=False, default=1)
    schedule_slots = Column(String(80), nullable=False, default="morning")
    morning_time = Column(String(10), nullable=False, default="08:00")
    afternoon_time = Column(String(10), nullable=False, default="13:30")
    night_time = Column(String(10), nullable=False, default="21:00")
    start_date = Column(String(24), nullable=True)
    end_date = Column(String(24), nullable=True)
    repeat_days = Column(String(64), nullable=False, default="Daily")
    instructions = Column(String(255), nullable=True)
    prescription_expiry = Column(String(32), nullable=True)
    lead_time_days = Column(Integer, nullable=False, default=5)
    ocr_source_text = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    patient = relationship("PatientProfile", back_populates="medications")
    dose_logs = relationship("DoseLog", back_populates="medication", cascade="all, delete-orphan")


class DoseLog(Base):
    __tablename__ = "dose_logs"

    id = Column(Integer, primary_key=True, index=True)
    medication_id = Column(Integer, ForeignKey("medications.id"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id"), nullable=False, index=True)
    scheduled_date = Column(String(16), nullable=False, index=True)  # YYYY-MM-DD
    slot = Column(String(24), nullable=False)  # morning | afternoon | night
    scheduled_time = Column(String(10), nullable=False, default="08:00")
    status = Column(String(24), nullable=False, default="pending")  # pending | taken | missed | snoozed
    action_at = Column(DateTime, nullable=True)
    quantity_taken = Column(Float, nullable=False, default=0.0)
    notes = Column(String(255), nullable=True)

    medication = relationship("Medication", back_populates="dose_logs")
    patient = relationship("PatientProfile", back_populates="dose_logs")


class NotificationLog(Base):
    __tablename__ = "notification_logs"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id"), nullable=False, index=True)
    recipient_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    medication_id = Column(Integer, ForeignKey("medications.id"), nullable=True)
    alert_type = Column(String(32), nullable=False)  # reminder | refill | missed_dose | expiry | caregiver_ping
    channel = Column(String(24), nullable=False, default="push")  # push | email | sms
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    patient = relationship("PatientProfile", back_populates="notifications")


class NotificationSetting(Base):
    __tablename__ = "notification_settings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    push_enabled = Column(Boolean, default=True, nullable=False)
    email_enabled = Column(Boolean, default=True, nullable=False)
    sms_enabled = Column(Boolean, default=False, nullable=False)
    low_stock_threshold_days = Column(Integer, default=5, nullable=False)
    caregiver_escalation_minutes = Column(Integer, default=45, nullable=False)
    morning_window = Column(String(10), default="08:00", nullable=False)
    afternoon_window = Column(String(10), default="13:30", nullable=False)
    night_window = Column(String(10), default="21:00", nullable=False)

    user = relationship("User", back_populates="notification_setting")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    user_email = Column(String(180), nullable=True)
    user_role = Column(String(32), nullable=True)
    action = Column(String(64), nullable=False, index=True)
    resource = Column(String(80), nullable=False)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

