
import os

from app.database import SessionLocal
from app.models import User
from app.firebase_service import send_push_notification

USER_ID = int(os.getenv("TEST_USER_ID", "9"))

db = SessionLocal()

try:
    user = db.query(User).filter(
        User.id == USER_ID
    ).first()

    if not user:
        print("User not found.")
    elif not user.fcm_token:
        print("No FCM token registered.")
    else:
        result = send_push_notification(
            user.fcm_token,
            "PillSync Test",
            "This is a direct Firebase test notification.",
            "test"
        )
        print("Test result:", result)

finally:
    db.close()
