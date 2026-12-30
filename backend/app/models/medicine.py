from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    true,
    DateTime,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Medicine(Base):
    __tablename__ = "medicines"
    __table_args__ = (
        CheckConstraint(
            "end_date IS NULL OR end_date >= start_date",
            name="valid_date_range",
        ),
        CheckConstraint("total_quantity > 0", name="positive_total_quantity"),
        CheckConstraint(
            "refill_reminder_lead_days IS NULL OR "
            "refill_reminder_lead_days BETWEEN 1 AND 30",
            name="valid_refill_reminder_lead_days",
        ),
    )

    id: Mapped[int] = mapped_column(
        "medicine_id",
        Integer,
        primary_key=True,
        autoincrement=True,
    )
    patient_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("patient_profiles.patient_id"),
        index=True,
        nullable=False,
    )
    medicine_name: Mapped[str] = mapped_column(String(150), nullable=False)
    medicine_type: Mapped[str] = mapped_column(String(50), nullable=False)
    dosage: Mapped[str] = mapped_column(String(100), nullable=False)
    total_quantity: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    quantity_unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    quantity_updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
    )
    refill_reminder_lead_days: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )
    frequency: Mapped[str] = mapped_column(String(100), nullable=False)
    health_condition: Mapped[int | None] = mapped_column(
        "health_condition_id",
        Integer,
        ForeignKey("health_conditions.condition_id", ondelete="SET NULL"),
        nullable=True,
    )
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=true(),
        nullable=False,
    )
