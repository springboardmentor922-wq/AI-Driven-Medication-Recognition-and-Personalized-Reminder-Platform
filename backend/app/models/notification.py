from datetime import datetime
from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Text, func
from sqlalchemy.orm import relationship
from backend.app.core.database import Base


class NotificationToken(Base):
    __tablename__ = "notification_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    token = Column(String(500), nullable=False)
    device_type = Column(String(50), default="Web Browser", nullable=False)  # Web Browser, Android, iOS
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, server_default=func.now())

    # Relationship
    user = relationship("User")

    @property
    def fcm_token(self) -> str:
        return self.token

    @fcm_token.setter
    def fcm_token(self, value: str):
        self.token = value


class NotificationLog(Base):
    __tablename__ = "notification_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    medicine_id = Column(Integer, ForeignKey("medicines.id"), nullable=True, index=True)
    notification_type = Column(String(50), nullable=False)  # "Medicine Reminder", "Missed Dose", "Snoozed Reminder", "Schedule Update"
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=False)
    status = Column(String(20), default="SENT", nullable=False)  # "SENT", "DELIVERED", "FAILED"
    created_at = Column(DateTime, default=datetime.utcnow, server_default=func.now(), nullable=False)

    # Relationships
    user = relationship("User")
    medicine = relationship("Medicine")

    @property
    def sent_at(self) -> datetime:
        return self.created_at
