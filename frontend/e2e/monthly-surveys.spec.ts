import { expect, test, type Locator, type Page } from "@playwright/test";

const surveys = [
  {
    id: "survey-2026", anio: 2026, mes: 11, tipo: "bienestar", titulo: "Encuesta noviembre",
    descripcion: "Encuesta mensual", estado: "abierta", disponible: true,
    preguntas: [{ id: "question-1", orden: 1, dimension: "bienestar", texto: "Me siento bien", invertida: false, grupo: "bienestar" }],
  },
  {
    id: "survey-2024", anio: 2024, mes: 3, tipo: "bienestar", titulo: "Encuesta marzo",
    descripcion: "Encuesta anterior", estado: "abierta", disponible: true,
    preguntas: [{ id: "question-2", orden: 1, dimension: "apoyo", texto: "Recibo apoyo", invertida: false, grupo: "bienestar" }],
  },
];

async function mobileTap(page: Page, target: Locator) {
  await target.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
  // Mobile Chromium can offset the visual viewport from layout coordinates.
  const point = await target.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    if (!element.contains(document.elementFromPoint(x, y))) throw new Error("El elemento está cubierto");
    return { x: x - (window.visualViewport?.offsetLeft ?? 0), y: y - (window.visualViewport?.offsetTop ?? 0) };
  });
  await page.touchscreen.tap(point.x, point.y);
}

async function mockApi(page: Page, role: "admin" | "staff", includeCurrent = false, teamClosed = false, teamMasked = false) {
  let mode = "automatico";
  let format = "independiente";
  let answered = false;
  let items = includeCurrent ? [
    { ...surveys[0], id: "wellbeing-dec", mes: 12, titulo: "Pulso de bienestar · Diciembre 2026" },
    { ...surveys[0], id: "team-dec", mes: 12, tipo: "equipo", estado: teamClosed ? "cerrada" : "abierta", titulo: "Clima de equipo · Diciembre 2026", preguntas: [{ ...surveys[0].preguntas[0], grupo: "equipo" }] },
    ...surveys,
  ] : [...surveys];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "Access-Control-Allow-Origin": new URL(page.url() === "about:blank" ? "http://127.0.0.1:3000" : page.url()).origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "content-type",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    let body: unknown;
    switch (url.pathname) {
      case "/api/v1/auth/me":
        body = { id: "user-1", username: "test", nombre_completo: "Usuario", email: "test@example.com", rol: role, activo: true, debe_cambiar_password: false, email_respaldo: null, tiene_foto: false };
        break;
      case "/api/v1/branding":
        body = { nombre: "HospitaPulse", tiene_logo: false };
        break;
      case "/api/v1/health":
        body = { status: "ok", service: "hospitaPulse-api" };
        break;
      case "/api/v1/encuestas/lista":
        body = items;
        break;
      case "/api/v1/encuestas/actual":
        body = { ...items[0], anio: 2026, mes: 12, titulo: "Pulso de bienestar · Diciembre 2026" };
        break;
      case "/api/v1/encuestas/gestion":
        if (request.method() === "POST") {
          const created = {
            id: "survey-new", anio: 2027, mes: 1, tipo: "bienestar", titulo: "Encuesta nueva",
            descripcion: "Descripción", estado: "abierta", disponible: true,
            preguntas: [{ id: "question-new", orden: 1, dimension: "bienestar", texto: "Pregunta negativa", invertida: true, grupo: "bienestar" }],
          };
          items = [created, ...items];
          body = created;
        } else {
          body = items;
        }
        break;
      case "/api/v1/encuestas/survey-2024/respuestas":
        if (answered) {
          await route.fulfill({ status: 409, headers, json: { detail: "Ya respondiste esta encuesta." } });
          return;
        }
        answered = true;
        body = { status: "accepted", mensaje: "Respuesta registrada.", anonima: true };
        break;
      case "/api/v1/encuestas/configuracion":
        if (request.method() === "PUT") {
          mode = request.postDataJSON().modo;
          format = request.postDataJSON().formato_clima;
        }
        body = { modo: mode, formato_clima: format };
        break;
      case "/api/v1/encuestas/indicadores":
        body = teamMasked && url.searchParams.get("tipo") === "equipo"
          ? { anio: Number(url.searchParams.get("anio")), mes: Number(url.searchParams.get("mes")), enmascarado: true, total_respuestas: null, promedio_general: null, dimensiones: [] }
          : { anio: Number(url.searchParams.get("anio")), mes: Number(url.searchParams.get("mes")), enmascarado: false, total_respuestas: 8, promedio_general: 3.2, dimensiones: [{ dimension: "bienestar", promedio: 2.4 }, { dimension: "apoyo", promedio: 4.0 }] };
        break;
      default:
        await route.fulfill({ status: 404, headers, json: { detail: "No encontrado" } });
        return;
    }
    await route.fulfill({ headers, json: body });
  });
}

