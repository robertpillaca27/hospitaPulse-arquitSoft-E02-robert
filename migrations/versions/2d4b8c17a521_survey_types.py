"""Support separate and integrated monthly questionnaires.

Revision ID: 2d4b8c17a521
Revises: 1e9c2a78b341
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "2d4b8c17a521"
down_revision: str | None = "1e9c2a78b341"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    inspector = inspect(op.get_bind())
    if "tipo" not in {item["name"] for item in inspector.get_columns("encuestas")}:
        op.add_column("encuestas", sa.Column("tipo", sa.String(16), nullable=False, server_default="bienestar"))
    if "grupo" not in {item["name"] for item in inspector.get_columns("preguntas_encuesta")}:
        op.add_column("preguntas_encuesta", sa.Column("grupo", sa.String(16), nullable=False, server_default="bienestar"))
    if "formato_clima" not in {item["name"] for item in inspector.get_columns("configuracion_encuestas")}:
        op.add_column("configuracion_encuestas", sa.Column("formato_clima", sa.String(16), nullable=False, server_default="independiente"))
    constraints = {item["name"] for item in inspect(op.get_bind()).get_unique_constraints("encuestas")}
    if "uq_encuesta_periodo" in constraints:
        op.drop_constraint("uq_encuesta_periodo", "encuestas", type_="unique")
    if "uq_encuesta_periodo_tipo" not in constraints:
        op.create_unique_constraint("uq_encuesta_periodo_tipo", "encuestas", ["anio", "mes", "tipo"])


def downgrade() -> None:
    duplicate = op.get_bind().execute(sa.text(
        "SELECT 1 FROM encuestas GROUP BY anio, mes HAVING count(*) > 1 LIMIT 1"
    )).first()
    if duplicate is not None:
        raise RuntimeError("No se puede revertir: existen varias encuestas en un mismo mes.")
    op.drop_constraint("uq_encuesta_periodo_tipo", "encuestas", type_="unique")
    op.create_unique_constraint("uq_encuesta_periodo", "encuestas", ["anio", "mes"])
    op.drop_column("configuracion_encuestas", "formato_clima")
    op.drop_column("preguntas_encuesta", "grupo")
    op.drop_column("encuestas", "tipo")
