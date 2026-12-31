
from sqlalchemy import Column, BigInteger, Date, String, ForeignKey, CheckConstraint
from sqlalchemy.orm import relationship

from app.database import Base


class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    patient_id = Column(BigInteger, primary_key=True, index=True)
    user_id = Column(
        BigInteger,
        ForeignKey("users.user_id", ondelete="CASCADE"),
        unique=True,
        nullable=False
    )
    date_of_birth = Column(Date, nullable=True)
    contact_number = Column(String(20), nullable=True)

    user = relationship("User", backref="patient_profile")

    __table_args__ = (
        CheckConstraint(
            "date_of_birth IS NULL OR date_of_birth <= CURRENT_DATE",
            name="ck_patient_dob_not_future"
        ),
    )
