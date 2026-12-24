
from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    UploadFile,
    status
)

from backend.models import User, UserRole
from backend.routers.dependencies import require_role

from backend.services.ocr_service import (
    extract_medicine_text,
    extract_pdf_text
)

from backend.services.medicine_extraction_service import (
    extract_structured_medicine_information
)


router = APIRouter(
    prefix="/ocr",
    tags=["Medicine OCR"]
)

MAX_UPLOAD_SIZE = 5 * 1024 * 1024

ALLOWED_IMAGE_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp"
}

ALLOWED_PDF_TYPE = "application/pdf"


@router.post("/extract")
async def extract_medicine_information(
    file: UploadFile = File(...),
    current_user: User = Depends(
        require_role(UserRole.PATIENT)
    )
):
    """Extract and structure printed medicine information."""

    content_type = file.content_type

    if (
        content_type not in ALLOWED_IMAGE_TYPES
        and content_type != ALLOWED_PDF_TYPE
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only JPG, PNG, WEBP, and PDF files are allowed."
        )

    try:
        file_bytes = await file.read(MAX_UPLOAD_SIZE + 1)

        if not file_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty."
            )

        if len(file_bytes) > MAX_UPLOAD_SIZE:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="File size must not exceed 5 MB."
            )

        try:
            if content_type == ALLOWED_PDF_TYPE:
                result = extract_pdf_text(file_bytes)
            else:
                result = extract_medicine_text(file_bytes)

        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(error)
            )

        # Convert extracted OCR text into structured fields.
        structured_result = extract_structured_medicine_information(
            extracted_text=result["extracted_text"],
            detected_strengths=result["detected_strengths"]
        )

        return {
            "success": result["success"],
            "message": result["message"],
            "extracted_text": result["extracted_text"],
            "extracted_lines": result["extracted_lines"],
            "detected_strengths": result["detected_strengths"],
            "source_type": result["source_type"],
            "pages_processed": result["pages_processed"],
            "structured_data": structured_result["structured_data"],
            "missing_fields": structured_result["missing_fields"],
            "requires_manual_verification": True
        }

    finally:
        await file.close()
