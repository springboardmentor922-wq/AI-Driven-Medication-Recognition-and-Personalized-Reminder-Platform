import os
import secrets

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

os.environ.setdefault("PILLSYNC_DB_USER", "test_user")
os.environ.setdefault("PILLSYNC_DB_PASSWORD", secrets.token_urlsafe(32))

from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.user import Role


@pytest.fixture
def test_session_local():
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(
        bind=test_engine,
        tables=[
            table
            for table in Base.metadata.sorted_tables
            if table.name
            not in {
                "medicines",
                "medication_schedules",
                "medication_dose_reminders",
            }
        ],
    )
    test_session_local = sessionmaker(
        bind=test_engine,
        autoflush=False,
        expire_on_commit=False,
    )
    with test_session_local() as setup_session:
        setup_session.add_all(
            [
                Role(role_name="Patient"),
                Role(role_name="Caregiver"),
                Role(role_name="Admin"),
            ]
        )
        setup_session.commit()

    yield test_session_local

    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


@pytest.fixture
def client(test_session_local, monkeypatch):
    monkeypatch.setattr(
        "app.main.engine",
        test_session_local.kw["bind"],
    )

    def override_get_db():
        db = test_session_local()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
