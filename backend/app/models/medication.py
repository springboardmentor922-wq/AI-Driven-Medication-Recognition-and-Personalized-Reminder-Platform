from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)

from app.core.database import Base


class Medication(Base):
    __tablename__ = "medications"

    __table_args__ = (
        CheckConstraint(
            "quantity IS NULL OR quantity >= 0",
            name="check_medication_quantity",
        ),
        CheckConstraint(
            "end_date IS NULL OR end_date >= start_date",
            name="check_medication_dates",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    patient_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    name = Column(String(150), nullable=False)
    medicine_type = Column(String(60), nullable=True)
    dosage = Column(String(100), nullable=False)
    quantity = Column(Integer, nullable=True)
    frequency = Column(String(100), nullable=False)
    health_condition = Column(String(200), nullable=True)

    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=True)

    instructions = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)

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
