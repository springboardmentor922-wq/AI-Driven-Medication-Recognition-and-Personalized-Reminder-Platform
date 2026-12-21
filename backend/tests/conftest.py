import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core import security
from app.database.connection import Base, get_db
from app.main import app
from app.models import Role


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(
        security,
        "JWT_SECRET_KEY",
        "test-only-signing-key-with-at-least-thirty-two-bytes",
    )
    engine = create_engine(
        "sqlite+pysqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    test_session = sessionmaker(bind=engine, expire_on_commit=False)
    with test_session.begin() as session:
        session.add_all(
            [
                Role(name="patient", description="Medication recipient"),
                Role(name="caregiver", description="Approved caregiver"),
                Role(name="admin", description="Administrator"),
            ]
        )

    def override_get_db():
        with test_session() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()
