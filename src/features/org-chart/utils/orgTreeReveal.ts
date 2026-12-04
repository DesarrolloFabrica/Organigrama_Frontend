/**
 * Localizar a una persona dentro del árbol (fase 1 del buscador de skills).
 *
 * Funciones puras: deciden qué hay que abrir en el lienzo para que la
 * posición buscada quede visible con las MISMAS reglas de presentación del
 * mapa (`orgMapDisplayPolicy`), o a qué vista hay que ir si este lienzo no
 * puede mostrarla. El lienzo y las páginas aplican el resultado.
 */
import type { OrgNode, OrgPersonLocation } from "../types";
import { orgNodeHasDirectReports } from "../types";
import {
  resolveTeamDisplayTier,
  shouldRenderInternalTeamHub,
} from "./orgMapDisplayPolicy";
import { orgMapNodeKey } from "./orgMapLayout";
import type { FlowSize, ScreenRect } from "./orgMapOrbitFocus";

/** Un nodo de la ruta: persona + posición visual (`relation_id`). */
export type RevealStep = { personId: string; relationId: string | null };

/** Misma convención que `orgMapNodeKey` (`id` o `id::relationId`). */
export function revealStepKey(step: RevealStep): string {
  return orgMapNodeKey({ id: step.personId, relation_id: step.relationId });
}

/**
 * Índice de la raíz del lienzo dentro de la ruta (raíz del árbol → persona).
 * Coincidencia exacta de posición; si el lienzo no fija posición (equipo
 * abierto sin `relationId`), basta la persona. -1 si la ruta no pasa por él.
 */
export function findCanvasStepIndex(
  path: readonly RevealStep[],
  canvasRoot: RevealStep,
): number {
  const exactKey = revealStepKey(canvasRoot);
  const exact = path.findIndex((step) => revealStepKey(step) === exactKey);
  if (exact >= 0 || canvasRoot.relationId != null) return exact;
  return path.findIndex((step) => step.personId === canvasRoot.personId);
}

/** Qué hacer en el lienzo para mostrar la posición. */
export type CanvasRevealPlan =
  /** La persona es la raíz del lienzo. */
  | { kind: "root" }
  /** Faltan los hijos de `nodeKey`: cargarlos y volver a planear. */
  | { kind: "load"; nodeKey: string }
  /** Nodo de la fila bajo la raíz (raíz con ≤5 hijos). */
  | { kind: "row"; targetKey: string }
  /** Mini tarjeta en la caja de equipo de la raíz (6–15 hijos). */
  | { kind: "rootBox"; targetKey: string }
  /** Mini tarjeta en el hub de un nodo de la fila (≤15 hijos). */
  | { kind: "hub"; hubKey: string; targetKey: string }
  /** Este lienzo no la dibuja: abrir la página de equipo de su jefe. */
  | { kind: "teamPage" }
  /** La ruta ya no coincide con el árbol cargado (versión o datos cambiaron). */
  | { kind: "missing" };

function childrenKnown(node: OrgNode): boolean {
  return node.children.length > 0 || !orgNodeHasDirectReports(node);
}

function findChild(node: OrgNode, step: RevealStep): OrgNode | undefined {
  const key = revealStepKey(step);
  return node.children.find((child) => orgMapNodeKey(child) === key);
}

/**
 * Plan para mostrar `steps[steps.length - 1]` en un lienzo cuya raíz es
 * `steps[0]`. `getNode` devuelve el nodo con los hijos que ya se conocen
 * (árbol de la página más lo cargado durante la revelación).
 */
