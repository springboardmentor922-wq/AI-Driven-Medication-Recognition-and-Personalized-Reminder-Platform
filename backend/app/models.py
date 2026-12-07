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
    medical_conditions = Column(String, nullable=True)
    emergency_contact = Column(String, nullable=True)

    user = relationship("User", back_populates="profile")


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
    status = Column(String, default="Pending")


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
        ForeignKey("medications.id"),
        nullable=False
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
            "medication_id",
            "dose_date",
            name="unique_medication_dose_date"
        ),
    )