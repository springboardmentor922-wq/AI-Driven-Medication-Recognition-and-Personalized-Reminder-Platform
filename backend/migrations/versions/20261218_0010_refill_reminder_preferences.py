"""Store per medicine refill reminder lead time.

Revision ID: 20261218_0010
Revises: 20261218_0009
Create Date: 2026-12-18
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "20261218_0010"
down_revision: str | None = "20261218_0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "medicines",
        sa.Column("refill_reminder_lead_days", sa.Integer(), nullable=True),
    )
    op.create_check_constraint(
        "valid_refill_reminder_lead_days",
        "medicines",
        "refill_reminder_lead_days IS NULL OR refill_reminder_lead_days BETWEEN 1 AND 30",
    )


def downgrade() -> None:
    op.drop_constraint(
        "valid_refill_reminder_lead_days",
        "medicines",
        type_="check",
    )
    op.drop_column("medicines", "refill_reminder_lead_days")
