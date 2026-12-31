from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.device_token import DeviceToken

router = APIRouter(prefix="/device-tokens", tags=["Device Tokens"])


class DeviceTokenRequest(BaseModel):
    token: str = Field(min_length=1, max_length=4096)


@router.post("/", status_code=200)
def register_device_token(
    data: DeviceTokenRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    token = data.token.strip()

    if not token:
        raise HTTPException(status_code=422, detail="Token cannot be empty")

    existing = db.query(DeviceToken).filter(
        DeviceToken.token == token
    ).first()

    if existing:
        if existing.user_id != current_user.user_id:
            raise HTTPException(
                status_code=409,
                detail="Device token belongs to another user"
            )

        existing.is_active = True
        existing.updated_at = func.now()
        db.commit()

        return {"message": "Device token already registered", "active": True}

    try:
        device = DeviceToken(
            user_id=current_user.user_id,
            token=token,
            is_active=True
        )
        db.add(device)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Device token registration conflict"
        )

    return {"message": "Device token registered", "active": True}

@router.post("/test")
def test_push(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    from app.firebase_sender import send_push

    tokens = db.query(DeviceToken).filter(
        DeviceToken.user_id == current_user.user_id,
        DeviceToken.is_active == True
    ).all()

    if not tokens:
        raise HTTPException(status_code=404, detail="No active device token")

    sent = 0
    for device in tokens:
        try:
            send_push(device.token, "PillSync Test", "Push notifications are working!")
            sent += 1
        except Exception:
            pass

    return {"sent": sent, "total": len(tokens)}
