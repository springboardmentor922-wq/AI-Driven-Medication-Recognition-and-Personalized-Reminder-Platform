from datetime import datetime
from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, Date, DateTime, Text
from sqlalchemy.orm import relationship
from .database import Base

class Role(Base):
    __tablename__ = "roles"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    role = relationship("Role")

class PatientProfile(Base):
    __tablename__ = "patient_profiles"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    date_of_birth = Column(Date)
    gender = Column(String(20))
    phone = Column(String(20))

class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    phone = Column(String(20))
    relationship_to_patient = Column(String(50))

class CaregiverAssignment(Base):
    __tablename__ = "caregiver_assignments"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    caregiver_id = Column(Integer, ForeignKey("users.id"), nullable=False)

class HealthCondition(Base):
    __tablename__ = "health_conditions"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    condition_name = Column(String(100), nullable=False)
    notes = Column(Text)

# --- MILESTONE 2 TABLES ---
class Medicine(Base):
    __tablename__ = "medicines"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(150), nullable=False)
    medicine_type = Column(String(50), default="Tablet")
    dosage = Column(String(100), nullable=False)
    total_quantity = Column(Integer, default=30)
    frequency = Column(String(50), default="Once daily")
    health_condition = Column(String(100), default="")
    start_date = Column(String(30), default="")
    end_date = Column(String(30), default="")
    instructions = Column(Text, default="")
    status = Column(String(30), default="Active")

class MedicationSchedule(Base):
    __tablename__ = "medication_schedules"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    medicine_id = Column(Integer, ForeignKey("medicines.id"), nullable=False)
    dosage = Column(String(100), nullable=False)
    frequency = Column(String(50), default="Once daily")
    time_slot = Column(String(30), default="Morning")  # Morning, Afternoon, Night
    exact_time = Column(String(10), nullable=False)     # HH:MM (e.g., 08:00)
    start_date = Column(String(30), default="")
    end_date = Column(String(30), default="")
    repeat_days = Column(String(100), default="Daily")
    is_active = Column(Boolean, default=True)
    medicine = relationship("Medicine")

class DoseHistory(Base):
    __tablename__ = "dose_history"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    medicine_id = Column(Integer, ForeignKey("medicines.id"), nullable=False)
    schedule_id = Column(Integer, ForeignKey("medication_schedules.id"), nullable=False)
    scheduled_time = Column(String(20), nullable=False)
    scheduled_date = Column(String(20), nullable=False)
    actual_action_time = Column(String(50), nullable=True)
    status = Column(String(20), default="Pending")      # Pending, Taken, Missed, Snoozed
    snooze_until = Column(String(20), nullable=True)
    medicine = relationship("Medicine")
class RefillAlertLog(Base):
    __tablename__ = "refill_alert_logs"
    id = Column(Integer, primary_key=True, index=True)
    medicine_id = Column(Integer, ForeignKey("medicines.id"), nullable=False)
    alert_date = Column(String(20), nullable=False)