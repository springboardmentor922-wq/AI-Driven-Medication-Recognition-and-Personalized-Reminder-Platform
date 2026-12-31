from sqlalchemy import (
    Column,
    BigInteger,
    SmallInteger,
    Boolean,
    Time,
    DateTime,
    ForeignKey,
    func
)

from app.database import Base


class MedicationSchedule(Base):
    __tablename__ = "medication_schedules"

    schedule_id = Column(
        BigInteger,
        primary_key=True
    )

    medication_id = Column(
        BigInteger,
        ForeignKey("medications.medication_id"),
        nullable=False
    )

    scheduled_time = Column(
        Time,
        nullable=False
    )

    day_of_week = Column(
        SmallInteger,
        nullable=False
    )

    is_active = Column(
        Boolean,
        nullable=False,
        server_default="true"
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now()
    )