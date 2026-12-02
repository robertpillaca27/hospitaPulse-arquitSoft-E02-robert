"""Login, current-session, and password-change HTTP endpoints."""

from datetime import UTC, datetime, timedelta
import hashlib
import secrets
from typing import Annotated
from uuid import uuid4

import bcrypt
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, File, status
from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session

from app.modulos.auth.infraestructura.credentials import (
    PasswordHasher,
    create_access_token,
)
from app.modulos.auth.presentacion.auth_schemas import (
    ActualizarPerfilRequest,
    CambiarPasswordRequest,
    CompletarRecuperacionRequest,
    EstadoRecuperacionResponse,
    LoginRequest,
    SolicitarRecuperacionRequest,
    UsuarioSesionResponse,
)
from app.modulos.auth.infraestructura.password_recovery import (
    is_password_recovery_configured,
    send_password_recovery_email,
)
from app.modulos.auth.presentacion.dependencies import (
    AUTH_COOKIE_NAME,
    CurrentUser,
    session_cookie_options,
)
from app.modulos.usuarios.infraestructura.models import (
    PasswordResetTokenModel,
    UsuarioPersonalModel,
)
from app.shared.config import get_settings
from app.shared.database.session import get_db_session

router = APIRouter()
DbSession = Annotated[Session, Depends(get_db_session)]
_ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
_MAX_IMAGE_BYTES = 2 * 1024 * 1024


@router.post("/login", response_model=UsuarioSesionResponse, summary="Iniciar sesión")
def login(request: LoginRequest, response: Response, session: DbSession) -> UsuarioSesionResponse:
    """Authenticate an active staff account and set an HttpOnly session cookie."""
    settings = get_settings()
    if settings.jwt_secret is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La autenticación no está configurada.",
        )
    user = session.scalar(
        select(UsuarioPersonalModel).where(UsuarioPersonalModel.username == request.username)
    )
    password_hash = user.password_hash if user is not None else bcrypt.hashpw(
        b"invalid-login-timing", bcrypt.gensalt(rounds=12)
    ).decode("ascii")
    password_valid = PasswordHasher.verify(request.password, password_hash)
    if user is None or not user.activo or not password_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o contraseña incorrectos.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=create_access_token(
            user.id,
            role=user.rol.value,
            must_change_password=user.debe_cambiar_password,
        ),
        **session_cookie_options(),
    )
    return UsuarioSesionResponse.model_validate(user)


@router.get("/me", response_model=UsuarioSesionResponse, summary="Consultar sesión actual")
def get_session(current_user: CurrentUser) -> UsuarioSesionResponse:
    """Return the identity and role associated with the authenticated cookie."""
    return UsuarioSesionResponse.model_validate(current_user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, summary="Cerrar sesión")
def logout(response: Response) -> Response:
    """Clear the session cookie from the browser."""
    response.delete_cookie(
        key=AUTH_COOKIE_NAME,
        path="/api/v1",
        secure=get_settings().session_cookie_secure,
        httponly=True,
        samesite="strict",
    )
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.patch("/password", response_model=UsuarioSesionResponse, summary="Cambiar contraseña")
def change_password(
    request: CambiarPasswordRequest,
    current_user: CurrentUser,
    session: DbSession,
    response: Response,
) -> UsuarioSesionResponse:
    """Replace the account password, clear its temporary-password flag, and renew session."""
    if not PasswordHasher.verify(request.password_actual, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La contraseña actual es incorrecta.",
        )
    if request.password_actual == request.password_nueva:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La nueva contraseña debe ser diferente a la actual.",
        )
    current_user.password_hash = PasswordHasher.hash(request.password_nueva)
    current_user.debe_cambiar_password = False
    session.commit()
    session.refresh(current_user)
    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=create_access_token(
            current_user.id,
            role=current_user.rol.value,
            must_change_password=current_user.debe_cambiar_password,
        ),
        **session_cookie_options(),
    )
    return UsuarioSesionResponse.model_validate(current_user)


@router.patch("/profile", response_model=UsuarioSesionResponse, summary="Actualizar mi perfil")
def update_profile(
    request: ActualizarPerfilRequest,
    current_user: CurrentUser,
    session: DbSession,
) -> UsuarioSesionResponse:
    backup_email = str(request.email_respaldo) if request.email_respaldo else None
    current_user.nombre_completo = request.nombre_completo.strip()
    current_user.email_respaldo = backup_email
    session.commit()
    session.refresh(current_user)
    return UsuarioSesionResponse.model_validate(current_user)


