from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Index,
    String,
    Text,
    func,
)

from app.core.database import Base


class MedicationRefill(Base):
    __tablename__ = "medication_refills"

    __table_args__ = (
        CheckConstraint(
            "quantity_before >= 0",
            name="check_refill_quantity_before",
        ),
        CheckConstraint(
            "quantity_added > 0",
            name="check_refill_quantity_added",
        ),
        CheckConstraint(
            "quantity_after = quantity_before + quantity_added",
            name="check_refill_quantity_after",
        ),
        Index(
            "ix_medication_refills_recorded_at",
            "recorded_at",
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

    quantity_before = Column(Integer, nullable=False)
    quantity_added = Column(Integer, nullable=False)
    quantity_after = Column(Integer, nullable=False)

    notes = Column(String(500), nullable=True)

    recorded_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
