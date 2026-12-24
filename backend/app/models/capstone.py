from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, func
from sqlalchemy.orm import relationship
from backend.app.core.database import Base


class CarePlan(Base):
    """AI-generated post-consultation care plan requiring clinician review before patient sharing."""

    __tablename__ = "care_plans"

    id = Column(Integer, primary_key=True, index=True)
    patient_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    author_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String(200), default="Post-Consultation Care Plan", nullable=False)
    raw_consultation_notes = Column(Text, nullable=False)
    patient_summary = Column(Text, nullable=False)
    medications_json = Column(Text, default="[]", nullable=False)
    follow_up_date = Column(String(30), nullable=True)
    lifestyle_recommendations_json = Column(Text, default="[]", nullable=False)
    red_flag_symptoms_json = Column(Text, default="[]", nullable=False)
    status = Column(String(30), default="DRAFT", nullable=False, index=True)  # DRAFT | APPROVED_SHARED
    edit_count = Column(Integer, default=0, nullable=False)
    estimated_minutes_saved = Column(Float, default=6.5, nullable=False)
    approved_by_email = Column(String(255), nullable=True)
    approved_at = Column(DateTime, nullable=True)
    imported_to_tracker = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, server_default=func.now())

    patient_user = relationship("User", foreign_keys=[patient_user_id])
    author_user = relationship("User", foreign_keys=[author_user_id])


class EmergencySOSAlert(Base):
    """One-touch patient emergency SOS log escalated to assigned caregivers and emergency contacts."""

    __tablename__ = "emergency_sos_alerts"

    id = Column(Integer, primary_key=True, index=True)
    patient_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    emergency_contact = Column(String(100), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_label = Column(String(255), nullable=True)
    note = Column(Text, nullable=True)
    caregivers_notified_count = Column(Integer, default=0, nullable=False)
    status = Column(String(30), default="DISPATCHED", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, server_default=func.now(), nullable=False, index=True)

    patient_user = relationship("User")
