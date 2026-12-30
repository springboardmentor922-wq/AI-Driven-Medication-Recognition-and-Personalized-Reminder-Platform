from sqlalchemy import ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class HealthCondition(Base):
    __tablename__ = "health_conditions"

    id: Mapped[int] = mapped_column(
        "condition_id",
        Integer,
        primary_key=True,
        autoincrement=True,
    )
    patient_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("patient_profiles.patient_id"),
        nullable=True,
    )
    name: Mapped[str] = mapped_column("condition_name", String(150), nullable=False)
    details: Mapped[str | None] = mapped_column("description", Text, nullable=True)
