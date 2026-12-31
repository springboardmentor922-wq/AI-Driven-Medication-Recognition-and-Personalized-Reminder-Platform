from sqlalchemy import (
    Column, BigInteger, String, Text, Boolean,
    DateTime, ForeignKey, func
)
from app.database import Base


class DeviceToken(Base):
    __tablename__ = "device_tokens"

    device_token_id = Column(BigInteger, primary_key=True)
    user_id = Column(
        BigInteger,
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False
    )
    token = Column(Text, nullable=False, unique=True)
    is_active = Column(
        Boolean,
        nullable=False,
        server_default="true"
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now()
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now()
    )