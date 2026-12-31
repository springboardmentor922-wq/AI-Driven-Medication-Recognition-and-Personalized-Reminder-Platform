
import os
from cryptography.fernet import Fernet
from dotenv import load_dotenv
from pathlib import Path
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

# Allow HTTP only for local development
if os.getenv("PILLSYNC_ALLOW_INSECURE_OAUTH", "").lower() == "true":
    os.environ["OAUTHLIB_INSECURE_TRANSPORT"] = "1"
from google_auth_oauthlib.flow import Flow

ENCRYPTION_KEY = os.getenv("GOOGLE_TOKEN_ENCRYPTION_KEY")

if not ENCRYPTION_KEY:
    raise RuntimeError("Google token encryption key is missing.")

fernet = Fernet(ENCRYPTION_KEY.encode())


def encrypt_token(value):
    return fernet.encrypt(value.encode()).decode()


def decrypt_token(value):
    return fernet.decrypt(value.encode()).decode()

BASE_DIR = Path(__file__).resolve().parent.parent

GOOGLE_CREDENTIALS_FILE = Path(os.getenv("GOOGLE_CREDENTIALS_FILE", str(BASE_DIR / "google_credentials.json")))

GOOGLE_REDIRECT_URI = os.getenv("GOOGLE_REDIRECT_URI", "http://127.0.0.1:8000/auth/google/callback")

GOOGLE_CALENDAR_SCOPES = [
    "https://www.googleapis.com/auth/calendar.events.owned"
]
def create_google_oauth_flow(state=None, code_verifier=None):
    flow = Flow.from_client_secrets_file(
        str(GOOGLE_CREDENTIALS_FILE),
        scopes=GOOGLE_CALENDAR_SCOPES,
        state=state,
        code_verifier=code_verifier
    )

    flow.redirect_uri = GOOGLE_REDIRECT_URI

    return flow



