import type {
  OrgChartNodeVacancyListResponse,
  OrgChartVacancy,
  OrgChartVacancyScope,
} from "../types";
import type { OrgChartRequestOptions } from "../types/orgChartVersion";
import { buildVersionQuery } from "./orgChartVersionQuery";

/**
 * Ruta de las requisiciones de Orbit para un nodo del panel de resumen.
 *
 * Lleva la versión y el overlay que ve el usuario: el backend resuelve si el
 * nodo es la raíz, una cabeza de coordinación u otro nodo sobre ese mismo
 * mapa. `relationId` no aplica (el alcance es por persona) y no se envía.
 */
export function buildNodeVacanciesPath(
  personId: string,
  options?: OrgChartRequestOptions,
): string {
  const base = `/api/org-chart/vacancies?personId=${encodeURIComponent(personId)}`;
  return buildVersionQuery(base, {
    versionId: options?.versionId,
    scopeVersionId: options?.scopeVersionId,
  });
}

export type VacancyTotals = {
  /** Filas de `vacancies.vacancy` (requisiciones). */
  requisitions: number;
  /** Suma de `quantity` (plazas solicitadas); una cantidad nula suma 0. */
  positions: number;
};

/** Totales calculados de la MISMA lista que se renderiza en el detalle. */
export function summarizeVacancies(
  items: readonly OrgChartVacancy[],
): VacancyTotals {
  let positions = 0;
  for (const item of items) {
    const quantity = Number(item.quantity);
    if (Number.isFinite(quantity) && quantity > 0) positions += quantity;
  }
  return { requisitions: items.length, positions };
}

/** «1 vacante» / «3 vacantes»: filas de `vacancies.vacancy`, como Orbit. */
export function formatVacancyCount(requisitions: number): string {
  return requisitions === 1 ? "1 vacante" : `${requisitions} vacantes`;
}

/** «1 plaza» / «5 plazas»: suma de `quantity`. */
export function formatPositionCount(positions: number): string {
  return positions === 1 ? "1 plaza" : `${positions} plazas`;
}

/**
 * Detalle del bloque: «X vacantes · Y plazas», en el mismo orden que el
 * indicador. Cifra principal = vacantes (requisiciones, lo que cuenta Orbit,
 * decisión del 2-dic-2026); las plazas pedidas son el dato secundario.
 */
export function formatVacancyTotals({
  requisitions,
  positions,
}: VacancyTotals): string {
  return `${formatVacancyCount(requisitions)} · ${formatPositionCount(positions)}`;
}

export type NodeVacancyPanelState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  /** Nodo sin regla de asignación: el panel omite indicador y lista. */
  | { kind: "hidden" }
  | {
      kind: "ready";
      scope: OrgChartVacancyScope;
      /** Toda la rama del nodo (lo que suma el indicador). */
      items: OrgChartVacancy[];
      totals: VacancyTotals;
      /** Requisiciones ubicadas en ESTE nodo: tarjetas y listado. */
      directItems: OrgChartVacancy[];
      directTotals: VacancyTotals;
      /** Sin nodo inequívoco: suman a la rama, nunca son directas. */
      unresolvedItems: OrgChartVacancy[];
      /** El indicador incluye requisiciones de otros nodos («Total de la rama»). */
      includesDescendants: boolean;
    };

/**
 * ¿La requisición es del nodo pedido? Sin `relation` (backend anterior) una
 * coordinación conserva el comportamiento previo: todas son suyas.
 */
export function isDirectVacancy(
  item: OrgChartVacancy,
  scope: OrgChartVacancyScope,
): boolean {
  if (item.relation) return item.relation === "direct";
  return scope.kind === "coordination";
}

/**
 * Estado del bloque de requisiciones para el nodo seleccionado.
 *
 * Solo se muestra una respuesta cuyo `scope.personId` es el nodo actual: así
 * el panel nunca pinta, ni por un instante, el total de otro nodo (por
 * ejemplo, si una respuesta anterior quedara como dato de reserva).
 */
export function resolveNodeVacancyPanelState(input: {
  personId: string;
  data: OrgChartNodeVacancyListResponse | undefined;
  isError: boolean;
  error?: unknown;
}): NodeVacancyPanelState {
  const { personId, data, isError, error } = input;
  if (isError) {
    return {
      kind: "error",
      message:
        error instanceof Error
          ? error.message
          : "No se pudieron cargar las requisiciones",
    };
  }
  if (!data || data.scope?.personId !== personId) return { kind: "loading" };
  if (data.scope.kind === "none") return { kind: "hidden" };
  const items = data.items ?? [];
  const directItems = items.filter((item) => isDirectVacancy(item, data.scope));
  const unresolvedItems = items.filter(
    (item) => item.relation === "unresolved",
  );
  return {
    kind: "ready",
    scope: data.scope,
    items,
    totals: summarizeVacancies(items),
    directItems,
    directTotals: summarizeVacancies(directItems),
    unresolvedItems,
    includesDescendants:
      data.scope.kind === "global" ||
      data.scope.kind === "direction" ||
      directItems.length !== items.length,
  };
}

/** Palabras que van en minúscula dentro de un nombre propio en español. */
const LOWERCASE_WORDS = new Set([
  "a", "al", "de", "del", "e", "el", "en", "la", "las", "lo", "los", "o", "para", "por", "su", "u", "un", "y",
]);

/**
 * Nombre oficial para un encabezado: si viene todo en mayúsculas (catálogo
 * institucional) pasa a formato título (siglas de dos letras en mayúsculas); si ya trae mayúsculas y minúsculas,
 * se respeta tal cual. No agrega ni quita tildes.
 */
