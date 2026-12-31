
from sqlalchemy import Column, BigInteger, String, Text, Date, DateTime, ForeignKey, func

from app.database import Base


class HealthCondition(Base):
    __tablename__ = "health_conditions"

    condition_id = Column(BigInteger, primary_key=True, index=True)

    patient_id = Column(
        BigInteger,
        ForeignKey("patient_profiles.patient_id", ondelete="CASCADE"),
        nullable=False
    )

    condition_name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    diagnosed_on = Column(Date, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
