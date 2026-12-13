from sqlalchemy import (
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )

    full_name = Column(String(150), nullable=False)
    date_of_birth = Column(Date, nullable=True)
    gender = Column(String(30), nullable=True)
    phone = Column(String(20), nullable=True)
    address = Column(Text, nullable=True)
    emergency_contact_name = Column(String(150), nullable=True)
    emergency_contact_phone = Column(String(20), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    user = relationship("User", back_populates="patient_profile")

    caregiver_assignments = relationship(
        "CaregiverPatientAssignment",
        back_populates="patient",
        cascade="all, delete-orphan",
    )


class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )

    full_name = Column(String(150), nullable=False)
    phone = Column(String(20), nullable=True)
    relationship_to_patient = Column(String(100), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    user = relationship("User", back_populates="caregiver_profile")

    patient_assignments = relationship(
        "CaregiverPatientAssignment",
        back_populates="caregiver",
        cascade="all, delete-orphan",
    )


class CaregiverPatientAssignment(Base):
    __tablename__ = "caregiver_patient_assignments"

    __table_args__ = (
        UniqueConstraint(
            "caregiver_profile_id",
            "patient_profile_id",
            name="unique_caregiver_patient",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    caregiver_profile_id = Column(
        Integer,
        ForeignKey("caregiver_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )

    patient_profile_id = Column(
        Integer,
        ForeignKey("patient_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )

    relationship_label = Column(String(100), nullable=True)
    assigned_at = Column(DateTime(timezone=True), server_default=func.now())

    caregiver = relationship(
        "CaregiverProfile",
        back_populates="patient_assignments",
    )

    patient = relationship(
        "PatientProfile",
        back_populates="caregiver_assignments",
    )
