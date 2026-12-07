/**
 * Buscador de personas → posición en el árbol (fase 1 del buscador de skills).
 *
 * SOLO contra una instancia QA aislada con datos sintéticos
 * (backend-localizacion/test/qa/person-locations/README.md). Exige las URLs
 * explícitas y se niega a correr contra los puertos de la versión robusta,
 * que apunta a producción.
 *
 *   SMOKE_FRONTEND_URL=http://localhost:5187 SMOKE_API_BASE_URL=http://localhost:3063 \
 *     npx playwright test e2e/localizar-persona-arbol.spec.ts
 */
import { expect, test, type Page, type Request } from "@playwright/test";
import { qaNodeKeys } from "./qa-node-keys";

const FRONTEND = process.env.SMOKE_FRONTEND_URL?.trim() ?? "";
const API = process.env.SMOKE_API_BASE_URL?.trim() ?? "";
const QA_EMAIL = "qa_sintetico_directora@cun.edu.co";
const FORBIDDEN_PORTS = [":5173", ":5174", ":3000", ":3001"];
/** Claves de nodo y relationId leídos de la base QA (los ids cambian al rearmarla). */
const keys = qaNodeKeys(API, QA_EMAIL);

/** URL de la página de equipo de `bossId` con su posición exacta. */
const teamUrl = (bossId: string, relationId: string) =>
  new RegExp(`/org/team/${bossId}\\?relationId=${relationId}(&|$)`);

test.skip(
  !FRONTEND ||
    !API ||
    FORBIDDEN_PORTS.some((p) => FRONTEND.includes(p) || API.includes(p)),
  "Requiere SMOKE_FRONTEND_URL y SMOKE_API_BASE_URL de una instancia QA aislada.",
);

const highlighted = (page: Page, nodeKey: string) =>
  page.locator(
    `[data-org-node-key="${nodeKey}"][data-reveal-highlight="true"]`,
  );
const detail = (page: Page) =>
  page.locator('aside[aria-label="Ficha técnica de la persona"]');

