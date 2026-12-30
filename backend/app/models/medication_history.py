from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class MedicationHistory(Base):
    __tablename__ = "medication_history"
    __table_args__ = (
        UniqueConstraint("reminder_id", name="uq_medication_history_reminder"),
        CheckConstraint(
            "status IN ('taken', 'missed', 'pending')",
            name="valid_medication_history_status",
        ),
        Index(
            "ix_medication_history_patient_scheduled",
            "patient_id",
            "scheduled_at",
        ),
        Index(
            "ix_medication_history_patient_status",
            "patient_id",
            "status",
        ),
        Index(
            "ix_medication_history_patient_action_at",
            "patient_id",
            "action_at",
        ),
    )

    id: Mapped[int] = mapped_column(
        "history_id",
        Integer,
        primary_key=True,
        autoincrement=True,
    )
    patient_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("patient_profiles.patient_id", ondelete="CASCADE"),
        nullable=False,
    )
    medicine_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("medicines.medicine_id"),
        nullable=False,
    )
    schedule_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("medication_schedules.schedule_id"),
        nullable=False,
    )
    reminder_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("medication_dose_reminders.reminder_id", ondelete="CASCADE"),
        nullable=False,
    )
    scheduled_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    medicine_name: Mapped[str] = mapped_column(String(150), nullable=False)
    dosage_snapshot: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
    )
    action_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
    )
