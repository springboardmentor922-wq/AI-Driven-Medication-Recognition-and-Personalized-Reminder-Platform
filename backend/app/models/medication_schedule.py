from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Time,
    func,
)

from app.core.database import Base


class MedicationSchedule(Base):
    __tablename__ = "medication_schedules"

    __table_args__ = (
        CheckConstraint(
            "end_date IS NULL OR end_date >= start_date",
            name="check_schedule_dates",
        ),
        CheckConstraint(
            "frequency_type IN ('daily', 'selected_days')",
            name="check_schedule_frequency",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    medication_id = Column(
        Integer,
        ForeignKey("medications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    patient_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    dosage = Column(String(100), nullable=False)

    frequency_type = Column(
        String(30),
        nullable=False,
        default="daily",
    )

    # Python weekday numbers: Monday=0 ... Sunday=6.
    weekdays = Column(JSON, nullable=False, default=list)

    # One row represents one reminder time.
    reminder_time = Column(Time, nullable=False)

    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=True)

    timezone = Column(
        String(64),
        nullable=False,
        default="Asia/Kolkata",
    )

    instructions = Column(String(500), nullable=True)

    is_active = Column(Boolean, nullable=False, default=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
