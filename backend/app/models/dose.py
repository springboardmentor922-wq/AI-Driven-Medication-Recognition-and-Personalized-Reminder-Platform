
from sqlalchemy import (
    Column,
    BigInteger,
    Numeric,
    String,
    Date,
    Time,
    DateTime,
    ForeignKey,
    Text,
    func
)

from app.database import Base


class Dose(Base):
    __tablename__ = "doses"

    dose_id = Column(
        BigInteger,
        primary_key=True,
        index=True
    )

    medication_id = Column(
        BigInteger,
        ForeignKey("medications.medication_id"),
        nullable=False
    )

    patient_id = Column(
        BigInteger,
        ForeignKey("patient_profiles.patient_id"),
        nullable=False
    )

    schedule_id = Column(
        BigInteger,
        ForeignKey("medication_schedules.schedule_id"),
        nullable=True
    )

    snooze_until = Column(
        DateTime(timezone=True),
        nullable=True
    )

    action_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    scheduled_date = Column(
        Date,
        nullable=False
    )

    scheduled_time = Column(
        Time,
        nullable=False
    )

    status = Column(
        String(20),
        default="Pending",
        nullable=False
    )

    taken_at = Column(
        DateTime(timezone=True),
        nullable=True
    )
    stock_deducted_quantity = Column(
        Numeric(12, 3),
        nullable=True
    )

    notes = Column(
        Text,
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
