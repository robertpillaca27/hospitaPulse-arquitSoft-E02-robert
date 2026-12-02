"""Persistent monthly survey creation settings and catch-up scheduling."""

from datetime import date

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modulos.encuestas.aplicacion.gestionar_encuesta_use_case import (
    fecha_lima,
    titulo_mensual,
)
from app.modulos.encuestas.dominio.encuesta import PLANTILLA_CLIMA_EQUIPO, PLANTILLA_PULSO_MENSUAL
from app.modulos.encuestas.infraestructura.models import ConfiguracionEncuestasModel
from app.modulos.encuestas.infraestructura.postgres_encuesta_repository import (
    PostgresEncuestaRepository,
)


def configuracion(session: Session, hoy: date) -> ConfiguracionEncuestasModel:
    """Lock the singleton so changes and automatic creation are serialized."""
    statement = select(ConfiguracionEncuestasModel).where(
        ConfiguracionEncuestasModel.id == "principal"
    ).with_for_update()
    current = session.scalar(statement)
    if current is None:
        try:
            with session.begin_nested():
                current = ConfiguracionEncuestasModel(
                    id="principal", modo="automatico",
                    automatico_desde_anio=hoy.year, automatico_desde_mes=hoy.month,
                )
                session.add(current)
                session.flush()
        except IntegrityError:
            current = session.scalar(statement)
            if current is None:
                raise
    return current


def generar_pendientes(session: Session, hoy: date | None = None) -> None:
    """Create missing surveys in the active automatic interval, including after downtime."""
    hoy = hoy or fecha_lima()
    settings = configuracion(session, hoy)
    if settings.modo != "automatico":
        return
    year, month = settings.automatico_desde_anio, settings.automatico_desde_mes
    repository = PostgresEncuestaRepository(session)

    def generar_mes(anio: int, mes: int) -> None:
        bienestar = repository.obtener_periodo(anio, mes, "bienestar")
        if bienestar is None:
            preguntas = repository.ultima_plantilla("bienestar", anio, mes) or PLANTILLA_PULSO_MENSUAL
            equipo_existente = repository.obtener_periodo(anio, mes, "equipo")
            if settings.formato_clima == "integrada" and equipo_existente is None:
                preguntas += repository.ultima_plantilla("equipo", anio, mes) or PLANTILLA_CLIMA_EQUIPO
            bienestar = repository.obtener_o_crear_mensual(
                anio, mes, titulo_mensual("bienestar", anio, mes),
                "Cuéntanos cómo ha sido tu experiencia en el hospital este mes.",
                preguntas, "bienestar",
            )
        if settings.formato_clima == "independiente" and not any(
            pregunta.grupo == "equipo" for pregunta in bienestar.preguntas
        ):
            preguntas_equipo = repository.ultima_plantilla("equipo", anio, mes) or PLANTILLA_CLIMA_EQUIPO
            repository.obtener_o_crear_mensual(
                anio, mes, titulo_mensual("equipo", anio, mes),
                "Comparte cómo percibes la colaboración y la comunicación en tu equipo.",
                preguntas_equipo, "equipo",
            )

    while (year, month) <= (hoy.year, hoy.month):
        generar_mes(year, month)
        if month == 12:
            year, month = year + 1, 1
        else:
            month += 1
    settings.automatico_desde_anio = year
    settings.automatico_desde_mes = month
    generar_mes(hoy.year, hoy.month)
