
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session

from PIL import (
    Image,
    ImageOps,
    ImageEnhance,
    ImageFilter,
    UnidentifiedImageError,
)
import pytesseract
from pytesseract import TesseractNotFoundError, TesseractError

pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)

from .database import get_db
from .models import Prescription
from .auth import get_current_user


router = APIRouter(
    prefix="/ocr",
    tags=["Prescription OCR"]
)

UPLOAD_DIR = Path("uploads/prescriptions")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".jfif"}
MAX_FILE_SIZE = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000


# ==========================================
# IMAGE PREPROCESSING
# ==========================================

def preprocess_image(image):
    image = ImageOps.exif_transpose(image)

    if image.width * image.height > MAX_IMAGE_PIXELS:
        raise ValueError("Image dimensions are too large.")

    image = image.convert("L")

    # Improve contrast.
    image = ImageOps.autocontrast(image)
    image = ImageEnhance.Contrast(image).enhance(1.5)

    # Increase resolution for small text.
    if image.width < 1600:
        scale = 1600 / image.width
        new_size = (
            1600,
            int(image.height * scale)
        )
        image = image.resize(new_size, Image.Resampling.LANCZOS)

    # Sharpen text.
    image = image.filter(ImageFilter.SHARPEN)

    return image


# ==========================================
# UPLOAD AND PROCESS PRESCRIPTION
# ==========================================

@router.post("/upload")
async def upload_prescription(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only PNG, JPG, JPEG, WEBP and JFIF images are allowed."
        )

    file_content = await file.read()

    if not file_content:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty."
        )

    if len(file_content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail="File size must not exceed 5 MB."
        )

    filename = f"{uuid.uuid4().hex}{extension}"
    file_path = UPLOAD_DIR / filename

    try:
        file_path.write_bytes(file_content)

        # Verify image.
        with Image.open(file_path) as image:
            image.verify()

        # Reopen and preprocess.
        with Image.open(file_path) as image:
            processed_image = preprocess_image(image)

            extracted_text = pytesseract.image_to_string(
                processed_image,
                config="--oem 3 --psm 6"
            )

        if not extracted_text.strip():
            extracted_text = (
                "No readable text was detected. "
                "Please upload a clearer image."
            )

    except ValueError as exc:
        file_path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )

    except (UnidentifiedImageError, OSError) as exc:
        file_path.unlink(missing_ok=True)

        print("IMAGE PROCESSING ERROR:", repr(exc))

        raise HTTPException(
            status_code=400,
            detail="Uploaded file is not a valid or supported image."
        )

    except TesseractNotFoundError:
        file_path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=500,
            detail="Tesseract OCR is not installed or configured correctly."
        )

    except TesseractError as exc:
        file_path.unlink(missing_ok=True)

        print("TESSERACT ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Tesseract could not process this image."
        )

    except Exception as exc:
        file_path.unlink(missing_ok=True)

        print("OCR PROCESSING ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="An error occurred while processing the prescription."
        )

    # Save OCR result.
    try:
        prescription = Prescription(
            user_id=current_user.id,
            file_path=str(file_path),
            extracted_text=extracted_text
        )

        db.add(prescription)
        db.commit()
        db.refresh(prescription)

        return {
            "message": "Prescription uploaded and processed successfully.",
            "id": prescription.id,
            "filename": filename,
            "extracted_text": extracted_text
        }

    except Exception as exc:
        db.rollback()
        file_path.unlink(missing_ok=True)

        print("DATABASE ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Could not save the prescription to the database."
        )


# ==========================================
# GET PRESCRIPTION HISTORY
# ==========================================

@router.get("/history")
def get_prescription_history(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    prescriptions = (
        db.query(Prescription)
        .filter(Prescription.user_id == current_user.id)
        .order_by(Prescription.id.desc())
        .all()
    )

    return [
        {
            "id": prescription.id,
            "file_path": prescription.file_path,
            "extracted_text": prescription.extracted_text
        }
        for prescription in prescriptions
    ]


# ==========================================
# GET ONE PRESCRIPTION
# ==========================================

@router.get("/{prescription_id}")
def get_prescription(
    prescription_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    prescription = (
        db.query(Prescription)
        .filter(
            Prescription.id == prescription_id,
            Prescription.user_id == current_user.id
        )
        .first()
    )

    if not prescription:
        raise HTTPException(
            status_code=404,
            detail="Prescription not found."
        )

    return {
        "id": prescription.id,
        "file_path": prescription.file_path,
        "extracted_text": prescription.extracted_text
    }


# ==========================================
# DELETE PRESCRIPTION
# ==========================================

@router.delete("/{prescription_id}")
def delete_prescription(
    prescription_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    prescription = (
        db.query(Prescription)
        .filter(
            Prescription.id == prescription_id,
            Prescription.user_id == current_user.id
        )
        .first()
    )

    if not prescription:
        raise HTTPException(
            status_code=404,
            detail="Prescription not found."
        )

    file_path = Path(prescription.file_path)

    try:
        db.delete(prescription)
        db.commit()

        file_path.unlink(missing_ok=True)

        return {
            "message": "Prescription deleted successfully."
        }

    except Exception as exc:
        db.rollback()

        print("PRESCRIPTION DELETE ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Could not delete the prescription."
        )
