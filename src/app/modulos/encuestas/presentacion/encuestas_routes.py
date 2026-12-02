"""HTTP routes for monthly surveys and anonymous response submission."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.modulos.auth.presentacion.dependencies import AdminUser, IndicatorViewer, SurveyParticipant
from app.modulos.encuestas.aplicacion.gestionar_encuesta_use_case import (
    EncuestaCerradaError,
    EncuestaNoEncontradaError,
    GestionarEncuestaUseCase,
    fecha_lima,
)
from app.modulos.encuestas.aplicacion.obtener_indicadores_use_case import (
    ObtenerIndicadoresUseCase,
)
from app.modulos.encuestas.dominio.respuesta_anonima import RespuestaAnonima
from app.modulos.encuestas.dominio.encuesta import PreguntaPlantilla
from app.modulos.encuestas.dominio.encuesta_repository import RespuestaDuplicadaError
from app.modulos.encuestas.infraestructura.postgres_encuesta_repository import (
    PostgresEncuestaRepository,
)
from app.modulos.encuestas.infraestructura.programacion_encuestas import configuracion, generar_pendientes
from app.modulos.encuestas.infraestructura.redis_indicadores_cache import (
    RedisIndicadoresCache,
)
from app.modulos.encuestas.presentacion.encuestas_schemas import (
    EncuestaResponse,
    ConfiguracionEncuestasRequest,
    CrearEncuestaRequest,
    IndicadoresResponse,
    RegistrarRespuestasRequest,
    RegistrarRespuestasResponse,
)
from app.shared.config import get_settings
from app.shared.database.session import get_db_session

router = APIRouter()
DbSession = Annotated[Session, Depends(get_db_session)]


def _indicadores_cache(request: Request) -> RedisIndicadoresCache:
    """Build the Redis adapter around the application-scoped Redis client."""
    return RedisIndicadoresCache(
        request.app.state.redis,
        get_settings().redis_indicators_ttl_seconds,
    )


@router.get("/indicadores", response_model=IndicadoresResponse, summary="Consultar indicadores mensuales")
def obtener_indicadores(
    _: IndicatorViewer,
    session: DbSession,
    request: Request,
    anio: Annotated[int, Query(ge=2000, le=2100)],
    mes: Annotated[int, Query(ge=1, le=12)],
    tipo: Literal["bienestar", "equipo"] = "bienestar",
) -> IndicadoresResponse:
    """Return only aggregates whose monthly sample meets the N >= 5 rule."""
    resultado = ObtenerIndicadoresUseCase(
        PostgresEncuestaRepository(session, tipo),
        _indicadores_cache(request) if tipo == "bienestar" else None,
    ).ejecutar(anio, mes)
    return IndicadoresResponse(
        anio=resultado.anio,
        mes=resultado.mes,
        enmascarado=resultado.enmascarado,
        total_respuestas=resultado.total_respuestas,
        promedio_general=resultado.promedio_general,
        dimensiones=[
            {"dimension": item.dimension, "promedio": item.promedio}
            for item in resultado.dimensiones
        ],
    )


@router.get("/actual", response_model=EncuestaResponse, summary="Obtener o crear la encuesta mensual")
def obtener_encuesta_actual(
    _: SurveyParticipant,
    session: DbSession,
    tipo: Literal["bienestar", "equipo"] = "bienestar",
) -> EncuestaResponse:
    """Return this month's survey to an authenticated participant."""
    hoy = fecha_lima()
    generar_pendientes(session, hoy)
    session.commit()
    repository = PostgresEncuestaRepository(session)
    encuesta = repository.obtener_periodo(hoy.year, hoy.month, tipo)
    if encuesta is None:
        raise HTTPException(status_code=404, detail="No hay una encuesta creada para este mes.")
    return EncuestaResponse.model_validate(encuesta, from_attributes=True)


@router.get("/lista", response_model=list[EncuestaResponse])
def listar_encuestas(_: SurveyParticipant, session: DbSession) -> list[EncuestaResponse]:
    hoy = fecha_lima()
    generar_pendientes(session, hoy)
    session.commit()
    repository = PostgresEncuestaRepository(session)
    result = []
    for encuesta in repository.listar():
        response = EncuestaResponse.model_validate(encuesta, from_attributes=True)
        response.disponible = (encuesta.anio, encuesta.mes) <= (hoy.year, hoy.month)
        result.append(response)
    return result


@router.get("/configuracion", response_model=ConfiguracionEncuestasRequest)
def obtener_configuracion(_: AdminUser, session: DbSession) -> ConfiguracionEncuestasRequest:
    settings = configuracion(session, fecha_lima())
    response = ConfiguracionEncuestasRequest(modo=settings.modo, formato_clima=settings.formato_clima)
    session.commit()
    return response


