from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class MedicationDoseReminder(Base):
    __tablename__ = "medication_dose_reminders"
    __table_args__ = (
        UniqueConstraint(
            "schedule_id",
            "scheduled_at",
            name="uq_dose_reminder_schedule_time",
        ),
        CheckConstraint(
            "status IN ('pending', 'taken', 'missed', 'snoozed')",
            name="valid_dose_reminder_status",
        ),
        CheckConstraint(
            "snooze_count >= 0",
            name="nonnegative_dose_reminder_snooze_count",
        ),
        CheckConstraint(
            "status != 'snoozed' OR snoozed_until IS NOT NULL",
            name="snoozed_dose_reminder_has_next_time",
        ),
        Index(
            "ix_dose_reminders_patient_status",
            "patient_id",
            "status",
        ),
    )

    id: Mapped[int] = mapped_column(
        "reminder_id",
        Integer,
        primary_key=True,
        autoincrement=True,
    )
    patient_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("patient_profiles.patient_id"),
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
    scheduled_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
    )
    snoozed_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    snooze_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        server_default="0",
        nullable=False,
    )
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

    medicine = relationship("Medicine", lazy="joined")
    schedule = relationship("MedicationSchedule", lazy="joined")
