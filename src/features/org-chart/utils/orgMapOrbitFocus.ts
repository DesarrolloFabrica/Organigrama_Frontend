/**
 * Localizar el bloque «Vacantes Orbit» de un nodo en el lienzo.
 *
 * - Al abrir un nodo, el encuadre muestra su encabezado y el bloque si caben
 *   con un zoom legible; si el equipo es demasiado alto, el encuadre queda
 *   anclado al encabezado y el bloque se alcanza desde el indicador
 *   «Plazas solicitadas» del resumen (evento de foco).
 * - Funciones puras para el cálculo; el lienzo aplica el resultado.
 */

/** Zoom mínimo con el que el texto de las tarjetas sigue siendo legible. */
export const ORBIT_LEGIBLE_MIN_ZOOM = 0.7;
/** Zoom máximo al enfocar el bloque desde el indicador. */
export const ORBIT_FOCUS_MAX_ZOOM = 1;
/** Margen (px de pantalla) alrededor del nodo al encuadrarlo completo. */
export const ORBIT_REVEAL_MARGIN_PX = 28;

export type FlowRect = { x: number; y: number; width: number; height: number };
export type FlowSize = { width: number; height: number };
export type FlowViewport = { x: number; y: number; zoom: number };

export type OrbitRevealPlan =
  /** Encabezado y bloque caben con zoom legible: se ve el nodo completo. */
  | { kind: "fit"; viewport: FlowViewport }
  /** No caben: encabezado arriba, el bloque queda accesible desde el indicador. */
  | { kind: "anchor-header"; viewport: FlowViewport }
  /** El encuadre actual ya muestra el nodo completo. */
  | { kind: "none" };

function isInside(rect: FlowRect, viewport: FlowViewport, size: FlowSize) {
  const left = rect.x * viewport.zoom + viewport.x;
  const top = rect.y * viewport.zoom + viewport.y;
  const right = left + rect.width * viewport.zoom;
  const bottom = top + rect.height * viewport.zoom;
  return left >= -1 && top >= -1 && right <= size.width + 1 && bottom <= size.height + 1;
}

type NodeFrameInput = {
  nodeRect: FlowRect;
  current: FlowViewport;
  size: FlowSize;
  maxZoom: number;
  minLegibleZoom?: number;
  marginPx?: number;
};

/**
 * Encuadre al aparecer el bloque de Orbit dentro de un nodo abierto. El nodo
 * contiene encabezado, equipo y, al final, el bloque: verlo completo es ver
 * ambos. `maxZoom` limita el acercamiento (el del hub). Si el encuadre actual
 * ya lo muestra completo, no se mueve.
 */
export function planOrbitReveal(input: NodeFrameInput): OrbitRevealPlan {
  if (!hasArea(input)) return { kind: "none" };
  if (isInside(input.nodeRect, input.current, input.size)) return { kind: "none" };
  return planNodeFrame(input);
}

function hasArea({ nodeRect, size }: NodeFrameInput): boolean {
  return (
    nodeRect.width > 0 && nodeRect.height > 0 && size.width > 0 && size.height > 0
  );
}

/**
 * Encuadre de un nodo abierto que tiene bloque de Orbit, haya o no encuadre
 * previo: nodo completo con zoom legible o, si no cabe, encabezado arriba.
 */
export function planNodeFrame({
  nodeRect,
  current,
  size,
  maxZoom,
  minLegibleZoom = ORBIT_LEGIBLE_MIN_ZOOM,
  marginPx = ORBIT_REVEAL_MARGIN_PX,
}: NodeFrameInput): Exclude<OrbitRevealPlan, { kind: "none" }> {
  const availW = Math.max(1, size.width - marginPx * 2);
  const availH = Math.max(1, size.height - marginPx * 2);
  const fitZoom = Math.min(
    availW / nodeRect.width,
    availH / nodeRect.height,
    maxZoom,
  );
  const centerX = nodeRect.x + nodeRect.width / 2;

  if (fitZoom >= minLegibleZoom) {
    const centerY = nodeRect.y + nodeRect.height / 2;
    return {
      kind: "fit",
      viewport: {
        x: size.width / 2 - centerX * fitZoom,
        y: size.height / 2 - centerY * fitZoom,
        zoom: fitZoom,
      },
    };
  }

  // Equipo demasiado alto: se conserva el zoom (al menos legible y sin pasar
  // del máximo) y el encabezado queda arriba para mostrar más equipo.
  const zoom = Math.min(Math.max(current.zoom, minLegibleZoom), maxZoom);
  return {
    kind: "anchor-header",
    viewport: {
      x: size.width / 2 - centerX * zoom,
      y: marginPx - nodeRect.y * zoom,
      zoom,
    },
  };
}

