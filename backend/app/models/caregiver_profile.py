
from sqlalchemy import Column, BigInteger, String, ForeignKey
from sqlalchemy.orm import relationship

from app.database import Base


class CaregiverProfile(Base):
    __tablename__ = "caregiver_profiles"

    caregiver_id = Column(BigInteger, primary_key=True, index=True)
    user_id = Column(
        BigInteger,
        ForeignKey("users.user_id", ondelete="CASCADE"),
        unique=True,
        nullable=False
    )
    contact_number = Column(String(20), nullable=True)

    user = relationship("User", backref="caregiver_profile")
