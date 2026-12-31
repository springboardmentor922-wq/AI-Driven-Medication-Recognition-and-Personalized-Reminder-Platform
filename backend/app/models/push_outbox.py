from sqlalchemy import (
    BigInteger, CheckConstraint, Column, DateTime,
    ForeignKey, Integer, String, Text, func
)
from app.database import Base


class PushOutbox(Base):
    __tablename__ = "push_outbox"

    __table_args__ = (
        CheckConstraint(
            "status IN ('Pending', 'Sending', 'Sent', 'Failed')",
            name="ck_push_outbox_status"
        ),
        CheckConstraint(
            "attempts >= 0",
            name="ck_push_outbox_attempts"
        ),
    )

    push_id = Column(BigInteger, primary_key=True)
    reminder_id = Column(
        BigInteger,
        ForeignKey("reminders.reminder_id"),
        nullable=True,
        unique=True
    )
    refill_alert_key = Column(
       String(200),
       unique=True,
       nullable=True
    )
    user_id = Column(
        BigInteger,
        ForeignKey("users.user_id"),
        nullable=False
    )
    title = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)
    status = Column(String(20), default="Pending", nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    last_error = Column(Text, nullable=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)
    next_attempt_at = Column(DateTime(timezone=True), nullable=True)
    claimed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
