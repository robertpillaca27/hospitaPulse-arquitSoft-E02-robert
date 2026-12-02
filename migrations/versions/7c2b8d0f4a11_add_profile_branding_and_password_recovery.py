"""add profile branding and password recovery

Revision ID: 7c2b8d0f4a11
Revises: fa84176f2de7
Create Date: 2026-11-30
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "7c2b8d0f4a11"
down_revision: str | None = "fa84176f2de7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    inspector = inspect(op.get_bind())
    user_columns = {column["name"] for column in inspector.get_columns("usuarios_personal")}
    if "email_respaldo" not in user_columns:
        op.add_column(
            "usuarios_personal",
            sa.Column("email_respaldo", sa.String(length=254), nullable=True),
        )
    if "foto" not in user_columns:
        op.add_column(
            "usuarios_personal",
            sa.Column("foto", sa.LargeBinary(), nullable=True),
        )
    if "foto_content_type" not in user_columns:
        op.add_column(
            "usuarios_personal",
            sa.Column("foto_content_type", sa.String(length=40), nullable=True),
        )
    user_indexes = {
        index["name"] for index in inspector.get_indexes("usuarios_personal")
    }
    if "ix_usuarios_personal_email_respaldo" not in user_indexes:
        op.create_index(
            "ix_usuarios_personal_email_respaldo",
            "usuarios_personal",
            ["email_respaldo"],
            unique=False,
        )
    tables = set(inspector.get_table_names())
    if "branding_settings" not in tables:
        op.create_table(
            "branding_settings",
            sa.Column("id", sa.String(length=24), nullable=False),
            sa.Column("logo", sa.LargeBinary(), nullable=True),
            sa.Column("logo_content_type", sa.String(length=40), nullable=True),
            sa.Column(
                "actualizado_en",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
            sa.PrimaryKeyConstraint("id"),
        )
    if "password_reset_tokens" not in tables:
        op.create_table(
            "password_reset_tokens",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("usuario_id", sa.String(length=36), nullable=False),
            sa.Column("token_hash", sa.String(length=64), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column(
                "creado_en",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
            sa.ForeignKeyConstraint(
                ["usuario_id"], ["usuarios_personal.id"], ondelete="CASCADE"
            ),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            "ix_password_reset_tokens_usuario_id",
            "password_reset_tokens",
            ["usuario_id"],
            unique=False,
        )
        op.create_unique_constraint(
            "uq_password_reset_tokens_token_hash",
            "password_reset_tokens",
            ["token_hash"],
        )


def downgrade() -> None:
    op.drop_constraint(
        "uq_password_reset_tokens_token_hash",
        "password_reset_tokens",
        type_="unique",
    )
    op.drop_index(
        op.f("ix_password_reset_tokens_usuario_id"),
        table_name="password_reset_tokens",
    )
    op.drop_table("password_reset_tokens")
    op.drop_table("branding_settings")
    op.drop_index(
        op.f("ix_usuarios_personal_email_respaldo"),
        table_name="usuarios_personal",
    )
    op.drop_column("usuarios_personal", "foto_content_type")
    op.drop_column("usuarios_personal", "foto")
    op.drop_column("usuarios_personal", "email_respaldo")
