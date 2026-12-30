"""Add medication and reminder records.

Revision ID: 20261201_0003
Revises: 20261128_0002
Create Date: 2026-12-01
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261201_0003"
down_revision: str | None = "20261128_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "medications",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("patient_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("dosage", sa.String(length=80), nullable=True),
        sa.Column("form", sa.String(length=40), nullable=False, server_default="tablet"),
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["users.id"],
            name="fk_medications_patient_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_medications"),
    )
    op.create_index(
        "ix_medications_patient_id",
        "medications",
        ["patient_id"],
    )

    op.create_table(
        "medication_reminders",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("medication_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("patient_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("scheduled_time", sa.Time(timezone=False), nullable=False),
        sa.Column("timezone_name", sa.String(length=50), nullable=False, server_default="UTC"),
        sa.Column("days_of_week", postgresql.JSON(astext_type=sa.Text()), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["medication_id"],
            ["medications.id"],
            name="fk_medication_reminders_medication_id_medications",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["users.id"],
            name="fk_medication_reminders_patient_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_medication_reminders"),
    )
    op.create_index(
        "ix_medication_reminders_medication_id",
        "medication_reminders",
        ["medication_id"],
    )
    op.create_index(
        "ix_medication_reminders_patient_id",
        "medication_reminders",
        ["patient_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_medication_reminders_patient_id", table_name="medication_reminders")
    op.drop_index("ix_medication_reminders_medication_id", table_name="medication_reminders")
    op.drop_table("medication_reminders")
    op.drop_index("ix_medications_patient_id", table_name="medications")
    op.drop_table("medications")
