
from sqlalchemy import (
    Column,
    BigInteger,
    String,
    Date,
    Time,
    DateTime,
    ForeignKey,
    func
)

from app.database import Base


class Reminder(Base):
    __tablename__ = "reminders"

    reminder_id = Column(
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

    dose_id = Column(
        BigInteger,
        ForeignKey("doses.dose_id"),
        nullable=True
    )

    reminder_date = Column(
        Date,
        nullable=False
    )

    reminder_time = Column(
        Time,
        nullable=False
    )

    status = Column(
        String(20),
        default="Pending",
        nullable=False
    )

    message = Column(
        String(255),
        nullable=False
    )

    sent_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
