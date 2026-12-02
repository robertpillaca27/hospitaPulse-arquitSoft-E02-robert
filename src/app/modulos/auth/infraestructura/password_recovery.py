"""Email delivery for one-time password recovery links."""

from email.message import EmailMessage
import smtplib
from urllib.parse import urlencode

from app.shared.config import get_settings


def is_password_recovery_configured() -> bool:
    settings = get_settings()
    return bool(settings.smtp_host and settings.smtp_from)


def send_password_recovery_email(recipient: str, token: str) -> None:
    settings = get_settings()
    if not settings.smtp_host or not settings.smtp_from:
        raise RuntimeError("El correo de recuperación no está configurado.")

    separator = "&" if "?" in settings.password_reset_url else "?"
    reset_link = f"{settings.password_reset_url}{separator}{urlencode({'token': token})}"
    message = EmailMessage()
    message["Subject"] = "Restablece tu contraseña de HospitaPulse"
    message["From"] = settings.smtp_from
    message["To"] = recipient
    message.set_content(
        "Solicitaste restablecer tu contraseña de HospitaPulse.\n\n"
        f"Abre este enlace dentro de los próximos 30 minutos:\n{reset_link}\n\n"
        "Si no realizaste esta solicitud, ignora este mensaje. "
        "El enlace solo puede usarse una vez."
    )
    message.add_alternative(
        "<html><body style=\"font-family:Arial,sans-serif;line-height:1.6\">"
        "<h2>Restablece tu contraseña</h2>"
        "<p>Solicitaste restablecer tu contraseña de HospitaPulse.</p>"
        f"<p><a href=\"{reset_link}\" style=\"color:#2f7864\">"
        "Crear una nueva contraseña</a></p>"
        "<p>El enlace caduca en 30 minutos y solo puede usarse una vez.</p>"
        "<p>Si no realizaste esta solicitud, ignora este mensaje.</p>"
        "</body></html>",
        subtype="html",
    )

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as smtp:
            if settings.smtp_use_tls:
                smtp.starttls()
            if settings.smtp_username and settings.smtp_password:
                smtp.login(settings.smtp_username, settings.smtp_password)
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException) as error:
        raise RuntimeError("No se pudo enviar el correo de recuperación.") from error
