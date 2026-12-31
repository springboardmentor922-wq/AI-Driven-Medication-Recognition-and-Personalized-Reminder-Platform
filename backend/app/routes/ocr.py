from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from app.dependencies import get_current_user
from app.ocr_service import extract_medicine_text, MAX_IMAGE_BYTES

router = APIRouter(
    prefix="/ocr",
    tags=["OCR"]
)


@router.post("/medicine")
def recognize_medicine(
    file: UploadFile = File(...),
    current_user = Depends(get_current_user)
):
    try:
        if file.content_type not in [
            "image/jpeg",
            "image/png",
            "image/webp"
        ]:
            raise HTTPException(
                status_code=415,
                detail="Upload a JPG, PNG or WEBP image."
            )

        image_bytes = file.file.read(MAX_IMAGE_BYTES + 1)

        if len(image_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Image exceeds 5 MB."
            )

        result = extract_medicine_text(image_bytes)

        return {
            "success": True,
            "message": "Medicine image processed successfully",
            "data": result
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except RuntimeError:
        raise HTTPException(
            status_code=503,
            detail="OCR processing failed."
        )

    finally:
        file.file.close()