test("staff dashboard shows the actual current month's survey", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-01T18:00:00Z"));
  await mockApi(page, "staff", true);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pulso de bienestar · Diciembre 2026" })).toBeVisible();
  await expect(page.getByText("PULSO DE BIENESTAR · DICIEMBRE DE 2026")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver encuestas mensuales" })).toBeVisible();
  const teamLink = page.getByRole("link", { name: "Ver encuesta de clima de equipo" });
  await mobileTap(page, teamLink);
  await expect(page.getByRole("heading", { name: "Clima de equipo · Diciembre 2026" })).toBeVisible();
});

test("admin downloads the selected report and cannot export masked results", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-01T18:00:00Z"));
  await mockApi(page, "admin", true, false, true);
  await page.goto("/");
  await page.getByLabel("Periodo de indicadores").selectOption("2024-03");
  const button = page.getByRole("button", { name: "Descargar reporte en PDF" });
  await expect(button).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent("download"), mobileTap(page, button)]);
  expect(download.suggestedFilename()).toBe("reporte-2024-03-bienestar.pdf");
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const content = Buffer.concat(chunks).toString("latin1");
  expect(content).toContain("%PDF-");
  expect(content).toContain("marzo de 2024");
  expect(content).toContain("RESPUESTAS RECIBIDAS");
  expect(content).toContain("(8) Tj");
  expect(content).toContain("Revisar pausas y turnos");
  await page.getByLabel("Periodo de indicadores").selectOption("2026-12");
  await page.getByLabel("Tipo de encuesta para indicadores").selectOption("equipo");
  await expect(page.getByText("El reporte estará disponible con al menos 5 respuestas.")).toBeVisible();
  await expect(button).toBeDisabled();
});

test("a closed team survey is not shown as available", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-01T18:00:00Z"));
  await mockApi(page, "staff", true, true);
  await page.goto("/");
  const teamCard = page.locator("article").filter({ has: page.getByRole("heading", { name: "Clima de equipo · Diciembre 2026" }) });
  await expect(teamCard.getByText("CERRADA")).toBeVisible();
  await expect(teamCard.getByText("DISPONIBLE")).toHaveCount(0);
});

test("staff can view a survey but receives a message when submitting twice", async ({ page }) => {
  await mockApi(page, "staff");
  await page.goto("/encuestas");
  await expect(page.getByRole("heading", { name: "Encuesta noviembre" })).toBeVisible();
  await page.getByLabel("Encuesta por mes").selectOption("survey-2024");
  await expect(page.getByRole("heading", { name: "Encuesta marzo" })).toBeVisible();
  await page.getByRole("radio").last().check();
  await page.getByRole("button", { name: /Enviar respuesta/ }).click();
  await expect(page.getByRole("heading", { name: "¡Gracias por participar!" })).toBeVisible();
  await page.getByRole("button", { name: "Ver encuesta" }).click();
  await expect(page.getByRole("radio").last()).not.toBeChecked();
  await page.getByRole("radio").first().check();
  const secondRequest = page.waitForRequest((request) => request.url().includes("/survey-2024/respuestas") && request.method() === "POST");
  await page.getByRole("button", { name: /Enviar respuesta/ }).click();
  expect((await secondRequest).postDataJSON().respuestas[0].valor).toBe(1);
  await expect(page.getByRole("alert").filter({ hasText: "Ya respondiste esta encuesta." })).toBeVisible();
  await page.getByLabel("Encuesta por mes").selectOption("survey-2026");
  await page.getByLabel("Encuesta por mes").selectOption("survey-2024");
  await expect(page.getByText("Ya respondiste esta encuesta.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Enviar respuesta/ })).toBeVisible();
});

test("admin sees monthly report and can select manual creation", async ({ page }) => {
  await mockApi(page, "admin");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Reporte del mes" })).toBeVisible();
  await expect(page.getByText(/Prioridades relativas/)).toBeVisible();
  await expect(page.getByText(/bienestar: 2.40\/5/)).toBeVisible();
  await page.getByLabel("Periodo de indicadores").selectOption("2024-03");
  await expect(page.getByText(/8 respuestas y promedio general 3.20\/5/)).toBeVisible();
  await page.goto("/gestion-encuestas");
  await page.getByLabel("Modo").selectOption("manual");
  await page.getByRole("button", { name: "Guardar modo" }).click();
  await expect(page.getByRole("heading", { name: "Crear encuesta manual" })).toBeVisible();
  await expect(page.getByText("Una respuesta alta indica una situación desfavorable")).toBeVisible();
  await page.getByLabel("Mes", { exact: true }).fill("2027-01");
  await page.getByLabel("Título", { exact: true }).fill("Encuesta nueva");
  await page.getByLabel("Descripción", { exact: true }).fill("Descripción");
  await page.getByLabel("Enunciado", { exact: true }).fill("Pregunta negativa");
  await page.getByLabel("Una respuesta alta indica una situación desfavorable").check();
  const request = page.waitForRequest((item) => item.url().includes("/encuestas/gestion") && item.method() === "POST");
  await page.getByRole("button", { name: "Crear encuesta" }).click();
  expect((await request).postDataJSON()).toMatchObject({
    anio: 2027, mes: 1, preguntas: [{ dimension: "bienestar", texto: "Pregunta negativa", invertida: true }],
  });
  await expect(page.getByText(/Encuesta creada/)).toBeVisible();
});
