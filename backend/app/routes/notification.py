from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.models.notification import Notification


router = APIRouter(
    prefix="/patient/notifications",
    tags=["Patient Notifications"]
)

@router.post("/", status_code=201)
def create_notification(
    title: str,
    message: str,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    notification = Notification(
        user_id=current_user.user_id,
        title=title,
        message=message,
        notification_type="Medication Reminder",
        is_read="Unread"
    )

    db.add(notification)
    db.commit()
    db.refresh(notification)

    return {
        "message": "Notification created successfully.",
        "notification_id": notification.notification_id,
        "title": notification.title,
        "notification_message": notification.message,
        "is_read": notification.is_read
    }

@router.get("/")
def get_notifications(
    is_read: str = None,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    query = db.query(Notification).filter(
        Notification.user_id == current_user.user_id
    )

    if is_read:
        if is_read not in ["Read", "Unread"]:
            raise HTTPException(
                status_code=400,
                detail="is_read must be either Read or Unread"
            )

        query = query.filter(Notification.is_read == is_read)

    notifications = query.order_by(
        Notification.created_at.desc()
    ).all()

    return notifications



@router.put("/{notification_id}/read")
def mark_notification_as_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    notification = db.query(Notification).filter(
        Notification.notification_id == notification_id,
        Notification.user_id == current_user.user_id
    ).first()

    if not notification:
        raise HTTPException(
            status_code=404,
            detail="Notification not found."
        )

    notification.is_read = "Read"

    db.commit()
    db.refresh(notification)

    return {
        "message": "Notification marked as read.",
        "notification_id": notification.notification_id,
        "is_read": notification.is_read
    }
@router.get("/unread-count")
def get_unread_notification_count(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    unread_count = db.query(Notification).filter(
        Notification.user_id == current_user.user_id,
        Notification.is_read == "Unread"
    ).count()

    return {
        "unread_count": unread_count
    }

@router.delete("/{notification_id}")
def delete_notification(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    notification = db.query(Notification).filter(
        Notification.notification_id == notification_id,
        Notification.user_id == current_user.user_id
    ).first()

    if not notification:
        raise HTTPException(
            status_code=404,
            detail="Notification not found."
        )

    db.delete(notification)
    db.commit()

    return {
        "message": "Notification deleted successfully.",
        "notification_id": notification_id
    }
