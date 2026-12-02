"""SQLAlchemy persistence model for staff accounts and access roles."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, LargeBinary, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.modulos.usuarios.dominio.rol_personal import RolPersonal
from app.shared.database.base import Base


class UsuarioPersonalModel(Base):
    """A staff account; this table intentionally stores no survey answers."""

    __tablename__ = "usuarios_personal"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    nombre_completo: Mapped[str] = mapped_column(String(160), nullable=False)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True, nullable=False)
    email_respaldo: Mapped[str | None] = mapped_column(
        String(254), nullable=True, index=True
    )
    foto: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    foto_content_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    rol: Mapped[RolPersonal] = mapped_column(
        Enum(RolPersonal, name="rol_personal", native_enum=False),
        nullable=False,
        default=RolPersonal.STAFF,
    )
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    password_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    debe_cambiar_password: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    @property
    def tiene_foto(self) -> bool:
        return bool(self.foto)


class PasswordResetTokenModel(Base):
    """One-time password reset token; only its digest is persisted."""

    __tablename__ = "password_reset_tokens"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    usuario_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("usuarios_personal.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class BrandingSettingModel(Base):
    """Institution-wide visual identity."""

    __tablename__ = "branding_settings"

    id: Mapped[str] = mapped_column(String(24), primary_key=True)
    logo: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    logo_content_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
