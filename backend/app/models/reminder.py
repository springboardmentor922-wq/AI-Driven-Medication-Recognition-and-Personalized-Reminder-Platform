from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    func,
    text,
)

from app.core.database import Base


class Reminder(Base):
    __tablename__ = "reminders"

    __table_args__ = (
        UniqueConstraint(
            "schedule_id",
            "scheduled_for",
            name="uq_reminder_schedule_occurrence",
        ),
        CheckConstraint(
            "status IN ('pending', 'taken', 'missed', 'snoozed')",
            name="check_reminder_status",
        ),
        CheckConstraint(
            "snooze_count >= 0",
            name="check_reminder_snooze_count",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    patient_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    medication_id = Column(
        Integer,
        ForeignKey("medications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    schedule_id = Column(
        Integer,
        ForeignKey("medication_schedules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Always store the scheduled occurrence as a timezone-aware UTC timestamp.
    scheduled_for = Column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )

    status = Column(
        String(20),
        nullable=False,
        default="pending",
        server_default=text("'pending'"),
    )

    actual_action_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    snooze_until = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    snooze_count = Column(
        Integer,
        nullable=False,
        default=0,
        server_default=text("0"),
    )

    delivered_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