/** Rectángulo de pantalla relativo al lienzo (px). */
export type ScreenRect = { left: number; top: number; width: number; height: number };

/**
 * Zona del lienzo que no tapa el panel de resumen: la mayor entre la franja a
 * la derecha del panel y la franja sobre él. Sin solape, el lienzo completo.
 */
export function freeCanvasArea(size: FlowSize, panel: ScreenRect | null): ScreenRect {
  const full = { left: 0, top: 0, width: size.width, height: size.height };
  if (!panel) return full;
  const right = Math.min(size.width, panel.left + panel.width);
  const bottom = Math.min(size.height, panel.top + panel.height);
  const overlaps =
    right > 0 && bottom > 0 && panel.left < size.width && panel.top < size.height;
  if (!overlaps) return full;
  const rightStrip = { left: right, top: 0, width: size.width - right, height: size.height };
  const topStrip = { left: 0, top: 0, width: size.width, height: Math.max(0, panel.top) };
  return rightStrip.width * rightStrip.height >= topStrip.width * topStrip.height
    ? rightStrip
    : topStrip;
}

/**
 * Viewport para enfocar el bloque desde el indicador del resumen: el bloque
 * queda centrado en la zona libre (`area`), con zoom legible.
 */
export function planOrbitBlockFocus({
  blockRect,
  current,
  size,
  area = { left: 0, top: 0, width: size.width, height: size.height },
  minZoom = ORBIT_LEGIBLE_MIN_ZOOM,
  maxZoom = ORBIT_FOCUS_MAX_ZOOM,
  marginPx = ORBIT_REVEAL_MARGIN_PX,
}: {
  blockRect: FlowRect;
  current: FlowViewport;
  size: FlowSize;
  area?: ScreenRect;
  minZoom?: number;
  maxZoom?: number;
  marginPx?: number;
}): FlowViewport {
  const availW = Math.max(1, area.width - marginPx * 2);
  const availH = Math.max(1, area.height - marginPx * 2);
  const fit = Math.min(
    availW / Math.max(1, blockRect.width),
    availH / Math.max(1, blockRect.height),
  );
  // Si el zoom actual ya es legible y el bloque cabe, no se cambia.
  const preferred = current.zoom >= minZoom ? current.zoom : minZoom;
  const zoom = Math.max(minZoom, Math.min(preferred, fit, maxZoom));
  const centerX = blockRect.x + blockRect.width / 2;
  const centerY = blockRect.y + blockRect.height / 2;
  return {
    x: area.left + area.width / 2 - centerX * zoom,
    y: area.top + area.height / 2 - centerY * zoom,
    zoom,
  };
}

/** Evento del resumen al lienzo: «llévame al bloque de este nodo». */
export const ORBIT_FOCUS_EVENT = "org-map:focus-orbit-requisitions";

export type OrbitFocusDetail = { personId: string; handled: boolean };

/** Selector del bloque de un nodo (mapa o vista de lista). */
export function orbitBlockSelector(personId: string): string {
  return `section[data-orbit-owner-id="${personId.replace(/["\\]/g, "\\$&")}"]`;
}

/**
 * Pide al lienzo que muestre el bloque de `personId`. Si ningún lienzo lo
 * atiende (vista de lista), desplaza la página hasta el bloque. Devuelve si
 * hubo destino.
 */
export function requestOrbitBlockFocus(personId: string): boolean {
  if (typeof window === "undefined") return false;
  const detail: OrbitFocusDetail = { personId, handled: false };
  window.dispatchEvent(new CustomEvent(ORBIT_FOCUS_EVENT, { detail }));
  if (detail.handled) return true;
  const el = document.querySelector(orbitBlockSelector(personId));
  if (!(el instanceof HTMLElement)) return false;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  return true;
}
