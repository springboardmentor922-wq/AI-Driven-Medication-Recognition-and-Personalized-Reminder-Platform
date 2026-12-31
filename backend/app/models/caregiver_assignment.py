
from sqlalchemy import Column, BigInteger, DateTime, String, ForeignKey, CheckConstraint, UniqueConstraint, func

from app.database import Base


class CaregiverAssignment(Base):
    __tablename__ = "caregiver_assignments"

    assignment_id = Column(BigInteger, primary_key=True, index=True)

    caregiver_id = Column(
        BigInteger,
        ForeignKey("caregiver_profiles.caregiver_id", ondelete="CASCADE"),
        nullable=False
    )

    patient_id = Column(
        BigInteger,
        ForeignKey("patient_profiles.patient_id", ondelete="CASCADE"),
        nullable=False
    )

    assigned_by_user_id = Column(
        BigInteger,
        ForeignKey("users.user_id"),
        nullable=True
    )

    assigned_at = Column(DateTime(timezone=True), server_default=func.now())

    status = Column(String(20), nullable=False, server_default="Active")

    __table_args__ = (
        UniqueConstraint(
            "caregiver_id",
            "patient_id",
            name="uq_caregiver_patient"
        ),
        CheckConstraint(
            "status IN ('Active', 'Inactive')",
            name="ck_assignment_status"
        ),
    )
