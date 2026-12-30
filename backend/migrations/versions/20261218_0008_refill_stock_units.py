"""Add stock units and quantity anchors for refill prediction.

Revision ID: 20261218_0008
Revises: 20261218_0007
Create Date: 2026-12-18
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "20261218_0008"
down_revision: str | None = "20261218_0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("medicines", sa.Column("quantity_unit", sa.String(length=20), nullable=True))
    op.add_column(
        "medicines",
        sa.Column(
            "quantity_updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )


def downgrade() -> None:
    op.drop_column("medicines", "quantity_updated_at")
    op.drop_column("medicines", "quantity_unit")
