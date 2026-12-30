"""Add per-patient Google Calendar OAuth and event mappings.

Revision ID: 20261203_0006
Revises: 20261203_0005
Create Date: 2026-12-03
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "20261203_0006"
down_revision: str | None = "20261203_0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "google_calendar_connections",
        sa.Column("patient_id", sa.Integer(), nullable=False),
        sa.Column("encrypted_credentials", sa.Text(), nullable=False),
        sa.Column(
            "connected_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["users.user_id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("patient_id"),
    )
    op.create_table(
        "google_calendar_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("patient_id", sa.Integer(), nullable=False),
        sa.Column("schedule_id", sa.Integer(), nullable=False),
        sa.Column("time_slot", sa.String(length=8), nullable=False),
        sa.Column("google_event_id", sa.String(length=120), nullable=False),
        sa.Column("sync_status", sa.String(length=20), nullable=False),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["users.user_id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["schedule_id"],
            ["medication_schedules.schedule_id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "schedule_id",
            "time_slot",
            name="uq_google_calendar_schedule_time_slot",
        ),
    )
    op.create_index(
        "ix_google_calendar_events_patient_id",
        "google_calendar_events",
        ["patient_id"],
    )
    op.create_index(
        "ix_google_calendar_events_schedule_id",
        "google_calendar_events",
        ["schedule_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_google_calendar_events_schedule_id",
        table_name="google_calendar_events",
    )
    op.drop_index(
        "ix_google_calendar_events_patient_id",
        table_name="google_calendar_events",
    )
    op.drop_table("google_calendar_events")
    op.drop_table("google_calendar_connections")
