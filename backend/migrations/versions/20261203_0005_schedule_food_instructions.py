"""Add food instructions to medication schedules.

Revision ID: 20261203_0005
Revises: 20261203_0004
Create Date: 2026-12-03
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "20261203_0005"
down_revision: str | None = "20261203_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "medication_schedules",
        sa.Column("food_instructions", sa.String(length=300), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("medication_schedules", "food_instructions")