export function formatUnitName(raw: string): string {
  const name = raw.replace(/\s+/g, " ").trim();
  if (!name || name !== name.toUpperCase()) return name;
  return name
    .toLowerCase()
    .split(" ")
    .map((word, index) => {
      if (index > 0 && LOWERCASE_WORDS.has(word)) return word;
      // Siglas de dos letras (QA, TI): en mayúsculas.
      if (word.length === 2 && !LOWERCASE_WORDS.has(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

/** Datos organizacionales del nodo dueño que nombran su unidad. */
export type VacancyUnitNode = {
  name?: string | null;
  school?: { name?: string | null } | null;
  area?: { name?: string | null } | null;
};

/**
 * Nombre de la unidad (escuela o coordinación) de un nodo dueño. Si sus
 * requisiciones se ubicaron por escuela, es la escuela del nodo; si no (por
 * área o como cabeza), su área. Primero los datos del nodo en el árbol; si el
 * nodo no está cargado, los de la requisición que resolvió la API.
 */
export function resolveVacancyUnitName(
  personId: string,
  items: readonly OrgChartVacancy[],
  node: VacancyUnitNode | null | undefined,
): string {
  const bySchool = items.some(
    (item) =>
      item.placement?.via === "school" ||
      item.placement?.via === "program-school",
  );
  // Por mayoría, el nodo dueño es de otra escuela: la unidad es la escuela de
  // la requisición, no la del nodo.
  const byMajority =
    !bySchool &&
    items.some((item) => item.placement?.via === "school-majority");
  if (bySchool || byMajority) {
    const school =
      (bySchool ? node?.school?.name?.trim() : undefined) ||
      items.find((item) => item.placement?.schoolName?.trim())?.placement
        ?.schoolName?.trim() ||
      items.find((item) => item.schoolName?.trim())?.schoolName?.trim();
    if (school) {
      const name = formatUnitName(school);
      return /^escuela\b/i.test(name) ? name : `Escuela ${name}`;
    }
  }
  const area =
    node?.area?.name?.trim() ||
    items.find((item) => item.coordination?.areaName?.trim())?.coordination
      ?.areaName ||
    items.find((item) => item.areaName?.trim())?.areaName;
  if (area?.trim()) return formatUnitName(area);
  return node?.name?.trim() || `Nodo ${personId}`;
}

export type VacancyUnitGroup = {
  /** ID del nodo dueño, o `unresolved`. */
  key: string;
  kind: "own" | "descendant" | "unresolved";
  personId: string | null;
  unitName: string;
  items: OrgChartVacancy[];
  totals: VacancyTotals;
};

/**
 * Requisiciones de la rama de un nodo agrupadas por la unidad donde están
 * ubicadas (ID del nodo dueño): primero las del propio nodo, luego cada nodo
 * de la rama en el orden de la respuesta y al final las «Sin ubicar». Cada
 * requisición aparece en un solo grupo.
 */
export function groupBranchVacanciesByUnit(
  state: Extract<NodeVacancyPanelState, { kind: "ready" }>,
  nodeOf: (personId: string) => VacancyUnitNode | null | undefined,
): VacancyUnitGroup[] {
  const ownId = state.scope.personId;
  const ownIds = new Set(state.directItems.map((item) => item.id));
  const byOwner = new Map<string, OrgChartVacancy[]>();
  const unresolved: OrgChartVacancy[] = [];
  for (const item of state.items) {
    if (ownIds.has(item.id)) continue;
    const owner = item.placement?.personId;
    if (
      item.relation === "unresolved" ||
      item.placement?.status !== "placed" ||
      !owner
    ) {
      unresolved.push(item);
      continue;
    }
    const list = byOwner.get(owner) ?? [];
    list.push(item);
    byOwner.set(owner, list);
  }
  const groups: VacancyUnitGroup[] = [];
  if (state.directItems.length > 0) {
    groups.push({
      key: ownId,
      kind: "own",
      personId: ownId,
      unitName: resolveVacancyUnitName(ownId, state.directItems, nodeOf(ownId)),
      items: state.directItems,
      totals: state.directTotals,
    });
  }
  for (const [personId, list] of byOwner) {
    groups.push({
      key: personId,
      kind: "descendant",
      personId,
      unitName: resolveVacancyUnitName(personId, list, nodeOf(personId)),
      items: list,
      totals: summarizeVacancies(list),
    });
  }
  if (unresolved.length > 0) {
    groups.push({
      key: "unresolved",
      kind: "unresolved",
      personId: null,
      unitName: "Sin ubicar",
      items: unresolved,
      totals: summarizeVacancies(unresolved),
    });
  }
  return groups;
}

/** Motivo legible de una requisición sin nodo inequívoco. */
export function formatUnresolvedReason(item: OrgChartVacancy): string {
  const placement = item.placement;
  const school =
    item.schoolName?.trim() ||
    placement?.schoolName?.trim() ||
    (placement?.schoolId ? `Escuela ${placement.schoolId}` : "Su escuela");
  switch (placement?.reason) {
    case "school-without-node":
      return `${school}: sin nodo en esta rama`;
    case "school-ambiguous":
      return `${school}: varios nodos posibles (${placement.candidateIds.length})`;
    case "multiple-heads":
      return "Sin escuela y la coordinación tiene varias cabezas";
    case "node-outside-branch":
      return `${school}: su nodo está fuera de la rama`;
    default:
      return "Sin nodo identificado";
  }
}
