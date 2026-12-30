"""Add refill reminder history and delivery tracking.

Revision ID: 20261218_0009
Revises: 20261218_0008
Create Date: 2026-12-18
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261218_0009"
down_revision: str | None = "20261218_0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "refill_reminders",
        sa.Column("refill_reminder_id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("patient_id", sa.Integer(), nullable=False),
        sa.Column("medicine_id", sa.Integer(), nullable=False),
        sa.Column("event_key", sa.String(length=200), nullable=False),
        sa.Column("lead_days", sa.Integer(), nullable=False),
        sa.Column("quantity_as_of", sa.DateTime(timezone=True), nullable=False),
        sa.Column("medicine_name", sa.String(length=150), nullable=False),
        sa.Column("estimated_depletion_date", sa.Date(), nullable=False),
        sa.Column("remaining_days", sa.Numeric(10, 2), nullable=False),
        sa.Column("available_quantity", sa.Numeric(10, 2), nullable=False),
        sa.Column("quantity_unit", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="pending", nullable=False),
        sa.Column("delivery_status", sa.String(length=20), server_default="pending", nullable=False),
        sa.Column("delivery_attempts", sa.Integer(), server_default="0", nullable=False),
        sa.Column("delivery_note", sa.String(length=500), nullable=True),
        sa.Column("next_delivery_attempt_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('pending', 'acknowledged', 'resolved')",
            name="valid_refill_reminder_status",
        ),
        sa.CheckConstraint(
            "delivery_status IN ('pending', 'sent', 'failed', 'not_configured', 'no_devices')",
            name="valid_refill_delivery_status",
        ),
        sa.ForeignKeyConstraint(["patient_id"], ["patient_profiles.patient_id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["medicine_id"], ["medicines.medicine_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("refill_reminder_id"),
        sa.UniqueConstraint("event_key", name="uq_refill_reminders_event_key"),
    )
    op.create_index(
        "ix_refill_reminders_patient_status",
        "refill_reminders",
        ["patient_id", "status"],
    )


def downgrade() -> None:
    op.drop_index("ix_refill_reminders_patient_status", table_name="refill_reminders")
    op.drop_table("refill_reminders")
