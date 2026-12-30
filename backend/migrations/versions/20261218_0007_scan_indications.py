"""Persist patient-confirmed package indications on medicine scans.

Revision ID: 20261218_0007
Revises: 20261203_0006
Create Date: 2026-12-18
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "20261218_0007"
down_revision: str | None = "20261203_0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("medicine_scans", sa.Column("indications", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("medicine_scans", "indications")
