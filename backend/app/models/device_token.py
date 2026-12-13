from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Index,
    String,
    func,
)

from app.core.database import Base


class DeviceToken(Base):
    __tablename__ = "device_tokens"

    __table_args__ = (
        CheckConstraint(
            "platform IN ('web', 'android', 'ios')",
            name="ck_device_tokens_platform",
        ),
        Index(
            "ix_device_tokens_active_user",
            "user_id",
            "is_active",
        ),
    )

    id = Column(BigInteger, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    token = Column(String(4096), nullable=False, unique=True)
    platform = Column(String(20), nullable=False, default="web")
    is_active = Column(Boolean, nullable=False, default=True)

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
