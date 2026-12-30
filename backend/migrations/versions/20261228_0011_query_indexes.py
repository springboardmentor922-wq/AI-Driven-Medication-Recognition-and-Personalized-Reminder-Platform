"""Add indexes for scoped access and refill-history queries.

Revision ID: 20261228_0011
Revises: 20261218_0010
Create Date: 2026-12-28
"""

from typing import Sequence

from alembic import op


revision: str = "20261228_0011"
down_revision: str | None = "20261218_0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index(
        "ix_caregiver_assignments_caregiver_patient",
        "caregiver_assignments",
        ["caregiver_id", "patient_id"],
    )
    op.create_index(
        "ix_caregiver_assignments_patient_caregiver",
        "caregiver_assignments",
        ["patient_id", "caregiver_id"],
    )
    op.create_index(
        "ix_medication_history_patient_action_at",
        "medication_history",
        ["patient_id", "action_at"],
    )
    op.drop_index("ix_medicine_scans_patient_id", table_name="medicine_scans")
    op.create_index(
        "ix_medicine_scans_patient_scanned_at",
        "medicine_scans",
        ["patient_id", "scanned_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_medicine_scans_patient_scanned_at", table_name="medicine_scans")
    op.create_index(
        "ix_medicine_scans_patient_id",
        "medicine_scans",
        ["patient_id"],
    )
    op.drop_index(
        "ix_medication_history_patient_action_at",
        table_name="medication_history",
    )
    op.drop_index(
        "ix_caregiver_assignments_patient_caregiver",
        table_name="caregiver_assignments",
    )
    op.drop_index(
        "ix_caregiver_assignments_caregiver_patient",
        table_name="caregiver_assignments",
    )
