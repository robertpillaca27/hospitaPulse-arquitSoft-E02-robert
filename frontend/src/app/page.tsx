"use client";

import { Fragment, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import BrandMark from "@/components/brand-mark";
import ProfileAvatar from "@/components/profile-avatar";
import { fetchApiHealth, type HealthResponse } from "@/lib/api/health";
import {
  fetchMonthlyIndicators,
  IndicatorsApiError,
  type MonthlyIndicators,
} from "@/lib/api/indicators";
import {
  getCurrentSession,
  logout,
  PersonnelApiError,
  type SessionUser,
} from "@/lib/api/personnel";
import {
  fetchAdminSurveys,
  fetchSurveys,
  type MonthlySurvey,
  type SurveyType,
} from "@/lib/api/surveys";
import { createMonthlyReport, reportPriorities } from "@/lib/monthly-report";

type ApiState =
  | { status: "loading" }
  | { status: "connected"; data: HealthResponse }
  | { status: "error"; message: string };

type IndicatorState =
  | { status: "loading" }
  | { status: "ready"; data: MonthlyIndicators; tipo: SurveyType }
  | { status: "error"; message: string };

type CurrentSurveyState =
  | { status: "loading" }
  | { status: "ready"; survey: MonthlySurvey }
  | { status: "empty" }
  | { status: "error"; message: string };

type ViewerState =
  | { status: "checking" }
  | { status: "anonymous" }
  | { status: "authorized"; user: SessionUser }
  | { status: "forbidden"; user: SessionUser }
  | { status: "unavailable"; message: string };

interface PeriodOption {
  value: string;
  label: string;
}

const PRIVACY_MINIMUM_SAMPLE = 5;

const navigation = [
  { group: "PRINCIPAL", label: "Resumen", href: "#resumen", icon: "◫" },
  { group: "PRINCIPAL", label: "Encuestas", href: "/encuestas", icon: "▤" },
  { group: "PRINCIPAL", label: "Indicadores", href: "#indicadores", icon: "▥", active: false },
  { group: "PARTICIPACIÓN Y CULTURA", label: "Sugerencias", href: "/modulos/sugerencias", icon: "✦" },
  { group: "PARTICIPACIÓN Y CULTURA", label: "Reconocimientos", href: "/modulos/reconocimientos", icon: "♡" },
  { group: "PARTICIPACIÓN Y CULTURA", label: "Actividades y eventos", href: "/modulos/eventos", icon: "▦" },
  { group: "PARTICIPACIÓN Y CULTURA", label: "Comunicaciones", href: "/modulos/comunicaciones", icon: "◉" },
  { group: "GESTIÓN", label: "Planes de mejora", href: "/modulos/planes-mejora", icon: "↗" },
  { group: "GESTIÓN", label: "Organigrama", href: "/modulos/organigrama", icon: "⌘" },
  { group: "ADMINISTRACIÓN", label: "Gestionar encuestas", href: "/gestion-encuestas", icon: "▤" },
  { group: "ADMINISTRACIÓN", label: "Usuarios y roles", href: "/personal", icon: "♙" },
  { group: "ADMINISTRACIÓN", label: "Seguridad y auditoría", href: "/modulos/auditoria", icon: "⌑" },
];

function getRecentPeriods(year: number, month: number): PeriodOption[] {
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(year, month - 1 - index, 1);
    return {
      value: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      label: new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric" }).format(date),
    };
  });
}

function getLimaPeriod(date: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    month: "2-digit",
    timeZone: "America/Lima",
    year: "numeric",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  if (!year || !month) {
    throw new Error("No se pudo determinar el periodo actual de Lima.");
  }
  return { year: Number(year), month: Number(month) };
}

function getRoleLabel(role: SessionUser["rol"]): string {
  if (role === "admin") return "Administrador";
  if (role === "supervisor") return "Supervisor";
  return "Personal";
}

function ApiStatus({ state }: { state: ApiState }) {
  if (state.status === "loading") {
    return <span className="api-status"><span className="status-dot pending" />Conectando API</span>;
  }
  if (state.status === "error") {
    return <span className="api-status" title={state.message}><span className="status-dot offline" />API desconectada</span>;
  }
  return <span className="api-status"><span className="status-dot online" />Sistema operativo</span>;
}