@router.put("/configuracion", response_model=ConfiguracionEncuestasRequest)
def cambiar_configuracion(
    payload: ConfiguracionEncuestasRequest, _: AdminUser, session: DbSession
) -> ConfiguracionEncuestasRequest:
    hoy = fecha_lima()
    generar_pendientes(session, hoy)
    settings = configuracion(session, hoy)
    if settings.modo != payload.modo and payload.modo == "automatico":
        settings.automatico_desde_anio = hoy.year
        settings.automatico_desde_mes = hoy.month
    settings.modo = payload.modo
    if payload.formato_clima is not None:
        settings.formato_clima = payload.formato_clima
    if payload.modo == "automatico":
        generar_pendientes(session, hoy)
    response = ConfiguracionEncuestasRequest(modo=settings.modo, formato_clima=settings.formato_clima)
    session.commit()
    return response


@router.get("/gestion", response_model=list[EncuestaResponse])
def listar_encuestas_admin(_: AdminUser, session: DbSession) -> list[EncuestaResponse]:
    hoy = fecha_lima()
    generar_pendientes(session, hoy)
    session.commit()
    return [
        EncuestaResponse.model_validate(item, from_attributes=True)
        for item in PostgresEncuestaRepository(session).listar()
    ]


@router.post("/gestion", response_model=EncuestaResponse, status_code=status.HTTP_201_CREATED)
def crear_encuesta(
    payload: CrearEncuestaRequest, _: AdminUser, session: DbSession
) -> EncuestaResponse:
    hoy = fecha_lima()
    settings = configuracion(session, hoy)
    if settings.modo == "automatico" and (payload.anio, payload.mes) <= (hoy.year, hoy.month):
        raise HTTPException(status_code=409, detail="En modo automático solo puedes programar encuestas de meses futuros.")
    grupos = {pregunta.grupo for pregunta in payload.preguntas}
    if payload.tipo == "equipo" and (settings.formato_clima != "independiente" or grupos != {"equipo"}):
        raise HTTPException(status_code=422, detail="Una encuesta independiente de equipo requiere preguntas de equipo y formato independiente.")
    if payload.tipo == "bienestar":
        esperados = {"bienestar", "equipo"} if settings.formato_clima == "integrada" else {"bienestar"}
        if grupos != esperados:
            raise HTTPException(status_code=422, detail="Las preguntas deben corresponder al formato seleccionado.")
    repository = PostgresEncuestaRepository(session)
    if repository.obtener_periodo(payload.anio, payload.mes, payload.tipo) is not None:
        raise HTTPException(status_code=409, detail="Ya existe una encuesta de este tipo para ese mes.")
    if "equipo" in grupos:
        otro_tipo = "bienestar" if payload.tipo == "equipo" else "equipo"
        existente = repository.obtener_periodo(payload.anio, payload.mes, otro_tipo)
        if existente is not None and (
            otro_tipo == "equipo" or any(pregunta.grupo == "equipo" for pregunta in existente.preguntas)
        ):
            raise HTTPException(status_code=409, detail="Ya existe una encuesta de clima de equipo para ese mes.")
    encuesta = repository.obtener_o_crear_mensual(
        payload.anio, payload.mes, payload.titulo, payload.descripcion,
        tuple(PreguntaPlantilla(item.dimension, item.texto, item.invertida, item.grupo) for item in payload.preguntas),
        payload.tipo,
    )
    session.commit()
    return EncuestaResponse.model_validate(encuesta, from_attributes=True)


@router.post(
    "/{encuesta_id}/respuestas",
    response_model=RegistrarRespuestasResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar respuestas anónimas",
)
def registrar_respuestas(
    encuesta_id: str,
    request: RegistrarRespuestasRequest,
    user: SurveyParticipant,
    session: DbSession,
    http_request: Request,
) -> RegistrarRespuestasResponse:
    """Store an anonymous Likert submission from an authenticated participant."""
    survey = PostgresEncuestaRepository(session).obtener_por_id(encuesta_id)
    hoy = fecha_lima()
    if survey is not None and (survey.anio, survey.mes) > (hoy.year, hoy.month):
        raise HTTPException(status_code=409, detail="Esta encuesta aún no está disponible.")
    use_case = GestionarEncuestaUseCase(
        PostgresEncuestaRepository(session),
        _indicadores_cache(http_request) if survey is None or survey.tipo == "bienestar" else None,
    )
    respuestas = tuple(
        RespuestaAnonima(pregunta_id=item.pregunta_id, valor=item.valor)
        for item in request.respuestas
    )
    try:
        use_case.registrar_respuesta(encuesta_id, respuestas, user.id)
    except EncuestaNoEncontradaError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    except EncuestaCerradaError as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
    except RespuestaDuplicadaError as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)) from error

    return RegistrarRespuestasResponse(
        status="accepted",
        mensaje="Gracias. Tu respuesta anónima fue registrada.",
        anonima=True,
    )
