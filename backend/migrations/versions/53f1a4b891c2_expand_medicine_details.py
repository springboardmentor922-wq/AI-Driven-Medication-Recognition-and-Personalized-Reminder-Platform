"""Expand medicine details stored for patient-entered prescriptions.

Revision ID: 53f1a4b891c2
Revises: 090c80cca3a0
Create Date: 2026-11-30
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "53f1a4b891c2"
down_revision: Union[str, Sequence[str], None] = "090c80cca3a0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("medicines") as batch_op:
        batch_op.add_column(sa.Column("brand_name", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("generic_name", sa.String(length=160), nullable=True))
        batch_op.add_column(sa.Column("dosage_unit", sa.String(length=40), nullable=True))
        batch_op.add_column(sa.Column("instructions", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("prescriber_name", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("prescriber_contact", sa.String(length=240), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("medicines") as batch_op:
        batch_op.drop_column("prescriber_contact")
        batch_op.drop_column("prescriber_name")
        batch_op.drop_column("instructions")
        batch_op.drop_column("dosage_unit")
        batch_op.drop_column("generic_name")
        batch_op.drop_column("brand_name")
