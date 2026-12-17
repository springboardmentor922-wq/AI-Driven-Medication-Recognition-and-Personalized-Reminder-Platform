import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.api.deps import get_current_user, get_family_member_header, resolve_family_member
from backend.app.models.user import User
from backend.app.models.medicine import Medicine, MedicineSchedule
from backend.app.models.notification import NotificationLog
from backend.app.models.ocr import PrescriptionScan
from backend.app.api.v1.endpoints.medicines import _verify_target_patient_access, _get_time_period
from backend.app.schemas.ocr_refill import (
    OCRExtractRequest,
    OCRExtractResponse,
    OCRImportRequest,
    OCRImportResponse,
    PrescriptionScanSummary,
    ExtractedMedicineItem,
)
from backend.app.core.config import settings
from backend.app.services.ocr_parser import (
    parse_prescription_text,
    extract_text_from_pdf_bytes,
    extract_prescription_with_vision_ai,
)

router = APIRouter()


@router.post("/parse", response_model=OCRExtractResponse, status_code=status.HTTP_201_CREATED)
def parse_prescription_ocr_text(
    payload: OCRExtractRequest,
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Milestone 3: Parse OCR-extracted or pasted prescription text using Clinical NLP heuristics,
    persist the scan log, and return structured medication items ready for review & import.
    """
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)

    extracted, confidence, warnings = parse_prescription_text(payload.raw_text)

    scan = PrescriptionScan(
        user_id=target_user_id,
        filename=payload.filename or "prescription.txt",
        file_type=payload.file_type or "text",
        ocr_engine=payload.ocr_engine or "Tesseract.js + Clinical NLP",
        raw_text=payload.raw_text,
        extracted_data_json=json.dumps([item.model_dump() for item in extracted]),
        overall_confidence=confidence,
        medicines_imported_count=0,
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)

    return OCRExtractResponse(
        scan_id=scan.id,
        filename=scan.filename,
        file_type=scan.file_type,
        ocr_engine=scan.ocr_engine,
        raw_text=scan.raw_text,
        overall_confidence=scan.overall_confidence,
        extracted_medicines=extracted,
        warnings=warnings,
        created_at=scan.created_at,
    )


@router.post("/upload", response_model=OCRExtractResponse, status_code=status.HTTP_201_CREATED)
async def upload_and_extract_prescription(
    file: UploadFile = File(...),
    extracted_text: Optional[str] = Form(None, description="Optional client-side OCR text (from Tesseract.js)"),
    vision_api_key: Optional[str] = Form(None, description="Optional Gemini or OpenAI API key for cursive handwriting Vision OCR"),
    vision_provider: Optional[str] = Form("gemini", description="Vision AI provider: gemini or openai"),
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Milestone 3: Upload a prescription file (.pdf, .txt, or image .png/.jpg/.webp) and extract medicines.
    - For handwritten/cursive images, uses Multimodal Vision AI (Gemini/OpenAI) if key is configured or supplied,
      and falls back seamlessly to enhanced Tesseract.js + Clinical NLP candidate parsing.
    - PDF files are parsed via PyPDF; Text files are decoded directly.
    """
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    content = await file.read()
    filename = file.filename or "uploaded_prescription"
    lower_name = filename.lower()
    warnings: List[str] = []

    if lower_name.endswith(".pdf"):
        file_type = "pdf"
        raw_text = extracted_text.strip() if extracted_text and extracted_text.strip() else extract_text_from_pdf_bytes(content)
        engine_used = "PyPDF + Clinical NLP"
        extracted, confidence, warnings = parse_prescription_text(raw_text or filename)
    elif lower_name.endswith(".txt") or (file.content_type and "text" in file.content_type):
        file_type = "text"
        raw_text = content.decode("utf-8", errors="ignore").strip()
        engine_used = "Text Reader + Clinical NLP"
        extracted, confidence, warnings = parse_prescription_text(raw_text or filename)
    else:
        file_type = "image"
        provider_choice = (vision_provider or "gemini").lower().strip()
        active_key = (vision_api_key or "").strip() or (
            settings.OPENAI_API_KEY if provider_choice == "openai" else settings.GEMINI_API_KEY
        ) or settings.GEMINI_API_KEY or settings.OPENAI_API_KEY

        if vision_api_key and vision_api_key.strip().startswith("sk-"):
            provider_choice = "openai"

        vision_success = False
        if active_key:
            try:
                mime = file.content_type or "image/jpeg"
                raw_text, extracted, confidence, engine_used = await extract_prescription_with_vision_ai(
                    image_bytes=content,
                    mime_type=mime,
                    api_key=active_key,
                    provider=provider_choice,
                )
                vision_success = True
            except Exception as exc:
                warnings.append(f"Vision AI fallback triggered ({str(exc)[:80]}); used local Tesseract + NLP.")

        if not vision_success:
            raw_text = (extracted_text or "").strip()
            if not raw_text:
                raw_text = f"Uploaded file: {filename} (no readable text detected automatically)"
            engine_used = "Tesseract.js Handwriting + Clinical NLP"
            extracted, confidence, parse_warnings = parse_prescription_text(raw_text)
            warnings.extend(parse_warnings)

    scan = PrescriptionScan(
        user_id=target_user_id,
        filename=filename,
        file_type=file_type,
        ocr_engine=engine_used,
        raw_text=raw_text,
        extracted_data_json=json.dumps([item.model_dump() for item in extracted]),
        overall_confidence=confidence,
        medicines_imported_count=0,
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)

    return OCRExtractResponse(
        scan_id=scan.id,
        filename=scan.filename,
        file_type=scan.file_type,
        ocr_engine=scan.ocr_engine,
        raw_text=scan.raw_text,
        overall_confidence=scan.overall_confidence,
        extracted_medicines=extracted,
        warnings=warnings,
        created_at=scan.created_at,
    )


@router.post("/import", response_model=OCRImportResponse, status_code=status.HTTP_201_CREATED)
def import_ocr_medicines(
    payload: OCRImportRequest,
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Milestone 3: Import verified OCR-extracted medications directly into the patient's
    My Medicines inventory and auto-generate active Dosage Schedules.
    """
    target_user_id = _verify_target_patient_access(payload.patient_id, current_user, db)
    _, effective_fid = resolve_family_member(
        target_user_id,
        family_member_id if family_member_id is not None else header_family_id,
        db,
    )
    if not payload.medicines:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No medicines provided for import")

    created_ids: List[int] = []
    for item in payload.medicines:
        med = Medicine(
            user_id=target_user_id,
            family_member_id=effective_fid,
            name=item.name.strip(),
            dosage=item.dosage.strip() or "1 dose",
            form=item.form.strip() or "Tablet",
            disease_category=item.disease_category.strip() or "General",
            health_condition=item.health_condition,
            frequency=item.frequency.strip() or "Once daily",
            meal_relation=item.meal_relation.strip() or "After Meal",
            current_stock=max(0, item.quantity),
            low_stock_threshold=5,
            instructions=item.instructions or "Imported via PillSync AI Prescription OCR",
            is_active=True,
        )
        db.add(med)
        db.flush()

        times = item.schedule_times if item.schedule_times else ["08:00"]
        for t in times:
            clean_t = t.strip()
            period = _get_time_period(clean_t)
            sched = MedicineSchedule(
                medicine_id=med.id,
                time_str=clean_t,
                label=f"{period} Dose",
                dosage=med.dosage,
                frequency=med.frequency,
                repeat_days="Daily",
                is_active=True,
            )
            db.add(sched)

        created_ids.append(med.id)

    if payload.scan_id:
        scan = db.query(PrescriptionScan).filter(
            PrescriptionScan.id == payload.scan_id,
            PrescriptionScan.user_id == target_user_id,
        ).first()
        if scan:
            scan.medicines_imported_count = (scan.medicines_imported_count or 0) + len(created_ids)

    # Record a Schedule Update notification log entry
    med_names = ", ".join(m.name for m in payload.medicines[:3])
    notif = NotificationLog(
        user_id=target_user_id,
        notification_type="Schedule Update",
        title="OCR Prescription Imported",
        body=f"Added {len(created_ids)} medicine(s) from prescription scan: {med_names}.",
        status="DELIVERED",
    )
    db.add(notif)
    db.commit()

    return OCRImportResponse(
        imported_count=len(created_ids),
        medicine_ids=created_ids,
        message=f"Successfully imported {len(created_ids)} medication(s) and configured schedules.",
    )


@router.get("/scans", response_model=List[PrescriptionScanSummary])
def list_ocr_scans(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve prescription OCR scan history for the patient."""
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    scans = (
        db.query(PrescriptionScan)
        .filter(PrescriptionScan.user_id == target_user_id)
        .order_by(PrescriptionScan.created_at.desc())
        .limit(25)
        .all()
    )

    results: List[PrescriptionScanSummary] = []
    for s in scans:
        try:
            parsed = json.loads(s.extracted_data_json)
            ext_count = len(parsed) if isinstance(parsed, list) else 0
        except Exception:
            ext_count = 0

        results.append(
            PrescriptionScanSummary(
                id=s.id,
                filename=s.filename,
                file_type=s.file_type,
                ocr_engine=s.ocr_engine,
                overall_confidence=s.overall_confidence,
                medicines_imported_count=s.medicines_imported_count,
                extracted_count=ext_count,
                created_at=s.created_at,
            )
        )
    return results