export function planCanvasReveal(
  steps: readonly RevealStep[],
  rootKey: string,
  getNode: (nodeKey: string) => OrgNode | undefined,
): CanvasRevealPlan {
  const root = getNode(rootKey);
  if (!root || steps.length === 0) return { kind: "missing" };
  if (steps.length === 1) return { kind: "root" };
  // El lienzo dibuja como mucho raíz, fila (o caja) y el hub de un nodo.
  if (steps.length > 3) return { kind: "teamPage" };

  if (!childrenKnown(root)) return { kind: "load", nodeKey: rootKey };
  const child = findChild(root, steps[1]!);
  if (!child) return { kind: "missing" };
  const childKey = orgMapNodeKey(child);
  const rootTier = resolveTeamDisplayTier(root);

  if (steps.length === 2) {
    if (rootTier === "treeMap") return { kind: "row", targetKey: childKey };
    if (rootTier === "teamBox") return { kind: "rootBox", targetKey: childKey };
    return { kind: "teamPage" };
  }

  // Nieto: solo visible en el hub de un nodo de la fila.
  if (rootTier !== "treeMap") return { kind: "teamPage" };
  const hub = getNode(childKey) ?? child;
  if (!childrenKnown(hub)) return { kind: "load", nodeKey: childKey };
  if (!shouldRenderInternalTeamHub(hub)) return { kind: "teamPage" };
  const target = findChild(hub, steps[2]!);
  if (!target) return { kind: "missing" };
  return { kind: "hub", hubKey: childKey, targetKey: orgMapNodeKey(target) };
}

/** Plan para la lista virtualizada de un equipo grande (>15). */
export function planListReveal(
  leader: OrgNode,
  steps: readonly RevealStep[],
):
  | { kind: "leader" }
  | { kind: "member"; index: number; targetKey: string }
  | { kind: "load" }
  | { kind: "teamPage" }
  | { kind: "missing" } {
  if (steps.length === 0) return { kind: "missing" };
  if (steps.length === 1) return { kind: "leader" };
  if (steps.length > 2) return { kind: "teamPage" };
  if (!childrenKnown(leader)) return { kind: "load" };
  const key = revealStepKey(steps[1]!);
  const index = leader.children.findIndex((m) => orgMapNodeKey(m) === key);
  if (index < 0) return { kind: "missing" };
  return { kind: "member", index, targetKey: key };
}

/** Vista que puede mostrar una ubicación cuando el lienzo actual no puede. */
export type RevealNavigation =
  | { kind: "main" }
  | { kind: "team"; bossIndex: number; boss: RevealStep };

/**
 * - Raíz, fila o hub del mapa principal (profundidad ≤ 2): el mapa principal.
 * - Lo demás (o si el mapa principal ya dijo que no puede): la página de
 *   equipo del jefe directo de esa posición, con la persona en su equipo.
 */
export function planRevealNavigation(
  location: Pick<OrgPersonLocation, "path">,
  options: { fromMain: boolean },
): RevealNavigation {
  const depth = location.path.length - 1;
  if (depth <= 0 || (!options.fromMain && depth <= 2)) return { kind: "main" };
  const bossIndex = depth - 1;
  const boss = location.path[bossIndex]!;
  return {
    kind: "team",
    bossIndex,
    boss: { personId: boss.personId, relationId: boss.relationId },
  };
}

/**
 * Migas para la página de equipo del jefe (`OrgTeamNavState.breadcrumb`):
 * ancestros entre la raíz y el jefe, sin incluir a ninguno de los dos. «Volver»
 * sube por la jerarquía real y, al vaciarse, regresa al mapa principal.
 */
export function buildRevealBreadcrumb(
  location: Pick<OrgPersonLocation, "path">,
  bossIndex: number,
): string[] {
  return location.path.slice(1, bossIndex).map((step) => step.personId);
}

/**
 * Zona del lienzo libre de paneles flotantes (resumen, ficha): para cada
 * panel que la tapa se queda la franja libre más grande (izquierda, derecha,
 * arriba o abajo). Un panel que dejaría una franja inútil se ignora.
 */
