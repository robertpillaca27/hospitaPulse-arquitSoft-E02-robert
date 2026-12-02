"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import BrandMark from "@/components/brand-mark";
import {
  completePasswordRecovery,
  getPasswordRecoveryStatus,
  requestPasswordRecovery,
} from "@/lib/api/personnel";

export default function RecoverPasswordPage() {
  const [token, setToken] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [availabilityMessage, setAvailabilityMessage] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(value);
    void getPasswordRecoveryStatus()
      .then((state) => {
        setAvailable(state.disponible);
        setAvailabilityMessage(state.mensaje);
      })
      .catch((loadError: unknown) => {
        setAvailable(false);
        setAvailabilityMessage(loadError instanceof Error ? loadError.message : "No se pudo consultar la recuperación.");
      });
  }, []);

  async function requestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setMessage(null);
    setError(null);
    try {
      const result = await requestPasswordRecovery(identifier.trim());
      setMessage(result.mensaje);
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo solicitar el enlace.");
    } finally {
      setWorking(false);
    }
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setWorking(true);
    try {
      const result = await completePasswordRecovery(token, password);
      setMessage(`${result.mensaje} Regresa al inicio de sesión.`);
      setToken("");
      setPassword("");
      setConfirmPassword("");
    } catch (resetError: unknown) {
      setError(resetError instanceof Error ? resetError.message : "No se pudo restablecer la contraseña.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <main className="entry-page">
      <section className="entry-card">
        <Link className="entry-brand" href="/" aria-label="HospitaPulse, inicio">
          <BrandMark />
          <span className="brand-copy"><strong>hospita<span>pulse</span></strong><small>CLIMA ORGANIZACIONAL</small></span>
        </Link>
        <div className="entry-form">
          <div>
            <span className="panel-kicker">RECUPERACIÓN DE ACCESO</span>
            <h1>{token ? "Crea una nueva contraseña" : "¿Olvidaste tu contraseña?"}</h1>
            <p>{token ? "El enlace es de un solo uso y caduca a los 30 minutos." : "Te enviaremos un enlace al correo de respaldo configurado en tu perfil."}</p>
          </div>

          {available === null && <p className="entry-status" role="status">Verificando disponibilidad…</p>}
          {!token && available === false && (
            <p className="entry-recovery-note">{availabilityMessage}</p>
          )}

          {!token && available && (
            <form className="recovery-form" onSubmit={requestReset}>
              <label>Usuario o correo
                <input autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} minLength={3} maxLength={254} required />
                <small>Usa tu usuario, correo institucional o correo de respaldo.</small>
              </label>
              <button className="personnel-primary-button" type="submit" disabled={working}>{working ? "Enviando…" : "Enviar enlace de recuperación"}</button>
            </form>
          )}

          {token && (
            <form className="recovery-form" onSubmit={resetPassword}>
              <label>Nueva contraseña
                <input type="password" autoComplete="new-password" minLength={12} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required />
                <small>Usa al menos 12 caracteres.</small>
              </label>
              <label>Confirmar contraseña
                <input type="password" autoComplete="new-password" minLength={12} maxLength={72} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
              </label>
              <button className="personnel-primary-button" type="submit" disabled={working}>{working ? "Actualizando…" : "Guardar nueva contraseña"}</button>
            </form>
          )}

          {error && <p className="entry-error" role="alert">{error}</p>}
          {message && <p className="profile-success" role="status">{message}</p>}
          <Link className="personnel-primary-button recovery-back-button" href="/">Volver al inicio de sesión</Link>
        </div>
      </section>
    </main>
  );
}
