from sqlalchemy import (
    Column,
    BigInteger,
    String,
    DateTime,
    ForeignKey,
    Text,
    UniqueConstraint,
    CheckConstraint,
    func
)

from app.database import Base


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        UniqueConstraint(
            "refill_alert_key",
            name="uq_notifications_refill_alert"
        ),
        CheckConstraint(
            "refill_alert_key IS NULL OR reminder_id IS NULL",
            name="ck_notifications_refill_source"
        ),
    )
    notification_id = Column(
        BigInteger,
        primary_key=True,
        index=True
    )

    user_id = Column(
        BigInteger,
        ForeignKey("users.user_id"),
        nullable=False
    )

    reminder_id = Column(
        BigInteger,
        ForeignKey("reminders.reminder_id"),
        nullable=True
    )
    refill_alert_key = Column(
        String(200),
        nullable=True
    )

    title = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)

    notification_type = Column(
        String(50),
        default="Medication Reminder",
        nullable=False
    )

    is_read = Column(
        String(10),
        default="Unread",
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )