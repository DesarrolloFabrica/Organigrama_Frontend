/**
 * Buscador de skills en el árbol (fase 2 del buscador de skills).
 *
 * SOLO contra una instancia QA aislada con datos sintéticos
 * (backend-localizacion/test/qa/skills-tree/README.md). Exige las URLs
 * explícitas y se niega a correr contra los puertos de la versión robusta,
 * que apunta a producción.
 *
 *   SMOKE_FRONTEND_URL=http://localhost:5187 SMOKE_API_BASE_URL=http://localhost:3063 \
 *     npx playwright test e2e/skills-arbol.spec.ts
 */
import { expect, test, type Page, type Request } from "@playwright/test";
import { qaNodeKeys } from "./qa-node-keys";

const FRONTEND = process.env.SMOKE_FRONTEND_URL?.trim() ?? "";
const API = process.env.SMOKE_API_BASE_URL?.trim() ?? "";
const DIRECTORA = "qa_sintetico_directora@cun.edu.co";
/** Coordinador sin permisos globales: su universo es él y sus descendientes. */
const COORDINADOR = "qa_sintetico_coord1@cun.edu.co";
const SIN_PERMISOS = "qa_sintetico_sinpermisos@cun.edu.co";
const FORBIDDEN_PORTS = [":5173", ":5174", ":3000", ":3001"];
/** Claves de nodo y relationId leídos de la base QA (los ids cambian al rearmarla). */
const keys = qaNodeKeys(API, DIRECTORA);
const key = (personId: string) => keys.node(personId);

test.skip(
  !FRONTEND ||
    !API ||
    FORBIDDEN_PORTS.some((p) => FRONTEND.includes(p) || API.includes(p)),
  "Requiere SMOKE_FRONTEND_URL y SMOKE_API_BASE_URL de una instancia QA aislada.",
);

const SEARCH_API = "**/api/org-chart/competency-tree-search*";

