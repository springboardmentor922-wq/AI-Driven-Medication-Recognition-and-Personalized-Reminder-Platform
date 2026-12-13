from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import DeviceToken, User
from app.schemas.device_token import (
    DeviceTokenCreate,
    DeviceTokenUnregister,
    DeviceTokenResponse,
)

router = APIRouter(
    prefix="/api/devices",
    tags=["Device Notifications"],
)


@router.post(
    "/register",
    response_model=DeviceTokenResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_device(
    data: DeviceTokenCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    device = (
        db.query(DeviceToken)
        .filter(DeviceToken.token == data.token)
        .first()
    )

    if device is None:
        device = DeviceToken(
            user_id=current_user.id,
            token=data.token,
            platform=data.platform,
            is_active=True,
        )
        db.add(device)
    else:
        # A device signing into another account becomes associated
        # with the currently authenticated account.
        device.user_id = current_user.id
        device.platform = data.platform
        device.is_active = True

    db.commit()
    db.refresh(device)

    return device


@router.post("/unregister")
def unregister_device(
    data: DeviceTokenUnregister,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    device = (
        db.query(DeviceToken)
        .filter(
            DeviceToken.token == data.token,
            DeviceToken.user_id == current_user.id,
        )
        .first()
    )

    if device is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registered device token not found.",
        )

    device.is_active = False
    db.commit()

    return {"message": "Device token deactivated successfully."}
