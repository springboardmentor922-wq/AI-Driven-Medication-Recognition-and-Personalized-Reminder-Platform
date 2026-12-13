import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.core.config import settings
from app.core.database import get_db
from app.models import User
from app.schemas.ai_assistant import ChatRequest, ChatResponse
from app.services.ai_assistant_service import generate_assistant_reply

logger = logging.getLogger(__name__)

def _classify_provider_error(exc: Exception):
    """Translate Gemini provider failures into safe HTTP responses."""

    raw_code = getattr(exc, "code", None)
    if raw_code is None:
        raw_code = getattr(exc, "status_code", None)

    provider_status = str(
        getattr(exc, "status", "") or ""
    ).upper()

    error_name = type(exc).__name__.casefold()

    try:
        numeric_code = int(raw_code)
    except (TypeError, ValueError):
        numeric_code = None

    if (
        "timeout" in error_name
        or "deadline" in provider_status
        or numeric_code == 408
    ):
        return (
            status.HTTP_504_GATEWAY_TIMEOUT,
            "The AI Assistant took too long to respond. Please try again.",
        )

    if (
        numeric_code == 429
        or "RESOURCE_EXHAUSTED" in provider_status
        or "RATE_LIMIT" in provider_status
    ):
        return (
            status.HTTP_429_TOO_MANY_REQUESTS,
            "The AI service is receiving too many requests. Please wait a moment and try again.",
        )

    if (
        numeric_code in (502, 503, 504)
        or "UNAVAILABLE" in provider_status
        or "SERVICE_UNAVAILABLE" in provider_status
    ):
        return (
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "The AI service is temporarily unavailable or busy. Please try again shortly.",
        )

    return (
        status.HTTP_502_BAD_GATEWAY,
        "The AI Assistant could not process your request. Please try again.",
    )


router = APIRouter(
    prefix="/api/ai-assistant",
    tags=["AI Assistant"],
)


@router.post("/chat", response_model=ChatResponse)
def chat_with_assistant(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("patient")),
):
    message = payload.message.strip()

    if not message:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Message cannot be empty.",
        )

    if not settings.GEMINI_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Assistant is not configured.",
        )

    try:
        reply = generate_assistant_reply(
            db=db,
            patient_id=current_user.id,
            message=message,
            history=payload.history,
        )

        return ChatResponse(reply=reply)

    except Exception as exc:
        logger.exception(
            "AI Assistant request failed for patient ID %s",
            current_user.id,
        )

        http_code, safe_message = _classify_provider_error(exc)

        raise HTTPException(
            status_code=http_code,
            detail=safe_message,
        )