async function login(page: Page) {
  const res = await fetch(`${API}/api/auth/dev-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: QA_EMAIL }),
  });
  expect(res.ok, "dev-login de la base QA").toBe(true);
  const { accessToken, user } = (await res.json()) as {
    accessToken: string;
    user: unknown;
  };
  await page.goto(`${FRONTEND}/`);
  await page.evaluate(
    ({ accessToken, user }) => {
      sessionStorage.clear();
      sessionStorage.setItem("organigrama.accessToken", accessToken);
      sessionStorage.setItem("organigrama.authUser", JSON.stringify(user));
    },
    { accessToken, user },
  );
}

async function openMain(page: Page) {
  await page.goto(`${FRONTEND}/org`);
  await expect(page.locator(".org-map-flow")).toBeVisible();
  await expect(page.locator('[data-org-node-key="1144"]')).toBeVisible();
}

/** Busca por nombre y elige el resultado exacto. */
async function search(page: Page, name: string) {
  const input = page.locator('input[type="search"]').first();
  await input.fill(name);
  await page.getByRole("button", { name: `Abrir ficha de ${name}`, exact: true }).click();
}

/**
 * El elemento queda dentro del lienzo visible (la cámara lo encuadró).
 * El encuadre es una animación (~2 s cuando antes se abre un hub): se espera a
 * que termine en vez de medir a mitad del movimiento.
 */
async function expectInsideCanvas(page: Page, nodeKey: string) {
  await expect
    .poll(
      async () => {
        const box = await page.locator(`[data-org-node-key="${nodeKey}"]`).first().boundingBox();
        const canvas = await page.locator(".org-map-flow").boundingBox();
        if (!box || !canvas) return "sin medidas";
        const inside =
          box.x >= canvas.x - 1 &&
          box.y >= canvas.y - 1 &&
          box.x + box.width <= canvas.x + canvas.width + 1 &&
          box.y + box.height <= canvas.y + canvas.height + 1;
        return inside ? "dentro" : `fuera: ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}`;
      },
      { timeout: 5000 },
    )
    .toBe("dentro");
}

function countRequests(page: Page, fragment: string) {
  const seen: string[] = [];
  const listener = (req: Request) => {
    if (req.url().includes(fragment)) seen.push(req.url());
  };
  page.on("request", listener);
  return { seen, stop: () => page.off("request", listener) };
}

test.describe("Localizar persona en el árbol", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page);
  });

  test("1 · nodo visible: la raíz se resalta y la ficha se abre", async ({ page }) => {
    await openMain(page);
    await search(page, "Raíz QA Sintética");
    await expect(highlighted(page, "1144")).toBeVisible();
    await expect(detail(page)).toContainText("Raíz QA Sintética");
    await expectInsideCanvas(page, "1144");
  });

  test("2 · rama contraída: abre la fila de la raíz", async ({ page }) => {
    const directora = await keys.node("900100");
    await openMain(page);
    await expect(page.locator(`[data-org-node-key="${directora}"]`)).toHaveCount(0);
    await search(page, "Directora QA Sintética");
    await expect(highlighted(page, directora)).toBeVisible();
    await expect(detail(page)).toContainText("Directora QA Sintética");
    await expectInsideCanvas(page, directora);
  });

  test("3 · rama no cargada: abre el hub y resalta la mini tarjeta (sin cargas repetidas)", async ({ page }) => {
    const [directora, fabrica] = [await keys.node("900100"), await keys.node("900145")];
    await openMain(page);
    const children = countRequests(page, "/api/org-chart/children/900100");
    await search(page, "Coordinador Fábrica QA");
    await expect(highlighted(page, fabrica)).toBeVisible();
    await expect(
      page.locator(`[data-org-node-key="${directora}"] [data-org-node-key="${fabrica}"]`),
    ).toHaveCount(1);
    await expectInsideCanvas(page, fabrica);
    children.stop();
    expect(children.seen.length).toBeLessThanOrEqual(1);
  });

  test("4 · otra coordinación y equipo de más de 15: lista virtualizada", async ({ page }) => {
    const [b2b, auxiliar] = [await keys.relation("900140"), await keys.node("900207")];
    await openMain(page);
    await search(page, "Auxiliar B2B QA Lista 07");
    await page.waitForURL(teamUrl("900140", b2b));
    await expect(highlighted(page, auxiliar)).toBeVisible();
    await expect(detail(page)).toContainText("Auxiliar B2B QA Lista 07");
    const card = await page.locator(`[data-org-node-key="${auxiliar}"]`).boundingBox();
    expect(card).toBeTruthy();
    expect(card!.y).toBeGreaterThan(0);
    expect(card!.y + card!.height).toBeLessThan(900);
  });

  test("5 · varias posiciones: selector y navegación a la elegida", async ({ page }) => {
    const [coordinadora, analista] = [
      await keys.relation("900102"),
      await keys.node("900120", "900102"),
    ];
    await openMain(page);
    await search(page, "Analista QA Dos Jefes");
    const chooser = page.getByRole("dialog", { name: /Posiciones de Analista QA Dos Jefes/ });
    await expect(chooser).toBeVisible();
    await expect(chooser.getByRole("button")).toHaveCount(3); // 2 posiciones + cerrar
    await expect(detail(page)).toContainText("Analista QA Dos Jefes");
    await chooser.getByRole("button", { name: /Coordinadora QA Dos/ }).click();
    await page.waitForURL(teamUrl("900102", coordinadora));
    await expect(highlighted(page, analista)).toBeVisible();
  });

  test("6 · sin ubicación: aviso y ficha abierta", async ({ page }) => {
    await openMain(page);
    await search(page, "Auxiliar QA Equipo Huérfano");
    await expect(page.getByText(/no tiene una posición vigente/)).toBeVisible();
    await expect(detail(page)).toContainText("Auxiliar QA Equipo Huérfano");
    await expect(page.locator('[data-reveal-highlight="true"]')).toHaveCount(0);
  });

  test("7 y 13 · ubicación no disponible o error de red: aviso con reintento", async ({ page }) => {
    const contenidos = await keys.node("900147");
    await openMain(page);
    await page.route("**/api/org-chart/person/900147/locations*", (route) =>
      route.fulfill({ status: 403, body: "{}" }),
    );
    await search(page, "Analista Contenidos QA Uno");
    await expect(page.getByRole("alert")).toContainText("No se pudo ubicar");
    await expect(detail(page)).toContainText("Analista Contenidos QA Uno");
    await page.unroute("**/api/org-chart/person/900147/locations*");
    await page.getByRole("button", { name: "Reintentar" }).click();
    await page.waitForURL(/\/org\/team\/900146/);
    await expect(highlighted(page, contenidos)).toBeVisible();
  });

  test("13 · respuesta incompleta: aviso, sin navegación", async ({ page }) => {
    await openMain(page);
    await page.route("**/api/org-chart/person/900103/locations*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ personId: "900103", status: "LOCATED", locations: [], truncated: false, rootPersonId: "1144" }),
      }),
    );
    await search(page, "Analista QA Uno");
    await expect(page.getByText(/No se encontró una posición visible/)).toBeVisible();
    expect(page.url()).toMatch(/\/org$/);
  });

  test("8 · búsquedas consecutivas en ramas distintas", async ({ page }) => {
    const [coordUno, analistaUno, lider, contenidos] = [
      await keys.relation("900101"),
      await keys.node("900103"),
      await keys.relation("900146"),
      await keys.node("900147"),
    ];
    await openMain(page);
    await search(page, "Analista QA Uno");
    await page.waitForURL(teamUrl("900101", coordUno));
    await expect(highlighted(page, analistaUno)).toBeVisible();
    await search(page, "Analista Contenidos QA Uno");
    await page.waitForURL(teamUrl("900146", lider));
    await expect(highlighted(page, contenidos)).toBeVisible();
    await expect(detail(page)).toContainText("Analista Contenidos QA Uno");
  });

  test("9 · una selección nueva cancela la anterior en curso", async ({ page }) => {
    const fabrica = await keys.node("900145");
    await openMain(page);
    await page.route("**/api/org-chart/person/900103/locations*", async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await search(page, "Analista QA Uno");
    await search(page, "Coordinador Fábrica QA");
    await expect(highlighted(page, fabrica)).toBeVisible();
    await page.waitForTimeout(2500);
    expect(page.url()).toMatch(/\/org$/);
    await expect(detail(page)).toContainText("Coordinador Fábrica QA");
  });

  test("10 · restauración: «Volver» sube por la jerarquía hasta el mapa", async ({ page }) => {
    const analistaUno = await keys.node("900103");
    await openMain(page);
    await search(page, "Analista QA Uno");
    await page.waitForURL(/\/org\/team\/900101/);
    await expect(highlighted(page, analistaUno)).toBeVisible();
    await page.getByRole("button", { name: "Volver" }).click();
    await page.waitForURL(/\/org\/team\/900100/);
    await page.getByRole("button", { name: "Volver" }).click();
    await page.waitForURL(/\/org$/);
    await expect(page.locator('[data-org-node-key="1144"]')).toBeVisible();
    // Atrás del navegador no repite la revelación.
    await page.goBack();
    await page.waitForURL(/\/org\/team\/900100/);
    await page.waitForTimeout(1200);
    await expect(page.locator('[data-reveal-highlight="true"]')).toHaveCount(0);
  });

  test("11 · fichas: la persona revelada sigue seleccionable y la ficha se puede cerrar", async ({ page }) => {
    const directora = await keys.node("900100");
    await openMain(page);
    await search(page, "Directora QA Sintética");
    await expect(highlighted(page, directora)).toBeVisible();
    await expect(page.locator(`[data-org-node-key="${directora}"][data-selected="true"]`)).toHaveCount(1);
    await detail(page).getByRole("button", { name: /cerrar/i }).first().click();
    await expect(detail(page)).toHaveCount(0);
    // El anillo se retira solo.
    await expect(page.locator('[data-reveal-highlight="true"]')).toHaveCount(0, { timeout: 6000 });
  });

  test("12 · nodo con vacantes de Orbit: la revelación conserva el encuadre", async ({ page }) => {
    const docente = await keys.node("900156");
    await openMain(page);
    await search(page, "Docente LITE QA");
    await page.waitForURL(/\/org\/team\/900155/);
    await expect(highlighted(page, docente)).toBeVisible();
    await expect(page.locator("section[data-orbit-requisitions]").first()).toBeVisible();
    // Tras la llegada de Orbit la cámara no se va a otra parte.
    await page.waitForTimeout(1800);
    await expectInsideCanvas(page, docente);
  });

  test("sin solicitudes repetitivas: la misma persona dos veces = una consulta", async ({ page }) => {
    const directora = await keys.node("900100");
    await openMain(page);
    const calls = countRequests(page, "/api/org-chart/person/900100/locations");
    await search(page, "Directora QA Sintética");
    await expect(highlighted(page, directora)).toBeVisible();
    await search(page, "Directora QA Sintética");
    await expect(highlighted(page, directora)).toBeVisible();
    calls.stop();
    expect(calls.seen).toHaveLength(1);
  });
});
