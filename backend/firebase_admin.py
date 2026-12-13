
import firebase_admin
from firebase_admin import credentials
from pathlib import Path

# Path to Firebase service-account credentials
SERVICE_ACCOUNT_FILE = (
    Path(__file__).resolve().parent
    / "secure"
    / "firebase-service-account.json"
)

# Initialize Firebase only once
if not firebase_admin._apps:
    if not SERVICE_ACCOUNT_FILE.exists():
        raise FileNotFoundError(
            f"Firebase service-account file not found: {SERVICE_ACCOUNT_FILE}"
        )

    credential = credentials.Certificate(str(SERVICE_ACCOUNT_FILE))

    firebase_admin.initialize_app(credential)
