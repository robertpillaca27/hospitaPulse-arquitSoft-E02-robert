from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.v1.router import api_router
from app.modulos.auth.infraestructura.credentials import PasswordHasher
from app.modulos.auth.presentacion import auth_routes
from app.modulos.auth.presentacion.dependencies import (
    get_current_user,
    require_indicator_viewer,
)
from app.modulos.usuarios.infraestructura.models import (
    BrandingSettingModel,
    PasswordResetTokenModel,
    UsuarioPersonalModel,
)
from app.modulos.usuarios.dominio.rol_personal import RolPersonal
from app.shared.database.base import Base
from app.shared.database.session import get_db_session

PNG = (
    b"\x89PNG\r\n\x1a\n"
    b"\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
)


@pytest.fixture
def profile_client(
    monkeypatch: pytest.MonkeyPatch,
) -> Iterator[tuple[TestClient, SimpleNamespace, sessionmaker[Session]]]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    with factory() as session:
        user = UsuarioPersonalModel(
            id="profile-user",
            username="robert",
            nombre_completo="Robert Pillaca",
            email="robert@hospital.local",
            email_respaldo="respaldo@example.com",
            rol=RolPersonal.ADMIN,
            activo=True,
            password_hash=PasswordHasher.hash("Clave-segura-123"),
            debe_cambiar_password=False,
        )
        session.add(user)
        session.commit()

    app = FastAPI()
    app.include_router(api_router, prefix="/api/v1")
    app.dependency_overrides[get_db_session] = lambda: factory()
    active_user = SimpleNamespace(
        id="profile-user",
        username="robert",
        nombre_completo="Robert Pillaca",
        email="robert@hospital.local",
        email_respaldo="respaldo@example.com",
        rol=RolPersonal.ADMIN,
        activo=True,
        debe_cambiar_password=False,
        password_hash=PasswordHasher.hash("Clave-segura-123"),
        foto=None,
        tiene_foto=False,
        foto_content_type=None,
    )

    def current_user(session: Session = Depends(get_db_session)) -> UsuarioPersonalModel:
        model = session.get(UsuarioPersonalModel, "profile-user")
        assert model is not None
        return model

    app.dependency_overrides[get_current_user] = current_user
    monkeypatch.setattr(
        auth_routes,
        "send_password_recovery_email",
        lambda _recipient, _token: None,
    )
    monkeypatch.setattr(auth_routes, "is_password_recovery_configured", lambda: True)
    monkeypatch.setattr(auth_routes.secrets, "token_urlsafe", lambda _length: "r" * 43)
    with TestClient(app) as client:
        yield client, active_user, factory
    app.dependency_overrides.clear()
    engine.dispose()


def test_user_updates_recovery_email_and_photo(
    profile_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, _, _ = profile_client
    profile = client.patch(
        "/api/v1/auth/profile",
        json={
            "nombre_completo": "Robert Pillaca Choquehuanca",
            "email_respaldo": "nuevo@example.com",
        },
    )
    assert profile.status_code == 200
    assert profile.json()["email_respaldo"] == "nuevo@example.com"

    photo = client.put(
        "/api/v1/auth/photo",
        files={"archivo": ("perfil.png", PNG, "image/png")},
    )
    assert photo.status_code == 200
    assert photo.json()["tiene_foto"] is True
    assert client.get("/api/v1/auth/photo").content == PNG

    assert client.delete("/api/v1/auth/photo").status_code == 204
    assert client.get("/api/v1/auth/photo").status_code == 404


def test_admin_updates_and_restores_institutional_logo(
    profile_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, _, factory = profile_client
    initial = client.get("/api/v1/branding")
    assert initial.status_code == 200
    assert initial.json()["tiene_logo"] is False

    uploaded = client.put(
        "/api/v1/branding",
        files={"archivo": ("logo.png", PNG, "image/png")},
    )
    assert uploaded.status_code == 200
    assert uploaded.json()["tiene_logo"] is True
    assert client.get("/api/v1/branding/logo").content == PNG
    with factory() as session:
        assert session.get(BrandingSettingModel, "principal") is not None

    assert client.delete("/api/v1/branding").status_code == 204
    assert client.get("/api/v1/branding/logo").status_code == 404


def test_password_recovery_token_changes_password_once(
    profile_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    client, _, factory = profile_client
    sent = client.post(
        "/api/v1/auth/password-recovery",
        json={"identificador": "robert"},
    )
    assert sent.status_code == 202
    assert "Si la cuenta existe" in sent.json()["mensaje"]

    with factory() as session:
        token_record = session.scalar(select(PasswordResetTokenModel))
        assert token_record is not None
        token_record.expires_at = datetime.now(UTC) + timedelta(minutes=10)
        session.commit()

    # The raw token is intentionally never persisted; exercise invalid-token behavior
    # separately from the token-storage privacy assertion.
    invalid = client.post(
        "/api/v1/auth/password-reset",
        json={"token": "x" * 43, "password_nueva": "Nueva-clave-segura-123"},
    )
    assert invalid.status_code == 400
    reset = client.post(
        "/api/v1/auth/password-reset",
        json={"token": "r" * 43, "password_nueva": "Nueva-clave-segura-123"},
    )
    assert reset.status_code == 200
    reused = client.post(
        "/api/v1/auth/password-reset",
        json={"token": "r" * 43, "password_nueva": "Otra-clave-segura-123"},
    )
    assert reused.status_code == 400
    with factory() as session:
        user = session.get(UsuarioPersonalModel, "profile-user")
        assert user is not None
        assert PasswordHasher.verify("Nueva-clave-segura-123", user.password_hash)


def test_legacy_supervisor_cannot_view_indicators(
    profile_client: tuple[TestClient, SimpleNamespace, sessionmaker[Session]],
) -> None:
    _, _, factory = profile_client
    with factory() as session:
        user = session.get(UsuarioPersonalModel, "profile-user")
        assert user is not None
        user.rol = RolPersonal.SUPERVISOR
        session.commit()
        with pytest.raises(HTTPException) as error:
            require_indicator_viewer(user)
        assert error.value.status_code == 403
        assert "Solo un administrador" in str(error.value.detail)
