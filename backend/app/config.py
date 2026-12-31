import os

from dotenv import load_dotenv

load_dotenv()  # reads backend/.env if it exists (run uvicorn from the backend folder)

# With no DATABASE_URL the app uses a local SQLite file (pillsync.db), so it runs with zero set-up.
# Set DATABASE_URL to a PostgreSQL URL for a real deployment.
DATABASE_URL = os.getenv("DATABASE_URL") or "sqlite:///./pillsync.db"
# Hosting platforms (Render, Heroku...) hand out postgres:// or postgresql:// URLs; SQLAlchemy needs the driver name.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql+psycopg2://" + DATABASE_URL[len("postgres://"):]
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = "postgresql+psycopg2://" + DATABASE_URL[len("postgresql://"):]
SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret-change-me-please-0123456789")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")]
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@pillsync.com")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Admin@12345")

# ---- Milestone 2: reminders and notifications ----
APP_TIMEZONE = os.getenv("APP_TIMEZONE", "Asia/Kolkata")  # timezone that schedule times are written in
REMINDER_POLL_SECONDS = int(os.getenv("REMINDER_POLL_SECONDS", "30"))
MISSED_AFTER_MINUTES = int(os.getenv("MISSED_AFTER_MINUTES", "60"))  # auto-mark missed after this long
SNOOZE_MINUTES = int(os.getenv("SNOOZE_MINUTES", "10"))
MAX_SNOOZES = int(os.getenv("MAX_SNOOZES", "3"))
ENABLE_SCHEDULER = os.getenv("ENABLE_SCHEDULER", "1") == "1"
FIREBASE_CREDENTIALS = os.getenv("FIREBASE_CREDENTIALS", "")  # path to the service-account JSON; empty = push disabled

# ---- Optional extra channels (Milestone 2, step 4.3). Leave empty to switch a channel off. ----
SENDGRID_API_KEY = os.getenv("SENDGRID_API_KEY", "")
SENDGRID_FROM_EMAIL = os.getenv("SENDGRID_FROM_EMAIL", "")  # a sender verified in SendGrid
TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID", "")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN", "")
TWILIO_FROM_NUMBER = os.getenv("TWILIO_FROM_NUMBER", "")  # E.164, e.g. +15551234567

# Simple email through any SMTP server, for example Gmail with an app password (no SendGrid account needed)
SMTP_HOST = os.getenv("SMTP_HOST", "")  # e.g. smtp.gmail.com
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM = os.getenv("SMTP_FROM", "")  # defaults to SMTP_USER

# ---- Milestone 3: refills, OCR ----
REFILL_LEAD_DAYS = int(os.getenv("REFILL_LEAD_DAYS", "5"))  # alert this many days before stock runs out
EMERGENCY_MISSED_COUNT = int(os.getenv("EMERGENCY_MISSED_COUNT", "3"))  # missed doses in 24h that alert caregivers
UPLOAD_DIR = os.getenv("UPLOAD_DIR", "uploads")
TESSERACT_CMD = os.getenv("TESSERACT_CMD", "")  # full path to tesseract(.exe) if it is not on PATH
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")  # optional: lets an AI model tidy up OCR text
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
