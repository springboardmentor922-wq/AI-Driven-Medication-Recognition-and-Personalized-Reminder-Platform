
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import declarative_base, sessionmaker

# Load database settings from the .env file
load_dotenv()

# Read database settings
database_url = URL.create(
    drivername="postgresql+psycopg2",
    username=os.getenv("DB_USER"),
    password=os.getenv("DB_PASSWORD"),
    host=os.getenv("DB_HOST", "localhost"),
    port=int(os.getenv("DB_PORT", "5432")),
    database=os.getenv("DB_NAME", "pillsync"),
    query={
    "sslmode": os.getenv("DB_SSLMODE", "prefer"),
    **({"sslrootcert": os.environ["DB_SSLROOTCERT"]}
       if os.getenv("DB_SSLROOTCERT") else {}),
}
)

# Create database engine
engine = create_engine(
    database_url,
    pool_pre_ping=True
)

# Create database sessions
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

# Base class for database models
Base = declarative_base()


# Database session dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Test PostgreSQL connection
def test_db_connection():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
        return True
