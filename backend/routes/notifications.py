import logging
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import PatientDevice, PatientProfile, RefillNotification, ReminderDelivery, User
from backend.schemas.api import DeviceTokenWrite
from backend.services.push_notifications import is_firebase_configured, send_firebase_push
from backend.services.refills import sync_refill_notifications
from backend.utils.dependencies import require_roles

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/notifications", tags=["notifications"])


def get_patient_id(database: Session, user_id: UUID) -> UUID:
    profile = database.query(PatientProfile).filter(
        PatientProfile.user_id == user_id,
        PatientProfile.user.has(User.is_active.is_(True)),
    ).first()
    if profile is None:
        raise HTTPException(status_code=404, detail="Patient profile not found")
    return profile.patient_id


def refill_notification_payload(notification: RefillNotification) -> dict:
    return {
        "notification_id": str(notification.notification_id),
        "medicine_id": str(notification.medicine_id),
        "medicine_name": notification.medicine.name,
        "event_type": notification.event_type,
        "message": notification.message,
        "remaining_quantity": notification.remaining_quantity,
        "quantity_unit": notification.quantity_unit,
        "expected_refill_date": (
            notification.expected_refill_date.isoformat()
            if notification.expected_refill_date
            else None
        ),
        "is_read": notification.is_read,
        "created_at": notification.created_at.isoformat() if notification.created_at else None,
    }


@router.get("")
def list_refill_notifications(
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    patient_id = get_patient_id(database, user.user_id)
    sync_refill_notifications(database, patient_id)
    notifications = database.query(RefillNotification).filter(
        RefillNotification.patient_id == patient_id,
        RefillNotification.resolved_at.is_(None),
    ).order_by(RefillNotification.created_at.desc()).all()
    return {
        "items": [refill_notification_payload(item) for item in notifications],
        "unread_count": sum(not item.is_read for item in notifications),
    }


@router.post("/{notification_id}/read")
def mark_refill_notification_read(
    notification_id: UUID,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict:
    patient_id = get_patient_id(database, user.user_id)
    notification = database.query(RefillNotification).filter(
        RefillNotification.notification_id == notification_id,
        RefillNotification.patient_id == patient_id,
        RefillNotification.resolved_at.is_(None),
    ).first()
    if notification is None:
        raise HTTPException(status_code=404, detail="Refill notification not found")
    notification.is_read = True
    database.commit()
    return refill_notification_payload(notification)


@router.post("/devices", status_code=status.HTTP_200_OK)
def register_device(
    payload: DeviceTokenWrite,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict[str, str]:
    if not is_firebase_configured():
        raise HTTPException(status_code=503, detail="Firebase Cloud Messaging is not configured")
    patient_id = get_patient_id(database, user.user_id)
    device = database.query(PatientDevice).filter(PatientDevice.token == payload.token).first()
    if device is None:
        device = PatientDevice(patient_id=patient_id, token=payload.token)
        database.add(device)
    elif device.patient_id != patient_id:
        database.query(ReminderDelivery).filter(
            ReminderDelivery.device_id == device.device_id,
        ).delete(synchronize_session=False)
        device.patient_id = patient_id
    database.commit()
    return {"status": "registered"}


@router.delete("/devices", status_code=status.HTTP_204_NO_CONTENT)
def unregister_device(
    payload: DeviceTokenWrite,
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> Response:
    patient_id = get_patient_id(database, user.user_id)
    device_ids = [
        device_id for (device_id,) in database.query(PatientDevice.device_id).filter(
            PatientDevice.patient_id == patient_id,
            PatientDevice.token == payload.token,
        ).all()
    ]
    if device_ids:
        database.query(ReminderDelivery).filter(
            ReminderDelivery.device_id.in_(device_ids),
        ).delete(synchronize_session=False)
    database.query(PatientDevice).filter(
        PatientDevice.patient_id == patient_id,
        PatientDevice.token == payload.token,
    ).delete(synchronize_session=False)
    database.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/test")
def send_test_notification(
    user: User = Depends(require_roles("patient")),
    database: Session = Depends(get_db),
) -> dict[str, int]:
    if not is_firebase_configured():
        raise HTTPException(status_code=503, detail="Firebase Cloud Messaging is not configured")
    patient_id = get_patient_id(database, user.user_id)
    devices = database.query(PatientDevice).filter(PatientDevice.patient_id == patient_id).all()
    if not devices:
        raise HTTPException(status_code=409, detail="No notification-enabled device is registered")

    sent = 0
    failed = 0
    for device in devices:
        try:
            send_firebase_push(device.token, {
                "title": "PillSync test notification",
                "body": "Firebase device notifications are connected.",
                "url": "/patient/settings",
                "notification_id": f"test:{uuid4().hex}",
            })
        except Exception:
            failed += 1
            logger.exception("Firebase test notification failed for device %s.", device.device_id)
        else:
            sent += 1
    if sent == 0:
        raise HTTPException(status_code=502, detail="Firebase could not deliver the test notification")
    return {"sent": sent, "failed": failed}
