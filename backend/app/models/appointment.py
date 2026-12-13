from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)

from app.core.database import Base


class Appointment(Base):
    __tablename__ = "appointments"

    __table_args__ = (
        CheckConstraint(
            "status IN ('scheduled', 'completed', 'cancelled')",
            name="check_appointment_status",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    patient_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    doctor_name = Column(String(150), nullable=False)
    specialty = Column(String(120), nullable=True)
    clinic_name = Column(String(200), nullable=False)

    # Store appointment date/time with its timezone information.
    appointment_datetime = Column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )

    location = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)

    status = Column(
        String(20),
        nullable=False,
        default="scheduled",
        server_default="scheduled",
    )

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
