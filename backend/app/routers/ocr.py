from datetime import date, datetime
import json
from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models import Prescription, User
from app.schemas import OCRExtractResponse, OCRExtractTextRequest
from app.services.access_service import record_audit_log, verify_profile_access
from app.services.ocr_service import (
    extract_from_image_bytes,
    generate_sample_prescription_png,
    parse_prescription_text,
)

router = APIRouter(prefix="/ocr", tags=["Medicine & Prescription OCR"])
settings = get_settings()


def _parse_date(val: str | None) -> date | None:
    if not val:
        return None
    for fmt in ("%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(val, fmt).date()
        except ValueError:
            continue
    return None


@router.post("/extract-image", response_model=OCRExtractResponse)
async def extract_from_image(
    file: UploadFile = File(...),
    patient_profile_id: int | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id, require_write=True)

    content = await file.read()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty")

    safe_ext = Path(file.filename or "prescription.png").suffix or ".png"
    stored_name = f"rx_{uuid.uuid4().hex}{safe_ext}"
    stored_path = settings.UPLOAD_DIR / stored_name
    stored_path.write_bytes(content)

    result = extract_from_image_bytes(content, filename=file.filename or "prescription.png")

    prescription_id = None
    if patient_profile_id is not None:
        rx = Prescription(
            patient_profile_id=patient_profile_id,
            uploaded_by_user_id=current_user.id,
            doctor_name=result.get("doctor_name"),
            clinic_name=result.get("clinic_name"),
            issued_date=date.today(),
            expiry_date=_parse_date(result.get("expiry_date")),
            image_path=f"/uploads/{stored_name}",
            raw_ocr_text=result.get("raw_text"),
            extracted_json=json.dumps(result.get("medicines", [])),
            ocr_engine_used=result.get("engine_used"),
        )
        db.add(rx)
        db.flush()
        prescription_id = rx.id
        record_audit_log(
            db,
            current_user.id,
            "OCR_PRESCRIPTION_EXTRACTED",
            "prescription",
            rx.id,
            {"engine": result.get("engine_used"), "medicines_count": len(result.get("medicines", []))},
        )
        db.commit()

    return OCRExtractResponse(
        engine_used=result["engine_used"],
        confidence=result["confidence"],
        raw_text=result["raw_text"],
        doctor_name=result.get("doctor_name"),
        clinic_name=result.get("clinic_name"),
        expiry_date=result.get("expiry_date"),
        medicines=result.get("medicines", []),
        prescription_id=prescription_id,
    )


@router.post("/extract-text", response_model=OCRExtractResponse)
def extract_from_text(
    payload: OCRExtractTextRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.patient_profile_id is not None:
        verify_profile_access(db, current_user, payload.patient_profile_id, require_write=True)

    parsed = parse_prescription_text(payload.raw_text)
    prescription_id = None
    if payload.patient_profile_id is not None:
        rx = Prescription(
            patient_profile_id=payload.patient_profile_id,
            uploaded_by_user_id=current_user.id,
            doctor_name=parsed.get("doctor_name"),
            clinic_name=parsed.get("clinic_name"),
            issued_date=date.today(),
            expiry_date=_parse_date(parsed.get("expiry_date")),
            raw_ocr_text=payload.raw_text,
            extracted_json=json.dumps(parsed.get("medicines", [])),
            ocr_engine_used="clinical-nlp-text-parser",
        )
        db.add(rx)
        db.flush()
        prescription_id = rx.id
        db.commit()

    return OCRExtractResponse(
        engine_used="clinical-nlp-text-parser",
        confidence=0.92,
        raw_text=payload.raw_text,
        doctor_name=parsed.get("doctor_name"),
        clinic_name=parsed.get("clinic_name"),
        expiry_date=parsed.get("expiry_date"),
        medicines=parsed.get("medicines", []),
        prescription_id=prescription_id,
    )


@router.get("/sample-prescription.png")
def download_sample_prescription():
    png_bytes = generate_sample_prescription_png()
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"Content-Disposition": 'inline; filename="sample_prescription.png"'},
    )
