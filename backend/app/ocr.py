from fastapi import APIRouter, UploadFile, File, HTTPException
from .ocr_service import image_to_text, pdf_to_text, parse_prescription

router = APIRouter(prefix="/ocr", tags=["OCR"])


@router.post("/extract")
async def extract(file: UploadFile = File(...)):
    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(413, "File is larger than 5 MB.")
    name = (file.filename or "").lower()
    if name.endswith(".pdf"):
        text = pdf_to_text(data)
    elif name.endswith((".jpg", ".jpeg", ".png")):
        text = image_to_text(data)
    else:
        raise HTTPException(400, "Upload a JPG, PNG or PDF.")
    return {"text": text, "medicines": parse_prescription(text)}