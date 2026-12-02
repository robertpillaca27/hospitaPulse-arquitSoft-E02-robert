from collections.abc import Iterator
from datetime import date
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.modulos.auth.presentacion.dependencies import (
    get_current_user,
    require_indicator_token_viewer,
    require_indicator_viewer,
)
from app.modulos.encuestas.infraestructura.models import (
    ParticipacionEncuestaModel,
    RespuestaEncuestaModel,
    RespuestaLikertModel,
)
from app.modulos.encuestas.infraestructura.programacion_encuestas import generar_pendientes
from app.modulos.encuestas.presentacion.encuestas_routes import router
from app.modulos.usuarios.dominio.rol_personal import RolPersonal
from app.shared.database.base import Base
from app.shared.database.session import get_db_session


class FakeRedis:
    def __init__(self) -> None:
        self.values: dict[str, str] = {}

    def get(self, key: str) -> str | None:
        return self.values.get(key)

    def set(self, key: str, value: str, ex: int) -> bool:
        self.values[key] = value
        return True

    def delete(self, *keys: str) -> int:
        return sum(self.values.pop(key, None) is not None for key in keys)


@pytest.fixture
def survey_client(monkeypatch: pytest.MonkeyPatch) -> Iterator[tuple[TestClient, SimpleNamespace, sessionmaker[Session]]]:
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    user = SimpleNamespace(id="user-1", rol=RolPersonal.ADMIN, debe_cambiar_password=False)

    def database_session() -> Iterator[Session]:
        with factory() as session:
            yield session

    monkeypatch.setattr("app.modulos.encuestas.presentacion.encuestas_routes.fecha_lima", lambda: date(2026, 12, 1))
    app = FastAPI()
    app.include_router(router, prefix="/encuestas")
    app.state.redis = FakeRedis()
    app.dependency_overrides[get_db_session] = database_session
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[require_indicator_token_viewer] = lambda: require_indicator_viewer(user)
    with TestClient(app) as client:
        yield client, user, factory
    engine.dispose()


