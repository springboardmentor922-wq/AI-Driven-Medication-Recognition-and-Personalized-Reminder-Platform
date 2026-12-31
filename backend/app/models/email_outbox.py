from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    func
)

from app.database import Base


class EmailOutbox(Base):
    __tablename__ = "email_outbox"
    __table_args__ = (
    CheckConstraint(
        "status IN ('Pending', 'Sending', 'Sent', 'Failed')",
        name="ck_email_outbox_status"
    ),
    CheckConstraint(
        "attempts >= 0",
        name="ck_email_outbox_attempts"
    ),
)
    outbox_id = Column(
        BigInteger,
        primary_key=True
    )

    reminder_id = Column(
        BigInteger,
        ForeignKey("reminders.reminder_id"),
        nullable=False,
        unique=True
    )

    recipient = Column(
        String(255),
        nullable=False
    )

    medication_name = Column(
        String(150),
        nullable=False
    )

    dosage = Column(
        String(100),
        nullable=False
    )

    reminder_time = Column(
        String(30),
        nullable=False
    )

    status = Column(
        String(20),
        default="Pending",
        nullable=False
    )

    attempts = Column(
        Integer,
        default=0,
        nullable=False
    )

    last_error = Column(
        Text,
        nullable=True
    )

    sent_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )