from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"

    caregiver_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.user_id"),
        primary_key=True,
    )
    phone_number: Mapped[str | None] = mapped_column(
        "contact_number",
        String(20),
        nullable=True,
    )

    user: Mapped["User"] = relationship(
        back_populates="caregiver_profile",
        foreign_keys=[caregiver_id],
    )
