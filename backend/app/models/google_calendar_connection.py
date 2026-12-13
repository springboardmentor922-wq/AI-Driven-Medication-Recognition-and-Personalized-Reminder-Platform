from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)

from app.core.database import Base


class GoogleCalendarConnection(Base):
    __tablename__ = "google_calendar_connections"

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )

    # Encrypted OAuth credentials. Never expose through API responses.
    encrypted_credentials = Column(
        Text,
        nullable=False,
    )

    calendar_id = Column(
        String(255),
        nullable=False,
        default="primary",
        server_default="primary",
    )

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
