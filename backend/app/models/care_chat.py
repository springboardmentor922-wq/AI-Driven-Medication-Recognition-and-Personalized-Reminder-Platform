from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    func,
)

from app.core.database import Base


class CareChatConversation(Base):
    __tablename__ = "care_chat_conversations"

    __table_args__ = (
        UniqueConstraint(
            "patient_profile_id",
            "caregiver_profile_id",
            name="uq_care_chat_patient_caregiver",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    patient_profile_id = Column(
        Integer,
        ForeignKey("patient_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )

    caregiver_profile_id = Column(
        Integer,
        ForeignKey("caregiver_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )

    last_message_at = Column(DateTime(timezone=True), nullable=True)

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


class CareChatMessage(Base):
    __tablename__ = "care_chat_messages"

    __table_args__ = (
        Index(
            "ix_care_chat_messages_conversation_created",
            "conversation_id",
            "created_at",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    conversation_id = Column(
        Integer,
        ForeignKey("care_chat_conversations.id", ondelete="CASCADE"),
        nullable=False,
    )

    sender_user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    content = Column(Text, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    read_at = Column(DateTime(timezone=True), nullable=True)
