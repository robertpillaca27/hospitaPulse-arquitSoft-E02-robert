import type { MonthlyIndicators } from "@/lib/api/indicators";

const dimensionSuggestions: Record<string, string> = {
  bienestar: "Revisar pausas y turnos con el equipo y facilitar acceso voluntario a apoyo profesional.",
  apoyo: "Establecer espacios de coordinación entre turnos y apoyo entre compañeros.",
  "comunicación": "Acordar canales claros de información y reuniones breves de seguimiento.",
  reconocimiento: "Crear prácticas periódicas de reconocimiento del trabajo y los logros del equipo.",
  "carga laboral": "Revisar la distribución de tareas y turnos y acordar ajustes con el personal.",
};

export function reportPriorities(indicators: MonthlyIndicators) {
  return [...indicators.dimensiones]
    .sort((a, b) => a.promedio - b.promedio)
    .slice(0, 3)
    .map((item) => ({
      ...item,
      suggestion: dimensionSuggestions[item.dimension]
        ?? "Revisar con el equipo las preguntas de esta dimensión y acordar acciones concretas.",
    }));
}

export async function createMonthlyReport(
  indicators: MonthlyIndicators,
  periodLabel: string,
  surveyLabel: string,
) {
  if (indicators.enmascarado || indicators.total_respuestas === null || indicators.total_respuestas < 5 || indicators.promedio_general === null) {
    throw new Error("El reporte requiere al menos 5 respuestas.");
  }
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  const margin = 17;
  const contentWidth = width - margin * 2;
  const bottom = height - 19;
  const generated = new Intl.DateTimeFormat("es-PE", {
    dateStyle: "long", timeStyle: "short", timeZone: "America/Lima",
  }).format(new Date());
  let y = 0;

  function header() {
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, width, height, "F");
    pdf.setFillColor(16, 75, 65);
    pdf.rect(0, 0, width, 43, "F");
    pdf.setFillColor(91, 187, 153);
    pdf.rect(0, 43, width, 1.5, "F");
    pdf.roundedRect(margin, 9, 12, 12, 2, 2, "F");
    pdf.setFillColor(255, 255, 255);
    pdf.rect(margin + 5, 11.5, 2, 7, "F");
    pdf.rect(margin + 2.5, 14, 7, 2, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.text("HospitaPulse", margin + 16, 16);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.text("BIENESTAR Y CLIMA ORGANIZACIONAL", margin + 16, 21);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);
    pdf.text("Reporte mensual de indicadores", margin, 33);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.text("INFORME DE PERCEPCIÓN | NO CLÍNICO", margin, 39);
    y = 53;
  }

  function ensureSpace(space: number) {
    if (y + space > bottom) {
      pdf.addPage();
      header();
    }
  }

  function section(title: string) {
    ensureSpace(32);
    pdf.setFillColor(51, 142, 113);
    pdf.roundedRect(margin, y - 3.5, 2, 6, 1, 1, "F");
    pdf.setTextColor(25, 77, 65);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text(title, margin + 5, y + 1);
    y += 9;
  }

  function paragraph(text: string) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(72, 91, 82);
    const lines: string[] = pdf.splitTextToSize(text, contentWidth);
    if (lines.length * 5 + 3 <= bottom - 53) ensureSpace(lines.length * 5 + 3);
    for (const line of lines) {
      ensureSpace(5);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(72, 91, 82);
      pdf.text(line, margin, y);
      y += 5;
    }
    y += 3;
  }

  header();
  pdf.setFillColor(240, 247, 243);
  pdf.roundedRect(margin, y - 3, contentWidth, 24, 3, 3, "F");
  pdf.setTextColor(28, 73, 62);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text(`Periodo: ${periodLabel}`, margin + 5, y + 3);
  pdf.text(`Encuesta: ${surveyLabel}`, margin + 5, y + 9);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(`Generado: ${generated} (hora de Lima)`, margin + 5, y + 16);
  y += 30;

  section("Indicadores principales");
  ensureSpace(32);
  const cardGap = 4;
  const cardWidth = (contentWidth - cardGap * 2) / 3;
  const cards = [
    { label: "RESPUESTAS RECIBIDAS", value: String(indicators.total_respuestas), detail: "Envíos registrados" },
    { label: "PROMEDIO GENERAL", value: `${indicators.promedio_general.toFixed(2)}/5`, detail: "Escala de 1 a 5" },
    { label: "DIMENSIONES", value: String(indicators.dimensiones.length), detail: "Con resultados" },
  ];
  cards.forEach((card, index) => {
    const x = margin + index * (cardWidth + cardGap);
    pdf.setFillColor(244, 249, 246);
    pdf.setDrawColor(219, 234, 224);
    pdf.roundedRect(x, y, cardWidth, 25, 2.5, 2.5, "FD");
    pdf.setTextColor(89, 113, 101);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.text(card.label, x + 4, y + 6);
    pdf.setTextColor(22, 94, 72);
    pdf.setFontSize(16);
    pdf.text(card.value, x + 4, y + 15);
    pdf.setTextColor(101, 120, 110);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text(card.detail, x + 4, y + 21);
  });
  y += 33;

  section("Promedios por dimensión");
  for (const item of indicators.dimensiones) {
    ensureSpace(11);
    pdf.setTextColor(53, 77, 65);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.text(item.dimension, margin, y);
    pdf.text(`${item.promedio.toFixed(2)}/5`, width - margin, y, { align: "right" });
    pdf.setFillColor(229, 239, 232);
    pdf.roundedRect(margin, y + 2, contentWidth, 2.5, 1, 1, "F");
    pdf.setFillColor(69, 157, 121);
    pdf.roundedRect(margin, y + 2, contentWidth * Math.min(1, Math.max(0, item.promedio / 5)), 2.5, 1, 1, "F");
    y += 11;
  }
  y += 2;
  section("Prioridades relativas y recomendaciones");
  for (const item of reportPriorities(indicators)) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    const lines: string[] = pdf.splitTextToSize(item.suggestion, contentWidth - 12);
    const cardHeight = 13 + lines.length * 5;
    ensureSpace(cardHeight + 4);
    pdf.setFillColor(242, 248, 244);
    pdf.roundedRect(margin, y - 3, contentWidth, cardHeight, 2, 2, "F");
    pdf.setTextColor(31, 98, 76);
    pdf.setFont("helvetica", "bold");
    pdf.text(`${item.dimension}: ${item.promedio.toFixed(2)}/5`, margin + 5, y + 3);
    pdf.setTextColor(68, 87, 77);
    pdf.setFont("helvetica", "normal");
    lines.forEach((line, index) => pdf.text(line, margin + 5, y + 9 + index * 5));
    y += cardHeight + 2;
  }
  section("Interpretación y seguimiento");
  paragraph("Una puntuación mayor indica una percepción más favorable. Las prioridades son las dimensiones con los promedios más bajos. Los indicadores miden percepciones, no desempeño clínico; las sugerencias no son diagnósticos ni prueban causas. Contrástalas con el equipo.");
  paragraph("Los envíos históricos pueden incluir respuestas repetidas. Las respuestas no representan necesariamente a personas distintas y los resultados pueden estar sesgados; el umbral de 5 respuestas no garantiza anonimato.");
  paragraph("Dar seguimiento a estos promedios en meses posteriores; compara solo encuestas con preguntas equivalentes. Las respuestas tardías pueden actualizar el reporte.");
  for (let page = 1; page <= pdf.getNumberOfPages(); page++) {
    pdf.setPage(page);
    pdf.setDrawColor(220, 232, 224);
    pdf.line(margin, height - 13, width - margin, height - 13);
    pdf.setTextColor(104, 124, 112);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text("HospitaPulse | Reporte agregado de uso administrativo", margin, height - 8);
    pdf.text(`${page} / ${pdf.getNumberOfPages()}`, width - margin, height - 8, { align: "right" });
  }
  return pdf;
}
