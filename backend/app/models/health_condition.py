from datetime import datetime

from sqlalchemy import String, Text, ForeignKey
from sqlalchemy import DateTime, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class HealthCondition(Base):
    __tablename__ = "health_conditions"

    id: Mapped[int] = mapped_column(
        primary_key=True
    )

    patient_id: Mapped[int] = mapped_column(
        ForeignKey(
            "patient_profiles.id",
            ondelete="CASCADE"
        ),
        nullable=False,
        index=True
    )

    condition_name: Mapped[str] = mapped_column(
        String(150), nullable=False
    )

    description: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )