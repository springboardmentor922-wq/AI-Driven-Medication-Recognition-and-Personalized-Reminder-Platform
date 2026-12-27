
import os
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from urllib.parse import quote_plus

# Load environment variables from backend/.env
ENV_FILE = Path(__file__).resolve().parent / ".env"
load_dotenv(ENV_FILE, override=False)

# Database configuration
DB_USER = os.getenv("DB_USER")
DB_PASSWORD_RAW = os.getenv("DB_PASSWORD")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "3306")
DB_NAME = os.getenv("DB_NAME")

# Validate configuration
required_settings = {
    "DB_USER": DB_USER,
    "DB_PASSWORD": DB_PASSWORD_RAW,
    "DB_NAME": DB_NAME
}

missing_settings = [
    key for key, value in required_settings.items()
    if not value
]

if missing_settings:
    raise ValueError(
        f"Missing database settings in backend/.env: {missing_settings}"
    )

DB_PASSWORD = quote_plus(DB_PASSWORD_RAW)



# Database connection URL
DATABASE_URL = (
    f"mysql+pymysql://{DB_USER}:{DB_PASSWORD}"
    f"@{DB_HOST}:{DB_PORT}/{DB_NAME}"
)

# Enable TLS only when a CA certificate is configured.
DB_SSL_CA = os.getenv("DB_SSL_CA")

if DB_SSL_CA:
    CA_CERT_PATH = Path(DB_SSL_CA)

    if not CA_CERT_PATH.is_absolute():
        CA_CERT_PATH = Path(__file__).resolve().parent / CA_CERT_PATH

    if not CA_CERT_PATH.is_file():
        raise FileNotFoundError(
            f"Database CA certificate not found: {CA_CERT_PATH}"
        )

    DATABASE_URL += (
        f"?ssl_ca={quote_plus(CA_CERT_PATH.as_posix())}"
        "&ssl_verify_cert=true"
        "&ssl_verify_identity=true"
    )

# Database engine
engine = create_engine(
    DATABASE_URL,
    echo=os.getenv("DB_ECHO", "false").lower() == "true",
    pool_pre_ping=True,
    pool_recycle=300
)

# Database session
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


# Database dependency for FastAPI
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Database connection test
if __name__ == "__main__":
    try:
        with engine.connect():
            print("SUCCESS: Connected to PillSync MySQL database!")
    except Exception as error:
        print("ERROR: Database connection failed.")
        print(error)
