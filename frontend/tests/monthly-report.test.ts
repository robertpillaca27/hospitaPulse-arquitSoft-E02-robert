import { describe, expect, it } from "vitest";

import type { MonthlyIndicators } from "../src/lib/api/indicators";
import { createMonthlyReport } from "../src/lib/monthly-report";

const indicators: MonthlyIndicators = {
  anio: 2026,
  mes: 12,
  enmascarado: false,
  total_respuestas: 8,
  promedio_general: 3.2,
  dimensiones: [
    { dimension: "comunicación", promedio: 2.4 },
    { dimension: "apoyo", promedio: 4 },
    { dimension: "bienestar", promedio: 3 },
    { dimension: "reconocimiento", promedio: 4.5 },
  ],
};

describe("reporte mensual PDF", () => {
  it("includes the selected period, KPIs, all dimensions and priority recommendations", async () => {
    const pdf = await createMonthlyReport(indicators, "diciembre de 2026", "Clima de equipo");
    const content = pdf.output();
    expect(content).toContain("%PDF-");
    expect(content).toContain("diciembre de 2026");
    expect(content).toContain("Clima de equipo");
    expect(content).toContain("RESPUESTAS RECIBIDAS");
    expect(content).toContain("(8) Tj");
    expect(content).toContain("3.20/5");
    expect(content).toContain("comunicación: 2.40/5");
    expect(content).toContain("reconocimiento");
    expect(content).toContain("4.50/5");
    expect(content).toContain("Acordar canales claros de información");
    expect(content).toContain("Los envíos históricos pueden incluir respuestas repetidas.");
  });

  it("rejects masked or under-threshold results", async () => {
    await expect(createMonthlyReport({ ...indicators, enmascarado: true }, "diciembre", "Bienestar")).rejects.toThrow();
    await expect(createMonthlyReport({ ...indicators, total_respuestas: 4 }, "diciembre", "Bienestar")).rejects.toThrow();
  });

  it("paginates without dropping dimensions", async () => {
    const many = { ...indicators, dimensiones: Array.from({ length: 60 }, (_, i) => ({ dimension: `dimension-${i}`, promedio: 3 })) };
    const pdf = await createMonthlyReport(many, "diciembre", "Bienestar");
    expect(pdf.getNumberOfPages()).toBeGreaterThan(1);
    expect(pdf.output()).toContain("dimension-59");
  });
});