export function freeAreaAvoiding(
  size: FlowSize,
  obstacles: readonly ScreenRect[],
  minSize: FlowSize = { width: 220, height: 160 },
): ScreenRect {
  let area: ScreenRect = { left: 0, top: 0, width: size.width, height: size.height };
  for (const obstacle of obstacles) {
    const areaRight = area.left + area.width;
    const areaBottom = area.top + area.height;
    const left = Math.max(obstacle.left, area.left);
    const top = Math.max(obstacle.top, area.top);
    const right = Math.min(obstacle.left + obstacle.width, areaRight);
    const bottom = Math.min(obstacle.top + obstacle.height, areaBottom);
    if (right <= left || bottom <= top) continue;
    const candidates: ScreenRect[] = [
      { left: area.left, top: area.top, width: left - area.left, height: area.height },
      { left: right, top: area.top, width: areaRight - right, height: area.height },
      { left: area.left, top: area.top, width: area.width, height: top - area.top },
      { left: area.left, top: bottom, width: area.width, height: areaBottom - bottom },
    ].filter((c) => c.width >= minSize.width && c.height >= minSize.height);
    if (candidates.length === 0) continue;
    area = candidates.reduce((best, c) =>
      c.width * c.height > best.width * best.height ? c : best,
    );
  }
  return area;
}

/** Clave del estado de navegación con la posición a revelar al llegar. */
export const ORG_REVEAL_FOCUS_STATE_KEY = "orgRevealFocus";

/** Foco que viaja con la navegación hacia el mapa principal o un equipo. */
export type OrgRevealFocus = {
  location: OrgPersonLocation;
  /** Saltos de página ya hechos (evita rebotes entre vistas). */
  hop: number;
};

function isPathStep(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const step = value as Record<string, unknown>;
  return (
    typeof step.personId === "string" &&
    (step.relationId === null || typeof step.relationId === "string") &&
    typeof step.name === "string"
  );
}

/** Lee y valida el foco del estado de navegación; null si no hay o es inválido. */
export function readOrgRevealFocus(state: unknown): OrgRevealFocus | null {
  if (!state || typeof state !== "object") return null;
  const raw = (state as Record<string, unknown>)[ORG_REVEAL_FOCUS_STATE_KEY];
  if (!raw || typeof raw !== "object") return null;
  const focus = raw as Partial<OrgRevealFocus>;
  const location = focus.location as Partial<OrgPersonLocation> | undefined;
  if (
    typeof focus.hop !== "number" ||
    !location ||
    typeof location.nodeKey !== "string" ||
    !Array.isArray(location.path) ||
    location.path.length === 0 ||
    !location.path.every(isPathStep)
  ) {
    return null;
  }
  return { location: location as OrgPersonLocation, hop: focus.hop };
}

/**
 * Petición de ubicar a una persona al llegar al mapa principal desde otra
 * vista (p. ej. el explorador de competencias). A diferencia del foco, solo
 * lleva la persona: el mapa la localiza como el buscador de personas (ficha,
 * selector si tiene varias posiciones y avisos).
 */
export const ORG_LOCATE_PERSON_STATE_KEY = "orgLocatePerson";

export function buildOrgLocatePersonState(personId: string): Record<string, unknown> {
  return { [ORG_LOCATE_PERSON_STATE_KEY]: { personId } };
}

export function readOrgLocatePersonRequest(state: unknown): string | null {
  if (!state || typeof state !== "object") return null;
  const raw = (state as Record<string, unknown>)[ORG_LOCATE_PERSON_STATE_KEY];
  if (!raw || typeof raw !== "object") return null;
  const personId = (raw as { personId?: unknown }).personId;
  if (typeof personId !== "string") return null;
  const trimmed = personId.trim();
  return trimmed && trimmed.length <= 64 ? trimmed : null;
}

/** Selector de la tarjeta de una posición (`data-org-node-key`). */
export function orgNodeKeySelector(nodeKey: string): string {
  return `[data-org-node-key="${nodeKey.replace(/["\\]/g, "\\$&")}"]`;
}

/** Duración del resaltado temporal de la persona localizada. */
export const REVEAL_HIGHLIGHT_MS = 3200;

/** Petición de revelación que una página entrega a su lienzo o lista. */
export type OrgRevealRequest = {
  /** Único por intento: un cambio cancela el anterior. */
  id: number;
  /** Raíz del lienzo → persona (ambos incluidos). */
  steps: RevealStep[];
};

export type OrgRevealOutcome =
  /** Visible, encuadrada y resaltada. */
  | "shown"
  /** Este lienzo no la dibuja: hace falta la página de equipo del jefe. */
  | "teamPage"
  /** La ruta no coincide con el árbol cargado. */
  | "missing"
  /** Falló la carga de un nivel. */
  | "error";
