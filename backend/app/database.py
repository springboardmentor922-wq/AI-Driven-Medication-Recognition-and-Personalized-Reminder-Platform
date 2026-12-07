import os

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Reads backend/.env if python-dotenv is installed (see .env.example)
try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass

# PostgreSQL connection string, e.g.
#   postgresql://postgres:YOUR_PASSWORD@localhost:5432/pillsync
# If DATABASE_URL is not set, the app falls back to the local SQLite file,
# so nothing breaks while you are still setting PostgreSQL up.
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./pillsync.db")

# Always use the psycopg2 driver (installed via psycopg2-binary). This also fixes the old
# "postgres://" prefix that some hosts hand out.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://", 1)

# check_same_thread is a SQLite-only option
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


# Gives each request its own database session and closes it afterwards
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()