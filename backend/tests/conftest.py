import os

os.environ["DATABASE_URL"] = "sqlite://"  # set before the app is imported

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.seed import seed


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False)
    with Session() as db:
        seed(db)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    # not using `with TestClient` so the real startup (Postgres) is skipped
    c = TestClient(app)
    c.Session = Session  # lets tests run the reminder engine directly
    yield c
    app.dependency_overrides.clear()


def register(client, name, email, role, password="Passw0rdX"):
    return client.post(
        "/auth/register",
        json={"full_name": name, "email": email, "password": password, "role": role},
    )


def login(client, email, password="Passw0rdX"):
    return client.post("/auth/login", json={"email": email, "password": password})


def auth(client, email, password="Passw0rdX"):
    token = login(client, email, password).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
