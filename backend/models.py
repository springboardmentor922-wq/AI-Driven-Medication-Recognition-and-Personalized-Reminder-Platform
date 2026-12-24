
from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Date,
    Time,
    UniqueConstraint,
    JSON,
    Numeric
)
from sqlalchemy.sql import func
from backend.database import Base
import enum


class UserRole(str, enum.Enum):
    PATIENT = "patient"
    CAREGIVER = "caregiver"
    ADMIN = "admin"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(Enum(UserRole), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        unique=True,
        nullable=False
    )
    phone = Column(String(20), nullable=True)
    date_of_birth = Column(Date, nullable=True)
    gender = Column(String(20), nullable=True)
    address = Column(String(255), nullable=True)
    emergency_contact = Column(String(20), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        unique=True,
        nullable=False
    )
    phone = Column(String(20), nullable=True)
    address = Column(String(255), nullable=True)
    relationship = Column(String(50), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


class PatientCaregiverAssignment(Base):
    __tablename__ = "patient_caregiver_assignments"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )
    caregiver_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )
    assigned_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
    is_active = Column(Boolean, default=True, nullable=False)


class Medication(Base):
    __tablename__ = "medications"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )
    medicine_name = Column(String(150), nullable=False)
    dosage = Column(String(100), nullable=False)
    frequency = Column(String(100), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=True)
    instructions = Column(String(500), nullable=True)
        # MILESTONE 3 - MEDICATION STOCK
    stock_quantity = Column(Numeric(10, 2), nullable=True)
    stock_unit = Column(String(30), nullable=True)
    quantity_per_dose = Column(Numeric(10, 2), nullable=True)
    low_stock_threshold = Column(Numeric(10, 2), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

# ==========================================================
# MILESTONE 3 - MEDICATION STOCK TRANSACTION HISTORY
# ==========================================================

class MedicationStockTransaction(Base):
    __tablename__ = "medication_stock_transactions"

    id = Column(Integer, primary_key=True, index=True)

    medication_id = Column(
        Integer,
        ForeignKey("medications.id"),
        nullable=False,
        index=True
    )

    patient_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    dose_id = Column(
        Integer,
        ForeignKey("medication_doses.id"),
        nullable=True,
        index=True
    )

    transaction_type = Column(String(30), nullable=False)

    quantity_change = Column(Numeric(10, 2), nullable=False)
    previous_quantity = Column(Numeric(10, 2), nullable=False)
    new_quantity = Column(Numeric(10, 2), nullable=False)

    note = Column(String(255), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
# ==========================================================
# MILESTONE 3 - LOW STOCK NOTIFICATION LOG
# ==========================================================

class LowStockNotificationLog(Base):
    __tablename__ = "low_stock_notification_logs"

    id = Column(Integer, primary_key=True, index=True)

    medication_id = Column(
        Integer,
        ForeignKey("medications.id"),
        unique=True,
        nullable=False,
        index=True
    )

    patient_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    push_sent = Column(Boolean, default=False, nullable=False)
    email_sent = Column(Boolean, default=False, nullable=False)
    last_attempt_at = Column(DateTime(timezone=True), nullable=True)

    is_active = Column(Boolean, default=False, nullable=False)

    notified_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

class HealthCondition(Base):
    __tablename__ = "health_conditions"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )
    condition_name = Column(String(150), nullable=False)
    diagnosis_date = Column(Date, nullable=True)
    description = Column(String(500), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


# ==========================================================
# MILESTONE 2 - MEDICATION RECURRENCE
# ==========================================================

class MedicationRecurrence(Base):
    __tablename__ = "medication_recurrences"

    id = Column(Integer, primary_key=True, index=True)

    medication_id = Column(
        Integer,
        ForeignKey("medications.id"),
        unique=True,
        nullable=False,
        index=True
    )

    # Supported: daily, weekly, monthly, interval
    recurrence_type = Column(String(20), nullable=False)

    # Repeat interval:
    # Daily = 1 day
    # Weekly = every N weeks
    # Monthly = every N months
    # Interval = every N days/weeks/months
    interval_value = Column(Integer, default=1, nullable=False)

    # Supported units: days, weeks, months
    interval_unit = Column(String(10), nullable=True)

    # Weekly recurrence:
    # Example: [0, 2, 4] means Monday, Wednesday, Friday
    # Monday = 0 ... Sunday = 6
    weekdays = Column(JSON, nullable=True)

    # Monthly recurrence:
    # Values from 1 to 31
    day_of_month = Column(Integer, nullable=True)

    # The medication start date anchors recurrence calculations.
    anchor_date = Column(Date, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )


# ==========================================================
# MILESTONE 2 - MEDICATION SCHEDULE
# ==========================================================

class MedicationSchedule(Base):
    __tablename__ = "medication_schedules"

    id = Column(Integer, primary_key=True, index=True)

    medication_id = Column(
        Integer,
        ForeignKey("medications.id"),
        nullable=False,
        index=True
    )

    scheduled_time = Column(Time, nullable=False)

    is_active = Column(Boolean, default=True, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


# ==========================================================
# MILESTONE 2 - MEDICATION DOSE TRACKING
# ==========================================================

class DoseStatus(str, enum.Enum):
    PENDING = "pending"
    TAKEN = "taken"
    MISSED = "missed"
    CANCELLED = "cancelled"


class MedicationDose(Base):
    __tablename__ = "medication_doses"

    __table_args__ = (
        UniqueConstraint(
            "schedule_id",
            "scheduled_datetime",
            name="uq_schedule_scheduled_datetime"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    medication_id = Column(
        Integer,
        ForeignKey("medications.id"),
        nullable=False,
        index=True
    )

    patient_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    schedule_id = Column(
        Integer,
        ForeignKey("medication_schedules.id"),
        nullable=False,
        index=True
    )

    scheduled_datetime = Column(
        DateTime(timezone=True),
        nullable=False,
        index=True
    )

    status = Column(
        Enum(DoseStatus),
        default=DoseStatus.PENDING,
        nullable=False
    )

    taken_at = Column(DateTime(timezone=True), nullable=True)

    snoozed_until = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


# ==========================================================
# MILESTONE 2 - FIREBASE DEVICE TOKENS
# ==========================================================

class FCMDeviceToken(Base):
    __tablename__ = "fcm_device_tokens"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    # Firebase Cloud Messaging device registration token
    token = Column(
        String(500),
        unique=True,
        nullable=False
    )

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )

# ==========================================================
# MILESTONE 2 - DOSE NOTIFICATION LOG
# ==========================================================

class DoseNotificationLog(Base):
    __tablename__ = "dose_notification_logs"

    __table_args__ = (
        UniqueConstraint(
            "dose_id",
            "event_type",
            "scheduled_for",
            name="uq_dose_notification_event"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    dose_id = Column(
        Integer,
        ForeignKey("medication_doses.id"),
        nullable=False,
        index=True
    )

    # "scheduled" for the original reminder, "snoozed" for a snooze reminder
    event_type = Column(String(20), nullable=False)

    # The exact time this notification became due
    scheduled_for = Column(DateTime(timezone=True), nullable=False)

    # Recorded only after Firebase successfully sends to at least one device
    sent_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