@router.put("/photo", response_model=UsuarioSesionResponse, summary="Cambiar foto de perfil")
async def update_profile_photo(
    current_user: CurrentUser,
    session: DbSession,
    archivo: UploadFile = File(...),
) -> UsuarioSesionResponse:
    if archivo.content_type not in _ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, "La foto debe ser JPG, PNG o WebP.")
    content = await archivo.read()
    if not content or len(content) > _MAX_IMAGE_BYTES:
        raise HTTPException(413, "La foto no puede superar 2 MB.")
    current_user.foto = content
    current_user.foto_content_type = archivo.content_type
    session.commit()
    session.refresh(current_user)
    return UsuarioSesionResponse.model_validate(current_user)


@router.delete("/photo", status_code=status.HTTP_204_NO_CONTENT, summary="Quitar foto")
def delete_profile_photo(current_user: CurrentUser, session: DbSession) -> Response:
    current_user.foto = None
    current_user.foto_content_type = None
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/photo", summary="Obtener mi foto de perfil")
def get_profile_photo(current_user: CurrentUser) -> Response:
    if not current_user.foto or not current_user.foto_content_type:
        raise HTTPException(404, "La cuenta no tiene una foto de perfil.")
    return Response(
        current_user.foto,
        media_type=current_user.foto_content_type,
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.get(
    "/password-recovery",
    response_model=EstadoRecuperacionResponse,
    summary="Consultar disponibilidad de recuperación",
)
def password_recovery_status() -> EstadoRecuperacionResponse:
    available = is_password_recovery_configured()
    return EstadoRecuperacionResponse(
        disponible=available,
        mensaje=(
            "Se enviará un enlace al correo de respaldo."
            if available
            else "La recuperación por correo no está configurada. Contacta al administrador."
        ),
    )


@router.post(
    "/password-recovery",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Solicitar recuperación por correo",
)
def request_password_recovery(
    request: SolicitarRecuperacionRequest,
    session: DbSession,
) -> dict[str, str]:
    if not is_password_recovery_configured():
        raise HTTPException(
            503,
            "La recuperación por correo no está configurada. Contacta al administrador.",
        )
    identifier = request.identificador.strip()
    user = session.scalar(
        select(UsuarioPersonalModel).where(
            UsuarioPersonalModel.activo.is_(True),
            or_(
                UsuarioPersonalModel.username == identifier,
                UsuarioPersonalModel.email == identifier.lower(),
                UsuarioPersonalModel.email_respaldo == identifier.lower(),
            ),
        )
    )
    if user is not None and user.email_respaldo:
        token = secrets.token_urlsafe(32)
        session.execute(
            update(PasswordResetTokenModel)
            .where(
                PasswordResetTokenModel.usuario_id == user.id,
                PasswordResetTokenModel.used_at.is_(None),
            )
            .values(used_at=datetime.now(UTC))
        )
        session.add(
            PasswordResetTokenModel(
                id=str(uuid4()),
                usuario_id=user.id,
                token_hash=hashlib.sha256(token.encode()).hexdigest(),
                expires_at=datetime.now(UTC) + timedelta(minutes=30),
            )
        )
        session.commit()
        try:
            send_password_recovery_email(str(user.email_respaldo), token)
        except (OSError, RuntimeError) as error:
            raise HTTPException(
                503,
                "No se pudo enviar el correo de recuperación. Inténtalo más tarde.",
            ) from error
    return {
        "mensaje": (
            "Si la cuenta existe y tiene un correo de respaldo, recibirás un enlace "
            "de recuperación dentro de unos minutos."
        )
    }


@router.post("/password-reset", summary="Completar recuperación de contraseña")
def complete_password_recovery(
    request: CompletarRecuperacionRequest,
    session: DbSession,
) -> dict[str, str]:
    token_hash = hashlib.sha256(request.token.encode()).hexdigest()
    record = session.scalar(
        select(PasswordResetTokenModel).where(
            PasswordResetTokenModel.token_hash == token_hash,
            PasswordResetTokenModel.used_at.is_(None),
            PasswordResetTokenModel.expires_at > datetime.now(UTC),
        )
    )
    if record is None:
        raise HTTPException(400, "El enlace no es válido o ya caducó.")
    user = session.get(UsuarioPersonalModel, record.usuario_id)
    if user is None or not user.activo:
        raise HTTPException(400, "No se puede restablecer esta cuenta.")
    user.password_hash = PasswordHasher.hash(request.password_nueva)
    user.debe_cambiar_password = False
    record.used_at = datetime.now(UTC)
    session.commit()
    return {"mensaje": "Tu contraseña fue actualizada. Ya puedes iniciar sesión."}
