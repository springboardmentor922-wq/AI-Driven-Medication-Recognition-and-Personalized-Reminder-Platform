from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    BigInteger,
    Index,
    String,
    text,
    UniqueConstraint,
    func,
)
from app.core.database import Base


class MedicationRefillAlert(Base):
    __tablename__ = "medication_refill_alerts"

    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'resolved')",
            name="ck_refill_alert_status",
        ),
        CheckConstraint(
            "threshold >= 0",
            name="ck_refill_alert_threshold",
        ),
        CheckConstraint(
            "quantity_at_alert >= 0",
            name="ck_refill_alert_quantity",
        ),
        CheckConstraint(
            "(status = 'active' AND resolved_at IS NULL) OR "
            "(status = 'resolved' AND resolved_at IS NOT NULL)",
            name="ck_refill_alert_resolution",
        ),
        Index(
            "uq_refill_alert_active_medication",
            "medication_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
        Index(
            "ix_refill_alert_patient_status",
            "patient_id",
            "status",
        ),
    )

    id = Column(BigInteger, primary_key=True)

    medication_id = Column(
        Integer,
        ForeignKey("medications.id", ondelete="CASCADE"),
        nullable=False,
    )

    patient_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    status = Column(String(20), nullable=False, server_default="active")
    threshold = Column(Integer, nullable=False, server_default="5")
    quantity_at_alert = Column(Integer, nullable=False)

    triggered_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    resolved_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class MedicationRefillAlertDelivery(Base):
    __tablename__ = "medication_refill_alert_deliveries"

    __table_args__ = (
        UniqueConstraint(
            "alert_id",
            "recipient_user_id",
            name="uq_refill_alert_recipient",
        ),
        CheckConstraint(
            "recipient_role IN ('patient', 'caregiver')",
            name="ck_refill_delivery_role",
        ),
        CheckConstraint(
            "status IN ('pending', 'sent')",
            name="ck_refill_delivery_status",
        ),
        CheckConstraint(
            "attempt_count >= 0",
            name="ck_refill_delivery_attempt_count",
        ),
        CheckConstraint(
            "(status = 'pending' AND sent_at IS NULL) OR "
            "(status = 'sent' AND sent_at IS NOT NULL)",
            name="ck_refill_delivery_sent_at",
        ),
        Index(
            "ix_refill_delivery_pending",
            "status",
            "alert_id",
        ),
        Index(
            "ix_refill_delivery_recipient",
            "recipient_user_id",
            "status",
        ),
    )

    id = Column(BigInteger, primary_key=True)

    alert_id = Column(
        BigInteger,
        ForeignKey("medication_refill_alerts.id", ondelete="CASCADE"),
        nullable=False,
    )

    recipient_user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    recipient_role = Column(String(20), nullable=False)
    status = Column(String(20), nullable=False, server_default="pending")

    attempt_count = Column(Integer, nullable=False, server_default="0")
    last_attempt_at = Column(DateTime(timezone=True), nullable=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
