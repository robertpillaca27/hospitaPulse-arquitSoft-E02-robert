"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import BrandMark from "@/components/brand-mark";
import ProfileAvatar from "@/components/profile-avatar";
import {
  deleteBrandingLogo,
  getBranding,
  uploadBrandingLogo,
} from "@/lib/api/branding";
import {
  changePassword,
  deleteProfilePhoto,
  getCurrentSession,
  PersonnelApiError,
  updateProfile,
  uploadProfilePhoto,
  type SessionUser,
} from "@/lib/api/personnel";

type Screen =
  | { status: "loading" }
  | { status: "anonymous" }
  | { status: "ready"; user: SessionUser }
  | { status: "error"; message: string };

export default function ProfilePage() {
  const [screen, setScreen] = useState<Screen>({ status: "loading" });
  const [name, setName] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [photoVersion, setPhotoVersion] = useState(0);
  const [hasLogo, setHasLogo] = useState(false);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getCurrentSession()
      .then((user) => {
        setScreen({ status: "ready", user });
        setName(user.nombre_completo);
        setRecoveryEmail(user.email_respaldo ?? "");
        if (user.rol === "admin") {
          void getBranding().then((branding) => setHasLogo(branding.tiene_logo));
        }
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof PersonnelApiError && loadError.status === 401) {
          setScreen({ status: "anonymous" });
          return;
        }
        setScreen({
          status: "error",
          message: loadError instanceof Error ? loadError.message : "No se pudo cargar el perfil.",
        });
      });
  }, []);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setNotice(null);
    setError(null);
    try {
      const user = await updateProfile(name, recoveryEmail.trim() || null);
      setScreen({ status: "ready", user });
      setNotice("Perfil actualizado. El correo de respaldo se usará para recuperar tu acceso.");
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo actualizar el perfil.");
    } finally {
      setWorking(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setNotice(null);
    setError(null);
    try {
      const user = await changePassword(currentPassword, newPassword);
      setScreen({ status: "ready", user });
      setCurrentPassword("");
      setNewPassword("");
      setNotice("Tu contraseña fue actualizada correctamente.");
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo cambiar la contraseña.");
    } finally {
      setWorking(false);
    }
  }

  async function savePhoto(file: File | undefined) {
    if (!file) return;
    setWorking(true);
    setNotice(null);
    setError(null);
    try {
      const user = await uploadProfilePhoto(file);
      setScreen({ status: "ready", user });
      setPhotoVersion((version) => version + 1);
      setNotice("Foto de perfil actualizada.");
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo actualizar la foto.");
    } finally {
      setWorking(false);
    }
  }

  async function removePhoto() {
    setWorking(true);
    setNotice(null);
    setError(null);
    try {
      await deleteProfilePhoto();
      const user = await getCurrentSession();
      setScreen({ status: "ready", user });
      setPhotoVersion((version) => version + 1);
      setNotice("Foto eliminada.");
    } catch (removeError: unknown) {
      setError(removeError instanceof Error ? removeError.message : "No se pudo eliminar la foto.");
    } finally {
      setWorking(false);
    }
  }

  async function saveLogo(file: File | undefined) {
    if (!file) return;
    setWorking(true);
    setNotice(null);
    setError(null);
    try {
      const branding = await uploadBrandingLogo(file);
      setHasLogo(branding.tiene_logo);
      setNotice("Logo institucional actualizado.");
      window.location.reload();
    } catch (uploadError: unknown) {
      setError(uploadError instanceof Error ? uploadError.message : "No se pudo actualizar el logo.");
    } finally {
      setWorking(false);
    }
  }

  async function restoreLogo() {
    setWorking(true);
    setNotice(null);
    setError(null);
    try {
      await deleteBrandingLogo();
      setHasLogo(false);
      setNotice("Se restauró el logo predeterminado.");
      window.location.reload();
    } catch (removeError: unknown) {
      setError(removeError instanceof Error ? removeError.message : "No se pudo restaurar el logo.");
    } finally {
      setWorking(false);
    }
  }

  if (screen.status === "loading") {
    return <main className="entry-page"><p className="entry-status">Cargando tu perfil…</p></main>;
  }
  if (screen.status === "anonymous") {
    window.location.assign("/");
    return null;
  }
  if (screen.status === "error") {
    return <main className="entry-page"><p className="entry-error">{screen.message}</p></main>;
  }

  const user = screen.user;
  return (
    <main className="personnel-page profile-page">
      <header className="personnel-header">
        <Link className="survey-back-link" href="/">← Volver al resumen</Link>
        <Link className="profile-brand" href="/" aria-label="HospitaPulse, inicio">
          <BrandMark />
          <span className="survey-brand">Hospita<span>Pulse</span></span>
        </Link>
      </header>

      <section className="personnel-content profile-content">
        <div className="survey-page-kicker"><span /> MI CUENTA</div>
        <div className="personnel-title-row">
          <div>
            <h1>Perfil y seguridad</h1>
            <p>Actualiza tu imagen, correo de respaldo y contraseña.</p>
          </div>
        </div>
        {error && <p className="entry-error" role="alert">{error}</p>}
        {notice && <p className="profile-success" role="status">{notice}</p>}

        <section className="profile-hero-card">
          <ProfileAvatar key={photoVersion} name={user.nombre_completo} hasPhoto={user.tiene_foto} className="profile-photo-large" />
          <div>
            <h2>{user.nombre_completo}</h2>
            <p>{user.email}</p>
            <span>{user.rol === "admin" ? "Administrador" : user.rol === "supervisor" ? "Supervisor" : "Personal"}</span>
          </div>
          <label className="secondary-upload-button">
            Cambiar foto
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={working}
              onChange={(event) => void savePhoto(event.target.files?.[0])}
            />
          </label>
          {user.tiene_foto && (
            <button className="text-danger-button" type="button" onClick={() => void removePhoto()} disabled={working}>Quitar foto</button>
          )}
        </section>

        <div className="profile-grid">
          <form className="personnel-card profile-card" onSubmit={saveProfile}>
            <div className="personnel-card-heading">
              <span className="personnel-icon">♙</span>
              <div><h2>Datos personales</h2><p>Tu nombre visible y correo alternativo.</p></div>
            </div>
            <label>Nombre completo<input value={name} minLength={3} maxLength={160} onChange={(event) => setName(event.target.value)} required /></label>
            <label>Correo de respaldo<input type="email" value={recoveryEmail} maxLength={254} onChange={(event) => setRecoveryEmail(event.target.value)} placeholder="tu-correo-personal@ejemplo.com" /><small>Se enviará aquí el enlace cuando olvides tu contraseña.</small></label>
            <button className="personnel-primary-button" type="submit" disabled={working}>{working ? "Guardando…" : "Guardar datos"}</button>
          </form>

          <form className="personnel-card profile-card" onSubmit={savePassword}>
            <div className="personnel-card-heading">
              <span className="personnel-icon">⌑</span>
              <div><h2>Cambiar contraseña</h2><p>Necesitas conocer tu contraseña actual.</p></div>
            </div>
            <label>Contraseña actual<input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
            <label>Nueva contraseña<input type="password" autoComplete="new-password" minLength={12} maxLength={72} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /><small>Usa al menos 12 caracteres.</small></label>
            <button className="personnel-primary-button" type="submit" disabled={working}>{working ? "Actualizando…" : "Cambiar contraseña"}</button>
          </form>
        </div>

        {user.rol === "admin" && (
          <section className="personnel-card profile-card profile-branding-card">
            <div className="personnel-card-heading">
              <span className="personnel-icon">✦</span>
              <div><h2>Identidad institucional</h2><p>Actualiza el logo visible en el acceso y el panel.</p></div>
            </div>
            <div className="branding-preview">
              <BrandMark />
              <div><strong>{hasLogo ? "Logo personalizado activo" : "Logo predeterminado"}</strong><small>JPG, PNG o WebP · máximo 2 MB</small></div>
            </div>
            <label className="secondary-upload-button">
              Subir o reemplazar logo
              <input type="file" accept="image/png,image/jpeg,image/webp" disabled={working} onChange={(event) => void saveLogo(event.target.files?.[0])} />
            </label>
            {hasLogo && <button className="text-danger-button" type="button" onClick={() => void restoreLogo()} disabled={working}>Restaurar logo predeterminado</button>}
          </section>
        )}
      </section>
    </main>
  );
}
