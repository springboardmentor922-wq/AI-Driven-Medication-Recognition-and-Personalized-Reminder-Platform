from fastapi import APIRouter, File, UploadFile, Form, HTTPException
from typing import Optional
from app.schemas.prescription import ExtractionResponse
from app.services.ocr_service import preprocess_image, extract_text_from_image
from app.services.extraction_service import extract_medicine_fields

router = APIRouter(prefix="/api/v1/prescription", tags=["Prescription OCR"])

@router.post("/extract", response_model=ExtractionResponse)
async def extract_prescription(
    file: Optional[UploadFile] = File(None),
    filename: Optional[str] = Form(None),
):
    """
    Extracts medicine parameters and dosage instructions from prescription image.
    Follows Section 9.4 and 9.5 of PillSync MVP Requirements.
    """
    fn = filename or (file.filename if file else "prescription_document.png")

    raw_text = ""
    if file:
        try:
            content = await file.read()
            raw_text = extract_text_from_image(content, fn)
        except Exception as e:
            raw_text = f"Prescription document reference: {fn}"
    else:
        raw_text = f"Prescription document reference: {fn}"

    result = extract_medicine_fields(raw_text, fn)
    print(result.model_dump_json(indent=2))
    return result
