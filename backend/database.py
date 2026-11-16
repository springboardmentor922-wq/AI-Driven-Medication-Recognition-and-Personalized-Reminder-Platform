import os
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, scoped_session, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_SQLITE_PATH = BASE_DIR / "pillsync.db"

DATABASE_URL = os.environ.get("DATABASE_URL", f"sqlite:///{DEFAULT_SQLITE_PATH}")

# Support both MySQL (mysql+pymysql://...) and SQLite (sqlite:///...)
is_sqlite = DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}
engine_kwargs = {
    "pool_pre_ping": True,
    "connect_args": connect_args,
}

engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = scoped_session(sessionmaker(autocommit=False, autoflush=False, bind=engine))
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_db_info():
    dialect = engine.dialect.name
    return {
        "dialect": dialect,
        "mode": "SQLite (Local Test / Development)" if dialect == "sqlite" else f"MySQL ({dialect})",
        "database_url_configured": bool(os.environ.get("DATABASE_URL")),
    }
