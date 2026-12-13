
import os
from pathlib import Path

import firebase_admin
from firebase_admin import credentials
from dotenv import load_dotenv


# Load backend environment variables
BACKEND_DIR = Path(__file__).resolve().parents[1]
ENV_FILE = BACKEND_DIR / ".env"

load_dotenv(ENV_FILE, override=True)


def initialize_firebase():
    """
    Initialize Firebase Admin SDK once.
    """

    if firebase_admin._apps:
        return firebase_admin.get_app()

    service_account_path = os.getenv(
        "FIREBASE_SERVICE_ACCOUNT_PATH"
    )

    if not service_account_path:
        raise ValueError(
            "FIREBASE_SERVICE_ACCOUNT_PATH is missing from backend/.env"
        )

    credential_file = BACKEND_DIR / service_account_path

    if not credential_file.is_file():
        raise FileNotFoundError(
            f"Firebase service account file not found: {credential_file}"
        )

    credentials_object = credentials.Certificate(
        str(credential_file)
    )

    app = firebase_admin.initialize_app(credentials_object)

    print("[PillSync Firebase] Admin SDK initialized successfully.")

    return app
