from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class MedicineScan(Base):
    __tablename__ = "medicine_scans"
    __table_args__ = (
        CheckConstraint(
            "scan_source IN ('camera', 'upload', 'manual')",
            name="valid_medicine_scan_source",
        ),
        Index("ix_medicine_scans_patient_scanned_at", "patient_id", "scanned_at"),
    )

    id: Mapped[int] = mapped_column(
        "scan_id",
        Integer,
        primary_key=True,
        autoincrement=True,
    )
    patient_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("patient_profiles.patient_id", ondelete="CASCADE"),
        nullable=False,
    )
    medicine_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("medicines.medicine_id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    medicine_name_snapshot: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )
    medicine_type_snapshot: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )
    strength_snapshot: Mapped[str] = mapped_column(String(100), nullable=False)
    brand_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    batch_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    manufacturer: Mapped[str | None] = mapped_column(String(150), nullable=True)
    generic_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    dosage_form: Mapped[str | None] = mapped_column(String(50), nullable=True)
    total_quantity: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    manufacturing_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    storage_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    usage_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    indications: Mapped[str | None] = mapped_column(Text, nullable=True)
    raw_ocr_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    confidence: Mapped[str | None] = mapped_column(Text, nullable=True)
    scan_source: Mapped[str] = mapped_column(String(20), nullable=False)
    scanned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
