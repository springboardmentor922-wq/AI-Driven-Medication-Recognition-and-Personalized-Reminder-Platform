from datetime import date

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Integer,
    JSON,
    String,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class MedicationSchedule(Base):
    __tablename__ = "medication_schedules"
    __table_args__ = (
        CheckConstraint(
            "end_date IS NULL OR end_date >= start_date",
            name="valid_date_range",
        ),
        CheckConstraint(
            "frequency IN ('once', 'twice', 'three_times_daily', 'custom')",
            name="valid_frequency",
        ),
        CheckConstraint(
            "repeat_type IN ('daily', 'selected_days')",
            name="valid_repeat_type",
        ),
    )

    id: Mapped[int] = mapped_column(
        "schedule_id",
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
    medicine_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("medicines.medicine_id"),
        index=True,
        nullable=False,
    )
    dosage_per_dose: Mapped[str] = mapped_column(String(100), nullable=False)
    frequency: Mapped[str] = mapped_column(String(30), nullable=False)
    scheduled_times: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    repeat_type: Mapped[str] = mapped_column(String(20), nullable=False)
    repeat_days: Mapped[list[str]] = mapped_column(
        JSON,
        default=list,
        nullable=False,
    )
    food_instructions: Mapped[str | None] = mapped_column(
        String(300),
        nullable=True,
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=true(),
        nullable=False,
    )
