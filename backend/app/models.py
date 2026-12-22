from sqlalchemy import (
    Column,
    Integer,
    String,
    ForeignKey,
    DateTime,
    Date,
    UniqueConstraint
)
from sqlalchemy.orm import relationship
from datetime import datetime, timezone

from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="patient")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    profile = relationship("PatientProfile", back_populates="user", uselist=False)
    caregiver_profile = relationship("CaregiverProfile", back_populates="user", uselist=False)
    health_conditions = relationship("HealthCondition", back_populates="user")

    caregiver_links = relationship(
        "CaregiverPatient",
        foreign_keys="CaregiverPatient.caregiver_id",
        back_populates="caregiver"
    )

    patient_links = relationship(
        "CaregiverPatient",
        foreign_keys="CaregiverPatient.patient_id",
        back_populates="patient"
    )


class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    age = Column(Integer, nullable=True)
    date_of_birth = Column(Date, nullable=True)
    contact_number = Column(String, nullable=True)
    medical_conditions = Column(String, nullable=True)
    emergency_contact = Column(String, nullable=True)

    user = relationship("User", back_populates="profile")


class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    contact_number = Column(String, nullable=True)
    details = Column(String, nullable=True)

    user = relationship("User", back_populates="caregiver_profile")


class HealthCondition(Base):
    __tablename__ = "health_conditions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    condition_name = Column(String, nullable=False)
    notes = Column(String, nullable=True)
    diagnosed_date = Column(Date, nullable=True)

    user = relationship("User", back_populates="health_conditions")


class Medication(Base):
    __tablename__ = "medications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String, nullable=False)
    dosage = Column(String, nullable=False)
    category = Column(String, default="General")
    timeSlot = Column(String, nullable=False)
    scheduledTime = Column(String, nullable=False)
    instructions = Column(String, default="As prescribed")
    stock = Column(Integer, default=30)
    tablets_per_dose = Column(Integer, nullable=False, default=1, server_default="1")
    status = Column(String, default="Pending")
    statusDate = Column(String, nullable=True)
    durationDays = Column(Integer, nullable=True)
    startDate = Column(String, nullable=True)
    frequency = Column(String, default="daily")
    form = Column(String, default="Tablet", server_default="Tablet")

    schedules = relationship(
        "MedicationSchedule",
        back_populates="medication",
        cascade="all, delete-orphan",
        order_by="MedicationSchedule.id"
    )


class MedicationSchedule(Base):
    __tablename__ = "medication_schedules"

    id = Column(Integer, primary_key=True, index=True)

    medication_id = Column(
        Integer,
        ForeignKey("medications.id", ondelete="CASCADE"),
        nullable=False
    )

    timeSlot = Column(String, nullable=False)
    scheduledTime = Column(String, nullable=False)

    tablets_per_dose = Column(
        Integer,
        nullable=False,
        default=1,
        server_default="1"
    )

    medication = relationship("Medication", back_populates="schedules")


class CaregiverPatient(Base):
    __tablename__ = "caregiver_patients"

    id = Column(Integer, primary_key=True, index=True)
    caregiver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    __table_args__ = (
        UniqueConstraint(
            "caregiver_id",
            "patient_id",
            name="unique_caregiver_patient"
        ),
    )

    caregiver = relationship(
        "User",
        foreign_keys=[caregiver_id],
        back_populates="caregiver_links"
    )

    patient = relationship(
        "User",
        foreign_keys=[patient_id],
        back_populates="patient_links"
    )


class DoseHistory(Base):
    __tablename__ = "dose_history"

    id = Column(Integer, primary_key=True, index=True)
    medication_id = Column(
        Integer,
        ForeignKey("medications.id", ondelete="CASCADE"),
        nullable=False
    )

    schedule_id = Column(
        Integer,
        ForeignKey("medication_schedules.id", ondelete="CASCADE"),
        nullable=True
    )

    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    dose_date = Column(Date, nullable=False)
    status = Column(String, nullable=False)
    recorded_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        UniqueConstraint(
            "schedule_id",
            "dose_date",
            name="unique_medication_schedule_dose_date"
        ),
    )