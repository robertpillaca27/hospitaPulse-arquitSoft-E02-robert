"""FastAPI application entry point."""

import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from redis import Redis
from sqlalchemy import Engine
from sqlalchemy.orm import sessionmaker

from app.api.v1.router import api_router
from app.modulos.encuestas.infraestructura.programacion_encuestas import generar_pendientes
from app.modulos.usuarios.infraestructura.bootstrap import ensure_initial_admin
from app.shared.config import get_settings
from app.shared.database.base import Base
from app.shared.database.session import get_engine

logger = logging.getLogger(__name__)


def actualizar_encuestas_programadas(engine: Engine) -> None:
    with sessionmaker(bind=engine, expire_on_commit=False)() as session:
        generar_pendientes(session)
        session.commit()


async def programar_encuestas(engine: Engine) -> None:
    while True:
        await asyncio.sleep(3600)
        try:
            await asyncio.to_thread(actualizar_encuestas_programadas, engine)
        except Exception:
            logger.exception("No se pudieron generar las encuestas mensuales programadas.")


def create_app() -> FastAPI:
    """Create the API and configure its versioned routes and browser origins."""
    settings = get_settings()
    redis_client = Redis.from_url(
        settings.redis_url,
        decode_responses=True,
        max_connections=50,
    )

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        application.state.redis = redis_client
        scheduler: asyncio.Task[None] | None = None
        try:
            engine: Engine | None = get_engine()
            if engine is not None:
                Base.metadata.create_all(engine)
                ensure_initial_admin(engine)
                actualizar_encuestas_programadas(engine)
                scheduler = asyncio.create_task(programar_encuestas(engine))
            yield
        finally:
            if scheduler is not None:
                scheduler.cancel()
                with suppress(asyncio.CancelledError):
                    await scheduler
            redis_client.close()

    application = FastAPI(
        title="HospitaPulse API",
        version="1.0.0",
        description="API del sistema de clima organizacional HospitaPulse.",
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_allowed_origins),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    )
    application.include_router(api_router, prefix="/api/v1")

    @application.get("/", include_in_schema=False)
    def api_root() -> dict[str, str]:
        return {
            "status": "ok",
            "service": "hospitaPulse-api",
            "documentation": "/docs",
            "health": "/api/v1/health",
        }

    return application


app = create_app()