export default function HomePage() {
  const [apiState, setApiState] = useState<ApiState>({ status: "loading" });
  const [indicatorState, setIndicatorState] = useState<IndicatorState>({ status: "loading" });
  const [currentSurvey, setCurrentSurvey] = useState<CurrentSurveyState>({ status: "loading" });
  const [teamSurvey, setTeamSurvey] = useState<CurrentSurveyState>({ status: "loading" });
  const [viewer, setViewer] = useState<ViewerState>({ status: "checking" });
  const [authError, setAuthError] = useState<string | null>(null);
  const [authWorking, setAuthWorking] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState("");
  const [periodOptions, setPeriodOptions] = useState<PeriodOption[]>([]);
  const [periodLoadError, setPeriodLoadError] = useState<string | null>(null);
  const [adminSurveys, setAdminSurveys] = useState<MonthlySurvey[]>([]);
  const [indicatorType, setIndicatorType] = useState<SurveyType>("bienestar");
  const [exportingReport, setExportingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [currentDate, setCurrentDate] = useState<Date | null>(null);
  const pathname = usePathname();
  const surveysForPeriod = adminSurveys.filter((survey) =>
    `${survey.anio}-${String(survey.mes).padStart(2, "0")}` === selectedPeriod,
  );
  const availableTypes = surveysForPeriod.length > 0
    ? surveysForPeriod.map((survey) => survey.tipo)
    : ["bienestar" as const];
  const activeIndicatorType = availableTypes.includes(indicatorType) ? indicatorType : availableTypes[0];
  const selectedSurveyLabel = activeIndicatorType === "equipo" ? "Clima de equipo" :
    surveysForPeriod.some((survey) => survey.tipo === "bienestar" && survey.preguntas.some((question) => question.grupo === "equipo"))
      ? "Bienestar y clima integrados" : "Bienestar";
  const indicatorsMatchSelection = indicatorState.status === "ready"
    && `${indicatorState.data.anio}-${String(indicatorState.data.mes).padStart(2, "0")}` === selectedPeriod
    && indicatorState.tipo === activeIndicatorType;

  useEffect(() => {
    const now = new Date();
    const limaPeriod = getLimaPeriod(now);
    setCurrentDate(now);
    setSelectedPeriod(`${limaPeriod.year}-${String(limaPeriod.month).padStart(2, "0")}`);
    setPeriodOptions(getRecentPeriods(limaPeriod.year, limaPeriod.month));
    const clockInterval = window.setInterval(() => setCurrentDate(new Date()), 30_000);

    const controller = new AbortController();
    fetchApiHealth(controller.signal)
      .then((data) => setApiState({ status: "connected", data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Error desconocido";
        setApiState({ status: "error", message });
      });
    getCurrentSession()
      .then((user) => {
        if (controller.signal.aborted) return;
        setViewer(
          user.rol === "admin" && !user.debe_cambiar_password
            ? { status: "authorized", user }
            : { status: "forbidden", user },
        );
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof PersonnelApiError && error.status === 401) {
          setViewer({ status: "anonymous" });
          return;
        }
        setViewer({
          status: "unavailable",
          message: error instanceof Error ? error.message : "No se pudo verificar la sesión.",
        });
      });
    return () => {
      controller.abort();
      window.clearInterval(clockInterval);
    };
  }, []);

  useEffect(() => {
    if (!selectedPeriod || viewer.status !== "authorized") return;
    const [year, month] = selectedPeriod.split("-").map(Number);
    const controller = new AbortController();
    setIndicatorState({ status: "loading" });
    fetchMonthlyIndicators(year, month, controller.signal, activeIndicatorType)
      .then((data) => setIndicatorState({ status: "ready", data, tipo: activeIndicatorType }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof IndicatorsApiError && error.status === 401) {
          setViewer({ status: "anonymous" });
          return;
        }
        const message = error instanceof Error ? error.message : "No se pudieron cargar los indicadores.";
        setIndicatorState({ status: "error", message });
      });
    return () => controller.abort();
  }, [selectedPeriod, viewer, activeIndicatorType]);

  async function downloadMonthlyReport() {
    if (!indicatorsMatchSelection || indicatorState.status !== "ready" || indicatorState.data.enmascarado) return;
    const [year, month] = selectedPeriod.split("-").map(Number);
    const periodLabel = periodOptions.find((period) => period.value === selectedPeriod)?.label ?? selectedPeriod;
    setExportingReport(true);
    setReportError(null);
    try {
      const current = await fetchMonthlyIndicators(year, month, undefined, activeIndicatorType);
      if (current.anio !== year || current.mes !== month) {
        throw new Error("El periodo del reporte no coincide con el seleccionado.");
      }
      const pdf = await createMonthlyReport(current, periodLabel, selectedSurveyLabel);
      pdf.save(`reporte-${selectedPeriod}-${activeIndicatorType}.pdf`);
    } catch (error: unknown) {
      setReportError(error instanceof Error ? error.message : "No se pudo descargar el reporte.");
    } finally {
      setExportingReport(false);
    }
  }

  useEffect(() => {
    if (viewer.status !== "authorized") return;
    const controller = new AbortController();
    setPeriodLoadError(null);
    fetchAdminSurveys(controller.signal)
      .then((surveys) => {
        setAdminSurveys(surveys);
        setPeriodOptions((existing) => {
          const periods = new Map(existing.map((item) => [item.value, item]));
          for (const survey of surveys) {
            const value = `${survey.anio}-${String(survey.mes).padStart(2, "0")}`;
            const label = new Intl.DateTimeFormat("es-PE", {
              month: "long", year: "numeric", timeZone: "UTC",
            }).format(new Date(Date.UTC(survey.anio, survey.mes - 1, 1)));
            periods.set(value, { value, label });
          }
          return [...periods.values()].sort((a, b) => b.value.localeCompare(a.value));
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setPeriodLoadError(error instanceof Error ? error.message : "No se pudo cargar el historial.");
        }
      });
    return () => controller.abort();
  }, [viewer]);

  useEffect(() => {
    if (viewer.status !== "forbidden" || viewer.user.rol !== "staff" || viewer.user.debe_cambiar_password) return;
    const controller = new AbortController();
    setCurrentSurvey({ status: "loading" });
    setTeamSurvey({ status: "loading" });
    fetchSurveys(controller.signal)
      .then((surveys) => {
        if (controller.signal.aborted) return;
        const period = getLimaPeriod(new Date());
        const current = surveys.filter((survey) => survey.anio === period.year && survey.mes === period.month);
        const wellbeing = current.find((survey) => survey.tipo === "bienestar");
        const team = current.find((survey) => survey.tipo === "equipo")
          ?? (wellbeing?.preguntas.some((question) => question.grupo === "equipo") ? wellbeing : undefined);
        setCurrentSurvey(wellbeing ? { status: "ready", survey: wellbeing } : { status: "empty" });
        setTeamSurvey(team ? { status: "ready", survey: team } : { status: "empty" });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const state: CurrentSurveyState = {
          status: "error",
          message: error instanceof Error ? error.message : "No se pudo consultar la encuesta.",
        };
        setCurrentSurvey(state);
        setTeamSurvey(state);
      });
    return () => controller.abort();
  }, [viewer]);

  async function handleIndicatorLogout() {
    setAuthWorking(true);
    setAuthError(null);
    try {
      await logout();
      setIndicatorState({ status: "loading" });
      setViewer({ status: "anonymous" });
    } catch (error: unknown) {
      setAuthError(error instanceof Error ? error.message : "No se pudo cerrar sesión.");
    } finally {
      setAuthWorking(false);
    }
  }

  const indicatorBadge = indicatorState.status === "loading"
    ? viewer.status === "forbidden" && viewer.user.rol === "staff"
      ? "PORTAL PERSONAL"
      : viewer.status === "anonymous" || viewer.status === "unavailable"
        ? "PORTAL INSTITUCIONAL"
        : "CARGANDO INDICADORES"
    : viewer.status === "checking"
      ? "VERIFICANDO ACCESO"
      : viewer.status === "anonymous"
        ? "INICIA SESIÓN PARA VER INDICADORES"
        : viewer.status === "forbidden"
          ? "ACCESO NO AUTORIZADO"
          : indicatorState.status === "error"
      ? "INDICADORES NO DISPONIBLES"
      : indicatorState.data.enmascarado
        ? "MUESTRA PROTEGIDA"
        : "DATOS ACTUALIZADOS";
  const visibleNavigation = navigation.filter((item) => {
    if (viewer.status === "checking" || viewer.status === "anonymous" || viewer.status === "unavailable") {
      return false;
    }
    if (viewer.status === "forbidden" && viewer.user.rol === "supervisor") {
      return false;
    }
    if (viewer.status === "forbidden" && viewer.user.rol === "staff") {
      return item.href !== "/personal"
        && item.href !== "/gestion-encuestas"
        && item.href !== "/modulos/auditoria"
        && item.href !== "#indicadores";
    }
    if (viewer.status !== "authorized") return true;
    if (item.href === "/encuestas") return false;
    if (item.href === "/personal") return viewer.user.rol === "admin";
    if (item.href === "/modulos/auditoria") return viewer.user.rol === "admin";
    return true;
  });
  const canLogoutFromMenu = viewer.status === "authorized"
    || viewer.status === "forbidden";

  const sessionUser = viewer.status === "authorized" || viewer.status === "forbidden"
    ? viewer.user
    : null;

  if (!sessionUser) {
    return (
      <main className="portal-entry-page">
        <section className="portal-entry">
          <a className="portal-brand" href="/" aria-label="HospitaPulse">
            <BrandMark />
            <span className="brand-copy">
              <strong>hospita<span>pulse</span></strong>
              <small>CLIMA ORGANIZACIONAL</small>
            </span>
          </a>
          <div className="portal-intro">
            <span className="panel-kicker">ACCESO SEGURO</span>
            <h1>¿Cómo deseas ingresar?</h1>
            <p>Selecciona tu portal. La información del sistema se muestra únicamente después de autenticarte.</p>
          </div>
          <div className="portal-options">
            <a className="portal-option portal-personnel" href="/encuestas">
              <span className="portal-option-icon" aria-hidden="true">▤</span>
              <div>
                <small>PERSONAL DEL HOSPITAL</small>
                <h2>Acceso personal</h2>
                <p>Entra para responder encuestas y consultar las funciones habilitadas para tu cuenta.</p>
              </div>
              <span className="portal-arrow" aria-hidden="true">→</span>
            </a>
            <a className="portal-option portal-admin" href="/personal">
              <span className="portal-option-icon" aria-hidden="true">⌑</span>
              <div>
                <small>GESTIÓN INSTITUCIONAL</small>
                <h2>Administración</h2>
                <p>Accede a indicadores, usuarios, identidad visual, módulos y auditoría.</p>
              </div>
              <span className="portal-arrow" aria-hidden="true">→</span>
            </a>
          </div>
          <p className="portal-security-note">
            <span aria-hidden="true">✓</span>
            Las cuentas, respuestas y paneles permanecen protegidos hasta iniciar sesión.
          </p>
        </section>
      </main>
    );
  }

  const displayDate = currentDate
    ? new Intl.DateTimeFormat("es-PE", {
        day: "numeric",
        month: "short",
        timeZone: "America/Lima",
        year: "numeric",
      }).format(currentDate)
    : "Actualizando…";
  const displayTime = currentDate
    ? new Intl.DateTimeFormat("es-PE", {
        hourCycle: "h23",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Lima",
      }).format(currentDate)
    : "--:--";
  const displayMonth = currentDate
    ? new Intl.DateTimeFormat("es-PE", {
        month: "long",
        timeZone: "America/Lima",
        year: "numeric",
      }).format(currentDate).toLocaleUpperCase("es-PE")
    : "ACTUALIZANDO";
  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#resumen" aria-label="HospitaPulse, inicio">
          <BrandMark />
          <span className="brand-copy"><strong>hospita<span>pulse</span></strong><small>CLIMA ORGANIZACIONAL</small></span>
        </a>

        <div className="workspace-label">ESPACIO DE TRABAJO</div>
        <div className="hospital-selector" role="group" aria-label="Espacio de trabajo actual">
          <span className="hospital-icon" aria-hidden="true">H</span>
          <span><strong>Hospital Regional</strong><small>Ayacucho, Perú</small></span>
        </div>

        <nav className="main-nav" aria-label="Navegación principal">
          {visibleNavigation.map((item, index) => (
            <Fragment key={item.label}>
              {(index === 0 || visibleNavigation[index - 1].group !== item.group) && (
                <span className="nav-caption">{item.group}</span>
              )}
              <a
                className={`nav-link${(item.href.startsWith("/modulos/")
                ? pathname === item.href
                : item.href === "/encuestas"
                  ? pathname === "/encuestas"
                  : item.href === "/personal"
                    ? pathname === "/personal"
                    : pathname === "/" && item.label === "Resumen") ? " active" : ""}`}
                href={item.href}
              >
                <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </a>
            </Fragment>
          ))}
        </nav>

        <div className="sidebar-spacer" />
        <div className="privacy-sidebar">
          <span className="privacy-shield" aria-hidden="true">✓</span>
          <strong>Tu privacidad importa</strong>
          <p>Las respuestas no incluyen tu identidad. Los resultados se muestran con al menos {PRIVACY_MINIMUM_SAMPLE} respuestas; los envíos históricos pueden incluir respuestas repetidas.</p>
          <a href="#privacidad" aria-label="Ver cómo HospitaPulse protege tu privacidad">
            Conoce cómo te protegemos <span aria-hidden="true">↗</span>
          </a>
        </div>
        {sessionUser && <a className="nav-link settings-link" href="/perfil">
          <span className="nav-icon" aria-hidden="true">⚙</span><span>Configuración</span>
        </a>}
        {sessionUser ? <div className="profile">
          <ProfileAvatar name={sessionUser.nombre_completo} hasPhoto={sessionUser.tiene_foto} />
          <span className="profile-copy">
            <strong title={sessionUser.nombre_completo}>{sessionUser.nombre_completo}</strong>
            <small>{getRoleLabel(sessionUser.rol)}</small>
          </span>
        </div> : null}
      </aside>

      <section className="main-area" id="resumen">
        <header className="topbar">
          <div className="breadcrumbs"><span>HospitaPulse</span><b>/</b><strong>Resumen</strong></div>
          <div className="topbar-actions">
            {canLogoutFromMenu && (
              <>
                {authError && <span className="entry-error session-logout-error" role="alert">{authError}</span>}
                <button
                  type="button"
                  className="personnel-logout"
                  onClick={() => void handleIndicatorLogout()}
                  disabled={authWorking}
                >
                  {authWorking ? "Cerrando…" : "Cerrar sesión"}
                </button>
              </>
            )}
            <span className="system-operational" role="status">
              <span aria-hidden="true">♧</span> Sistema operativo
            </span>
            {sessionUser && <a className="icon-button profile-button" href="/perfil" aria-label="Abrir mi perfil">
              ♙
            </a>}
            <div className="topbar-date">
              <span>HOY · {displayTime}</span>
              <strong>{displayDate}</strong>
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          <div className="welcome-row">
            <div>
              <h1>Un hospital que escucha,<br /><span>un equipo que crece.</span></h1>
              <p className="welcome-description">Conoce cómo se siente nuestro equipo y construyamos juntos un mejor lugar para cuidar.</p>
            </div>
            <div className="welcome-actions">
              <span className="demo-badge"><span /> {indicatorBadge}</span>
            </div>
          </div>

          <section className="hero-card" aria-label="Campaña de bienestar">
            <div className="hero-content">
              <span className="hero-kicker"><span className="sparkle">✳</span> PULSO DE BIENESTAR · {displayMonth}</span>
              <h2>Tu voz puede<br />hacer la diferencia.</h2>
              <p>Comparte cómo te sientes. Es breve, confidencial y nos ayuda a cuidar mejor de quienes cuidan.</p>
              {sessionUser?.rol === "staff" && (
                <button className="hero-button" type="button" onClick={() => window.location.assign("/encuestas")}>
                  Ver encuestas <span>↗</span>
                </button>
              )}
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />
              <div className="art-sun"><span>+</span></div>
              <div className="art-leaf leaf-one" />
              <div className="art-leaf leaf-two" />
              <div className="art-leaf leaf-three" />
              <div className="art-dot dot-one" />
              <div className="art-dot dot-two" />
              <div className="art-label">BIENESTAR<br /><b>EN EQUIPO</b></div>
            </div>
            <span className="hero-index">01 — 03</span>
          </section>

          <section className="dashboard-quick-grid" aria-label="Accesos principales">
            <article className="profile-summary-card">
              <div className="profile-summary-user">
                <ProfileAvatar name={sessionUser.nombre_completo} hasPhoto={sessionUser.tiene_foto} className="profile-summary-avatar" />
                <div>
                  <span>{getRoleLabel(sessionUser.rol)}</span>
                  <h2>{sessionUser.nombre_completo}</h2>
                  <p>Tu espacio de trabajo está listo.</p>
                </div>
              </div>
              <a href="/perfil">Editar perfil <span>→</span></a>
            </article>
            {sessionUser.rol === "staff" ? (
              <>
                <a className="quick-card quick-card-primary" href="/encuestas">
                  <span className="quick-card-icon">▤</span>
                  <span className="quick-card-copy"><small>PARTICIPACIÓN</small><strong>Responder encuesta</strong><em>Encuesta mensual anónima</em></span>
                  <span className="quick-card-arrow">↗</span>
                </a>
                <a className="quick-card" href="/modulos/sugerencias">
                  <span className="quick-card-icon blue">✦</span>
                  <span className="quick-card-copy"><small>TU VOZ</small><strong>Enviar sugerencia</strong><em>Participación confidencial</em></span>
                  <span className="quick-card-arrow">↗</span>
                </a>
                <a className="quick-card" href="/modulos/comunicaciones">
                  <span className="quick-card-icon amber">◉</span>
                  <span className="quick-card-copy"><small>INFORMACIÓN</small><strong>Comunicaciones</strong><em>Avisos vigentes para ti</em></span>
                  <span className="quick-card-arrow">↗</span>
                </a>
              </>
            ) : (
              <>
                <a className="quick-card quick-card-primary" href="#indicadores">
                  <span className="quick-card-icon">▥</span>
                  <span className="quick-card-copy"><small>ANALÍTICA</small><strong>Indicadores</strong><em>Resultados protegidos por periodo</em></span>
                  <span className="quick-card-arrow">↓</span>
                </a>
                <a className="quick-card" href="/personal">
                  <span className="quick-card-icon blue">♙</span>
                  <span className="quick-card-copy"><small>ACCESOS</small><strong>Usuarios y roles</strong><em>Gestiona cuentas y permisos</em></span>
                  <span className="quick-card-arrow">↗</span>
                </a>
                <a className="quick-card" href="/modulos/auditoria">
                  <span className="quick-card-icon amber">⌑</span>
                  <span className="quick-card-copy"><small>SEGURIDAD</small><strong>Auditoría</strong><em>Actividad administrativa</em></span>
                  <span className="quick-card-arrow">↗</span>
                </a>
              </>
            )}
          </section>

          {viewer.status === "authorized" && (
          <section className="metrics-section" id="indicadores">
            <div className="section-heading">
              <div><h2>El pulso de nuestra comunidad</h2><p>Resultados de las respuestas recibidas en el periodo</p></div>
              <label className="period-picker">
                <span className="visually-hidden">Periodo de indicadores</span>
                <select
                  className="period-button"
                  value={selectedPeriod}
                  onChange={(event) => setSelectedPeriod(event.target.value)}
                  disabled={!selectedPeriod || exportingReport}
                >
                  {periodOptions.map((period) => (
                    <option key={period.value} value={period.value}>{period.label}</option>
                  ))}
                </select>
              </label>
              <label className="period-picker">
                <span className="visually-hidden">Tipo de encuesta para indicadores</span>
                <select
                  className="period-button"
                  value={activeIndicatorType}
                  disabled={exportingReport}
                  onChange={(event) => {
                    if (event.target.value === "bienestar" || event.target.value === "equipo") setIndicatorType(event.target.value);
                  }}
                >
                  {availableTypes.map((tipo) => (
                    <option key={tipo} value={tipo}>{tipo === "equipo" ? "Clima de equipo" : surveysForPeriod.some((survey) => survey.tipo === "bienestar" && survey.preguntas.some((question) => question.grupo === "equipo")) ? "Bienestar y clima integrados" : "Bienestar"}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="metrics-grid">
              <article className="metric-card">
                <div className="metric-top"><span className="metric-icon mint">♙</span><span className="metric-tag">POR PERIODO</span></div>
                <span className="metric-label">RESPUESTAS RECIBIDAS</span>
                <div className="metric-value">
                  {indicatorState.status === "loading" ? "…" :
                    indicatorState.status === "ready" && !indicatorState.data.enmascarado
                      ? indicatorState.data.total_respuestas
                      : "—"}
                </div>
                <div className="metric-foot"><span>
                  {indicatorState.status === "error" ? "No disponible" :
                    indicatorState.status === "ready" && indicatorState.data.enmascarado
                      ? "Muestra protegida (N < 5)"
                      : "Envíos anónimos completados"}
                </span></div>
              </article>
              <article className="metric-card">
                <div className="metric-top"><span className="metric-icon lavender">♡</span><span className="metric-tag">ESCALA 1–5</span></div>
                <span className="metric-label">PROMEDIO GENERAL</span>
                <div className="metric-value">
                  {indicatorState.status === "loading" ? "…" :
                    indicatorState.status === "ready" && indicatorState.data.promedio_general !== null
                      ? <>{indicatorState.data.promedio_general.toFixed(2)}<span className="metric-unit">/5</span></>
                      : "—"}
                </div>
                <div className="metric-foot"><span>
                  {indicatorState.status === "error" ? "No disponible" :
                    indicatorState.status === "ready" && indicatorState.data.enmascarado
                      ? "Se muestra al alcanzar N ≥ 5"
                      : "Promedio de las respuestas del periodo"}
                </span></div>
              </article>
              <article className="metric-card">
                <div className="metric-top"><span className="metric-icon peach">▥</span><span className="metric-tag">POR DIMENSIÓN</span></div>
                <span className="metric-label">DIMENSIONES CON RESULTADOS</span>
                <div className="metric-value">
                  {indicatorState.status === "loading" ? "…" :
                    indicatorState.status === "ready" && !indicatorState.data.enmascarado
                      ? indicatorState.data.dimensiones.length
                      : "—"}
                </div>
                <div className="metric-foot"><span>
                  {indicatorState.status === "error" ? "No disponible" :
                    indicatorState.status === "ready" && indicatorState.data.enmascarado
                      ? "Datos ocultos por privacidad"
                      : "Calculadas con respuestas reales"}
                </span></div>
              </article>
            </div>
            {periodLoadError && <p className="indicator-message indicator-error" role="alert">No se pudo cargar el historial completo: {periodLoadError}</p>}
            <p className="demo-caption">Se contabilizan respuestas, no personas distintas. Los envíos históricos pueden incluir respuestas repetidas y sesgar los resultados.</p>
            <section className="dimension-results" aria-live="polite">
              <div className="dimension-results-heading">
                <h3>Promedio por dimensión</h3>
                <span>{indicatorState.status === "ready" && !indicatorState.data.enmascarado ? "Datos del periodo seleccionado" : "Umbral de 5 respuestas"}</span>
              </div>
              {indicatorState.status === "loading" && <p className="indicator-message" role="status">Cargando indicadores…</p>}
              {indicatorState.status === "error" && <p className="indicator-message indicator-error" role="alert">{indicatorState.message}</p>}
              {indicatorState.status === "ready" && indicatorState.data.enmascarado && (
                <p className="indicator-message">Los resultados de este periodo están protegidos. Se mostrarán cuando se reciban al menos 5 respuestas.</p>
              )}
              {indicatorState.status === "ready" && !indicatorState.data.enmascarado && indicatorState.data.dimensiones.length === 0 && (
                <p className="indicator-message">Aún no hay respuestas para este periodo.</p>
              )}
              {indicatorState.status === "ready" && !indicatorState.data.enmascarado && indicatorState.data.dimensiones.map((item, index) => (
                <div className={`dimension-row dimension-color-${index % 5}`} key={item.dimension}>
                  <span>{item.dimension}</span>
                  <div
                    className="dimension-track"
                    role="progressbar"
                    aria-label={`${item.dimension}: ${item.promedio.toFixed(2)} de 5`}
                    aria-valuemin={0}
                    aria-valuemax={5}
                    aria-valuenow={item.promedio}
                  >
                    <span style={{ width: `${Math.min(100, Math.max(0, item.promedio / 5 * 100))}%` }} />
                  </div>
                  <strong>{item.promedio.toFixed(2)}<small>/5</small></strong>
                </div>
              ))}
            </section>
            <section className="dimension-results" aria-live="polite">
              <div className="dimension-results-heading">
                <h3>Reporte del mes</h3>
                <span>Orientación para la mejora del equipo</span>
              </div>
              <button
                type="button"
                className="report-download-button"
                onClick={() => void downloadMonthlyReport()}
                disabled={exportingReport || !indicatorsMatchSelection || indicatorState.status !== "ready" || indicatorState.data.enmascarado}
              >
                {exportingReport ? "Preparando PDF…" : "Descargar reporte en PDF"}
              </button>
              {reportError && <p className="indicator-message indicator-error" role="alert">{reportError}</p>}
              {indicatorState.status === "loading" && <p className="indicator-message">Preparando el reporte…</p>}
              {indicatorState.status === "error" && <p className="indicator-message">El reporte no está disponible porque no se pudieron consultar los indicadores.</p>}
              {indicatorState.status === "ready" && indicatorState.data.enmascarado && (
                <p className="indicator-message">El reporte estará disponible con al menos 5 respuestas.</p>
              )}
              {indicatorState.status === "ready" && !indicatorState.data.enmascarado && (
                <>
                  <p className="indicator-message">KPI observados: {indicatorState.data.total_respuestas} respuestas y promedio general {indicatorState.data.promedio_general?.toFixed(2) ?? "—"}/5. Una puntuación mayor indica una percepción más favorable.</p>
                  <p className="indicator-message">Prioridades relativas: dimensiones con los promedios más bajos de este mes. Estos indicadores miden percepciones, no desempeño clínico; las sugerencias no son diagnósticos ni prueban causas. Contrástalas con el equipo.</p>
                  <ul className="report-priorities">
                    {reportPriorities(indicatorState.data).map((item) => (
                      <li key={item.dimension}>
                        <strong>{item.dimension}: {item.promedio.toFixed(2)}/5</strong>
                        <span>{item.suggestion}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="indicator-message">Dar seguimiento a estos promedios en meses posteriores; compara solo encuestas con preguntas equivalentes. Las respuestas tardías pueden actualizar el reporte.</p>
                </>
              )}
            </section>
          </section>
          )}

          <div className="bottom-grid">
            {sessionUser.rol === "staff" && (<section className="panel survey-panel" id="encuestas">
              <div className="panel-heading">
                <div><span className="panel-kicker">PARTICIPA</span><h2>Encuestas para ti</h2></div>
              </div>
              <article className="survey-item survey-item-wellbeing">
                <div className="survey-symbol">✳</div>
                <div className="survey-info">
                  {sessionUser.debe_cambiar_password ? (
                    <p>Actualiza tu contraseña para consultar las encuestas.</p>
                  ) : currentSurvey.status === "loading" ? (
                    <p role="status">Cargando encuesta del mes…</p>
                  ) : currentSurvey.status === "empty" ? (
                    <><h3>Encuesta del mes</h3><p>No hay una encuesta creada para este mes.</p></>
                  ) : currentSurvey.status === "error" ? (
                    <><h3>Encuesta del mes</h3><p role="alert">{currentSurvey.message}</p></>
                  ) : (
                    <>
                      <div className="survey-title-row">
                        <h3>{currentSurvey.survey.titulo}</h3>
                        <span className="live-tag"><i /> {currentSurvey.survey.estado === "abierta" ? "DISPONIBLE" : "CERRADA"}</span>
                      </div>
                      <p>{currentSurvey.survey.descripcion}</p>
                      <div className="survey-meta"><span>◉ Respuestas sin identidad</span><span className="deadline">Escala 1–5</span></div>
                    </>
                  )}
                </div>
                <a className="round-arrow" href={currentSurvey.status === "ready" ? `/encuestas?encuesta=${encodeURIComponent(currentSurvey.survey.id)}` : "/encuestas"} aria-label="Ver encuestas mensuales">↗</a>
              </article>
              <article className="survey-item survey-item-team second-survey">
                <div className="survey-symbol blue-symbol">☼</div>
                <div className="survey-info">
                  <div className="survey-title-row">
                    <h3>{teamSurvey.status === "ready" && teamSurvey.survey.tipo === "equipo" ? teamSurvey.survey.titulo : "Clima de equipo"}</h3>
                    {teamSurvey.status === "ready" && <span className="upcoming-tag">{teamSurvey.survey.estado !== "abierta" ? "CERRADA" : teamSurvey.survey.tipo === "bienestar" ? "INTEGRADA" : "DISPONIBLE"}</span>}
                  </div>
                  {sessionUser.debe_cambiar_password ? <p>Actualiza tu contraseña para consultar las encuestas.</p>
                    : teamSurvey.status === "loading" ? <p role="status">Cargando encuesta…</p>
                      : teamSurvey.status === "empty" ? <p>No hay una encuesta de clima de equipo para este mes.</p>
                        : teamSurvey.status === "error" ? <p role="alert">{teamSurvey.message}</p>
                          : <p>{teamSurvey.survey.tipo === "bienestar" ? "Incluida en la encuesta de bienestar." : teamSurvey.survey.descripcion}</p>}
                </div>
                {teamSurvey.status === "ready" && <a className="round-arrow" href={`/encuestas?encuesta=${encodeURIComponent(teamSurvey.survey.id)}`} aria-label="Ver encuesta de clima de equipo">↗</a>}
              </article>
            </section>)}

            <section className="panel privacy-panel" id="privacidad">
              <div className="panel-heading">
                <div><span className="panel-kicker">CONFIDENCIALIDAD</span><h2>Privacidad primero</h2></div>
                <span className="lock-icon">⌑</span>
              </div>
              <div className="privacy-visual">
                <div className="privacy-ring"><div className="ring-inner"><span>✓</span><strong>N ≥ 5</strong><small>RESPUESTAS</small></div></div>
                <div className="privacy-copy"><strong>Respuestas sin identidad</strong><p>La participación se registra por separado. Los envíos históricos pueden incluir respuestas repetidas; no se garantiza anonimato absoluto frente a acceso técnico.</p></div>
              </div>
              <div className="privacy-rule">
                <span className="rule-check">✓</span>
                <span><strong>Umbral de respuestas</strong><small>Los resultados con menos de {PRIVACY_MINIMUM_SAMPLE} respuestas se mantienen ocultos.</small></span>
                <span className="rule-value">N ≥ {PRIVACY_MINIMUM_SAMPLE}</span>
              </div>
            </section>
          </div>

          <footer className="page-footer"><span>HospitaPulse <b>·</b> Cuidar a quienes cuidan.</span></footer>
        </div>
      </section>
      {visibleNavigation.length > 0 && (
        <nav className="mobile-nav" aria-label="Navegación móvil">
          {visibleNavigation.map((item) => (
            <a href={item.href} className={pathname === item.href ? "active" : ""} key={item.label}>
              <span aria-hidden="true">{item.icon}</span><small>{item.label}</small>
            </a>
          ))}
        </nav>
      )}
    </main>
  );
}
