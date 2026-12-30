from datetime import date, datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class RefillReminder(Base):
    __tablename__ = "refill_reminders"
    __table_args__ = (
        UniqueConstraint("event_key", name="uq_refill_reminders_event_key"),
        CheckConstraint(
            "status IN ('pending', 'acknowledged', 'resolved')",
            name="valid_refill_reminder_status",
        ),
        CheckConstraint(
            "delivery_status IN ('pending', 'sent', 'failed', 'not_configured', 'no_devices')",
            name="valid_refill_delivery_status",
        ),
        Index("ix_refill_reminders_patient_status", "patient_id", "status"),
    )

    id: Mapped[int] = mapped_column("refill_reminder_id", Integer, primary_key=True, autoincrement=True)
    patient_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("patient_profiles.patient_id", ondelete="CASCADE"),
        nullable=False,
    )
    medicine_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("medicines.medicine_id", ondelete="CASCADE"),
        nullable=False,
    )
    event_key: Mapped[str] = mapped_column(String(200), nullable=False)
    lead_days: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity_as_of: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    medicine_name: Mapped[str] = mapped_column(String(150), nullable=False)
    estimated_depletion_date: Mapped[date] = mapped_column(Date, nullable=False)
    remaining_days: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False)
    available_quantity: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False)
    quantity_unit: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="pending", server_default="pending", nullable=False)
    delivery_status: Mapped[str] = mapped_column(
        String(20), default="pending", server_default="pending", nullable=False
    )
    delivery_attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    delivery_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    next_delivery_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), server_default=func.now(), nullable=False
    )
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
