import logging

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.db.session import engine

logger = logging.getLogger(__name__)


def check_connection() -> None:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        logger.exception("Could not connect to the configured PostgreSQL database.")
        raise SystemExit(1) from None

    print("PostgreSQL connection successful.")


if __name__ == "__main__":
    check_connection()
