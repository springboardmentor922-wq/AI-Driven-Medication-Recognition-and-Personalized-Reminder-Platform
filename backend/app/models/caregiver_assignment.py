from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class CaregiverAssignment(Base):
    __tablename__ = "caregiver_assignments"
    __table_args__ = (
        Index("ix_caregiver_assignments_caregiver_patient", "caregiver_id", "patient_id"),
        Index("ix_caregiver_assignments_patient_caregiver", "patient_id", "caregiver_id"),
    )

    id: Mapped[int] = mapped_column(
        "assignment_id",
        Integer,
        primary_key=True,
        autoincrement=True,
    )
    caregiver_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("caregiver_profiles.caregiver_id"),
        nullable=True,
    )
    patient_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("patient_profiles.patient_id"),
        nullable=True,
    )
    assigned_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=False),
        server_default=func.current_timestamp(),
        nullable=True,
    )
