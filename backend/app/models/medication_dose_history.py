from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB

from app.core.database import Base


class MedicationDoseHistory(Base):
    __tablename__ = "medication_dose_history"

    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'taken', 'missed', 'snoozed')",
            name="ck_dose_history_status",
        ),
        CheckConstraint(
            "snooze_count >= 0",
            name="ck_dose_history_snooze_count",
        ),
        Index(
            "ix_dose_history_patient_scheduled",
            "patient_id",
            "scheduled_for",
        ),
        Index(
            "ix_dose_history_patient_status",
            "patient_id",
            "status",
        ),
        Index(
            "ix_dose_history_medication_scheduled",
            "medication_id",
            "scheduled_for",
        ),
    )

    id = Column(BigInteger, primary_key=True)

    reminder_id = Column(
        Integer,
        ForeignKey("reminders.id", ondelete="SET NULL"),
        unique=True,
        nullable=True,
    )

    patient_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    medication_id = Column(
        Integer,
        ForeignKey("medications.id", ondelete="SET NULL"),
        nullable=True,
    )

    schedule_id = Column(
        Integer,
        ForeignKey("medication_schedules.id", ondelete="SET NULL"),
        nullable=True,
    )

    medication_name = Column(String(255), nullable=False)
    dosage = Column(String(255), nullable=True)

    scheduled_for = Column(
        DateTime(timezone=True),
        nullable=False,
    )

    status = Column(
        String(20),
        nullable=False,
        default="pending",
        server_default=text("'pending'"),
    )

    actual_action_at = Column(DateTime(timezone=True), nullable=True)
    snooze_until = Column(DateTime(timezone=True), nullable=True)

    snooze_count = Column(
        Integer,
        nullable=False,
        default=0,
        server_default=text("0"),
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


class MedicationDoseEvent(Base):
    __tablename__ = "medication_dose_events"

    __table_args__ = (
        CheckConstraint(
            "event_type IN "
            "('generated', 'taken', 'snoozed', 'missed', 'reopened')",
            name="ck_dose_event_type",
        ),
        Index(
            "ix_dose_events_history_time",
            "history_id",
            "occurred_at",
        ),
        Index(
            "ix_dose_events_patient_time",
            "patient_id",
            "occurred_at",
        ),
        Index(
            "uq_dose_event_generated",
            "history_id",
            unique=True,
            postgresql_where=text("event_type = 'generated'"),
        ),
    )

    id = Column(BigInteger, primary_key=True)

    history_id = Column(
        BigInteger,
        ForeignKey("medication_dose_history.id", ondelete="CASCADE"),
        nullable=False,
    )

    patient_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    event_type = Column(String(30), nullable=False)

    occurred_at = Column(
        DateTime(timezone=True),
        nullable=False,
    )

    snooze_until = Column(DateTime(timezone=True), nullable=True)
    snooze_minutes = Column(Integer, nullable=True)

    event_metadata = Column(
        "metadata",
        JSONB,
        nullable=False,
        default=dict,
        server_default=text("'{}'::jsonb"),
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
