from pathlib import Path

from alembic import command
from alembic.config import Config


def initialize_database() -> None:
    backend_dir = Path(__file__).resolve().parents[2]
    migration_config = Config(str(backend_dir / "alembic.ini"))
    command.upgrade(migration_config, "head")


if __name__ == "__main__":
    initialize_database()
    print("PillSync database migrations are up to date.")
