
from sqlalchemy import (
    Column,
    BigInteger,
    Integer,
    Float,
    Numeric,
    Boolean,
    String,
    Date,
    Time,
    DateTime,
    ForeignKey,
    Text,
    func
)

from app.database import Base


class Medication(Base):
    __tablename__ = "medications"

    medication_id = Column(
        BigInteger,
        primary_key=True,
        index=True
    )

    patient_id = Column(
        BigInteger,
        ForeignKey("patient_profiles.patient_id"),
        nullable=False
    )

    medication_name = Column(
        String(150),
        nullable=False
    )

    dosage = Column(
        String(100),
        nullable=False
    )

    frequency = Column(
        String(100),
        nullable=False
    )
    
    medication_type = Column(
        String(50),
        nullable=True
    )

    total_quantity = Column(
        Integer,

        nullable=True
    )

    remaining_quantity = Column(Integer, nullable=True)

    daily_consumption = Column(Float, nullable=True)
    units_per_dose = Column(
       Numeric(12, 3),
       nullable=True
    )
    health_condition = Column(
        String(150),
        nullable=True
    )

    instructions = Column(
        Text,
        nullable=True
    )

    start_date = Column(
        Date,
        nullable=False
    )

    end_date = Column(
        Date,
        nullable=True
    )

    scheduled_time = Column(
        Time,
        nullable=True
    )

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


