import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _env_int(name: str, default: int) -> int:
    value = os.getenv(name)
    if value is None or not value.strip():
        return default
    return int(value.strip())


def _normalize_origin(origin: str) -> str:
    return origin.strip().rstrip("/")


DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = str(_env_int("DB_PORT", 5432))
DB_NAME = os.getenv("DB_NAME", "pillsync_db")
DATABASE_URL = os.getenv("DATABASE_URL", "").strip() or None

ENVIRONMENT = os.getenv("ENVIRONMENT", "development").strip().lower()
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "").strip()
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256").strip() or "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = _env_int("ACCESS_TOKEN_EXPIRE_MINUTES", 30)
if ACCESS_TOKEN_EXPIRE_MINUTES < 1:
    raise ValueError("ACCESS_TOKEN_EXPIRE_MINUTES must be a positive integer")

FRONTEND_URL = _normalize_origin(os.getenv("FRONTEND_URL", "")) or None
CORS_ORIGINS = [
    _normalize_origin(origin)
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if _normalize_origin(origin)
]
if FRONTEND_URL and FRONTEND_URL not in CORS_ORIGINS:
    CORS_ORIGINS.append(FRONTEND_URL)

DEBUG = _env_bool("DEBUG", False)
TIME_ZONE = os.getenv("TIME_ZONE", "UTC").strip() or "UTC"
TESSERACT_CMD = os.getenv("TESSERACT_CMD", "").strip() or None
OCR_MAX_UPLOAD_BYTES = _env_int("OCR_MAX_UPLOAD_BYTES", 5242880)
OCR_MAX_IMAGE_DIMENSION = _env_int("OCR_MAX_IMAGE_DIMENSION", 2400)
SMTP_HOST = os.getenv("SMTP_HOST", "").strip() or None
SMTP_PORT = _env_int("SMTP_PORT", 587)
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "").strip() or None
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "").strip() or None
SMTP_FROM = os.getenv("SMTP_FROM", "").strip() or None
SMTP_USE_TLS = _env_bool("SMTP_USE_TLS", True)
SCHEDULER_POLL_SECONDS = _env_int("SCHEDULER_POLL_SECONDS", 60)
LOW_STOCK_DAYS = _env_int("LOW_STOCK_DAYS", 7)

if OCR_MAX_UPLOAD_BYTES < 1:
    raise ValueError("OCR_MAX_UPLOAD_BYTES must be positive")
if OCR_MAX_IMAGE_DIMENSION < 256:
    raise ValueError("OCR_MAX_IMAGE_DIMENSION must be at least 256")
if SCHEDULER_POLL_SECONDS < 1:
    raise ValueError("SCHEDULER_POLL_SECONDS must be positive")
if LOW_STOCK_DAYS < 1:
    raise ValueError("LOW_STOCK_DAYS must be positive")