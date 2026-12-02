"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import {
  createSurvey,
  fetchAdminSurveys,
  fetchSurveyMode,
  setSurveyMode,
  type ManualSurvey,
  type MonthlySurvey,
  type SurveyDimension,
  type SurveyFormat,
  type SurveyMode,
  type SurveyType,
} from "@/lib/api/surveys";
import { getCurrentSession } from "@/lib/api/personnel";

const dimensions: SurveyDimension[] = ["bienestar", "apoyo", "comunicación", "reconocimiento", "carga laboral"];
type DraftQuestion = ManualSurvey["preguntas"][number];

export default function GestionEncuestasPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [mode, setMode] = useState<SurveyMode>("automatico");
  const [savedMode, setSavedMode] = useState<SurveyMode>("automatico");
  const [format, setFormat] = useState<SurveyFormat>("independiente");
  const [savedFormat, setSavedFormat] = useState<SurveyFormat>("independiente");
  const [kind, setKind] = useState<SurveyType>("bienestar");
  const [surveys, setSurveys] = useState<MonthlySurvey[]>([]);
  const [period, setPeriod] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questions, setQuestions] = useState<DraftQuestion[]>([
    { dimension: "bienestar", texto: "", invertida: false, grupo: "bienestar" },
  ]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const user = await getCurrentSession();
        if (user.rol !== "admin" || user.debe_cambiar_password) {
          throw new Error("Solo un administrador con contraseña actualizada puede gestionar encuestas.");
        }
        const [settings, items] = await Promise.all([
          fetchSurveyMode(controller.signal), fetchAdminSurveys(controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setMode(settings.modo);
        setSavedMode(settings.modo);
        setFormat(settings.formato_clima);
        setSavedFormat(settings.formato_clima);
        setSurveys(items);
        setAuthorized(true);
      } catch (reason: unknown) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "No se pudo cargar la gestión.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function saveMode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      const settings = await setSurveyMode({ modo: mode, formato_clima: format });
      setSavedMode(settings.modo);
      if (settings.formato_clima !== savedFormat) {
        setKind("bienestar");
        setQuestions([{ dimension: "bienestar", texto: "", invertida: false, grupo: "bienestar" }]);
      }
      setSavedFormat(settings.formato_clima);
      setSurveys(await fetchAdminSurveys());
      setNotice("Modo de creación actualizado.");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "No se pudo cambiar el modo.");
    } finally {
      setWorking(false);
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const [year, month] = period.split("-").map(Number);
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      await createSurvey({
        anio: year, mes: month, tipo: kind, titulo: title, descripcion: description, preguntas: questions,
      });
      setSurveys(await fetchAdminSurveys());
      setTitle("");
      setDescription("");
      setQuestions([{ dimension: "bienestar", texto: "", invertida: false, grupo: kind }]);
      setNotice("Encuesta creada. No se puede reemplazar una encuesta ya existente del mismo tipo y mes.");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "No se pudo crear la encuesta.");
    } finally {
      setWorking(false);
    }
  }

  function updateQuestion(index: number, patch: Partial<DraftQuestion>) {
    setQuestions((current) => current.map((question, itemIndex) => (
      index === itemIndex ? { ...question, ...patch } : question
    )));
  }

  return (
    <main className="personnel-page">
      <header className="personnel-header">
        <Link className="survey-back-link" href="/">← Volver al resumen</Link>
        <strong>HospitaPulse</strong>
      </header>
      <section className="personnel-content survey-management">
        <div className="personnel-title-row">
          <div><h1>Gestión de encuestas</h1><p>Configura la creación y revisa las encuestas por mes.</p></div>
        </div>
        {loading && <p role="status">Cargando gestión de encuestas…</p>}
        {error && <p className="personnel-error" role="alert">{error}</p>}
        {notice && <p className="survey-success-message" role="status">{notice}</p>}
        {!loading && authorized && (
          <>
            <form className="personnel-card personnel-create" onSubmit={saveMode}>
              <h2>Modo de creación</h2>
              <label>Modo
                <select value={mode} disabled={working} onChange={(event) => {
                  if (event.target.value === "automatico" || event.target.value === "manual") setMode(event.target.value);
                }}>
                  <option value="automatico">Automático mensual</option>
                  <option value="manual">Manual</option>
                </select>
              </label>
              <label>Clima de equipo
                <select value={format} disabled={working} onChange={(event) => {
                  if (event.target.value === "independiente" || event.target.value === "integrada") setFormat(event.target.value);
                }}>
                  <option value="independiente">Encuesta independiente</option>
                  <option value="integrada">Integrada con bienestar</option>
                </select>
              </label>
              <p>En automático se copian las últimas preguntas aprobadas de cada tema y se recuperan meses pendientes. En manual el administrador crea las encuestas. El formato nuevo se aplica a encuestas todavía no creadas; no modifica respuestas ni encuestas existentes.</p>
              <p>Al cambiar el formato se reinicia el borrador de creación de esta página.</p>
              <button className="personnel-primary-button" type="submit" disabled={working || (mode === savedMode && format === savedFormat)}>Guardar modo</button>
            </form>

              <form className="personnel-card personnel-create" onSubmit={handleCreate}>
                <h2>Crear encuesta manual</h2>
                <p>{savedMode === "automatico" ? "Programa un mes futuro con preguntas propias; servirán como plantilla para los meses siguientes." : "Crea una encuesta para un periodo. Las preguntas servirán de referencia para la próxima creación automática."} Solo puede existir una encuesta por tipo y mes. Las futuras se habilitan al llegar su periodo.</p>
                {savedFormat === "independiente" && (
                  <label>Tipo de encuesta
                    <select value={kind} onChange={(event) => {
                      if (event.target.value !== "bienestar" && event.target.value !== "equipo") return;
                      const nextKind = event.target.value;
                      setKind(nextKind);
                      setQuestions((current) => current.map((question) => ({ ...question, grupo: nextKind })));
                    }}>
                      <option value="bienestar">Bienestar</option>
                      <option value="equipo">Clima de equipo</option>
                    </select>
                  </label>
                )}
                <label>Mes<input type="month" value={period} min="2000-01" max="2100-12" onChange={(event) => setPeriod(event.target.value)} required /></label>
                <label>Título<input value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} required /></label>
                <label>Descripción<input value={description} maxLength={500} onChange={(event) => setDescription(event.target.value)} required /></label>
                <h3>Preguntas</h3>
                <p>Indica si una pregunta está redactada negativamente para que el indicador invierta su puntuación.</p>
                {questions.map((question, index) => (
                  <fieldset className="survey-draft-question" key={index}>
                    <legend>Pregunta {index + 1}</legend>
                    {savedFormat === "integrada" && (
                      <label>Tema
                        <select value={question.grupo} onChange={(event) => {
                          if (event.target.value === "bienestar" || event.target.value === "equipo") updateQuestion(index, { grupo: event.target.value });
                        }}>
                          <option value="bienestar">Bienestar</option>
                          <option value="equipo">Clima de equipo</option>
                        </select>
                      </label>
                    )}
                    <label>Dimensión
                      <select value={question.dimension} onChange={(event) => {
                        const selected = dimensions.find((item) => item === event.target.value);
                        if (selected) updateQuestion(index, { dimension: selected });
                      }}>
                        {dimensions.map((dimension) => <option value={dimension} key={dimension}>{dimension}</option>)}
                      </select>
                    </label>
                    <label>Enunciado<input value={question.texto} maxLength={300} onChange={(event) => updateQuestion(index, { texto: event.target.value })} required /></label>
                    <label className="survey-inverted-option">
                      <input type="checkbox" checked={question.invertida} onChange={(event) => updateQuestion(index, { invertida: event.target.checked })} />
                      Una respuesta alta indica una situación desfavorable
                    </label>
                    {questions.length > 1 && <button className="secondary-action-button" type="button" onClick={() => setQuestions((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Quitar pregunta</button>}
                  </fieldset>
                ))}
                <button className="secondary-action-button" type="button" disabled={questions.length >= 30} onClick={() => setQuestions((current) => [...current, { dimension: "bienestar", texto: "", invertida: false, grupo: kind }])}>Añadir pregunta</button>
                <button className="personnel-primary-button" type="submit" disabled={working}>Crear encuesta</button>
              </form>

            <section className="personnel-card">
              <h2>Encuestas creadas</h2>
              {surveys.length === 0 ? <p>Todavía no hay encuestas.</p> : (
                <ul className="survey-management-list">
                  {surveys.map((survey) => <li key={survey.id}><strong>{survey.titulo}</strong><span>{String(survey.mes).padStart(2, "0")}/{survey.anio} · {survey.tipo === "equipo" ? "Clima de equipo" : survey.preguntas.some((question) => question.grupo === "equipo") ? "Integrada" : "Bienestar"} · {survey.preguntas.length} preguntas</span></li>)}
                </ul>
              )}
            </section>
          </>
        )}
      </section>
    </main>
  );
}
