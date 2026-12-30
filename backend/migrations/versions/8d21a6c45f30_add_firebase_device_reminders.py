"""Add Firebase patient devices and reminder delivery tracking.

Revision ID: 8d21a6c45f30
Revises: 53f1a4b891c2
Create Date: 2026-12-02
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "8d21a6c45f30"
down_revision: Union[str, Sequence[str], None] = "53f1a4b891c2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "patient_devices",
        sa.Column("device_id", sa.Uuid(), nullable=False),
        sa.Column("patient_id", sa.Uuid(), nullable=False),
        sa.Column("token", sa.String(length=4096), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["patient_id"], ["patient_profiles.patient_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("device_id"),
        sa.UniqueConstraint("token", name="uq_patient_devices_token"),
    )
    op.create_index("ix_patient_devices_patient_id", "patient_devices", ["patient_id"])
    op.create_table(
        "reminder_deliveries",
        sa.Column("delivery_id", sa.Uuid(), nullable=False),
        sa.Column("dose_id", sa.Uuid(), nullable=False),
        sa.Column("device_id", sa.Uuid(), nullable=False),
        sa.Column("trigger_for", sa.DateTime(timezone=False), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("attempted_at", sa.DateTime(timezone=False), nullable=False),
        sa.Column("sent_at", sa.DateTime(timezone=False), nullable=True),
        sa.ForeignKeyConstraint(["device_id"], ["patient_devices.device_id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["dose_id"], ["dose_records.dose_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("delivery_id"),
        sa.UniqueConstraint("dose_id", "device_id", "trigger_for", name="uq_reminder_delivery_trigger"),
    )
    op.create_index(
        "ix_reminder_deliveries_status_attempted",
        "reminder_deliveries",
        ["status", "attempted_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_reminder_deliveries_status_attempted", table_name="reminder_deliveries")
    op.drop_table("reminder_deliveries")
    op.drop_index("ix_patient_devices_patient_id", table_name="patient_devices")
    op.drop_table("patient_devices")
