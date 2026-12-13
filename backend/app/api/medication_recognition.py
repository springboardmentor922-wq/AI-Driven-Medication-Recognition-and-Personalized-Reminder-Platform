from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    UploadFile,
    status,
)
from starlette.concurrency import run_in_threadpool

from app.api.deps import get_current_user
from app.models import User
from app.services.medication_ocr import (
    InvalidMedicationImage,
    MedicationOCRTimeout,
    MedicationOCRUnavailable,
    recognize_medication_image,
)


router = APIRouter(
    prefix="/api/medication-recognition",
    tags=["Medication Recognition"],
)

MAX_UPLOAD_BYTES = 8 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
}


@router.post("/scan")
async def scan_medication_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    image_bytes = bytearray()

    try:
        if current_user.role != "patient":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only patient accounts can use medication recognition.",
            )

        content_type = (file.content_type or "").lower().split(";")[0].strip()

        if content_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Upload a JPEG, PNG, or WebP image.",
            )

        while True:
            chunk = await file.read(64 * 1024)

            if not chunk:
                break

            image_bytes.extend(chunk)

            if len(image_bytes) > MAX_UPLOAD_BYTES:
                raise HTTPException(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    detail="Image size must not exceed 8 MB.",
                )

        result = await run_in_threadpool(
            recognize_medication_image,
            bytes(image_bytes),
        )

        return {
            "status": "success",
            "recognition": result,
            "saved": False,
            "disclaimer": (
                "This is text recognition only, not medical advice. "
                "Verify every field before entering medicine information."
            ),
        }

    except InvalidMedicationImage as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from None

    except MedicationOCRTimeout as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=str(exc),
        ) from None

    except MedicationOCRUnavailable as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from None

    finally:
        image_bytes.clear()
        await file.close()
