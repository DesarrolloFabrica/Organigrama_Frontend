import type { MutableRefObject, ReactElement } from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ReactFlow,
  MarkerType,
  useOnViewportChange,
  useReactFlow,
  type Node,
} from "@xyflow/react";
import type { OrgMapExpansionPersisted } from "../state/orgChartMainSession";
import "@xyflow/react/dist/style.css";

import type { OrgNode } from "../types";
import { orgNodeHasDirectReports } from "../types";
import { OrgMapNode } from "./OrgMapNode";
import { buildVisibleSubtree } from "../utils/buildVisibleSubtree";
import {
  resolveTeamDisplayTier,
  resolveTeamNavigation,
  shouldNavigateToTeamListPage,
  shouldRenderHorizontalRow,
  shouldRenderInternalTeamHub,
  shouldRenderTeamBox,
} from "../utils/orgMapDisplayPolicy";
import {
  buildOrgMap,
  orbitRequisitionsNodeId,
  orbitRequisitionsNodePosition,
  orgMapNodeKey,
  type OrgMapNodeData,
} from "../utils/orgMapLayout";
import {
  orgMapNodeThemeToCssVars,
  resolveOrgMapTheme,
  resolveOrgMapVisualLevel,
} from "../utils/orgMapLevelTheme";
import { OrgMapOrbitRequisitionsNode } from "./OrgMapOrbitRequisitionsNode";
import type { OrgMapOrbitRequisitionsNodeData } from "./OrgMapOrbitRequisitions";
import {
  useOrbitRequisitionCards,
  useOrbitRequisitionOwnerIds,
} from "../../../lib/react-query/hooks";
import {
  ORBIT_FOCUS_EVENT,
  freeCanvasArea,
  planNodeFrame,
  planOrbitBlockFocus,
  planOrbitReveal,
  type FlowRect,
  type FlowViewport,
  type OrbitFocusDetail,
} from "../utils/orgMapOrbitFocus";
import { truncateTreeToMaxLevels } from "../utils/truncateOrgTreeLevels";
import { RadarBackground } from "./RadarBackground";
import { OrgMapSelectionProvider } from "../context/OrgMapSelectionContext";
import { OrgRevealHighlightContext } from "../context/OrgRevealHighlightContext";
import {
  freeAreaAvoiding,
  orgNodeKeySelector,
  planCanvasReveal,
  REVEAL_HIGHLIGHT_MS,
  type OrgRevealOutcome,
  type OrgRevealRequest,
} from "../utils/orgTreeReveal";
import { useOrgPerfLite } from "../context/OrgPerfLiteContext";
import {
  resolveCoordinationEmblem,
  resolveCoordinationEmblemFromAssignmentLabel,
  resolveNodeCoordinationContext,
} from "../config/coordinationEmblems";
import { orgNodeMatchesTarget } from "../utils/findNodeInTree";
import {
  useActivateFlowIdentity,
  useFlowAreaIdentity,
} from "../../../contexts/RouteTransitionContext";
import type { FlowLoadingIdentity } from "../../../components/PageLoadingScreen";

type Props = {
  root: OrgNode;
  selectedPersonId: string | null;
  selectedRelationId?: string | null;
  onSelectNode: (id: string, relationId?: string | null) => void;
  variant?: "default" | "fullscreen";
  maxRenderLevels?: number;
  initialShowRootChildren?: boolean;
  onExploreTeam?: (nodeId: string, relationId?: string | null) => void;
  /**
   * Carga hijos directos bajo demanda y actualiza el árbol en la página.
   * `relationId` (posición visual) permite pedir el equipo de una posición
   * concreta cuando la misma persona ocupa varias.
   */
  onLoadChildren?: (
    parentId: string,
    relationId?: string | null,
  ) => Promise<OrgNode[]>;
  /** Tras materializar hijos directos (carga o ya en árbol): prefetch / hints. */
  onDirectChildrenVisible?: (parentId: string, children: OrgNode[]) => void;
  /** Estado de mapa persistido (expansión + viewport) para restaurar al volver a /org. */
  persistedMapState?: OrgMapExpansionPersisted | null;
  onPersistedMapStateChange?: (state: OrgMapExpansionPersisted) => void;
  showBackButton?: boolean;
  onBack?: () => void;
  /** Se dispara cuando el nodo expandido cambia (null = ninguno expandido). */
  onExpandedNodeChange?: (nodeId: string | null) => void;
  /**
   * Identidad heredada del ancestro para una raíz sin identidad propia (vista
   * de equipo). Si se omite, se usa la identidad activa del flujo.
   */
  rootInheritedIdentity?: FlowLoadingIdentity | null;
  /**
   * Buscador de personas: abrir lo necesario para que la posición
   * (`steps`: raíz del lienzo → persona) quede visible, encuadrarla y
   * resaltarla. Un `id` nuevo cancela la petición anterior.
   */
  revealRequest?: OrgRevealRequest | null;
  /** Resultado de `revealRequest` (una vez por `id`). */
  onRevealResult?: (requestId: number, outcome: OrgRevealOutcome) => void;
};

type CameraIntent = {
  parentId: string;
  /** `true` = acaba de expandir; `false` = acaba de colapsar */
  expanded: boolean;
};

const CAMERA_DURATION_MS = 650;
const CAMERA_PADDING = 0.2;
const CAMERA_MAX_ZOOM = 1.06;
const CAMERA_MIN_ZOOM = 0.28;

/**
 * Ajusta viewport tras expandir/colapsar (debe vivir dentro de `<ReactFlow>` para `useReactFlow`).
 * Doble `requestAnimationFrame` para dejar medir nodos; `fitView({ nodes })` encuadra nodos relevantes.
 */
function OrgMapViewCamera({
  cameraNonce,
  expansionStateKey,
  cameraIntentRef,
  nodeByIdRef,
  layoutRootId,
}: {
  cameraNonce: number;
  expansionStateKey: string;
  cameraIntentRef: MutableRefObject<CameraIntent | null>;
  nodeByIdRef: MutableRefObject<Map<string, OrgNode>>;
  layoutRootId: string;
}) {
  const { fitView, getInternalNode, getNodes, getViewport, setViewport } =
    useReactFlow();

  useEffect(() => {
    if (cameraNonce === 0) return;

    const intent = cameraIntentRef.current;
    if (!intent) return;

    const snapshot: CameraIntent = { ...intent };
    const { parentId, expanded } = snapshot;
    const full = nodeByIdRef.current.get(parentId);
    if (!full) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reducedMotion ? 0 : CAMERA_DURATION_MS;

    let raf1 = 0;
    let raf2 = 0;
    let timeoutId = 0;
    let ranFit = false;

    const runFit = () => {
      if (!ranFit) {
        cameraIntentRef.current = null;
        ranFit = true;
      }

      const all = getNodes();
      const byId = new Map(all.map((n) => [n.id, n]));

      let targetIds: string[];
      let fitPadding: number | undefined = CAMERA_PADDING;
      let fitMaxZoom = CAMERA_MAX_ZOOM;

      if (expanded) {
        const isRoot = parentId === layoutRootId;
        if (isRoot && shouldRenderHorizontalRow(full)) {
          // Incluye la sección de Orbit bajo la fila si ya está en el lienzo.
          targetIds = [
            parentId,
            ...full.children.map((c) => orgMapNodeKey(c)),
            orbitRequisitionsNodeId(parentId),
          ];
        } else if (!orgNodeHasDirectReports(full)) {
          // Sin equipo, solo con requisiciones propias: encuadre normal (la
          // caja es pequeña y el acercamiento del hub la ampliaría de más).
          targetIds = isRoot
            ? [parentId, orbitRequisitionsNodeId(parentId)]
            : [parentId];
        } else {
          targetIds = [parentId];
          fitPadding = 0.06;
          fitMaxZoom = 1.42;
          // Con bloque de Orbit ya dibujado (consulta en caché), el nodo
          // completo puede pedir un zoom ilegible: mismo criterio que al
          // aparecer el bloque después (nodo completo o encabezado arriba).
          const container = document.querySelector(".org-map-flow");
          const internal = getInternalNode(parentId);
          const width = internal?.measured?.width;
          const height = internal?.measured?.height;
          if (
            container instanceof HTMLElement &&
            internal &&
            width &&
            height &&
            container.clientWidth > 0 &&
            container.clientHeight > 0 &&
            flowNodeElement(container, parentId)?.querySelector(
              "section[data-orbit-requisitions]",
            )
          ) {
            const position = internal.internals.positionAbsolute;
            const plan = planNodeFrame({
              nodeRect: { x: position.x, y: position.y, width, height },
              current: getViewport(),
              size: {
                width: container.clientWidth,
                height: container.clientHeight,
              },
              maxZoom: fitMaxZoom,
            });
            void setViewport(plan.viewport, { duration });
            return;
          }
        }
      } else if (parentId === layoutRootId) {
        targetIds = [parentId];
      } else {
        const rootFull = nodeByIdRef.current.get(layoutRootId);
        targetIds =
          rootFull && shouldRenderHorizontalRow(rootFull)
            ? [layoutRootId, ...rootFull.children.map((c) => orgMapNodeKey(c))]
            : [layoutRootId];
      }

      const nodes = targetIds
        .map((id) => byId.get(id))
        .filter((n): n is NonNullable<typeof n> => n != null);

      if (nodes.length === 0) return;

      void fitView({
        nodes,
        padding: fitPadding,
        duration,
        minZoom: CAMERA_MIN_ZOOM,
        maxZoom: fitMaxZoom,
      });
    };

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        runFit();
        if (expanded && duration > 0) {
          timeoutId = window.setTimeout(
            runFit,
            snapshot.parentId === layoutRootId ? 48 : 140,
          );
        }
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (timeoutId) window.clearTimeout(timeoutId);
      if (!ranFit) {
        cameraIntentRef.current = snapshot;
      }
    };
  }, [
    cameraNonce,
    expansionStateKey,
    cameraIntentRef,
    fitView,
    getInternalNode,
    getNodes,
    getViewport,
    setViewport,
    layoutRootId,
    nodeByIdRef,
  ]);

  return null;
}

