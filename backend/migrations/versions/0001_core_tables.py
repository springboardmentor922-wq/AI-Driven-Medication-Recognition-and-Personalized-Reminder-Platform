"""Add role, patient, caregiver, and assignment tables without replacing users.

Revision ID: 0001_core_tables
Revises:
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect, text

revision = "0001_core_tables"
down_revision = None
branch_labels = None
depends_on = None


def _create_roles() -> None:
    op.create_table(
        "roles",
        sa.Column("name", sa.String(length=20), nullable=False),
        sa.Column("description", sa.String(length=100), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("name"),
    )


def upgrade() -> None:
    bind = op.get_bind()
    existing_tables = set(inspect(bind).get_table_names())
    if "roles" not in existing_tables:
        _create_roles()

    role_descriptions = {
        "patient": "Medication recipient",
        "caregiver": "Approved patient caregiver",
        "admin": "Platform administrator",
    }
    for role, description in role_descriptions.items():
        bind.execute(
            text(
                "INSERT INTO roles (name, description) VALUES "
                "(:name, :description) ON CONFLICT (name) DO NOTHING"
            ),
            {"name": role, "description": description},
        )

    if "users" not in existing_tables:
        op.create_table(
            "users",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("full_name", sa.String(length=100), nullable=False),
            sa.Column("email", sa.String(length=255), nullable=False),
            sa.Column("hashed_password", sa.String(length=255), nullable=False),
            sa.Column(
                "role",
                sa.String(length=20),
                server_default="patient",
                nullable=False,
            ),
            sa.Column(
                "is_active", sa.Boolean(), server_default=sa.true(), nullable=False
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            sa.ForeignKeyConstraint(
                ["role"], ["roles.name"], ondelete="RESTRICT"
            ),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_users_email", "users", ["email"], unique=True)
        op.create_index("ix_users_role", "users", ["role"])
    else:
        user_column_info = {
            column["name"]: column
            for column in inspect(bind).get_columns("users")
        }
        user_columns = set(user_column_info)
        if "role" not in user_columns:
            op.add_column(
                "users",
                sa.Column(
                    "role",
                    sa.String(length=20),
                    server_default="patient",
                    nullable=False,
                ),
            )
        if "updated_at" not in user_columns:
            op.add_column(
                "users",
                sa.Column(
                    "updated_at",
                    sa.DateTime(timezone=True),
                    server_default=sa.func.now(),
                    nullable=False,
                ),
            )
        if "created_at" not in user_columns:
            op.add_column(
                "users",
                sa.Column(
                    "created_at",
                    sa.DateTime(timezone=True),
                    server_default=sa.func.now(),
                    nullable=False,
                ),
            )
        else:
            bind.execute(
                text("UPDATE users SET created_at = now() WHERE created_at IS NULL")
            )
            op.alter_column(
                "users",
                "created_at",
                existing_type=user_column_info["created_at"]["type"],
                nullable=False,
                server_default=sa.func.now(),
            )

        # Preserve nonstandard legacy role names as role rows before adding the FK.
        legacy_roles = list(
            bind.execute(
                text(
                    "SELECT DISTINCT lower(trim(coalesce(role, 'patient'))) "
                    "FROM users WHERE role IS NOT NULL"
                )
            ).scalars()
        )
        for role in legacy_roles:
            bind.execute(
                text(
                    "INSERT INTO roles (name, description) VALUES "
                    "(:name, :description) ON CONFLICT (name) DO NOTHING"
                ),
                {"name": role, "description": "Imported legacy role"},
            )
        bind.execute(
            text(
                "UPDATE users SET role = lower(trim(coalesce(role, 'patient'))) "
                "WHERE role IS NULL OR role <> lower(trim(role))"
            )
        )
        if "is_active" in user_columns:
            bind.execute(
                text("UPDATE users SET is_active = false WHERE is_active IS NULL")
            )
            op.alter_column(
                "users",
                "is_active",
                existing_type=user_column_info["is_active"]["type"],
                nullable=False,
                server_default=sa.true(),
            )
        op.alter_column(
            "users",
            "role",
            existing_type=sa.String(length=20),
            nullable=False,
            server_default="patient",
        )
        foreign_keys = inspect(bind).get_foreign_keys("users")
        role_fk_exists = any(
            fk.get("constrained_columns") == ["role"]
            and fk.get("referred_table") == "roles"
            for fk in foreign_keys
        )
        if not role_fk_exists:
            op.create_foreign_key(
                "fk_users_role_roles",
                "users",
                "roles",
                ["role"],
                ["name"],
                ondelete="RESTRICT",
            )
        indexes = {index["name"] for index in inspect(bind).get_indexes("users")}
        if "ix_users_role" not in indexes:
            op.create_index("ix_users_role", "users", ["role"])

    op.create_table(
        "patient_profiles",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("date_of_birth", sa.Date(), nullable=True),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("emergency_contact_name", sa.String(length=100), nullable=True),
        sa.Column("emergency_contact_phone", sa.String(length=32), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.create_table(
        "caregiver_profiles",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("relationship_to_patient", sa.String(length=100), nullable=True),
        sa.Column("professional_license", sa.String(length=100), nullable=True),
        sa.Column("bio", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.create_table(
        "caregiver_assignments",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("caregiver_id", sa.Integer(), nullable=False),
        sa.Column("patient_id", sa.Integer(), nullable=False),
        sa.Column(
            "status", sa.String(length=12), server_default="pending", nullable=False
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'active', 'rejected')",
            name="ck_caregiver_assignment_status",
        ),
        sa.ForeignKeyConstraint(
            ["caregiver_id"], ["users.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["patient_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "caregiver_id", "patient_id", name="uq_caregiver_patient_assignment"
        ),
    )
    op.create_index(
        "ix_caregiver_assignments_caregiver_id",
        "caregiver_assignments",
        ["caregiver_id"],
    )
    op.create_index(
        "ix_caregiver_assignments_patient_id",
        "caregiver_assignments",
        ["patient_id"],
    )


def downgrade() -> None:
    bind = op.get_bind()
    op.drop_index(
        "ix_caregiver_assignments_patient_id", table_name="caregiver_assignments"
    )
    op.drop_index(
        "ix_caregiver_assignments_caregiver_id", table_name="caregiver_assignments"
    )
    op.drop_table("caregiver_assignments")
    op.drop_table("caregiver_profiles")
    op.drop_table("patient_profiles")

    if "users" in inspect(bind).get_table_names():
        foreign_keys = inspect(bind).get_foreign_keys("users")
        for foreign_key in foreign_keys:
            if (
                foreign_key.get("constrained_columns") == ["role"]
                and foreign_key.get("referred_table") == "roles"
                and foreign_key.get("name")
            ):
                op.drop_constraint(foreign_key["name"], "users", type_="foreignkey")
        indexes = {index["name"] for index in inspect(bind).get_indexes("users")}
        if "ix_users_role" in indexes:
            op.drop_index("ix_users_role", table_name="users")

    op.drop_table("roles")