def test_automatic_schedule_catches_up_and_manual_mode_stops_it(
    survey_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, _, factory = survey_client
    with factory() as session:
        generar_pendientes(session, date(2026, 10, 1))
        session.commit()
        generar_pendientes(session, date(2026, 12, 1))
        session.commit()
    assert {(item["anio"], item["mes"], item["tipo"]) for item in client.get("/encuestas/gestion").json()} == {
        (2026, month, kind) for month in (10, 11, 12) for kind in ("bienestar", "equipo")
    }
    assert client.put("/encuestas/configuracion", json={"modo": "manual"}).status_code == 200
    with factory() as session:
        generar_pendientes(session, date(2027, 1, 1))
        session.commit()
    assert len(client.get("/encuestas/gestion").json()) == 6


def test_historical_marker_and_new_submissions_prevent_duplicates(
    survey_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, user, factory = survey_client
    assert client.put("/encuestas/configuracion", json={"modo": "manual"}).status_code == 200
    survey_data = {
        "anio": 2026, "mes": 11, "titulo": "Noviembre",
        "descripcion": "Encuesta del mes",
        "preguntas": [{"dimension": "bienestar", "texto": "Me siento agotado", "invertida": True}],
    }
    created = client.post("/encuestas/gestion", json=survey_data)
    assert created.status_code == 201
    assert client.post("/encuestas/gestion", json=survey_data).status_code == 409
    survey = created.json()
    with factory() as session:
        session.add(ParticipacionEncuestaModel(encuesta_id=survey["id"], usuario_id=user.id))
        session.add(RespuestaEncuestaModel(
            id="historical-response", encuesta_id=survey["id"],
            respuestas=[RespuestaLikertModel(id="historical-answer", pregunta_id=survey["preguntas"][0]["id"], valor=1)],
        ))
        session.commit()
    answer = {"respuestas": [{"pregunta_id": survey["preguntas"][0]["id"], "valor": 1}]}
    user.rol = RolPersonal.STAFF
    rejected = client.post(f"/encuestas/{survey['id']}/respuestas", json=answer)
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Ya respondiste esta encuesta."
    user.id = "user-2"
    assert client.post(f"/encuestas/{survey['id']}/respuestas", json=answer).status_code == 201
    assert client.post(f"/encuestas/{survey['id']}/respuestas", json=answer).status_code == 409
    listing = client.get("/encuestas/lista").json()
    assert next(item for item in listing if item["id"] == survey["id"])["disponible"] is True
    with factory() as session:
        assert len(session.scalars(select(ParticipacionEncuestaModel)).all()) == 2
        submissions = session.scalars(select(RespuestaEncuestaModel)).all()
        assert len(submissions) == 2
        assert not hasattr(submissions[0], "usuario_id")
    user.rol = RolPersonal.ADMIN
    masked = client.get("/encuestas/indicadores?anio=2026&mes=11").json()
    assert masked["enmascarado"] is True
    assert masked["promedio_general"] is None
    assert masked["dimensiones"] == []
    user.rol = RolPersonal.STAFF
    for number in range(3, 6):
        user.id = f"user-{number}"
        assert client.post(f"/encuestas/{survey['id']}/respuestas", json=answer).status_code == 201
    user.rol = RolPersonal.ADMIN
    result = client.get("/encuestas/indicadores?anio=2026&mes=11")
    assert result.status_code == 200
    assert result.json()["total_respuestas"] == 5
    assert result.json()["promedio_general"] == 5
    assert result.json()["dimensiones"][0]["promedio"] == 5


def test_future_survey_cannot_be_answered_and_management_requires_admin(
    survey_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, user, _ = survey_client
    assert client.put("/encuestas/configuracion", json={"modo": "manual"}).status_code == 200
    created = client.post("/encuestas/gestion", json={
        "anio": 2027, "mes": 1, "titulo": "Enero", "descripcion": "Encuesta futura",
        "preguntas": [{"dimension": "apoyo", "texto": "Recibo apoyo"}],
    })
    assert created.status_code == 201
    survey = created.json()
    user.rol = RolPersonal.STAFF
    assert client.get("/encuestas/gestion").status_code == 403
    assert client.put("/encuestas/configuracion", json={"modo": "automatico"}).status_code == 403
    listing = client.get("/encuestas/lista").json()
    assert next(item for item in listing if item["id"] == survey["id"])["disponible"] is False
    answer = {"respuestas": [{"pregunta_id": survey["preguntas"][0]["id"], "valor": 5}]}
    assert client.post(f"/encuestas/{survey['id']}/respuestas", json=answer).status_code == 409


def test_separate_survey_results_are_protected_and_independent(
    survey_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, user, _ = survey_client
    surveys = client.get("/encuestas/gestion").json()
    team = next(s for s in surveys if s["tipo"] == "equipo" and s["mes"] == 12)
    assert len(team["preguntas"]) == 5
    user.rol = RolPersonal.STAFF
    answer = {"respuestas": [{"pregunta_id": q["id"], "valor": 4} for q in team["preguntas"]]}
    for number in range(5):
        user.id = f"team-user-{number}"
        assert client.post(f"/encuestas/{team['id']}/respuestas", json=answer).status_code == 201
    user.rol = RolPersonal.ADMIN
    team_result = client.get("/encuestas/indicadores?anio=2026&mes=12&tipo=equipo").json()
    wellbeing_result = client.get("/encuestas/indicadores?anio=2026&mes=12&tipo=bienestar").json()
    assert team_result["total_respuestas"] == 5
    assert team_result["promedio_general"] == 4
    assert wellbeing_result["enmascarado"] is True
    assert wellbeing_result["total_respuestas"] is None


def test_integrated_future_survey_reuses_approved_questions_without_changing_past(
    survey_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, _, factory = survey_client
    changed = client.put("/encuestas/configuracion", json={"modo": "manual", "formato_clima": "integrada"})
    assert changed.status_code == 200
    created = client.post("/encuestas/gestion", json={
        "anio": 2027, "mes": 1, "tipo": "bienestar", "titulo": "Enero",
        "descripcion": "Encuesta integrada",
        "preguntas": [
            {"dimension": "bienestar", "texto": "Pregunta de bienestar aprobada", "grupo": "bienestar"},
            {"dimension": "apoyo", "texto": "Pregunta de equipo aprobada", "grupo": "equipo"},
        ],
    })
    assert created.status_code == 201
    assert client.put("/encuestas/configuracion", json={"modo": "automatico", "formato_clima": "integrada"}).status_code == 200
    with factory() as session:
        generar_pendientes(session, date(2027, 2, 1))
        session.commit()
    surveys = client.get("/encuestas/gestion").json()
    january = [s for s in surveys if (s["anio"], s["mes"]) == (2027, 1)]
    february = [s for s in surveys if (s["anio"], s["mes"]) == (2027, 2)]
    assert len(january) == len(february) == 1
    assert [(q["grupo"], q["texto"]) for q in february[0]["preguntas"]] == [
        ("bienestar", "Pregunta de bienestar aprobada"),
        ("equipo", "Pregunta de equipo aprobada"),
    ]
    december = [s for s in surveys if (s["anio"], s["mes"]) == (2026, 12)]
    assert {s["tipo"] for s in december} == {"bienestar", "equipo"}


def test_existing_current_survey_gets_team_survey_without_changing_its_questions(
    survey_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, _, factory = survey_client
    with factory() as session:
        from app.modulos.encuestas.dominio.encuesta import PreguntaPlantilla
        from app.modulos.encuestas.infraestructura.postgres_encuesta_repository import PostgresEncuestaRepository
        from app.modulos.encuestas.infraestructura.programacion_encuestas import configuracion

        config = configuracion(session, date(2026, 12, 1))
        config.automatico_desde_anio, config.automatico_desde_mes = 2027, 1
        existing = PostgresEncuestaRepository(session).obtener_o_crear_mensual(
            2026, 12, "Existente", "Sin cambios",
            (PreguntaPlantilla("bienestar", "Pregunta original"),),
        )
        session.commit()
        generar_pendientes(session, date(2026, 12, 1))
        session.commit()
        original = PostgresEncuestaRepository(session).obtener_por_id(existing.id)
        assert original is not None
        assert [q.texto for q in original.preguntas] == ["Pregunta original"]
    december = [s for s in client.get("/encuestas/gestion").json() if (s["anio"], s["mes"]) == (2026, 12)]
    assert {s["tipo"] for s in december} == {"bienestar", "equipo"}


def test_scheduled_team_survey_is_preserved_when_format_changes(
    survey_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, _, factory = survey_client
    created = client.post("/encuestas/gestion", json={
        "anio": 2027, "mes": 1, "tipo": "equipo", "titulo": "Equipo",
        "descripcion": "Programada",
        "preguntas": [{"dimension": "apoyo", "texto": "Recibo apoyo", "grupo": "equipo"}],
    })
    assert created.status_code == 201
    assert client.put("/encuestas/configuracion", json={
        "modo": "automatico", "formato_clima": "integrada",
    }).status_code == 200
    duplicate = client.post("/encuestas/gestion", json={
        "anio": 2027, "mes": 1, "tipo": "bienestar", "titulo": "Integrada",
        "descripcion": "Programada",
        "preguntas": [
            {"dimension": "bienestar", "texto": "Bienestar", "grupo": "bienestar"},
            {"dimension": "apoyo", "texto": "Equipo", "grupo": "equipo"},
        ],
    })
    assert duplicate.status_code == 409
    with factory() as session:
        generar_pendientes(session, date(2027, 1, 1))
        session.commit()
    january = [s for s in client.get("/encuestas/gestion").json() if (s["anio"], s["mes"]) == (2027, 1)]
    assert {s["tipo"] for s in january} == {"bienestar", "equipo"}
    assert [q["grupo"] for s in january for q in s["preguntas"]].count("equipo") == 1