const INITIAL_CENTER_VISUAL_OFFSET_X = 0;
const INITIAL_CENTER_VISUAL_OFFSET_Y = -20;
const INITIAL_CENTER_ZOOM = 0.82;
const INITIAL_CENTER_NODE_W = 360;
const INITIAL_CENTER_NODE_H = 260;
const VIEWPORT_APPLY_MAX_ATTEMPTS = 32;

type ViewportXYZoom = { x: number; y: number; zoom: number };

/** Centra el lienzo sobre el bounding box de los nodos; devuelve null si aún no hay nodos. */
function centerViewportOnNodes(
  getNodes: ReturnType<typeof useReactFlow>["getNodes"],
  setViewport: ReturnType<typeof useReactFlow>["setViewport"],
  zoom = INITIAL_CENTER_ZOOM,
): ViewportXYZoom | null {
  const nodes = getNodes();
  if (nodes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of nodes) {
    const w = node.width ?? INITIAL_CENTER_NODE_W;
    const h = node.height ?? INITIAL_CENTER_NODE_H;
    const ox = node.origin?.[0] ?? 0;
    const oy = node.origin?.[1] ?? 0;
    const left = node.position.x - ox * w;
    const top = node.position.y - oy * h;
    minX = Math.min(minX, left);
    minY = Math.min(minY, top);
    maxX = Math.max(maxX, left + w);
    maxY = Math.max(maxY, top + h);
  }

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  const container = document.querySelector(".org-map-flow");
  if (!(container instanceof HTMLElement)) return null;

  const width = container.clientWidth;
  const height = container.clientHeight;
  if (width <= 0 || height <= 0) return null;

  const x = width / 2 - centerX * zoom + INITIAL_CENTER_VISUAL_OFFSET_X;
  const y = height / 2 - centerY * zoom + INITIAL_CENTER_VISUAL_OFFSET_Y;
  const viewport = { x, y, zoom };

  setViewport(viewport, { duration: 0 });
  return viewport;
}

/** Espera a que React Flow tenga nodos medidos antes de aplicar viewport. */
function scheduleViewportApply(apply: () => boolean | void): () => void {
  let cancelled = false;
  let attempt = 0;
  let rafOuter = 0;
  let rafInner = 0;

  const tick = () => {
    if (cancelled) return;
    attempt += 1;
    if (apply() || attempt >= VIEWPORT_APPLY_MAX_ATTEMPTS) return;
    rafInner = requestAnimationFrame(tick);
  };

  rafOuter = requestAnimationFrame(() => {
    rafInner = requestAnimationFrame(tick);
  });

  return () => {
    cancelled = true;
    cancelAnimationFrame(rafOuter);
    cancelAnimationFrame(rafInner);
  };
}

function OrgMapViewportPersistence({
  persistedViewport,
  layoutKey,
  expansionPatch,
  onPersistedMapStateChange,
  lastViewportRef,
}: {
  persistedViewport: OrgMapExpansionPersisted["viewport"];
  layoutKey: string;
  expansionPatch: Pick<
    OrgMapExpansionPersisted,
    "showRootChildren" | "expandedHubNodeId"
  >;
  onPersistedMapStateChange?: (state: OrgMapExpansionPersisted) => void;
  lastViewportRef: MutableRefObject<OrgMapExpansionPersisted["viewport"]>;
}) {
  const { getNodes, setViewport } = useReactFlow();
  const appliedLayoutKeyRef = useRef<string | null>(null);
  const prevLayoutKeyRef = useRef<string | null>(null);
  const viewportPersistTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!persistedViewport) return;
    if (appliedLayoutKeyRef.current === layoutKey) return;

    const prevKey = prevLayoutKeyRef.current;
    prevLayoutKeyRef.current = layoutKey;

    const [show, hub] = layoutKey.split("|");
    const [prevShow, prevHub] = (prevKey ?? "").split("|");
    const expansionUnchanged =
      prevKey != null && show === prevShow && hub === prevHub;

    return scheduleViewportApply(() => {
      if (getNodes().length === 0) return false;

      if (expansionUnchanged) {
        const centered = centerViewportOnNodes(
          getNodes,
          setViewport,
          persistedViewport.zoom,
        );
        if (!centered) return false;
        lastViewportRef.current = centered;
        appliedLayoutKeyRef.current = layoutKey;
        return true;
      }

      setViewport(persistedViewport, { duration: 0 });
      lastViewportRef.current = persistedViewport;
      appliedLayoutKeyRef.current = layoutKey;
      return true;
    });
  }, [layoutKey, persistedViewport, getNodes, setViewport, lastViewportRef]);

  useOnViewportChange({
    onEnd: (viewport) => {
      const next = {
        x: viewport.x,
        y: viewport.y,
        zoom: viewport.zoom,
      };
      lastViewportRef.current = next;
      if (viewportPersistTimerRef.current !== null) {
        window.clearTimeout(viewportPersistTimerRef.current);
      }
      viewportPersistTimerRef.current = window.setTimeout(() => {
        viewportPersistTimerRef.current = null;
        onPersistedMapStateChange?.({
          ...expansionPatch,
          viewport: next,
        });
      }, 200);
    },
  });

  useEffect(
    () => () => {
      if (viewportPersistTimerRef.current !== null) {
        window.clearTimeout(viewportPersistTimerRef.current);
      }
    },
    [],
  );

  return null;
}

/**
 * Centrado inicial del viewport según el bounding box de los nodos (sin `fitView`).
 * Reintenta hasta que React Flow registra nodos (vuelta a /org con árbol restaurado).
 */
function OrgMapInitialCenter({
  nodesKey,
  enabled,
}: {
  nodesKey: string;
  enabled: boolean;
}) {
  const { getNodes, setViewport } = useReactFlow();
  const centeredKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (centeredKeyRef.current === nodesKey) return;

    return scheduleViewportApply(() => {
      const centered = centerViewportOnNodes(getNodes, setViewport);
      if (!centered) return false;
      centeredKeyRef.current = nodesKey;
      return true;
    });
  }, [nodesKey, enabled, getNodes, setViewport]);

  return null;
}

/**
 * Tipos de nodos personalizados disponibles para React Flow.
 */
const nodeTypes = {
  orgNode: OrgMapNode,
  orbitRequisitions: OrgMapOrbitRequisitionsNode,
};

