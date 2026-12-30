"""Add structured medicine scan extraction details.

Revision ID: 20261203_0004
Revises: 20261201_0003
Create Date: 2026-12-03
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "20261203_0004"
down_revision: str | None = "20261201_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("medicine_scans", sa.Column("generic_name", sa.String(length=150), nullable=True))
    op.add_column("medicine_scans", sa.Column("dosage_form", sa.String(length=50), nullable=True))
    op.add_column("medicine_scans", sa.Column("total_quantity", sa.Numeric(10, 2), nullable=True))
    op.add_column("medicine_scans", sa.Column("manufacturing_date", sa.Date(), nullable=True))
    op.add_column("medicine_scans", sa.Column("storage_instructions", sa.Text(), nullable=True))
    op.add_column("medicine_scans", sa.Column("usage_instructions", sa.Text(), nullable=True))
    op.add_column("medicine_scans", sa.Column("raw_ocr_text", sa.Text(), nullable=True))
    op.add_column("medicine_scans", sa.Column("confidence", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("medicine_scans", "confidence")
    op.drop_column("medicine_scans", "raw_ocr_text")
    op.drop_column("medicine_scans", "usage_instructions")
    op.drop_column("medicine_scans", "storage_instructions")
    op.drop_column("medicine_scans", "manufacturing_date")
    op.drop_column("medicine_scans", "total_quantity")
    op.drop_column("medicine_scans", "dosage_form")
    op.drop_column("medicine_scans", "generic_name")
