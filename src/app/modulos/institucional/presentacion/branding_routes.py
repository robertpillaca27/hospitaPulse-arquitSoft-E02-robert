"""Institution-wide branding endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.modulos.auth.presentacion.dependencies import AdminUser
from app.modulos.usuarios.infraestructura.models import BrandingSettingModel
from app.shared.database.session import get_db_session

router = APIRouter()
DbSession = Annotated[Session, Depends(get_db_session)]
_SETTING_ID = "principal"
_ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
_MAX_LOGO_BYTES = 2 * 1024 * 1024


class BrandingState(BaseModel):
    """Safe public branding metadata."""

    tiene_logo: bool
    nombre: str = "HospitaPulse"


def _settings(session: Session) -> BrandingSettingModel:
    setting = session.get(BrandingSettingModel, _SETTING_ID)
    if setting is None:
        setting = BrandingSettingModel(id=_SETTING_ID)
        session.add(setting)
        session.commit()
        session.refresh(setting)
    return setting


@router.get("", response_model=BrandingState, summary="Consultar identidad institucional")
def get_branding(session: DbSession) -> BrandingState:
    return BrandingState(tiene_logo=bool(_settings(session).logo))


@router.get("/logo", summary="Obtener logo institucional")
def get_logo(session: DbSession) -> Response:
    setting = _settings(session)
    if not setting.logo or not setting.logo_content_type:
        raise HTTPException(status_code=404, detail="No se ha configurado un logo.")
    return Response(
        setting.logo,
        media_type=setting.logo_content_type,
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.put("", response_model=BrandingState, summary="Actualizar logo institucional")
async def update_branding(
    _: AdminUser,
    session: DbSession,
    archivo: UploadFile = File(...),
) -> BrandingState:
    if archivo.content_type not in _ALLOWED_TYPES:
        raise HTTPException(400, "El logo debe ser JPG, PNG o WebP.")
    content = await archivo.read()
    if not content or len(content) > _MAX_LOGO_BYTES:
        raise HTTPException(413, "El logo no puede superar 2 MB.")
    setting = _settings(session)
    setting.logo = content
    setting.logo_content_type = archivo.content_type
    session.commit()
    return BrandingState(tiene_logo=True)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT, summary="Restaurar logo predeterminado")
def delete_branding(_: AdminUser, session: DbSession) -> Response:
    setting = _settings(session)
    setting.logo = None
    setting.logo_content_type = None
    session.commit()
    return Response(status_code=204)
