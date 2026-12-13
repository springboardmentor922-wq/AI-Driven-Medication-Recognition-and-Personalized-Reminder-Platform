from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)

from app.core.database import Base


class SupportTicket(Base):
    __tablename__ = "support_tickets"

    __table_args__ = (
        CheckConstraint(
            "category IN ('general', 'account', 'technical', 'medication', 'other')",
            name="ck_support_ticket_category",
        ),
        CheckConstraint(
            "priority IN ('low', 'normal', 'high')",
            name="ck_support_ticket_priority",
        ),
        CheckConstraint(
            "status IN ('open', 'in_progress', 'resolved', 'closed')",
            name="ck_support_ticket_status",
        ),
        CheckConstraint(
            "length(trim(subject)) > 0",
            name="ck_support_ticket_subject",
        ),
        CheckConstraint(
            "length(trim(description)) > 0",
            name="ck_support_ticket_description",
        ),
        Index(
            "ix_support_tickets_user_created",
            "user_id",
            "created_at",
        ),
        Index(
            "ix_support_tickets_status_created",
            "status",
            "created_at",
        ),
        Index(
            "ix_support_tickets_created",
            "created_at",
        ),
    )

    id = Column(BigInteger, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    subject = Column(String(160), nullable=False)
    description = Column(Text, nullable=False)

    category = Column(
        String(30),
        nullable=False,
        server_default="general",
    )

    priority = Column(
        String(12),
        nullable=False,
        server_default="normal",
    )

    status = Column(
        String(20),
        nullable=False,
        server_default="open",
    )

    admin_response = Column(Text, nullable=True)

    responded_by_admin_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    responded_at = Column(DateTime(timezone=True), nullable=True)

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
