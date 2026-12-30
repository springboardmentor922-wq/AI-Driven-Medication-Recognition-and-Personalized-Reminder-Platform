"""Add refill cycle tracking and patient refill notifications.

Revision ID: ab41d57e9c20
Revises: 8d21a6c45f30
Create Date: 2026-12-09
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "ab41d57e9c20"
down_revision: Union[str, Sequence[str], None] = "8d21a6c45f30"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("medicines") as batch_op:
        batch_op.add_column(sa.Column("refill_cycle", sa.Integer(), server_default="0", nullable=False))

    op.create_table(
        "refill_notifications",
        sa.Column("notification_id", sa.Uuid(), nullable=False),
        sa.Column("patient_id", sa.Uuid(), nullable=False),
        sa.Column("medicine_id", sa.Uuid(), nullable=False),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("event_key", sa.String(length=64), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("remaining_quantity", sa.Float(), nullable=False),
        sa.Column("quantity_unit", sa.String(length=32), nullable=False),
        sa.Column("expected_refill_date", sa.Date(), nullable=True),
        sa.Column("is_read", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["medicine_id"], ["medicines.medicine_id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["patient_id"], ["patient_profiles.patient_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("notification_id"),
        sa.UniqueConstraint("medicine_id", "event_key", name="uq_refill_notification_event"),
    )
    op.create_index(
        "ix_refill_notifications_patient_resolved_created",
        "refill_notifications",
        ["patient_id", "resolved_at", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_refill_notifications_patient_resolved_created", table_name="refill_notifications")
    op.drop_table("refill_notifications")
    with op.batch_alter_table("medicines") as batch_op:
        batch_op.drop_column("refill_cycle")
