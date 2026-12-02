"""Add survey modes, participation markers and question polarity.

Revision ID: 1e9c2a78b341
Revises: 7c2b8d0f4a11
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "1e9c2a78b341"
down_revision: str | None = "7c2b8d0f4a11"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    inspector = inspect(op.get_bind())
    columns = {column["name"] for column in inspector.get_columns("preguntas_encuesta")}
    if "invertida" not in columns:
        op.add_column(
            "preguntas_encuesta",
            sa.Column("invertida", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
    tables = set(inspector.get_table_names())
    if "configuracion_encuestas" not in tables:
        op.create_table(
            "configuracion_encuestas",
            sa.Column("id", sa.String(16), primary_key=True),
            sa.Column("modo", sa.String(16), nullable=False),
            sa.Column("automatico_desde_anio", sa.Integer(), nullable=False),
            sa.Column("automatico_desde_mes", sa.Integer(), nullable=False),
        )
    if "participaciones_encuesta" not in tables:
        op.create_table(
            "participaciones_encuesta",
            sa.Column("encuesta_id", sa.String(36), sa.ForeignKey("encuestas.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("usuario_id", sa.String(36), sa.ForeignKey("usuarios_personal.id", ondelete="CASCADE"), primary_key=True),
        )
    op.execute("UPDATE encuestas SET estado = 'abierta' WHERE estado = 'cerrada'")


def downgrade() -> None:
    op.drop_table("participaciones_encuesta")
    op.drop_table("configuracion_encuestas")
    op.drop_column("preguntas_encuesta", "invertida")