/** Ancho por columna de las tarjetas de Orbit en el nodo de lienzo. */
const ORBIT_CARD_COLUMN_PX = 250;
/** Alto estimado de la sección de Orbit mientras React Flow no la mide. */
const ORBIT_NODE_ESTIMATED_H = 220;

/**
 * Encuadra la raíz, su fila y la sección de Orbit cuando esta aparece (llega
 * después del primer centrado porque depende de la consulta). Una sola vez por
 * sección: si el usuario mueve el mapa después, no se vuelve a mover.
 */
function OrgMapOrbitRequisitionsReveal({
  orbitNodeId,
  rowNodeIds,
  userMovedRef,
}: {
  orbitNodeId: string | null;
  rowNodeIds: string[];
  /** El usuario movió el lienzo: su encuadre se respeta. */
  userMovedRef: MutableRefObject<boolean>;
}) {
  const { fitBounds, getInternalNode, getNodes } = useReactFlow();
  const revealedRef = useRef<string | null>(null);
  const rowKey = rowNodeIds.join("|");

  useEffect(() => {
    if (!orbitNodeId) {
      revealedRef.current = null;
      return;
    }
    if (revealedRef.current === orbitNodeId) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let timeoutId = 0;
    let attempts = 0;
    // Con `onlyRenderVisibleElements` un nodo fuera de la vista no se mide:
    // el rectángulo usa la posición conocida y, sin medida, un alto estimado.
    const tryReveal = () => {
      if (userMovedRef.current) {
        revealedRef.current = orbitNodeId;
        return;
      }
      const wanted = new Set([...rowKey.split("|"), orbitNodeId]);
      const nodes = getNodes().filter((n) => wanted.has(n.id));
      const orbit = nodes.find((n) => n.id === orbitNodeId);
      // Los nodos son controlados (sin onNodesChange): las medidas viven en
      // los nodos internos de React Flow, no en `getNodes()`.
      const measuredOf = (id: string) => getInternalNode(id)?.measured;
      const rowMeasured = nodes.some(
        (n) => n.id !== orbitNodeId && measuredOf(n.id)?.height,
      );
      if (!orbit || !rowMeasured) {
        attempts += 1;
        if (attempts < 60) raf = requestAnimationFrame(tryReveal);
        return;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const n of nodes) {
        const styleWidth =
          typeof n.style?.width === "number" ? n.style.width : undefined;
        const measured = measuredOf(n.id);
        const w = measured?.width ?? styleWidth ?? INITIAL_CENTER_NODE_W;
        const h =
          measured?.height ??
          (n.id === orbitNodeId ? ORBIT_NODE_ESTIMATED_H : INITIAL_CENTER_NODE_H);
        const left = n.position.x - (n.origin?.[0] ?? 0) * w;
        const top = n.position.y - (n.origin?.[1] ?? 0) * h;
        minX = Math.min(minX, left);
        minY = Math.min(minY, top);
        maxX = Math.max(maxX, left + w);
        maxY = Math.max(maxY, top + h);
      }
      revealedRef.current = orbitNodeId;
      void fitBounds(
        { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
        { padding: 0.12, duration: reducedMotion ? 0 : CAMERA_DURATION_MS },
      );
    };
    // Después del centrado inicial (que se programa con dos frames).
    timeoutId = window.setTimeout(() => {
      raf = requestAnimationFrame(tryReveal);
    }, 120);
    return () => {
      window.clearTimeout(timeoutId);
      cancelAnimationFrame(raf);
    };
  }, [fitBounds, getInternalNode, getNodes, orbitNodeId, rowKey, userMovedRef]);

  return null;
}

/** Rectángulo de pantalla → coordenadas del lienzo con el viewport actual. */
function screenRectToFlow(
  rect: DOMRect,
  container: DOMRect,
  viewport: FlowViewport,
): FlowRect {
  return {
    x: (rect.left - container.left - viewport.x) / viewport.zoom,
    y: (rect.top - container.top - viewport.y) / viewport.zoom,
    width: rect.width / viewport.zoom,
    height: rect.height / viewport.zoom,
  };
}

function flowNodeElement(container: Element, nodeId: string): Element | null {
  return container.querySelector(
    `.react-flow__node[data-id="${nodeId.replace(/["\\]/g, "\\$&")}"]`,
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Frames máximos esperando a que el nodo abierto tenga su bloque medido. */
const ORBIT_BLOCK_REVEAL_MAX_FRAMES = 90;

/**
 * Encuadre al aparecer el bloque «Vacantes Orbit» dentro del nodo abierto
 * (caja de equipo de la raíz o hub de la fila 2). La consulta de Orbit llega
 * después del encuadre de la apertura, así que el bloque crece por debajo:
 * - si encabezado y bloque caben con zoom legible, se ve el nodo completo;
 * - si no, el encabezado queda arriba y el bloque se alcanza desde el
 *   indicador «Plazas solicitadas» del resumen.
 * Una vez por apertura; si el usuario movió el lienzo, no se toca, y las
 * actualizaciones de Orbit (misma apertura) tampoco lo mueven.
 */
function OrgMapOrbitBlockReveal({
  ownerKey,
  hasCards,
  userMovedRef,
  skipInitial,
}: {
  ownerKey: string | null;
  hasCards: boolean;
  userMovedRef: MutableRefObject<boolean>;
  /** Viewport restaurado al volver a la página: la primera apertura no se mueve. */
  skipInitial: boolean;
}) {
  const { getInternalNode, getViewport, setViewport } = useReactFlow();
  const revealedRef = useRef<string | null>(null);
  const activatedRef = useRef<{ key: string | null; at: number }>({
    key: null,
    at: 0,
  });
  const skipInitialRef = useRef(skipInitial);

  useEffect(() => {
    if (activatedRef.current.key === ownerKey) return;
    activatedRef.current = { key: ownerKey, at: performance.now() };
    if (!ownerKey) return;
    if (skipInitialRef.current) {
      skipInitialRef.current = false;
      revealedRef.current = ownerKey;
      return;
    }
    // Nueva apertura (la acción de abrir ya limpió `userMovedRef`).
    revealedRef.current = null;
  }, [ownerKey]);

  useEffect(() => {
    if (!ownerKey || !hasCards) return;
    if (revealedRef.current === ownerKey) return;
    const duration = prefersReducedMotion() ? 0 : CAMERA_DURATION_MS;
    let raf = 0;
    let frames = 0;
    let lastHeight = -1;
    let stableFrames = 0;

    const tick = () => {
      if (revealedRef.current === ownerKey) return;
      if (userMovedRef.current) {
        revealedRef.current = ownerKey;
        return;
      }
      const retry = () => {
        frames += 1;
        if (frames < ORBIT_BLOCK_REVEAL_MAX_FRAMES) {
          raf = requestAnimationFrame(tick);
        }
      };
      const container = document.querySelector(".org-map-flow");
      const nodeEl = container ? flowNodeElement(container, ownerKey) : null;
      const block = nodeEl?.querySelector("section[data-orbit-requisitions]");
      if (!(container instanceof HTMLElement) || !nodeEl || !block) {
        retry();
        return;
      }
      // Medidas del lienzo (no dependen del zoom ni de una animación en curso).
      const internal = getInternalNode(ownerKey);
      const width = internal?.measured?.width;
      const height = internal?.measured?.height;
      if (!internal || !width || !height) {
        retry();
        return;
      }
      const position = internal.internals.positionAbsolute;
      const nodeRect = { x: position.x, y: position.y, width, height };      const viewport = getViewport();
      // Espera a que el alto se estabilice (tarjetas e imágenes ya medidas).
      if (Math.abs(nodeRect.height - lastHeight) > 0.5) {
        lastHeight = nodeRect.height;
        stableFrames = 0;
        retry();
        return;
      }
      stableFrames += 1;
      if (stableFrames < 2) {
        retry();
        return;
      }
      revealedRef.current = ownerKey;
      const plan = planOrbitReveal({
        nodeRect,
        current: viewport,
        size: { width: container.clientWidth, height: container.clientHeight },
        maxZoom: CAMERA_MAX_ZOOM,
      });
      if (plan.kind === "none") return;
      void setViewport(plan.viewport, { duration });
    };

    // Después del encuadre de la apertura (dos frames + animación).
    const wait = Math.max(
      0,
      activatedRef.current.at + CAMERA_DURATION_MS + 200 - performance.now(),
    );
    const timeoutId = window.setTimeout(() => {
      raf = requestAnimationFrame(tick);
    }, wait);
    return () => {
      window.clearTimeout(timeoutId);
      cancelAnimationFrame(raf);
    };
  }, [getInternalNode, getViewport, hasCards, ownerKey, setViewport, userMovedRef]);

  return null;
}

/** Alto supuesto del bloque cuando su nodo está fuera de vista (no se dibuja). */
const ORBIT_BLOCK_FALLBACK_H = 260;

/**
 * Atiende el indicador «Plazas solicitadas» del resumen: centra el lienzo en
 * el bloque de Orbit de ese nodo. `targets`: persona → nodo del lienzo que
 * dibuja su bloque (nodo abierto o sección bajo la fila de la raíz).
 */
function OrgMapOrbitFocus({
  targets,
}: {
  targets: ReadonlyMap<string, string>;
}) {
  const { getInternalNode, getViewport, setViewport } = useReactFlow();
  const targetsRef = useRef(targets);
  useLayoutEffect(() => {
    targetsRef.current = targets;
  }, [targets]);

  useEffect(() => {
    const timers = new Set<number>();
    const onFocus = (event: Event) => {
      const detail = (event as CustomEvent<OrbitFocusDetail>).detail;
      if (!detail || detail.handled) return;
      const nodeId = targetsRef.current.get(detail.personId);
      const container = document.querySelector(".org-map-flow");
      if (!nodeId || !(container instanceof HTMLElement)) return;
      detail.handled = true;
      const duration = prefersReducedMotion() ? 0 : CAMERA_DURATION_MS;

      /** Devuelve si encontró el bloque dibujado (posición exacta). */
      const focus = (): boolean => {
        const viewport = getViewport();
        const nodeEl = flowNodeElement(container, nodeId);
        const block = nodeEl?.querySelector("section[data-orbit-requisitions]");
        let rect: FlowRect;
        if (block) {
          rect = screenRectToFlow(
            block.getBoundingClientRect(),
            container.getBoundingClientRect(),
            viewport,
          );
        } else {
          // Nodo fuera de vista: el bloque va al pie del nodo.
          const internal = getInternalNode(nodeId);
          const w = internal?.measured?.width;
          const h = internal?.measured?.height;
          if (!internal || !w || !h) return false;
          const blockH = Math.min(h, ORBIT_BLOCK_FALLBACK_H);
          const pos = internal.internals.positionAbsolute;
          rect = { x: pos.x, y: pos.y + h - blockH, width: w, height: blockH };
        }
        // El panel de resumen flota sobre el lienzo: el bloque va a la zona libre.
        const containerRect = container.getBoundingClientRect();
        const panelEl =
          document.querySelector(".node-summary-panel__shell") ??
          document.querySelector(".node-summary-panel__dock");
        const panelRect = panelEl?.getBoundingClientRect();
        const size = {
          width: container.clientWidth,
          height: container.clientHeight,
        };
        const next = planOrbitBlockFocus({
          blockRect: rect,
          current: viewport,
          size,
          area: freeCanvasArea(
            size,
            panelRect && panelRect.width > 0
              ? {
                  left: panelRect.left - containerRect.left,
                  top: panelRect.top - containerRect.top,
                  width: panelRect.width,
                  height: panelRect.height,
                }
              : null,
          ),
        });
        void setViewport(next, { duration });
        return Boolean(block);
      };

      if (!focus()) {
        // Ya en vista, el nodo se dibuja: segunda pasada con la posición real.
        const id = window.setTimeout(() => {
          timers.delete(id);
          focus();
        }, duration + 80);
        timers.add(id);
      }
    };
    window.addEventListener(ORBIT_FOCUS_EVENT, onFocus);
    return () => {
      window.removeEventListener(ORBIT_FOCUS_EVENT, onFocus);
      for (const id of timers) window.clearTimeout(id);
    };
  }, [getInternalNode, getViewport, setViewport]);

  return null;
}

/** Encuadre pendiente de una revelación del buscador. */
type RevealFrame = {
  id: number;
  /** Clave de la posición buscada. */
  targetKey: string;
  /** Nodo del lienzo que la contiene como mini tarjeta (caja o hub); null si es nodo propio. */
  ownerKey: string | null;
};

/** Frames máximos esperando a que la posición se dibuje y se estabilice. */
const REVEAL_MAX_FRAMES = 240;
/** Frames mínimos tras abrir: deja actuar antes al viewport persistido. */
const REVEAL_MIN_FRAMES = 6;
/** Frames con el mismo rectángulo para considerar estable el diseño. */
const REVEAL_STABLE_FRAMES = 3;

function sameRect(a: FlowRect, b: FlowRect): boolean {
  return (
    Math.abs(a.x - b.x) < 0.5 &&
    Math.abs(a.y - b.y) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

/** Paneles flotantes que tapan el lienzo (resumen y ficha), relativos a él. */
function floatingPanelRects(containerRect: DOMRect) {
  // Resumen (el shell o, si no hay, su dock) y la ficha superpuesta.
  const panels = [
    document.querySelector(".node-summary-panel__shell") ??
      document.querySelector(".node-summary-panel__dock"),
    document.querySelector(".entity-detail-overlay"),
    // Panel del filtro de skills (fase 2): la persona no debe quedar debajo.
    document.querySelector(".org-skill-filter-panel"),
  ];
  const rects = [];
  for (const el of panels) {
    const rect = el?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) continue;
    rects.push({
      left: rect.left - containerRect.left,
      top: rect.top - containerRect.top,
      width: rect.width,
      height: rect.height,
    });
  }
  return rects;
}

/**
 * Encuadra la posición revelada: espera a que React Flow la dibuje (con
 * `onlyRenderVisibleElements` un nodo fuera de vista no se mide, así que
 * primero acerca la cámara a su posición conocida), a que el diseño se
 * estabilice y la lleva a la zona libre de paneles con zoom legible.
 * Un gesto del usuario durante la espera cancela el movimiento.
 */
function OrgMapRevealCamera({
  frame,
  onFramed,
  userGestureAtRef,
}: {
  frame: RevealFrame | null;
  onFramed: (frame: RevealFrame, framed: boolean) => void;
  userGestureAtRef: MutableRefObject<number>;
}) {
  const { getInternalNode, getViewport, setViewport } = useReactFlow();
  const onFramedRef = useRef(onFramed);
  useLayoutEffect(() => {
    onFramedRef.current = onFramed;
  }, [onFramed]);

  useEffect(() => {
    if (!frame) return;
    const startedAt = performance.now();
    const duration = prefersReducedMotion() ? 0 : CAMERA_DURATION_MS;
    const flowNodeId = frame.ownerKey ?? frame.targetKey;
    let raf = 0;
    let timeoutId = 0;
    let frames = 0;
    let stable = 0;
    let lastRect: FlowRect | null = null;
    let approached = false;
    let done = false;

    const finish = (framed: boolean) => {
      if (done) return;
      done = true;
      onFramedRef.current(frame, framed);
    };

    const userTookOver = () => userGestureAtRef.current > startedAt;

    const measure = (container: HTMLElement): FlowRect | null => {
      if (frame.ownerKey) {
        const ownerEl = flowNodeElement(container, frame.ownerKey);
        const card = ownerEl?.querySelector(
          orgNodeKeySelector(frame.targetKey),
        );
        if (!card) return null;
        return screenRectToFlow(
          card.getBoundingClientRect(),
          container.getBoundingClientRect(),
          getViewport(),
        );
      }
      const internal = getInternalNode(frame.targetKey);
      const width = internal?.measured?.width;
      const height = internal?.measured?.height;
      if (!internal || !width || !height) return null;
      const position = internal.internals.positionAbsolute;
      return { x: position.x, y: position.y, width, height };
    };

    const focusRect = (
      container: HTMLElement,
      rect: FlowRect,
      animate: number,
    ) => {
      const size = {
        width: container.clientWidth,
        height: container.clientHeight,
      };
      const next = planOrbitBlockFocus({
        blockRect: rect,
        current: getViewport(),
        size,
        area: freeAreaAvoiding(
          size,
          floatingPanelRects(container.getBoundingClientRect()),
        ),
      });
      void setViewport(next, { duration: animate });
    };

    const retry = () => {
      frames += 1;
      if (frames >= REVEAL_MAX_FRAMES) {
        finish(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const tick = () => {
      if (done) return;
      if (userTookOver()) {
        finish(true);
        return;
      }
      const container = document.querySelector(".org-map-flow");
      if (!(container instanceof HTMLElement) || container.clientWidth <= 0) {
        retry();
        return;
      }
      const rect = measure(container);
      if (!rect) {
        // Fuera de vista no se dibuja: acercar la cámara a su posición conocida.
        const internal = getInternalNode(flowNodeId);
        if (internal && !approached && frames >= REVEAL_MIN_FRAMES) {
          approached = true;
          const position = internal.internals.positionAbsolute;
          focusRect(
            container,
            {
              x: position.x,
              y: position.y,
              width: internal.measured?.width ?? INITIAL_CENTER_NODE_W,
              height: Math.min(
                internal.measured?.height ?? INITIAL_CENTER_NODE_H,
                INITIAL_CENTER_NODE_H,
              ),
            },
            0,
          );
        }
        retry();
        return;
      }
      if (lastRect && sameRect(lastRect, rect)) {
        stable += 1;
      } else {
        stable = 0;
        lastRect = rect;
      }
      if (frames < REVEAL_MIN_FRAMES || stable < REVEAL_STABLE_FRAMES) {
        retry();
        return;
      }
      focusRect(container, rect, duration);
      finish(true);
      // Segunda pasada tras la animación (fotos o tarjetas que terminan de medir).
      timeoutId = window.setTimeout(() => {
        if (userTookOver()) return;
        const again = measure(container);
        if (again && !sameRect(again, rect)) focusRect(container, again, 0);
      }, duration + 120);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      done = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(timeoutId);
    };
  }, [frame, getInternalNode, getViewport, setViewport, userGestureAtRef]);

  return null;
}

/**
 * Vista tipo mapa para el organigrama.
 * El lienzo oscuro va dentro de `.org-map-shell` (marco claro + halo) para integrarse con la página.
 * Canvas = subárbol explorado del organigrama.
 *
 * Expansión del **hub interno** (fila 2): un único `expandedHubNodeId`; al expandir otro, el anterior se cierra.
 */
export function OrgMapView({
  root,
  selectedPersonId,
  selectedRelationId = null,
  onSelectNode,
  variant = "default",
  maxRenderLevels,
  initialShowRootChildren = false,
  onExploreTeam,
  onLoadChildren,
  onDirectChildrenVisible,
  persistedMapState = null,
  onPersistedMapStateChange,
  showBackButton = false,
  onBack,
  onExpandedNodeChange,
  rootInheritedIdentity,
  revealRequest = null,
  onRevealResult,
}: Props): ReactElement {
  const { liteMode, reportMetrics } = useOrgPerfLite();
  const activateFlowIdentity = useActivateFlowIdentity();
  const flowIdentity = useFlowAreaIdentity();
  const [canvasRootIdentity] = useState(
    () =>
      resolveNodeCoordinationContext(root, root.id, root.relation_id)
        ?.identity ??
      (rootInheritedIdentity !== undefined
        ? rootInheritedIdentity
        : flowIdentity),
  );
  const hasPersistedViewport = Boolean(persistedMapState?.viewport);
  const lastViewportRef = useRef<OrgMapExpansionPersisted["viewport"]>(
    persistedMapState?.viewport ?? null,
  );
  /*
   * El usuario movió el lienzo (arrastre, rueda, pellizco) desde la última
   * apertura o cierre: los encuadres automáticos de Orbit lo respetan.
   */
  const userMovedRef = useRef(false);
  /** Último gesto del usuario sobre el lienzo (cancela encuadres en espera). */
  const userGestureAtRef = useRef(0);
  const handleMoveStart = useCallback(
    (event: MouseEvent | TouchEvent | null) => {
      // Solo gestos del usuario; los encuadres programados no traen evento.
      if (event) {
        userMovedRef.current = true;
        userGestureAtRef.current = performance.now();
      }
    },
    [],
  );
  const resetUserMoved = useCallback(() => {
    userMovedRef.current = false;
  }, []);
  const [showRootChildren, setShowRootChildren] = useState(
    persistedMapState?.showRootChildren ?? initialShowRootChildren,
  );
  /** A lo sumo un nodo de fila 2 con panel de equipo interno abierto. */
  const [expandedHubNodeId, setExpandedHubNodeId] = useState<string | null>(
    persistedMapState?.expandedHubNodeId ?? null,
  );
  const [loadingChildrenNodeId, setLoadingChildrenNodeId] = useState<
    string | null
  >(null);

  const [mapReady, setMapReady] = useState(false);
  const rootIdRef = useRef(root.id);

  useEffect(() => {
    if (rootIdRef.current === root.id) return;
    rootIdRef.current = root.id;
    setShowRootChildren(
      persistedMapState?.showRootChildren ?? initialShowRootChildren,
    );
    setExpandedHubNodeId(persistedMapState?.expandedHubNodeId ?? null);
    setLoadingChildrenNodeId(null);
    resetUserMoved();
    setCameraNonce((nonce) => nonce + 1);
  }, [
    root.id,
    initialShowRootChildren,
    persistedMapState?.expandedHubNodeId,
    persistedMapState?.showRootChildren,
    resetUserMoved,
  ]);

  useEffect(() => {
    if (!onPersistedMapStateChange) return;
    onPersistedMapStateChange({
      showRootChildren,
      expandedHubNodeId,
      viewport: lastViewportRef.current ?? persistedMapState?.viewport ?? null,
    });
  }, [showRootChildren, expandedHubNodeId, onPersistedMapStateChange, persistedMapState?.viewport]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setMapReady(true);
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

  const mapMeasureRef = useRef<HTMLDivElement | null>(null);
  const [mapViewportWidth, setMapViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1200,
  );

  useLayoutEffect(() => {
    const el = mapMeasureRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setMapViewportWidth(el.clientWidth);
    });
    ro.observe(el);
    setMapViewportWidth(el.clientWidth);
    return () => {
      ro.disconnect();
    };
  }, []);

  /** Se incrementa en cada expand/colapsar explícito para disparar la cámara tras el commit. */
  const [cameraNonce, setCameraNonce] = useState(0);
  const cameraIntentRef = useRef<CameraIntent | null>(null);
  const nodeByIdRef = useRef<Map<string, OrgNode>>(new Map());

  const expansionStateKey = useMemo(
    () =>
      `${showRootChildren ? "1" : "0"}|${expandedHubNodeId ?? ""}|${mapViewportWidth}`,
    [expandedHubNodeId, mapViewportWidth, showRootChildren],
  );

  /**
   * Índice id → nodo del árbol COMPLETO (datos de equipo interno, conteos, etc.).
   */
  const nodeById = useMemo(() => {
    const map = new Map<string, OrgNode>();
    function index(n: OrgNode) {
      map.set(orgMapNodeKey(n), n);
      for (const child of n.children) index(child);
    }
    index(root);
    return map;
  }, [root]);

  useLayoutEffect(() => {
    nodeByIdRef.current = nodeById;
  }, [nodeById]);

  useEffect(() => {
    const rootNode = nodeById.get(orgMapNodeKey(root)) ?? root;
    const expandedId =
      expandedHubNodeId ??
      (showRootChildren && shouldRenderTeamBox(rootNode)
        ? orgMapNodeKey(root)
        : null);
    onExpandedNodeChange?.(expandedId);
  }, [expandedHubNodeId, nodeById, onExpandedNodeChange, root, showRootChildren]);

  const layoutRoot = useMemo(() => {
    const visible = buildVisibleSubtree(root, showRootChildren);
    if (maxRenderLevels == null) {
      return visible;
    }
    return truncateTreeToMaxLevels(visible, maxRenderLevels);
  }, [root, showRootChildren, maxRenderLevels]);

  const expandedHubForLayout = useMemo(() => {
    if (!expandedHubNodeId) return null;
    return layoutRoot.children.some((c) => orgMapNodeKey(c) === expandedHubNodeId)
      ? expandedHubNodeId
      : null;
  }, [expandedHubNodeId, layoutRoot]);

  const graph = useMemo(
    () =>
      buildOrgMap(layoutRoot, {
        expandedHubNodeId: expandedHubForLayout,
        viewportWidth: mapViewportWidth,
      }),
    [expandedHubForLayout, layoutRoot, mapViewportWidth],
  );

  const ensureChildrenLoaded = useCallback(
    async (node: OrgNode): Promise<OrgNode> => {
      if (!onLoadChildren || !orgNodeHasDirectReports(node)) {
        return node;
      }

      if (node.children.length > 0) {
        onDirectChildrenVisible?.(node.id, node.children);
        return node;
      }

      setLoadingChildrenNodeId(orgMapNodeKey(node));
      try {
        const loaded = await onLoadChildren(node.id, node.relation_id ?? null);
        if (loaded.length > 0) {
          onDirectChildrenVisible?.(node.id, loaded);
        }
        return {
          ...node,
          children: loaded,
          direct_reports_count: loaded.length,
        };
      } finally {
        setLoadingChildrenNodeId(null);
      }
    },
    [onDirectChildrenVisible, onLoadChildren],
  );

  useEffect(() => {
    if (!initialShowRootChildren && !showRootChildren) return;
    const rootNode = nodeById.get(orgMapNodeKey(root)) ?? root;
    if (!orgNodeHasDirectReports(rootNode) || rootNode.children.length > 0) {
      return;
    }
    void ensureChildrenLoaded(rootNode);
  }, [
    ensureChildrenLoaded,
    initialShowRootChildren,
    nodeById,
    root,
    showRootChildren,
  ]);

  const handleToggleExpand = useCallback(
    async (nodeId: string) => {
      const fullNode = nodeById.get(nodeId);
      if (!fullNode) return;

      const isCanvasRoot = nodeId === orgMapNodeKey(root);
      const isExpanded = isCanvasRoot
        ? showRootChildren
        : expandedHubNodeId === nodeId;
      const willExpand = !isExpanded;
      const nodeCoordination = resolveNodeCoordinationContext(
        root,
        fullNode.id,
        fullNode.relation_id,
      );

      if (!willExpand) {
        const collapsedIdentity = isCanvasRoot
          ? (canvasRootIdentity ?? nodeCoordination?.identity)
          : (nodeCoordination?.managerIdentity ??
            canvasRootIdentity);
        activateFlowIdentity(collapsedIdentity ?? null);
        resetUserMoved();
        cameraIntentRef.current = { parentId: nodeId, expanded: false };
        setCameraNonce((n) => n + 1);
        if (isCanvasRoot) {
          setShowRootChildren(false);
          setExpandedHubNodeId(null);
        } else {
          setExpandedHubNodeId(null);
        }
        return;
      }

      const nodeWithChildren = await ensureChildrenLoaded(fullNode);
      const navigation = resolveTeamNavigation(nodeWithChildren, {
        isCanvasRoot,
      });

      if (navigation === "navigateToTeamPage") {
        onExploreTeam?.(fullNode.id, nodeWithChildren.relation_id ?? null);
        return;
      }

      const expandedIdentity =
        nodeCoordination?.identity ??
        resolveCoordinationEmblem(nodeWithChildren) ??
        canvasRootIdentity;
      activateFlowIdentity(expandedIdentity ?? null);

      resetUserMoved();
      cameraIntentRef.current = { parentId: nodeId, expanded: true };
      setCameraNonce((n) => n + 1);

      if (isCanvasRoot) {
        setShowRootChildren(true);
        return;
      }

      setExpandedHubNodeId(nodeId);
    },
    [
      activateFlowIdentity,
      canvasRootIdentity,
      ensureChildrenLoaded,
      expandedHubNodeId,
      resetUserMoved,
      nodeById,
      onExploreTeam,
      root.id,
      root,
      showRootChildren,
    ],
  );

  /*
   * Revelación pedida por el buscador. Carga los niveles que falten con el
   * mismo `ensureChildrenLoaded` de la expansión manual, decide con las
   * reglas del mapa (`planCanvasReveal`) y abre raíz / hub; la cámara la
   * encuadra cuando se dibuja (`OrgMapRevealCamera`).
   */
  const [revealFrame, setRevealFrame] = useState<RevealFrame | null>(null);
  const [revealHighlightKey, setRevealHighlightKey] = useState<string | null>(
    null,
  );
  const onRevealResultRef = useRef(onRevealResult);
  const ensureChildrenLoadedRef = useRef(ensureChildrenLoaded);
  const revealRootKeyRef = useRef(orgMapNodeKey(root));
  useLayoutEffect(() => {
    onRevealResultRef.current = onRevealResult;
    ensureChildrenLoadedRef.current = ensureChildrenLoaded;
    revealRootKeyRef.current = orgMapNodeKey(root);
  }, [ensureChildrenLoaded, onRevealResult, root]);

  useEffect(() => {
    if (!revealRequest) return;
    let cancelled = false;
    const requestId = revealRequest.id;
    const report = (outcome: OrgRevealOutcome) => {
      if (!cancelled) onRevealResultRef.current?.(requestId, outcome);
    };
    /** Hijos cargados durante esta revelación (el árbol de la página llega después). */
    const loadedChildren = new Map<string, OrgNode[]>();
    const getNode = (key: string): OrgNode | undefined => {
      let known = nodeByIdRef.current.get(key);
      if (!known) {
        for (const list of loadedChildren.values()) {
          known = list.find((child) => orgMapNodeKey(child) === key);
          if (known) break;
        }
      }
      if (!known) return undefined;
      const children = loadedChildren.get(key);
      return children ? { ...known, children } : known;
    };

    void (async () => {
      try {
        // Raíz y, como mucho, un nodo de la fila: dos cargas bastan.
        for (let attempt = 0; attempt < 4; attempt += 1) {
          const plan = planCanvasReveal(
            revealRequest.steps,
            revealRootKeyRef.current,
            getNode,
          );
          if (plan.kind === "load") {
            const node = getNode(plan.nodeKey);
            if (!node) break;
            const loaded = await ensureChildrenLoadedRef.current(node);
            if (cancelled) return;
            loadedChildren.set(plan.nodeKey, loaded.children);
            continue;
          }
          if (plan.kind === "teamPage" || plan.kind === "missing") {
            report(plan.kind);
            return;
          }
          // La revelación toma la cámara: los encuadres automáticos de Orbit
          // no la mueven después, y el centrado inicial queda desactivado.
          userMovedRef.current = true;
          cameraIntentRef.current = null;
          if (plan.kind === "row" || plan.kind === "rootBox") {
            setShowRootChildren(true);
          } else if (plan.kind === "hub") {
            setShowRootChildren(true);
            setExpandedHubNodeId(plan.hubKey);
          }
          setCameraNonce((nonce) => nonce + 1);
          setRevealFrame({
            id: requestId,
            targetKey:
              plan.kind === "root" ? revealRootKeyRef.current : plan.targetKey,
            ownerKey:
              plan.kind === "rootBox"
                ? revealRootKeyRef.current
                : plan.kind === "hub"
                  ? plan.hubKey
                  : null,
          });
          return;
        }
        report("missing");
      } catch {
        report("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [revealRequest]);

  const handleRevealFramed = useCallback(
    (frame: RevealFrame, framed: boolean) => {
      // El encuadre queda montado hasta la próxima petición (segunda pasada).
      if (framed) setRevealHighlightKey(frame.targetKey);
      onRevealResultRef.current?.(frame.id, framed ? "shown" : "missing");
    },
    [],
  );

  useEffect(() => {
    if (!revealHighlightKey) return;
    const timeoutId = window.setTimeout(
      () => setRevealHighlightKey(null),
      REVEAL_HIGHLIGHT_MS,
    );
    return () => window.clearTimeout(timeoutId);
  }, [revealHighlightKey]);

  /** Sólo abre el panel lateral; no confundir con expandir ramas del mapa. */
  /*
   * Personas con requisiciones de Orbit propias dentro de la rama de la raíz
   * del lienzo: un hijo sin colaboradores pero con tarjetas puede expandirse.
   */
  const canvasOrbitOwnerIds = useOrbitRequisitionOwnerIds(layoutRoot.id);

  const handleOpenDetail = useCallback(
    (personId: string, relationId?: string | null) => {
      onSelectNode(personId, relationId);
    },
    [onSelectNode],
  );

  const baseInteractiveNodes = useMemo(
    () => {
      return graph.nodes.map((node) => {
        const full = nodeById.get(node.id);
        const layoutOrg = node.data.orgNode;
        const orgNodeForView = full
          ? {
              ...layoutOrg,
              photoUrl: full.photoUrl ?? layoutOrg.photoUrl ?? null,
            }
          : layoutOrg;
        const reportNode = full ?? layoutOrg;
        const directReportsTotal =
          full?.direct_reports_count ??
          layoutOrg.direct_reports_count ??
          (orgNodeHasDirectReports(reportNode)
            ? (full?.children.length ?? 0)
            : 0);
        const isCanvasRoot = node.id === orgMapNodeKey(layoutRoot);
        const isExpanded = isCanvasRoot
          ? showRootChildren
          : expandedHubNodeId === node.id;
        const layoutDepth = node.data.mapLayoutDepth ?? 0;
        const { visualLevel, tokens: levelTheme } = resolveOrgMapTheme(
          orgNodeForView,
          layoutDepth,
        );
        const hasDeferredTeam = Boolean(layoutOrg.deferred_team);
        const hasChildren = orgNodeHasDirectReports(reportNode);
        const nodeTier = resolveTeamDisplayTier(reportNode);
        const showTeamPageNavigate =
          hasChildren &&
          shouldNavigateToTeamListPage(reportNode) &&
          Boolean(onExploreTeam);
        const hasOrbitRequisitions = canvasOrbitOwnerIds.has(
          orgNodeForView.id,
        );
        const showMapExpand =
          (hasChildren && nodeTier !== "teamListPage") ||
          (!hasChildren && hasOrbitRequisitions);
        const loadingChildren = loadingChildrenNodeId === node.id;
        const nodeCoordination = resolveNodeCoordinationContext(
          root,
          orgNodeForView.id,
          orgNodeForView.relation_id,
        );
        const positionEmblem = resolveCoordinationEmblemFromAssignmentLabel(
          orgNodeForView.assignment_label,
        );
        const isActiveNode =
          (selectedPersonId != null &&
            orgNodeMatchesTarget(
              orgNodeForView,
              selectedPersonId,
              selectedRelationId,
            )) ||
          node.id === expandedHubNodeId;
        const passiveParentIdentity =
          !isCanvasRoot && !isActiveNode
            ? (nodeCoordination?.managerIdentity ?? canvasRootIdentity)
            : null;
        const nodeBoxIdentity = isCanvasRoot
          ? canvasRootIdentity
          : isActiveNode
            ? (positionEmblem ??
              flowIdentity ??
              nodeCoordination?.identity ??
              canvasRootIdentity)
            : passiveParentIdentity;
        const internalTeamMembers =
          isCanvasRoot && showRootChildren && full && shouldRenderTeamBox(full)
            ? full.children
            : expandedHubNodeId === node.id &&
                !isCanvasRoot &&
                full &&
                shouldRenderInternalTeamHub(full)
              ? full.children
              : [];

        const nodeRenderMode =
          internalTeamMembers.length > 0 ? "teamBox" : "treeMap";

        return {
          ...node,
          /**
           * Con `elementsSelectable={false}`, React Flow aplicaría pointer-events:none al wrapper
           * del nodo y los botones interiores jamás recibirían clics — forzar aquí corrige UX.
           */
          style: {
            ...node.style,
            pointerEvents: "all" as const,
            boxShadow: nodeBoxIdentity
              ? `0 0 ${isActiveNode || isCanvasRoot ? "32px" : "22px"} rgb(${nodeBoxIdentity.glowColor} / ${isActiveNode || isCanvasRoot ? "0.18" : "0.08"})`
              : levelTheme.nodeBoxShadow,
          },
          data: {
            ...node.data,
            orgNode: orgNodeForView,
            directReportsTotal,
            isExpanded,
            hasChildren,
            hasDeferredTeam,
            showMapExpand,
            hasOrbitRequisitions,
            showTeamPageNavigate,
            loadingChildren,
            isCanvasRoot,
            canvasRootIdentity: isCanvasRoot ? canvasRootIdentity : null,
            effectiveCoordinationIdentity:
              positionEmblem ??
              nodeCoordination?.identity ??
              canvasRootIdentity,
            passiveCoordinationIdentity: passiveParentIdentity,
            internalTeamMembers,
            visualLevel,
            renderMode: nodeRenderMode,
            onToggleExpand: handleToggleExpand,
            onOpenDetail: handleOpenDetail,
            onExploreTeam,
          },
        };
      });
    },
    [
      expandedHubNodeId,
      canvasOrbitOwnerIds,
      canvasRootIdentity,
      flowIdentity,
      graph.nodes,
      handleOpenDetail,
      handleToggleExpand,
      layoutRoot,
      loadingChildrenNodeId,
      nodeById,
      onExploreTeam,
      root,
      selectedPersonId,
      selectedRelationId,
      showRootChildren,
    ],
  );

  /*
   * Requisiciones de Orbit de la raíz cuando su equipo es una fila de nodos
   * (árbol horizontal): van en un nodo propio bajo esa fila. En caja de equipo
   * o hub las dibuja `OrgMapNode` dentro de la tarjeta. Si se abre el hub de un
   * nodo de la fila 2, la selección pasa a ese nodo y esta sección se oculta.
   */
  const layoutRootKey = orgMapNodeKey(layoutRoot);
  const layoutRootFull = nodeById.get(layoutRootKey) ?? layoutRoot;
  // Sin equipo, la raíz con requisiciones propias se expande solo para
  // mostrarlas: la sección queda justo bajo su tarjeta.
  const rootHasTeamRow = layoutRoot.children.length > 0;
  const showRootOrbitRequisitions =
    showRootChildren &&
    expandedHubForLayout == null &&
    (rootHasTeamRow
      ? shouldRenderHorizontalRow(layoutRootFull)
      : !orgNodeHasDirectReports(layoutRootFull));
  const rootOrbitCards = useOrbitRequisitionCards(
    layoutRoot.id,
    showRootOrbitRequisitions,
  );

  const flowNodes = useMemo(() => {
    if (!showRootOrbitRequisitions || rootOrbitCards.length === 0) {
      return baseInteractiveNodes;
    }
    const columns = Math.min(3, rootOrbitCards.length);
    const orbitNode: Node<OrgMapOrbitRequisitionsNodeData> = {
      id: orbitRequisitionsNodeId(layoutRootKey),
      type: "orbitRequisitions",
      origin: [0.5, 0],
      position: orbitRequisitionsNodePosition(rootHasTeamRow),
      draggable: false,
      selectable: false,
      connectable: false,
      style: {
        // Ancho de una tarjeta de la fila 2 por columna (más gaps y padding).
        width: columns * ORBIT_CARD_COLUMN_PX + (columns - 1) * 10 + 26,
        pointerEvents: "all" as const,
      },
      data: {
        cards: rootOrbitCards,
        leaderName: layoutRoot.name,
        themeVars: orgMapNodeThemeToCssVars(layoutRootFull, 1),
        columns,
        ownerId: layoutRoot.id,
      },
    };
    return [...baseInteractiveNodes, orbitNode];
  }, [
    baseInteractiveNodes,
    layoutRoot.id,
    layoutRoot.name,
    layoutRootFull,
    layoutRootKey,
    rootHasTeamRow,
    rootOrbitCards,
    showRootOrbitRequisitions,
  ]);

  const orbitRevealNodeId =
    showRootOrbitRequisitions && rootOrbitCards.length > 0
      ? orbitRequisitionsNodeId(layoutRootKey)
      : null;
  const orbitRevealRowIds = useMemo(
    () => [layoutRootKey, ...layoutRoot.children.map((c) => orgMapNodeKey(c))],
    [layoutRoot.children, layoutRootKey],
  );

  /*
   * Nodo abierto que dibuja su bloque de Orbit dentro de la tarjeta: hub de la
   * fila 2 (con equipo o solo con requisiciones) o caja de equipo de la raíz.
   */
  const blockOwnerKey =
    expandedHubForLayout ??
    (showRootChildren && shouldRenderTeamBox(layoutRootFull)
      ? layoutRootKey
      : null);
  const blockOwnerPersonId = blockOwnerKey
    ? (nodeById.get(blockOwnerKey)?.id ?? null)
    : null;
  const blockOwnerCards = useOrbitRequisitionCards(
    blockOwnerPersonId ?? layoutRoot.id,
    blockOwnerPersonId != null,
  );
  /** Persona → nodo del lienzo con su bloque (destino del indicador). */
  const orbitFocusTargets = useMemo(() => {
    const targets = new Map<string, string>();
    if (orbitRevealNodeId) targets.set(layoutRoot.id, orbitRevealNodeId);
    if (blockOwnerKey && blockOwnerPersonId) {
      targets.set(blockOwnerPersonId, blockOwnerKey);
    }
    return targets;
  }, [blockOwnerKey, blockOwnerPersonId, layoutRoot.id, orbitRevealNodeId]);

  const edgesWithStyle = useMemo(
    () =>
      graph.edges.map((edge) => {
        const targetNode = graph.nodes.find((n) => n.id === edge.target);
        const targetData = targetNode?.data as OrgMapNodeData | undefined;
        const layoutDepth = targetData?.mapLayoutDepth ?? 0;
        const org = targetData?.orgNode;
        const full = org ? nodeById.get(edge.target) : undefined;
        const { tokens: t } = resolveOrgMapTheme(full ?? org, layoutDepth);
        return {
          ...edge,
          style: {
            ...edge.style,
            stroke: t.edgeStroke,
            strokeWidth: 1.6,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: t.edgeMarker,
          },
        };
      }),
    [graph.edges, graph.nodes, nodeById],
  );

  const shellClass =
    variant === "fullscreen"
      ? "org-map-shell org-map-shell--fullscreen flex h-full min-h-0 flex-1 flex-col"
      : "org-map-shell";

  const radarLevel = useMemo(
    () => resolveOrgMapVisualLevel(root, 0),
    [root],
  );

  useEffect(() => {
    reportMetrics("org-map-view", {
      visibleNodeCount: graph.nodes.length,
      directReportsCount:
        root.direct_reports_count ?? root.children.length ?? 0,
    });
    return () => {
      reportMetrics("org-map-view", {
        visibleNodeCount: 0,
        directReportsCount: 0,
      });
    };
  }, [
    graph.nodes.length,
    reportMetrics,
    root.children.length,
    root.direct_reports_count,
  ]);

  return (
    <div className={shellClass}>
      {/* Capa degradada casi neutra → cyan apenas visible (sin blur agresivo) */}
      <div className="org-map-shell__atmosphere" aria-hidden />
      {/* Bisel vidrio frío: el canvas oscuro queda físicamente “dentro” de la mesa */}
      <div className="org-map-shell__bezel">
        <div className="org-map-shell__surface">
          {showBackButton && onBack && (
            <div
              className={[
                "pointer-events-none absolute left-4 top-4 z-30 flex items-start",
                "transition-all duration-500 ease-out delay-300",
                mapReady
                  ? "translate-y-0 opacity-100"
                  : "-translate-y-2 opacity-0",
              ].join(" ")}
            >
              <button
                type="button"
                onClick={onBack}
                className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-cyan-300/15 bg-[#020617]/72 px-3 py-2 text-xs font-bold tracking-wide text-cyan-50/80 shadow-[0_10px_30px_rgba(0,0,0,0.35)] backdrop-blur-xl transition hover:border-cyan-200/35 hover:bg-cyan-400/10 hover:text-white"
              >
                <span className="text-sm" aria-hidden>
                  ←
                </span>
                Volver
              </button>
            </div>
          )}
          <section
            className="org-map-area-surface relative h-full min-h-0 w-full overflow-visible"
            aria-label="Mapa del organigrama"
          >
            <div ref={mapMeasureRef} className="relative h-full min-h-0 w-full">
              {/*
        Capa decorativa detrás del canvas: pointer-events-none para no robar eventos al pane.
        Aquí SÍ podríamos aplicar perspectiva/rotación (solo estética), pero evitamos inclinar
        el plano del mapa para que el grid no compita visualmente con edges rectas. En su lugar,
        grid ortogonal + trama diagonal suave (sin tocar .react-flow__viewport).
      */}
              <div
                className="pointer-events-none absolute inset-0 z-0"
                aria-hidden
              >
                {/* Gradiente radial superior */}
                <div
                  className="
            org-map-decor-glow
            absolute
            left-[-10%]
            top-[-20%]
            h-[500px]
            w-[500px]
            rounded-full
            bg-cyan-500/10
            blur-3xl
          "
                />

                {/* Glow inferior */}
                <div
                  className="
                    org-map-decor-glow
                    absolute
                    bottom-[-30%]
                    right-[-10%]
                    h-[600px]
                    w-[600px]
                    rounded-full
                    bg-blue-600/10
                    blur-3xl
                  "
                />
                <RadarBackground level={radarLevel} />
                <div
                  className="absolute inset-0 opacity-[0.08]"
                  style={{
                    backgroundImage: `
              linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)
            `,
                    backgroundSize: "80px 80px",
                  }}
                />

                {/*
          Trama diagonal solo visual: sugiere profundidad sin transformar el viewport.
          Se dibuja encima del grid ortogonal con opacidad baja.
        */}
                <div
                  className="absolute inset-0 opacity-[0.045] mix-blend-screen"
                  style={{
                    backgroundImage: `repeating-linear-gradient(
              -32deg,
              transparent,
              transparent 38px,
              rgb(var(--flow-area-color, 34 211 238) / 0.35) 38px,
              rgb(var(--flow-area-color, 34 211 238) / 0.35) 39px
            )`,
                  }}
                />
              </div>

              {/*
        org-map-flow: anclas para estilos en index.css (nodos, NUNCA .react-flow__viewport).
        El canvas permanece 2D: pan/zoom siguen siendo la única transformación del viewport.
      */}
              <OrgMapSelectionProvider
                selectedPersonId={selectedPersonId}
                selectedRelationId={selectedRelationId}
              >
              <OrgRevealHighlightContext.Provider value={revealHighlightKey}>
              <ReactFlow
                className={[
                  "org-map-flow relative z-1 h-full w-full",
                  liteMode ? "org-map-flow--lite" : "",
                  "transition-opacity duration-700 ease-out",
                  mapReady ? "opacity-100" : "opacity-0",
                ].join(" ")}
                proOptions={{ hideAttribution: true }}
                onlyRenderVisibleElements
                {...(persistedMapState?.viewport
                  ? { defaultViewport: persistedMapState.viewport }
                  : {})}
                nodes={flowNodes}
                edges={edgesWithStyle}
                nodeTypes={nodeTypes}
                minZoom={0.25}
                maxZoom={1.4}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable={false}
                onMoveStart={handleMoveStart}
              >
                <OrgMapInitialCenter
                  nodesKey={expansionStateKey}
                  enabled={cameraNonce === 0 && !hasPersistedViewport}
                />
                {onPersistedMapStateChange ? (
                  <OrgMapViewportPersistence
                    persistedViewport={persistedMapState?.viewport ?? null}
                    layoutKey={expansionStateKey}
                    expansionPatch={{ showRootChildren, expandedHubNodeId }}
                    onPersistedMapStateChange={onPersistedMapStateChange}
                    lastViewportRef={lastViewportRef}
                  />
                ) : null}
                <OrgMapOrbitRequisitionsReveal
                  orbitNodeId={orbitRevealNodeId}
                  rowNodeIds={orbitRevealRowIds}
                  userMovedRef={userMovedRef}
                />
                <OrgMapOrbitBlockReveal
                  ownerKey={blockOwnerKey}
                  hasCards={blockOwnerCards.length > 0}
                  userMovedRef={userMovedRef}
                  skipInitial={hasPersistedViewport}
                />
                <OrgMapOrbitFocus targets={orbitFocusTargets} />
                <OrgMapViewCamera
                  cameraNonce={cameraNonce}
                  expansionStateKey={expansionStateKey}
                  cameraIntentRef={cameraIntentRef}
                  nodeByIdRef={nodeByIdRef}
                  layoutRootId={orgMapNodeKey(layoutRoot)}
                />
                <OrgMapRevealCamera
                  frame={revealFrame}
                  onFramed={handleRevealFramed}
                  userGestureAtRef={userGestureAtRef}
                />
              </ReactFlow>
              </OrgRevealHighlightContext.Provider>
              </OrgMapSelectionProvider>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
