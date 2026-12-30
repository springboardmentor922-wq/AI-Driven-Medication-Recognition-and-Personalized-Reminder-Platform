"""Create PillSync roles, users, profiles, assignments and health conditions.

Revision ID: 20261128_0001
Revises:
Create Date: 2026-11-28
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op
from alembic import context
from sqlalchemy.dialects import postgresql

revision: str = "20261128_0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _upgrade_existing_create_all_schema() -> None:
    bind = op.get_bind()
    existing_tables = set(sa.inspect(bind).get_table_names())
    expected_tables = {
        "users",
        "patient_profiles",
        "caregiver_profiles",
        "caregiver_assignments",
        "health_conditions",
    }
    if not expected_tables.issubset(existing_tables):
        missing_tables = ", ".join(sorted(expected_tables - existing_tables))
        raise RuntimeError(
            "The database contains a partial pre-migration schema. "
            f"Missing tables: {missing_tables}. Back up the database and "
            "reconcile its schema before applying this migration."
        )

    if "roles" not in existing_tables:
        op.create_table(
            "roles",
            sa.Column("name", sa.String(length=20), nullable=False),
            sa.Column("description", sa.String(length=120), nullable=False),
            sa.PrimaryKeyConstraint("name", name="pk_roles"),
        )
    op.execute(
        sa.text(
            "INSERT INTO roles (name, description) VALUES "
            "('patient', 'Person managing medication routines'), "
            "('caregiver', 'Person supporting patient care'), "
            "('admin', 'PillSync platform administrator') "
            "ON CONFLICT (name) DO NOTHING"
        )
    )

    inspector = sa.inspect(bind)
    for constraint in inspector.get_check_constraints("users"):
        if constraint["name"] == "user_role":
            op.drop_constraint("user_role", "users", type_="check")

    role_foreign_key_exists = any(
        foreign_key.get("referred_table") == "roles"
        and foreign_key.get("constrained_columns") == ["role"]
        for foreign_key in inspector.get_foreign_keys("users")
    )
    if not role_foreign_key_exists:
        op.create_foreign_key(
            "fk_users_role_roles",
            "users",
            "roles",
            ["role"],
            ["name"],
            ondelete="RESTRICT",
        )


def upgrade() -> None:
    if not context.is_offline_mode() and "users" in sa.inspect(op.get_bind()).get_table_names():
        _upgrade_existing_create_all_schema()
        return

    op.create_table(
        "roles",
        sa.Column("name", sa.String(length=20), nullable=False),
        sa.Column("description", sa.String(length=120), nullable=False),
        sa.PrimaryKeyConstraint("name", name="pk_roles"),
    )
    op.bulk_insert(
        sa.table(
            "roles",
            sa.column("name", sa.String(length=20)),
            sa.column("description", sa.String(length=120)),
        ),
        [
            {"name": "patient", "description": "Person managing medication routines"},
            {"name": "caregiver", "description": "Person supporting patient care"},
            {"name": "admin", "description": "PillSync platform administrator"},
        ],
    )

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["role"],
            ["roles.name"],
            name="fk_users_role_roles",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_users"),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )

    op.create_table(
        "patient_profiles",
        sa.Column("patient_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("date_of_birth", sa.Date(), nullable=True),
        sa.Column("phone_number", sa.String(length=32), nullable=True),
        sa.Column("address", sa.String(length=255), nullable=True),
        sa.Column("emergency_contact_name", sa.String(length=120), nullable=True),
        sa.Column("emergency_contact_phone", sa.String(length=32), nullable=True),
        sa.Column(
            "created_at",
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
            ["users.id"],
            name="fk_patient_profiles_patient_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("patient_id", name="pk_patient_profiles"),
    )

    op.create_table(
        "caregiver_profiles",
        sa.Column("caregiver_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("phone_number", sa.String(length=32), nullable=True),
        sa.Column("address", sa.String(length=255), nullable=True),
        sa.Column("relationship_to_patients", sa.String(length=100), nullable=True),
        sa.Column(
            "notification_email",
            sa.Boolean(),
            nullable=False,
            server_default=sa.true(),
        ),
        sa.Column(
            "notification_sms",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column(
            "created_at",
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
            ["caregiver_id"],
            ["users.id"],
            name="fk_caregiver_profiles_caregiver_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("caregiver_id", name="pk_caregiver_profiles"),
    )

    op.create_table(
        "caregiver_assignments",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("patient_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("caregiver_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("relationship_label", sa.String(length=100), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["patient_id"],
            ["users.id"],
            name="fk_caregiver_assignments_patient_id_users",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["caregiver_id"],
            ["users.id"],
            name="fk_caregiver_assignments_caregiver_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_caregiver_assignments"),
        sa.UniqueConstraint(
            "patient_id",
            "caregiver_id",
            name="uq_patient_caregiver",
        ),
    )
    op.create_index(
        "ix_caregiver_assignments_patient_id",
        "caregiver_assignments",
        ["patient_id"],
    )
    op.create_index(
        "ix_caregiver_assignments_caregiver_id",
        "caregiver_assignments",
        ["caregiver_id"],
    )

    op.create_table(
        "health_conditions",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("patient_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("details", sa.Text(), nullable=True),
        sa.Column("diagnosed_on", sa.Date(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at",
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
            ["users.id"],
            name="fk_health_conditions_patient_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_health_conditions"),
    )
    op.create_index(
        "ix_health_conditions_patient_id",
        "health_conditions",
        ["patient_id"],
    )


def downgrade() -> None:
    if (
        not context.is_offline_mode()
        and any(
            index["name"] == "ix_users_email"
            for index in sa.inspect(op.get_bind()).get_indexes("users")
        )
    ):
        op.drop_constraint("fk_users_role_roles", "users", type_="foreignkey")
        op.create_check_constraint(
            "user_role",
            "users",
            "role IN ('patient', 'caregiver', 'admin')",
        )
        op.drop_table("roles")
        return

    op.drop_index("ix_health_conditions_patient_id", table_name="health_conditions")
    op.drop_table("health_conditions")
    op.drop_index(
        "ix_caregiver_assignments_caregiver_id",
        table_name="caregiver_assignments",
    )
    op.drop_index(
        "ix_caregiver_assignments_patient_id",
        table_name="caregiver_assignments",
    )
    op.drop_table("caregiver_assignments")
    op.drop_table("caregiver_profiles")
    op.drop_table("patient_profiles")
    op.drop_table("users")
    op.drop_table("roles")
