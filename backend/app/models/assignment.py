from datetime import datetime

from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy import DateTime, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class CaregiverAssignment(Base):
    __tablename__ = "caregiver_assignments"

    __table_args__ = (
        UniqueConstraint(
            "patient_id",
            "caregiver_id",
            name="uq_patient_caregiver"
        ),
    )

    id: Mapped[int] = mapped_column(
        primary_key=True
    )

    patient_id: Mapped[int] = mapped_column(
        ForeignKey(
            "patient_profiles.id",
            ondelete="CASCADE"
        ),
        nullable=False,
        index=True
    )

    caregiver_id: Mapped[int] = mapped_column(
        ForeignKey(
            "caregiver_profiles.id",
            ondelete="CASCADE"
        ),
        nullable=False,
        index=True
    )

    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )