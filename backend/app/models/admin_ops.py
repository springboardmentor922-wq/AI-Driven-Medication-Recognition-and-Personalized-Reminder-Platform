from datetime import datetime
from typing import Optional
from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Text, func
from sqlalchemy.orm import Session
from backend.app.core.database import Base


class SystemNotificationSettings(Base):
    """Singleton platform-wide notification and alert configuration managed by Admin."""

    __tablename__ = "system_notification_settings"

    id = Column(Integer, primary_key=True, index=True)
    push_notifications_enabled = Column(Boolean, default=True, nullable=False)
    email_reminders_enabled = Column(Boolean, default=True, nullable=False)
    sms_reminders_enabled = Column(Boolean, default=False, nullable=False)
    caregiver_escalation_enabled = Column(Boolean, default=True, nullable=False)
    default_refill_lead_days = Column(Integer, default=5, nullable=False)
    quiet_hours_start = Column(String(10), default="22:00", nullable=False)
    quiet_hours_end = Column(String(10), default="07:00", nullable=False)
    updated_by_email = Column(String(255), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, server_default=func.now())


class AuditLog(Base):
    """Immutable platform security and administration audit trail."""

    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    actor_email = Column(String(255), nullable=False)
    actor_role = Column(String(50), nullable=False)
    action = Column(String(80), nullable=False, index=True)
    target_type = Column(String(60), nullable=False)
    target_id = Column(String(60), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, server_default=func.now(), nullable=False, index=True)


def add_audit_log(
    db: Session,
    *,
    action: str,
    target_type: str,
    target_id: Optional[str] = None,
    details: Optional[str] = None,
    actor=None,
    actor_email: Optional[str] = None,
    actor_role: Optional[str] = None,
) -> AuditLog:
    """Queue an AuditLog entry on the active SQLAlchemy session."""
    email = actor_email or (actor.email if actor else "system@pillsync.local")
    role = actor_role or (actor.role.name if actor and actor.role else "SYSTEM")
    entry = AuditLog(
        actor_user_id=actor.id if actor else None,
        actor_email=email,
        actor_role=role,
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id is not None else None,
        details=details,
        created_at=datetime.utcnow(),
    )
    db.add(entry)
    return entry
