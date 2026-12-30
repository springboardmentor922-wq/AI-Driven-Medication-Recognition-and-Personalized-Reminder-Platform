from datetime import datetime
from enum import Enum

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func, select
from sqlalchemy.ext.hybrid import hybrid_property
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class UserRole(str, Enum):
    PATIENT = "patient"
    CAREGIVER = "caregiver"
    ADMIN = "admin"


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[int] = mapped_column("role_id", Integer, primary_key=True)
    role_name: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)

    users: Mapped[list["User"]] = relationship(
        back_populates="role_record",
        foreign_keys="User.role_id",
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column("user_id", Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(100), nullable=False)
    hashed_password: Mapped[str] = mapped_column("password_hash", Text, nullable=False)
    role_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("roles.role_id"),
        nullable=True,
    )
    created_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=False),
        server_default=func.current_timestamp(),
        nullable=True,
    )

    role_record: Mapped[Role | None] = relationship(
        back_populates="users",
        foreign_keys=[role_id],
    )
    patient_profile: Mapped["PatientProfile | None"] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
        uselist=False,
        foreign_keys="PatientProfile.patient_id",
    )
    caregiver_profile: Mapped["CaregiverProfile | None"] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
        uselist=False,
        foreign_keys="CaregiverProfile.caregiver_id",
    )
    medications: Mapped[list["Medication"]] = relationship(
        back_populates="patient",
        cascade="all, delete-orphan",
        passive_deletes=True,
        foreign_keys="Medication.patient_id",
    )
    medication_reminders: Mapped[list["MedicationReminder"]] = relationship(
        back_populates="patient",
        cascade="all, delete-orphan",
        passive_deletes=True,
        foreign_keys="MedicationReminder.patient_id",
    )

    @hybrid_property
    def role(self) -> UserRole | None:
        if self.role_record is None:
            return None
        return UserRole(self.role_record.role_name.strip().casefold())

    @role.inplace.expression
    @classmethod
    def _role_expression(cls):
        return func.lower(
            select(Role.role_name)
            .where(Role.id == cls.role_id)
            .scalar_subquery()
        )
