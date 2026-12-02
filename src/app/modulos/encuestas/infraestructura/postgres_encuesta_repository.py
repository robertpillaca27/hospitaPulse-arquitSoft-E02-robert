"""PostgreSQL adapter for monthly surveys and anonymous answer persistence."""

from uuid import uuid4

from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.modulos.encuestas.dominio.encuesta import (
    Encuesta,
    PreguntaEncuesta,
    PreguntaPlantilla,
)
from app.modulos.encuestas.dominio.encuesta_repository import RespuestaDuplicadaError
from app.modulos.encuestas.dominio.indicadores import (
    IndicadorDimension,
    IndicadoresMensuales,
)
from app.modulos.encuestas.dominio.respuesta_anonima import RespuestaAnonima
from app.modulos.encuestas.infraestructura.models import (
    EncuestaModel,
    PreguntaEncuestaModel,
    ParticipacionEncuestaModel,
    RespuestaEncuestaModel,
    RespuestaLikertModel,
)


class PostgresEncuestaRepository:
    """Persist surveys in PostgreSQL with an idempotent monthly uniqueness rule."""

    def __init__(self, session: Session, tipo: str = "bienestar") -> None:
        self._session = session
        self._tipo = tipo

    def obtener_o_crear_mensual(
        self,
        anio: int,
        mes: int,
        titulo: str,
        descripcion: str,
        preguntas: tuple[PreguntaPlantilla, ...],
        tipo: str = "bienestar",
    ) -> Encuesta:
        """Return the unique survey for the period or create its default template."""
        survey = self._buscar_periodo(anio, mes, tipo)
        if survey is None:
            survey = EncuestaModel(
                id=str(uuid4()),
                anio=anio,
                mes=mes,
                tipo=tipo,
                titulo=titulo,
                descripcion=descripcion,
                estado="abierta",
                preguntas=[
                    PreguntaEncuestaModel(
                        id=str(uuid4()),
                        orden=orden,
                        dimension=pregunta.dimension,
                        texto=pregunta.texto,
                        invertida=pregunta.invertida,
                        grupo=pregunta.grupo,
                    )
                    for orden, pregunta in enumerate(preguntas, start=1)
                ],
            )
            try:
                with self._session.begin_nested():
                    self._session.add(survey)
                    self._session.flush()
            except IntegrityError:
                survey = self._buscar_periodo(anio, mes, tipo)
                if survey is None:
                    raise

        return self._to_domain(survey)

    def listar(self) -> list[Encuesta]:
        surveys = self._session.scalars(
            select(EncuestaModel)
            .options(joinedload(EncuestaModel.preguntas))
            .order_by(EncuestaModel.anio.desc(), EncuestaModel.mes.desc(), EncuestaModel.tipo)
        ).unique().all()
        return [self._to_domain(survey) for survey in surveys]

    def obtener_periodo(self, anio: int, mes: int, tipo: str = "bienestar") -> Encuesta | None:
        survey = self._buscar_periodo(anio, mes, tipo)
        return self._to_domain(survey) if survey is not None else None

    def ultima_plantilla(self, grupo: str, anio: int, mes: int) -> tuple[PreguntaPlantilla, ...]:
        survey = self._session.scalars(
            select(EncuestaModel)
            .options(joinedload(EncuestaModel.preguntas))
            .where(
                (EncuestaModel.anio < anio)
                | ((EncuestaModel.anio == anio) & (EncuestaModel.mes < mes)),
                EncuestaModel.preguntas.any(PreguntaEncuestaModel.grupo == grupo),
            )
            .order_by(
                EncuestaModel.anio.desc(), EncuestaModel.mes.desc(),
                case((EncuestaModel.tipo == grupo, 0), else_=1),
            )
            .limit(1)
        ).unique().first()
        if survey is None:
            return ()
        return tuple(
            PreguntaPlantilla(p.dimension, p.texto, p.invertida, p.grupo)
            for p in survey.preguntas if p.grupo == grupo
        )

    def obtener_por_id(self, encuesta_id: str) -> Encuesta | None:
        """Load a survey and its ordered questions by identifier."""
        survey = self._session.scalar(
            select(EncuestaModel)
            .options(joinedload(EncuestaModel.preguntas))
            .where(EncuestaModel.id == encuesta_id)
        )
        return self._to_domain(survey) if survey is not None else None

    def registrar_respuesta(
        self, encuesta_id: str, respuestas: tuple[RespuestaAnonima, ...], usuario_id: str,
    ) -> None:
        """Persist a response without storing participant identity or service."""
        self._session.add(ParticipacionEncuestaModel(encuesta_id=encuesta_id, usuario_id=usuario_id))
        try:
            self._session.flush()
        except IntegrityError:
            self._session.rollback()
            if self._session.get(ParticipacionEncuestaModel, (encuesta_id, usuario_id)) is not None:
                raise RespuestaDuplicadaError("Ya respondiste esta encuesta.")
            raise
        submission = RespuestaEncuestaModel(id=str(uuid4()), encuesta_id=encuesta_id)
        submission.respuestas = [
            RespuestaLikertModel(
                id=str(uuid4()),
                pregunta_id=respuesta.pregunta_id,
                valor=respuesta.valor,
            )
            for respuesta in respuestas
        ]
        self._session.add(submission)
        self._session.commit()

    def obtener_indicadores_mensuales(
        self, anio: int, mes: int
    ) -> IndicadoresMensuales:
        """Aggregate response counts and Likert averages for a survey period."""
        survey_id = self._session.scalar(
            select(EncuestaModel.id).where(
                EncuestaModel.anio == anio,
                EncuestaModel.mes == mes,
                EncuestaModel.tipo == self._tipo,
            )
        )
        if survey_id is None:
            return IndicadoresMensuales(
                anio=anio,
                mes=mes,
                enmascarado=True,
                total_respuestas=None,
                promedio_general=None,
                dimensiones=(),
            )

        total_respuestas = self._session.scalar(
            select(func.count(RespuestaEncuestaModel.id)).where(
                RespuestaEncuestaModel.encuesta_id == survey_id
            )
        ) or 0
        if total_respuestas < 5:
            return IndicadoresMensuales(
                anio=anio,
                mes=mes,
                enmascarado=True,
                total_respuestas=total_respuestas,
                promedio_general=None,
                dimensiones=(),
            )

        valor_positivo = case(
            (PreguntaEncuestaModel.invertida.is_(True), 6 - RespuestaLikertModel.valor),
            else_=RespuestaLikertModel.valor,
        )
        promedio_general = self._session.scalar(
            select(func.avg(valor_positivo))
            .select_from(RespuestaLikertModel)
            .join(
                RespuestaEncuestaModel,
                RespuestaEncuestaModel.id == RespuestaLikertModel.respuesta_id,
            )
            .join(PreguntaEncuestaModel, PreguntaEncuestaModel.id == RespuestaLikertModel.pregunta_id)
            .where(RespuestaEncuestaModel.encuesta_id == survey_id)
        )
        promedios_dimension = self._session.execute(
            select(
                PreguntaEncuestaModel.dimension,
                func.avg(valor_positivo),
            )
            .select_from(PreguntaEncuestaModel)
            .join(
                RespuestaLikertModel,
                RespuestaLikertModel.pregunta_id == PreguntaEncuestaModel.id,
            )
            .join(
                RespuestaEncuestaModel,
                RespuestaEncuestaModel.id == RespuestaLikertModel.respuesta_id,
            )
            .where(
                PreguntaEncuestaModel.encuesta_id == survey_id,
                RespuestaEncuestaModel.encuesta_id == survey_id,
            )
            .group_by(PreguntaEncuestaModel.dimension)
            .order_by(PreguntaEncuestaModel.dimension)
        ).all()
        return IndicadoresMensuales(
            anio=anio,
            mes=mes,
            enmascarado=False,
            total_respuestas=total_respuestas,
            promedio_general=round(float(promedio_general or 0), 2),
            dimensiones=tuple(
                IndicadorDimension(dimension=dimension, promedio=round(float(promedio), 2))
                for dimension, promedio in promedios_dimension
            ),
        )

    def _buscar_periodo(self, anio: int, mes: int, tipo: str) -> EncuestaModel | None:
        return self._session.scalar(
            select(EncuestaModel)
            .options(joinedload(EncuestaModel.preguntas))
            .where(EncuestaModel.anio == anio, EncuestaModel.mes == mes, EncuestaModel.tipo == tipo)
        )

    @staticmethod
    def _to_domain(survey: EncuestaModel) -> Encuesta:
        preguntas = tuple(
            PreguntaEncuesta(
                id=pregunta.id,
                orden=pregunta.orden,
                dimension=pregunta.dimension,
                texto=pregunta.texto,
                invertida=pregunta.invertida,
                grupo=pregunta.grupo,
            )
            for pregunta in sorted(survey.preguntas, key=lambda item: item.orden)
        )
        return Encuesta(
            id=survey.id,
            anio=survey.anio,
            mes=survey.mes,
            titulo=survey.titulo,
            descripcion=survey.descripcion,
            estado=survey.estado,
            preguntas=preguntas,
            tipo=survey.tipo,
        )
