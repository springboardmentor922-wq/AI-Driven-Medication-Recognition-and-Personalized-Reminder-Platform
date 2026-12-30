from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user
from app.db.session import get_db
from app.models.user import User
from app.models.user_device_token import UserDeviceToken
from app.schemas.user_device_tokens import (
    FCMDeviceTokenRegistration,
    FCMDeviceTokenResponse,
)
from app.services.push_notifications import is_firebase_configured

router = APIRouter(
    prefix="/users/me/device-tokens",
    tags=["device tokens"],
)


@router.post("", response_model=FCMDeviceTokenResponse)
def register_device_token(
    token_data: FCMDeviceTokenRegistration,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: Annotated[Session, Depends(get_db)],
) -> FCMDeviceTokenResponse:
    device_record = db.scalar(
        select(UserDeviceToken).where(
            UserDeviceToken.user_id == current_user.id,
            UserDeviceToken.device_id == token_data.device_id,
        )
    )
    token_record = db.scalar(
        select(UserDeviceToken).where(
            UserDeviceToken.fcm_token == token_data.fcm_token,
        )
    )
    now = datetime.now(timezone.utc)

    if token_record is not None:
        if device_record is not None and device_record.id != token_record.id:
            db.delete(device_record)
            db.flush()
        token_record.user_id = current_user.id
        token_record.device_id = token_data.device_id
        token_record.updated_at = now
        record = token_record
    elif device_record is not None:
        device_record.fcm_token = token_data.fcm_token
        device_record.updated_at = now
        record = device_record
    else:
        record = UserDeviceToken(
            user_id=current_user.id,
            device_id=token_data.device_id,
            fcm_token=token_data.fcm_token,
            created_at=now,
            updated_at=now,
        )
        db.add(record)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "The device token or device ID is already registered. "
                "Retry the registration."
            ),
        ) from None
    db.refresh(record)
    return FCMDeviceTokenResponse(
        device_id=record.device_id,
        created_at=record.created_at,
        updated_at=record.updated_at,
        push_enabled=is_firebase_configured(),
    )
