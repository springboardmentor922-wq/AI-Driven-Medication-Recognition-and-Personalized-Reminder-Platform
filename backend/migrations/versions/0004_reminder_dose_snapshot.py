"""Store the scheduled dose amount on each reminder.

Revision ID: 0004_reminder_dose_snapshot
Revises: 0003_medication_core
"""
from alembic import op
import sqlalchemy as sa

revision = "0004_reminder_dose_snapshot"
down_revision = "0003_medication_core"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "reminders",
        sa.Column(
            "dose_quantity",
            sa.Float(),
            server_default="0",
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("reminders", "dose_quantity")