async function login(page: Page, email = DIRECTORA) {
  const res = await fetch(`${API}/api/auth/dev-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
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

const skillInput = (page: Page) =>
  page.getByRole("combobox", { name: "Buscar skill" });
const panel = (page: Page) =>
  page.getByRole("region", { name: "Filtro de skills en el árbol" });
const detail = (page: Page) =>
  page.locator('aside[aria-label="Ficha técnica de la persona"]');
const card = (page: Page, nodeKey: string) =>
  page.locator(`[data-org-node-key="${nodeKey}"]`).first();
const branchCount = (page: Page, nodeKey: string) =>
  card(page, nodeKey).locator("[data-skill-branch-count]").first();

/** Escribe, espera la sugerencia exacta y la agrega. */
async function addSkill(page: Page, typed: string, label: string, context?: RegExp) {
  await skillInput(page).fill(typed);
  const option = page.getByRole("button", {
    name: context
      ? new RegExp(`^Agregar skill ${label} \\(.*${context.source}.*\\)$`)
      : new RegExp(`^Agregar skill ${label} \\(`),
  });
  await option.click();
}

async function expectTotal(page: Page, total: number) {
  await expect(panel(page).locator(`[data-skill-total="${total}"]`)).toBeVisible();
}

async function openList(page: Page) {
  await panel(page).getByRole("button", { name: "Ver lista por coordinación" }).click();
}

const listItems = (page: Page) =>
  panel(page).getByRole("button", { name: /^Ubicar a / });

type SearchResponse = {
  total: number;
  locatedTotal: number;
  authorizedUniverseTotal: number;
  branches: Record<string, number>;
  people: { personId: string }[];
};

/**
 * Espera la respuesta de la consulta principal (sin nombre) que hace la propia
 * interfaz, con la versión que tenga seleccionada. Los totales esperados salen
 * de ahí: no se fijan en la prueba.
 */
async function nextMainSearch(page: Page, action: () => Promise<void>) {
  const pending = page.waitForResponse(
    (r) =>
      r.url().includes("/api/org-chart/competency-tree-search") &&
      !new URL(r.url()).searchParams.has("q") &&
      r.ok(),
  );
  await action();
  return (await (await pending).json()) as SearchResponse;
}

function countRequests(page: Page, fragment: string) {
  const seen: string[] = [];
  const listener = (req: Request) => {
    if (req.url().includes(fragment)) seen.push(req.url());
  };
  page.on("request", listener);
  return { seen, stop: () => page.off("request", listener) };
}

test.describe("Skills en el árbol", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("1 · búsqueda directa por skill, sin elegir dominio", async ({ page }) => {
    await login(page);
    await openMain(page);
    await expect(panel(page)).toHaveCount(0);
    await addSkill(page, "power", "Power BI QA");
    await expectTotal(page, 8);
    await expect(panel(page)).toContainText("Business Intelligence · Datos y analítica");
    await expect(branchCount(page, "1144")).toHaveAttribute("data-skill-branch-count", "8");
  });

  test("2 · autocompletado con el catálogo QA: tildes, contexto y nombres repetidos", async ({ page }) => {
    await login(page);
    await openMain(page);
    await skillInput(page).fill("DOCUMENTACION");
    const list = page.getByRole("listbox", { name: "Sugerencias de skills" });
    const skillOptions = list.locator('[data-suggestion-kind="skill"]');
    await expect(skillOptions).toHaveCount(2);
    // Con dos o más skills, la primera opción es «todas las skills con…».
    await expect(list.getByRole("option").first()).toHaveAttribute("data-suggestion-kind", "term");
    await expect(list).toContainText("Todas las skills con «DOCUMENTACION»");
    await expect(skillOptions.filter({ hasText: "Ingeniería Frontend · Ingeniería de software" })).toHaveCount(1);
    await expect(
      skillOptions.filter({ hasText: "Gestión de proyectos · Gestión de proyectos y programas" }),
    ).toHaveCount(1);
    await expect(list.getByText("mismo nombre en otra especialidad")).toHaveCount(2);
    // Teclado: flecha abajo + Enter elige la primera skill (la segunda opción).
    await skillInput(page).press("ArrowDown");
    await skillInput(page).press("Enter");
    await expect(panel(page).locator("[data-skill-key]")).toHaveCount(1);
    await expect(panel(page).locator("[data-skill-term]")).toHaveCount(0);
    // Sin coincidencias en el catálogo.
    await skillInput(page).fill("zzzz");
    await expect(page.getByText(/Ninguna skill publicada coincide/)).toBeVisible();
  });

  test("3 y 4 · varias skills con AND y eliminación individual", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "power", "Power BI QA");
    await expectTotal(page, 8);
    await addSkill(page, "excel", "Excel avanzado QA");
    await expectTotal(page, 5);
    await expect(panel(page)).toContainText("cumplen todos los criterios a la vez");
    await openList(page);
    await expect(listItems(page)).toHaveCount(5);
    await expect(panel(page)).not.toContainText("Analista Contenidos QA Uno"); // solo Power BI
    await expect(panel(page)).not.toContainText("Desarrolladora QA");
    await panel(page).getByRole("button", { name: "Quitar skill Power BI QA" }).click();
    await expectTotal(page, 5); // Excel solo: las mismas 5
    await expect(panel(page).locator("[data-skill-key]")).toHaveCount(1);
  });

  test("5 · skills de distintas especialidades y dominios", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "power", "Power BI QA");
    await addSkill(page, "documentacion", "Documentación técnica QA", /Gestión de proyectos ·/);
    await expectTotal(page, 2); // Analista Contenidos QA Dos y Analista Compartida QA
    await openList(page);
    await expect(panel(page)).toContainText("Analista Contenidos QA Dos");
    await expect(panel(page)).toContainText("Analista Compartida QA");
    await panel(page).getByRole("button", { name: "Limpiar" }).click();
    await addSkill(page, "react", "React");
    await addSkill(page, "power", "Power BI QA");
    await expectTotal(page, 1);
    await openList(page);
    await expect(listItems(page)).toHaveText([/Desarrolladora QA/]);
  });

  test("6 · nombre Y skills; sin skills el buscador de personas es el de siempre", async ({ page }) => {
    await login(page);
    await openMain(page);
    const people = page.locator('input[type="search"]').first();
    await addSkill(page, "power", "Power BI QA");
    await expectTotal(page, 8);
    await people.fill("Analista Contenidos");
    await expect(page.getByText("◆ Con la skill activa")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Abrir ficha de Analista Contenidos QA/ })).toHaveCount(2);
    await people.fill("Líder Contenidos");
    await expect(page.getByText("Nadie con ese nombre cumple las skills activas.")).toBeVisible();
    await panel(page).getByRole("button", { name: "Limpiar" }).click();
    await people.fill("Líder Contenidos QA");
    await expect(page.getByRole("button", { name: "Abrir ficha de Líder Contenidos QA", exact: true })).toBeVisible();
    await expect(page.getByText("◆ Con la skill activa")).toHaveCount(0);
  });

  test("7 · cero coincidencias con acción para ampliar", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "react", "React");
    await addSkill(page, "excel", "Excel avanzado QA");
    await expectTotal(page, 0);
    await expect(panel(page).getByText("Sin coincidencias")).toBeVisible();
    await expect(page.locator("[data-skill-branch-count]")).toHaveCount(0);
    await panel(page).getByRole("button", { name: "Quitar «Excel avanzado QA»" }).click();
    await expect(panel(page).locator("[data-skill-total]")).not.toHaveAttribute("data-skill-total", "0");
  });

  test("8 · sin perfil publicado: no se oculta ni se marca; los no publicados no cuentan", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "power", "Power BI QA");
    await expectTotal(page, 8);
    await expect(panel(page)).toContainText("lo que no significa que carezca de la skill");
    await openList(page);
    // Monitora Especializaciones QA tiene Power BI en un perfil NO publicado.
    await expect(panel(page)).not.toContainText("Monitora Especializaciones QA");
    // La Directora no tiene perfil: su tarjeta sigue en el árbol, sin «Coincide».
    await card(page, "1144").getByRole("button", { name: "Expandir equipo en panel" }).click();
    await expect(card(page, await key("900100"))).toBeVisible();
    await expect(card(page, await key("900100"))).not.toHaveAttribute("data-skill-match", "true");
  });

  test("9, 10 y 14 · ramas contraídas y no cargadas: contadores y resaltado persistente", async ({ page }) => {
    await login(page);
    await openMain(page);
    const fabricaChildren = countRequests(page, "/api/org-chart/children/900145");
    await addSkill(page, "power", "Power BI QA");
    await expectTotal(page, 8);
    await card(page, "1144").getByRole("button", { name: "Expandir equipo en panel" }).click();
    await expect(branchCount(page, await key("900100"))).toHaveAttribute("data-skill-branch-count", "8");
    await card(page, await key("900100")).getByRole("button", { name: "Expandir equipo en panel" }).click();
    // Mini tarjeta del hub: coincidencia propia, persistente.
    await expect(page.locator(`[data-org-node-key="${await key("900162")}"][data-skill-match="true"]`)).toBeVisible();
    // Fábrica: su equipo no está cargado y aun así cuenta 4.
    await expect(branchCount(page, await key("900145"))).toHaveAttribute("data-skill-branch-count", "4");
    fabricaChildren.stop();
    expect(fabricaChildren.seen).toHaveLength(0);
    // No se expandieron ramas por su cuenta.
    await expect(page.locator(`[data-org-node-key="${await key("900147")}"]`)).toHaveCount(0);
    await page.waitForTimeout(3600);
    await expect(page.locator(`[data-org-node-key="${await key("900162")}"][data-skill-match="true"]`)).toBeVisible();
  });

  test("11 y 15 · ubicar desde la lista; varias posiciones abren el selector de la fase 1", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "power", "Power BI QA");
    await openList(page);
    await panel(page).getByRole("button", { name: "Ubicar a Desarrolladora QA en el árbol" }).click();
    const target = page.locator(`[data-org-node-key="${await key("900150")}"]`).first();
    await expect(target).toHaveAttribute("data-reveal-highlight", "true");
    await expect(target).toHaveAttribute("data-skill-match", "true");
    await expect(detail(page)).toContainText("Desarrolladora QA");
    // Tras el anillo temporal queda la marca persistente.
    await expect(target).not.toHaveAttribute("data-reveal-highlight", "true", { timeout: 6000 });
    await expect(target).toHaveAttribute("data-skill-match", "true");

    await openList(page);
    await expect(panel(page)).toContainText("2 posiciones");
    await panel(page).getByRole("button", { name: "Ubicar a Analista QA Dos Jefes en el árbol" }).click();
    await expect(page.getByRole("dialog", { name: /Posiciones de Analista QA Dos Jefes/ })).toBeVisible();
  });

  test("12 · una persona por rama aunque tenga dos posiciones", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "power", "Power BI QA");
    await addSkill(page, "excel", "Excel avanzado QA");
    await expectTotal(page, 5);
    await card(page, "1144").getByRole("button", { name: "Expandir equipo en panel" }).click();
    // Analista QA Dos Jefes (dos posiciones) y Analista Compartida QA (dos
    // posiciones) cuentan una vez en la rama de la Directora.
    await expect(branchCount(page, await key("900100"))).toHaveAttribute("data-skill-branch-count", "5");
    await card(page, await key("900100")).getByRole("button", { name: "Expandir equipo en panel" }).click();
    await expect(branchCount(page, await key("900101"))).toHaveAttribute("data-skill-branch-count", "1");
    await expect(branchCount(page, await key("900102"))).toHaveAttribute("data-skill-branch-count", "1");
  });

  test("13 · más de 50 coincidencias: total global, paginación y conteos", async ({ page }) => {
    await login(page);
    await openMain(page);
    const result = await nextMainSearch(page, () =>
      addSkill(page, "comunic", "Comunicación efectiva QA"),
    );
    expect(result.total).toBeGreaterThan(50);
    expect(result.people).toHaveLength(50);
    const pages = Math.ceil(result.total / 50);
    await expectTotal(page, result.total);
    // La Directora General no tiene perfil: su rama cuenta a todos los ubicados.
    expect(result.branches["1144"]).toBe(result.locatedTotal);
    await expect(branchCount(page, "1144")).toHaveAttribute(
      "data-skill-branch-count",
      String(result.locatedTotal),
    );
    await openList(page);
    await expect(listItems(page)).toHaveCount(50);
    await expect(panel(page)).toContainText(`Página 1 de ${pages}`);
    const second = await nextMainSearch(page, () =>
      panel(page).getByRole("button", { name: "Siguiente" }).click(),
    );
    expect(second.total).toBe(result.total);
    await expect(panel(page)).toContainText(`Página 2 de ${pages}`);
    await expect(listItems(page)).toHaveCount(Math.min(50, result.total - 50));
    // El total y los contadores no dependen de la página.
    await expectTotal(page, result.total);
    await expect(branchCount(page, "1144")).toHaveAttribute(
      "data-skill-branch-count",
      String(result.locatedTotal),
    );
  });

  test("16 · limpiar retira marcas y contadores sin cerrar lo expandido", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "power", "Power BI QA");
    await card(page, "1144").getByRole("button", { name: "Expandir equipo en panel" }).click();
    await card(page, await key("900100")).getByRole("button", { name: "Expandir equipo en panel" }).click();
    await expect(page.locator('[data-skill-match="true"]').first()).toBeVisible();
    await panel(page).getByRole("button", { name: "Limpiar" }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page.locator('[data-skill-match="true"]')).toHaveCount(0);
    await expect(page.locator("[data-skill-branch-count]")).toHaveCount(0);
    await expect(page.locator(`[data-org-node-key="${await key("900162")}"]`)).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("organigrama.skillFilter.v1"))).toBeNull();
  });

  test("17 · cambios rápidos: una respuesta lenta anterior no pisa la última", async ({ page }) => {
    await login(page);
    await openMain(page);
    await page.route(SEARCH_API, async (route) => {
      const url = route.request().url();
      if (url.includes("power_bi_qa") && !url.includes("excel_avanzado_qa")) {
        await new Promise((r) => setTimeout(r, 1500));
      }
      await route.continue();
    });
    await addSkill(page, "power", "Power BI QA");
    await addSkill(page, "excel", "Excel avanzado QA");
    await expectTotal(page, 5);
    await page.waitForTimeout(2000);
    await expectTotal(page, 5);
    await expect(branchCount(page, "1144")).toHaveAttribute("data-skill-branch-count", "5");
  });

  test("navegación con una consulta pendiente: el resultado llega a la página nueva", async ({ page }) => {
    await login(page);
    await openMain(page);
    // Solo se demora la consulta principal (sin nombre).
    await page.route(SEARCH_API, async (route) => {
      if (!new URL(route.request().url()).searchParams.has("q")) {
        await new Promise((r) => setTimeout(r, 2500));
      }
      await route.continue();
    });
    await addSkill(page, "power", "Power BI QA");
    await expect(panel(page).getByText("Buscando coincidencias…")).toBeVisible();
    // Navegación dentro de la app (localizador) con la consulta en curso.
    await page.locator('input[type="search"]').first().fill("Analista Contenidos QA Uno");
    await page
      .getByRole("button", { name: "Abrir ficha de Analista Contenidos QA Uno", exact: true })
      .click();
    await page.waitForURL(/\/org\/team\/900146/);
    await expectTotal(page, 8);
    await expect(page.locator(`[data-org-node-key="${await key("900147")}"][data-skill-match="true"]`)).toBeVisible();
  });

  test("18 · error de red con reintento", async ({ page }) => {
    await login(page);
    await openMain(page);
    await page.route(SEARCH_API, (route) => route.abort("failed"));
    await addSkill(page, "power", "Power BI QA");
    await expect(panel(page).getByRole("alert")).toContainText("No se pudo consultar", { timeout: 15000 });
    await page.unroute(SEARCH_API);
    await panel(page).getByRole("button", { name: "Reintentar" }).click();
    await expectTotal(page, 8);
  });

  test("19 · permisos: cada usuario solo ve su universo de ficha completa", async ({ page }) => {
    await login(page);
    await openMain(page);
    const all = await nextMainSearch(page, () => addSkill(page, "power", "Power BI QA"));
    await login(page, COORDINADOR);
    await openMain(page);
    const own = await nextMainSearch(page, () => addSkill(page, "power", "Power BI QA"));
    // Su universo es menor que el de la Directora y la interfaz muestra solo ese.
    expect(own.authorizedUniverseTotal).toBeLessThan(all.authorizedUniverseTotal);
    expect(own.total).toBeLessThan(all.total);
    await expectTotal(page, own.total);
    await expect(branchCount(page, "1144")).toHaveAttribute(
      "data-skill-branch-count",
      String(own.branches["1144"]),
    );
    // Nadie fuera de su universo aparece en la lista.
    await openList(page);
    await expect(listItems(page)).toHaveCount(own.people.length);
    // Mapeo de procesos QA solo existe fuera de su alcance.
    await skillInput(page).fill("mapeo");
    await expect(page.getByText(/Ninguna skill publicada coincide/)).toBeVisible();
  });

  test("19 · sin universo autorizado o 403: nada se revela", async ({ page }) => {
    await login(page, SIN_PERMISOS);
    await openMain(page);
    await skillInput(page).fill("power");
    await expect(page.getByText(/Ninguna skill publicada coincide/)).toBeVisible();
    await login(page);
    await openMain(page);
    await page.route(SEARCH_API, (route) => route.fulfill({ status: 403, body: "{}" }));
    await addSkill(page, "power", "Power BI QA");
    await expect(panel(page).getByRole("alert")).toContainText("No tienes permiso");
    await expect(page.locator("[data-skill-branch-count]")).toHaveCount(0);
  });

  test("20 · los filtros siguen activos entre el mapa y las páginas de equipo", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "power", "Power BI QA");
    await expectTotal(page, 8);
    // Navegación dentro de la app: el localizador lleva a la página de equipo.
    await openList(page);
    await panel(page)
      .getByRole("button", { name: "Ubicar a Analista Contenidos QA Uno en el árbol" })
      .click();
    await page.waitForURL(/\/org\/team\/900146/);
    await expectTotal(page, 8);
    await expect(panel(page).locator("[data-skill-key]")).toHaveCount(1);
    await expect(
      page.locator(`[data-org-node-key="${await key("900148")}"][data-skill-match="true"]`),
    ).toBeVisible();
    await page.getByRole("button", { name: "Volver" }).click();
    await expect(page).not.toHaveURL(/\/org\/team\/900146/);
    await expectTotal(page, 8);
    // Recargar la pestaña conserva la selección.
    await page.reload();
    await expectTotal(page, 8);
  });

  test("cambio de versión: se vuelve a consultar y no quedan marcas de la anterior", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "power", "Power BI QA");
    await expectTotal(page, 8);
    // QA tiene una versión global y un overlay de la coordinación de 900104;
    // el selector del overlay solo aparece en la página de esa coordinación.
    const globalSelect = page.getByLabel(/Versión del organigrama/);
    const globalOptions = await globalSelect.locator("option").count();
    if (globalOptions < 2) {
      await page.goto(`${FRONTEND}/org/team/900104`);
      await expectTotal(page, 8);
    }
    const select =
      globalOptions > 1
        ? globalSelect
        : page.locator('[aria-label^="Versionamiento de "] select').first();
    await expect(select).toBeVisible();
    const options = await select.locator("option").count();
    const requests = countRequests(page, "/api/org-chart/competency-tree-search");
    test.skip(options < 2, "La base QA solo tiene una versión.");
    const current = await select.inputValue();
    const other = await select.locator("option").evaluateAll(
      (opts, cur) => (opts as HTMLOptionElement[]).map((o) => o.value).find((v) => v !== cur),
      current,
    );
    await select.selectOption(other!);
    await expect.poll(() => requests.seen.length).toBeGreaterThan(0);
    await expect(panel(page).locator("[data-skill-key]")).toHaveCount(1);
    await expect(panel(page)).toHaveAttribute("data-skill-status", /ready|forbidden|error/);
    requests.stop();
  });

  test("cabecera estrecha: el campo de skills se abre desde ◆ sin montarse sobre el de personas", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await login(page);
    await openMain(page);
    await expect(skillInput(page)).toBeHidden();
    const toggle = page.getByRole("button", { name: "Abrir búsqueda de skills" });
    const person = page.locator('input[type="search"]').first();
    const [tb, pb] = [await toggle.boundingBox(), await person.boundingBox()];
    expect(tb!.x).toBeGreaterThanOrEqual(pb!.x + pb!.width);
    await toggle.click();
    await expect(skillInput(page)).toBeFocused();
    await addSkill(page, "power", "Power BI QA");
    await expectTotal(page, 8);
    // Al elegir se cierra y el botón muestra cuántas skills hay activas.
    await expect(skillInput(page)).toBeHidden();
    await expect(page.getByRole("button", { name: "Abrir búsqueda de skills" })).toContainText("1");
  });

  test("etiquetas largas: tooltip con el nombre completo solo cuando se truncan", async ({ page }) => {
    // Etiqueta sintética de longitud similar a las más largas del catálogo real (83).
    const SHORT = "Power BI QA";
    const LONG = `${SHORT} con una etiqueta deliberadamente larga para comprobar el corte visual`;
    const relabel = (skills: Array<{ skill: { label: string } }> | undefined) =>
      skills?.forEach((s) => {
        if (s.skill.label === SHORT) s.skill.label = LONG;
      });
    await page.route("**/api/org-chart/competency-tree-skills*", async (route) => {
      const body = await (await route.fetch()).json();
      relabel(body.skills);
      await route.fulfill({ json: body });
    });
    await page.route(SEARCH_API, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      relabel(body.selectedCriteria?.skills);
      await route.fulfill({ response, json: body });
    });
    await login(page);
    await openMain(page);

    await skillInput(page).fill("power");
    const option = page.getByRole("button", { name: new RegExp(`^Agregar skill ${LONG} \\(`) });
    const optionLabel = option.locator("[data-skill-label-truncated]");
    await expect(optionLabel).toHaveAttribute("title", LONG);
    await option.click();

    const chip = panel(page).locator("li.org-skill-filter-chip").first();
    const chipLabel = chip.getByText(LONG, { exact: true });
    // El corte es solo visual: el texto completo sigue en el DOM.
    await expect(chipLabel).toHaveText(LONG);
    await expect(chipLabel).toHaveAttribute("title", LONG);
    await expect(chipLabel).toHaveAttribute("data-skill-label-truncated", "true");

    // Una etiqueta que cabe no lleva tooltip.
    await addSkill(page, "comunic", "Comunicación efectiva QA");
    const shortChip = panel(page).getByText("Comunicación efectiva QA", { exact: true });
    await expect(shortChip).toBeVisible();
    await expect(shortChip).not.toHaveAttribute("title", /.+/);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("21 · el explorador de competencias sigue disponible", async ({ page }) => {
    await login(page);
    await page.goto(`${FRONTEND}/org/competency-explorer`);
    await expect(page.getByText(/Datos y analítica/).first()).toBeVisible({ timeout: 15000 });
  });

  test("23 · vacantes de Orbit intactas con filtros activos", async ({ page }) => {
    await login(page);
    await openMain(page);
    const result = await nextMainSearch(page, () =>
      addSkill(page, "comunic", "Comunicación efectiva QA"),
    );
    await page.goto(`${FRONTEND}/org/team/900155?relationId=${await keys.relation("900155")}`);
    await expect(page.locator("section[data-orbit-requisitions]").first()).toBeVisible();
    await expect(page.locator(`[data-org-node-key="${await key("900156")}"][data-skill-match="true"]`)).toBeVisible();
    await expectTotal(page, result.total);
  });
});

test.describe("Búsqueda general: términos, especialidades y dominios", () => {
  const suggestions = (page: Page) =>
    page.getByRole("listbox", { name: "Sugerencias de skills" });
  const termChip = (page: Page, text: string) =>
    panel(page).locator(`[data-skill-term="${text}"]`);
  const contextChip = (page: Page, key: string) =>
    panel(page).locator(`[data-skill-context="${key}"]`);
  const FRONTEND_KEY = "SOFTWARE_ENGINEERING|FRONTEND_ENGINEERING";

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("término: Enter elige «todas las skills con…» y busca cualquiera de ellas", async ({ page }) => {
    await login(page);
    await openMain(page);
    await skillInput(page).fill("documentacion");
    await expect(suggestions(page).getByRole("option").first()).toHaveAttribute(
      "data-suggestion-kind",
      "term",
    );
    const result = await nextMainSearch(page, () => skillInput(page).press("Enter"));
    // Las dos «Documentación técnica QA» (frontend y proyectos), sin elegir una.
    expect(result.total).toBe(4);
    await expectTotal(page, 4);
    await expect(termChip(page, "documentacion")).toContainText("Cualquiera de 2 skills");
    await expect(panel(page).locator("[data-skill-key]")).toHaveCount(0);
    // El chip se despliega con las skills que cubre.
    await panel(page).getByRole("button", { name: "Ver las skills que cubre «documentacion»" }).click();
    await expect(termChip(page, "documentacion")).toContainText("Ingeniería Frontend");
    await expect(termChip(page, "documentacion")).toContainText("Gestión de proyectos");
    // Cada persona indica qué skill del término tiene.
    await openList(page);
    await expect(listItems(page)).toHaveCount(4);
    await expect(panel(page)).toContainText("«documentacion»: Documentación técnica QA");
    await expect(panel(page)).toContainText("Líder Contenidos QA");
  });

  test("término AND skill; quitar el término deja la skill", async ({ page }) => {
    await login(page);
    await openMain(page);
    await skillInput(page).fill("documentacion");
    await page.getByRole("button", { name: /^Buscar «documentacion» en todas las skills \(2 skills\)$/ }).click();
    await expectTotal(page, 4);
    await addSkill(page, "power", "Power BI QA");
    // Líder Contenidos QA tiene documentación pero no Power BI.
    await expectTotal(page, 3);
    await expect(panel(page)).toContainText("cumplen todos los criterios a la vez");
    await panel(page).getByRole("button", { name: "Quitar término documentacion" }).click();
    await expectTotal(page, 8);
    await expect(termChip(page, "documentacion")).toHaveCount(0);
  });

  test("especialidad y dominio sugeridos por la búsqueda, combinables con AND", async ({ page }) => {
    await login(page);
    await openMain(page);
    await skillInput(page).fill("frontend");
    const option = page.getByRole("button", { name: "Agregar especialidad Ingeniería Frontend" });
    await expect(option).toBeVisible();
    await expect(suggestions(page).locator('[data-suggestion-kind="context"]')).toHaveCount(1);
    await option.click();
    await expectTotal(page, 3);
    await expect(contextChip(page, FRONTEND_KEY)).toContainText("Especialidad completa · Ingeniería de software");
    await expect(contextChip(page, FRONTEND_KEY)).toHaveAttribute("data-skill-area", "software");
    // Un único contexto se puede abrir en el explorador.
    const link = panel(page).getByRole("link", { name: /Abrir esta consulta en el explorador/ });
    await expect(link).toBeVisible();

    await skillInput(page).fill("datos");
    await page.getByRole("button", { name: "Agregar dominio Datos y analítica" }).click();
    await expectTotal(page, 1);
    await openList(page);
    await expect(listItems(page)).toHaveText([/Desarrolladora QA/]);
    // Dos contextos no tienen equivalente en el explorador.
    await expect(link).toHaveCount(0);

    await panel(page).getByRole("button", { name: "Quitar dominio Datos y analítica" }).click();
    await expectTotal(page, 3);
    await expect(contextChip(page, "DATA_ANALYTICS")).toHaveCount(0);
  });

  test("los criterios nuevos se conservan al recargar y al limpiar no queda nada", async ({ page }) => {
    await login(page);
    await openMain(page);
    await skillInput(page).fill("frontend");
    await page.getByRole("button", { name: "Agregar especialidad Ingeniería Frontend" }).click();
    await skillInput(page).fill("documentacion");
    await page.getByRole("button", { name: /^Buscar «documentacion» en todas las skills/ }).click();
    // Frontend ∩ documentación: Desarrolladora QA y Líder Contenidos QA.
    await expectTotal(page, 2);
    await page.reload();
    await expectTotal(page, 2);
    await expect(contextChip(page, FRONTEND_KEY)).toHaveCount(1);
    await expect(termChip(page, "documentacion")).toHaveCount(1);
    await panel(page).getByRole("button", { name: "Limpiar" }).click();
    await expect(panel(page)).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem("organigrama.skillFilter.v1"))).toBeNull();
  });

  test("colores por área: cada chip toma el de su dominio y la leyenda los explica", async ({ page }) => {
    await login(page);
    await openMain(page);
    await addSkill(page, "power", "Power BI QA");
    await addSkill(page, "react", "React");
    await expect(panel(page).locator('[data-skill-key$="|power_bi_qa"]')).toHaveAttribute("data-skill-area", "datos");
    await expect(panel(page).locator('[data-skill-key$="|react"]')).toHaveAttribute("data-skill-area", "software");
    await panel(page).getByRole("button", { name: "Colores por área", exact: true }).click();
    const legend = panel(page).getByRole("list", { name: "Colores por área" });
    await expect(legend.locator("[data-skill-area-legend]")).toHaveCount(6);
    await expect(legend.locator('[data-skill-area-legend="datos"]')).toContainText("en uso");
    await expect(legend.locator('[data-skill-area-legend="software"]')).toContainText("en uso");
    await expect(legend.locator('[data-skill-area-legend="educacion"]')).not.toContainText("en uso");
    await expect(legend).toContainText("Educación · Investigación académica");
    await panel(page).getByRole("button", { name: "Ocultar colores por área" }).click();
    await expect(legend).toHaveCount(0);
  });

  test("permisos: el término solo cuenta skills y personas del universo propio", async ({ page }) => {
    await login(page, COORDINADOR);
    await openMain(page);
    // Mapeo de procesos QA solo existe fuera de su alcance.
    await skillInput(page).fill("mapeo");
    await expect(page.getByText(/Ninguna skill publicada coincide/)).toBeVisible();
    await expect(suggestions(page).locator('[data-suggestion-kind="term"]')).toHaveCount(0);
  });
});

test.describe("Puente con el explorador de competencias (fase 6)", () => {
  const EXPLORER_API = "/api/org-chart/competency-people-search";
  const POWER_BI_EXPLORER =
    "/org/competency-explorer?domain=DATA_ANALYTICS&specialty=BUSINESS_INTELLIGENCE&skills=power_bi_qa";

  type ExplorerResponse = {
    total: number;
    authorizedUniverseTotal: number;
    people: { personId: string; displayName: string }[];
    pagination: { totalPages: number };
  };

  function nextExplorerSearch(page: Page) {
    return page
      .waitForResponse((r) => r.url().includes(EXPLORER_API) && r.ok())
      .then(async (r) => (await r.json()) as ExplorerResponse);
  }

  const revealed = (page: Page, personId: string) =>
    page
      .locator(
        `[data-org-node-key="${personId}"][data-reveal-highlight="true"], [data-org-node-key^="${personId}::"][data-reveal-highlight="true"]`,
      )
      .first();

  test("explorador → árbol: «Ver en el árbol» marca exactamente la misma consulta", async ({ page }) => {
    await login(page);
    const explorerPending = nextExplorerSearch(page);
    await page.goto(`${FRONTEND}${POWER_BI_EXPLORER}`);
    const explorer = await explorerPending;
    expect(explorer.total).toBeGreaterThan(0);

    const tree = await nextMainSearch(page, () =>
      page.getByRole("button", { name: "Ver en el árbol" }).click(),
    );
    await expect(page).toHaveURL(new RegExp(`${FRONTEND}/org$`));
    expect(tree.total).toBe(explorer.total);
    if (explorer.pagination.totalPages === 1) {
      expect(new Set(tree.people.map((p) => p.personId))).toEqual(
        new Set(explorer.people.map((p) => p.personId)),
      );
    }
    await expectTotal(page, explorer.total);
    await expect(panel(page).getByText("Power BI QA", { exact: true })).toBeVisible();
    // El árbol no se expande solo: la raíz cuenta todas las coincidencias ubicadas.
    await expect(branchCount(page, "1144")).toHaveAttribute("data-skill-branch-count", String(tree.locatedTotal));
  });

  test("permisos: con un coordinador, el puente conserva su universo (mismo total en ambos)", async ({ page }) => {
    await login(page, COORDINADOR);
    const explorerPending = nextExplorerSearch(page);
    await page.goto(`${FRONTEND}/org/competency-explorer?domain=DATA_ANALYTICS`);
    const explorer = await explorerPending;
    const button = page.getByRole("button", { name: "Ver en el árbol" });
    if (explorer.total === 0) {
      await expect(button).toBeDisabled();
      return;
    }
    const tree = await nextMainSearch(page, () => button.click());
    expect(tree.total).toBe(explorer.total);
    // Mismo universo autorizado que el explorador para este usuario.
    expect(tree.authorizedUniverseTotal).toBe(explorer.authorizedUniverseTotal);
  });

  test("árbol → explorador: solo con un único contexto y con el mismo total", async ({ page }) => {
    await login(page);
    await openMain(page);
    const tree = await nextMainSearch(page, () => addSkill(page, "power", "Power BI QA"));
    const link = panel(page).getByRole("link", { name: /Abrir esta consulta en el explorador/ });
    await expect(link).toBeVisible();

    const explorerPending = nextExplorerSearch(page);
    await link.click();
    await expect(page).toHaveURL(
      /\/org\/competency-explorer\?domain=DATA_ANALYTICS&specialty=BUSINESS_INTELLIGENCE&skills=power_bi_qa$/,
    );
    const explorer = await explorerPending;
    expect(explorer.total).toBe(tree.total);

    // De vuelta en el mapa, el filtro sigue; una skill de otro contexto retira el enlace.
    await page.goBack();
    await expect(panel(page)).toBeVisible();
    await addSkill(page, "comunic", "Comunicación efectiva QA");
    await expect(panel(page).locator("li.org-skill-filter-chip")).toHaveCount(2);
    await expect(link).toHaveCount(0);
  });

  test("explorador → árbol: «Ubicar en el árbol» abre la ficha y revela su posición", async ({ page }) => {
    await login(page);
    const explorerPending = nextExplorerSearch(page);
    await page.goto(`${FRONTEND}${POWER_BI_EXPLORER}`);
    const explorer = await explorerPending;
    const person = explorer.people[0]!;

    await page
      .getByRole("button", { name: `Ubicar a ${person.displayName} en el árbol` })
      .click();
    await expect(page).toHaveURL(/\/org(\/team\/\d+.*)?$/);
    await expect(detail(page)).toContainText(person.displayName);
    await expect(revealed(page, person.personId)).toBeVisible({ timeout: 25000 });
  });
});
