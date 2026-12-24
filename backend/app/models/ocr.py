from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Text, func
from sqlalchemy.orm import relationship
from backend.app.core.database import Base


class PrescriptionScan(Base):
    __tablename__ = "prescription_scans"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    filename = Column(String(255), default="prescription_text.txt", nullable=False)
    file_type = Column(String(50), default="text", nullable=False)  # image, pdf, text
    ocr_engine = Column(String(100), default="Clinical NLP + Tesseract.js", nullable=False)
    raw_text = Column(Text, nullable=False)
    extracted_data_json = Column(Text, nullable=False)  # JSON array of extracted medicines
    overall_confidence = Column(Float, default=0.92, nullable=False)
    medicines_imported_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, server_default=func.now(), nullable=False)

    user = relationship("User")

    def __repr__(self):
        return f"<PrescriptionScan(id={self.id}, user_id={self.user_id}, file='{self.filename}')>"
