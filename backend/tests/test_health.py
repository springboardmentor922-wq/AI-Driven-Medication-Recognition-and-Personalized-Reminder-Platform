from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session


def test_database_health_check_runs_select_one(client) -> None:
    response = client.get("/health/db")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}


def test_liveness_and_production_readiness_aliases(client) -> None:
    assert client.get("/health/live").json() == {"status": "ok"}
    response = client.get("/health/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}


def test_database_health_check_reports_unavailable_database(client, monkeypatch) -> None:
    def fail_execute(self, statement, *args, **kwargs):
        if statement.text == "SELECT 1":
            raise SQLAlchemyError("database down")
        return None

    monkeypatch.setattr(Session, "execute", fail_execute)

    response = client.get("/health/db")

    assert response.status_code == 503
