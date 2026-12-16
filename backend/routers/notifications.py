
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import User, FCMDeviceToken
from backend.routers.dependencies import get_current_user
from backend.services.notification_service import send_push_notification

router = APIRouter(
    prefix="/notifications",
    tags=["Push Notifications"]
)


class DeviceTokenCreate(BaseModel):
    token: str = Field(min_length=1, max_length=500)


@router.post("/device-token")
def register_device_token(
    token_data: DeviceTokenCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        existing_token = db.query(FCMDeviceToken).filter(
            FCMDeviceToken.token == token_data.token
        ).first()

        if existing_token:
            existing_token.user_id = current_user.id
            existing_token.is_active = True
        else:
            new_token = FCMDeviceToken(
                user_id=current_user.id,
                token=token_data.token,
                is_active=True
            )
            db.add(new_token)

        db.commit()

        return {
            "message": "Device token registered successfully.",
            "status": "active"
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to register device token."
        )

@router.get("/device-token/status")
def get_device_token_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    active_devices = db.query(FCMDeviceToken).filter(
        FCMDeviceToken.user_id == current_user.id,
        FCMDeviceToken.is_active == True
    ).count()

    return {
        "registered": active_devices > 0,
        "active_devices": active_devices
    }



@router.delete("/device-token")
def deactivate_device_token(
    token_data: DeviceTokenCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    device_token = db.query(FCMDeviceToken).filter(
        FCMDeviceToken.token == token_data.token,
        FCMDeviceToken.user_id == current_user.id
    ).first()

    if not device_token:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device token not found."
        )

    device_token.is_active = False
    db.commit()

    return {
        "message": "Device token deactivated successfully.",
        "status": "inactive"
    }





@router.post("/test-push")
def test_push_notification(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    result = send_push_notification(
        db=db,
        user_id=current_user.id,
        title="PillSync Test Notification",
        body="Great! Your Firebase push notifications are working.",
        data={
            "type": "test",
            "source": "pillsync"
        }
    )

    if not result["success"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result["message"]
        )

    return result