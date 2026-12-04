import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { useBeginRouteTransition } from "../../../contexts/RouteTransitionContext";
import { withRouteFlowIdentity } from "../../../contexts/routeFlowIdentity";
import type { FlowLoadingIdentity } from "../../../components/PageLoadingScreen";
import { orgQueryKeys } from "../../../lib/react-query/queryKeys";
import { orgChartChildrenQueryOptions } from "../../../lib/react-query/hooks/useOrgChartChildren";
import {
  useOrgChartRequestOptions,
  useOrgChartScopeVersionQueryId,
  useOrgChartVersionQueryId,
} from "../context/OrgChartVersionContext";
import {
  fetchOrgChartNode,
  fetchOrgChartRoot,
  fetchOrgPersonLocations,
} from "../services/orgChartService";
import type { OrgNode, OrgPersonLocation } from "../types";
import { orgNodeHasDirectReports } from "../types";
import { resolveCoordinationEmblem } from "../config/coordinationEmblems";
import { orgMapNodeKey } from "../utils/orgMapLayout";
import { buildTeamExplorePath } from "../utils/orgChartTeamNavigation";
import {
  buildRevealBreadcrumb,
  findCanvasStepIndex,
  ORG_REVEAL_FOCUS_STATE_KEY,
  planRevealNavigation,
  readOrgLocatePersonRequest,
  readOrgRevealFocus,
  revealStepKey,
  type OrgRevealFocus,
  type OrgRevealOutcome,
  type OrgRevealRequest,
  type RevealStep,
} from "../utils/orgTreeReveal";

/** Igual que la caché del backend: el mapa no cambia de un clic a otro. */
const LOCATIONS_STALE_MS = 60 * 1000;
/** Sin respuesta del lienzo en este tiempo, se informa (nunca queda colgado). */
const REVEAL_WATCHDOG_MS = 20 * 1000;
/** Como mucho: equipo → mapa principal → equipo del jefe. */
const MAX_REVEAL_HOPS = 2;

/**
 * Entradas del historial cuyo foco ya se reveló. Atrás/adelante no lo repiten
 * y no se reescribe el estado de la ruta (eso reabriría la transición).
 */
const consumedRevealFocusKeys = new Set<string>();

export type OrgPersonLocatorStatus =
  | { kind: "idle" }
  | { kind: "locating" }
  | { kind: "revealing"; name: string }
  | {
      kind: "choose";
      name: string;
      locations: OrgPersonLocation[];
      truncated: boolean;
    }
  | {
      kind: "notice";
      tone: "info" | "error";
      message: string;
      retry?: () => void;
    };

export type OrgPersonLocatorCanvas = {
  kind: "main" | "team";
  /** Árbol del lienzo; null mientras carga. */
  tree: OrgNode | null;
  /** Raíz del lienzo: persona y posición (la de la URL en un equipo). */
  rootStep: RevealStep | null;
};

type Options = {
  canvas: OrgPersonLocatorCanvas;
  /** Selección de la página (abre la ficha y activa la identidad del nodo). */
  selectPerson: (personId: string, relationId?: string | null) => void;
  /** Antes de salir de la página (el mapa principal guarda su sesión). */
  beforeNavigate?: () => void;
};

function locationName(location: OrgPersonLocation): string {
  return location.path[location.path.length - 1]?.name ?? "";
}

function targetOf(location: OrgPersonLocation): RevealStep {
  const last = location.path[location.path.length - 1]!;
  return { personId: last.personId, relationId: last.relationId };
}

/**
 * Buscador de personas → árbol: al elegir a alguien se abre su ficha (como
 * siempre) y, además, se localizan sus posiciones y se revela la elegida en
 * el lienzo actual o en la vista que puede mostrarla.
 *
 * Carreras: cada búsqueda incrementa una secuencia; respuestas, cargas y
 * navegaciones de una búsqueda anterior se descartan. Las ubicaciones se
 * piden por React Query (deduplicadas y en caché un minuto).
 */
export function useOrgPersonLocator({
  canvas,
  selectPerson,
  beforeNavigate,
}: Options) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const beginRouteTransition = useBeginRouteTransition();
  const versionId = useOrgChartVersionQueryId();
  const scopeVersionId = useOrgChartScopeVersionQueryId();
  const requestOptions = useOrgChartRequestOptions();

  const [status, setStatus] = useState<OrgPersonLocatorStatus>({
    kind: "idle",
  });
  const [revealRequest, setRevealRequest] = useState<OrgRevealRequest | null>(
    null,
  );

  const seqRef = useRef(0);
  const requestIdRef = useRef(0);
  /** Revelación en curso en el lienzo de esta página. */
  const pendingRef = useRef<{
    requestId: number;
    seq: number;
    location: OrgPersonLocation;
    hop: number;
  } | null>(null);
  const watchdogRef = useRef(0);

  // Siempre los valores vigentes dentro de callbacks asíncronos.
  const latest = useRef({ canvas, selectPerson, beforeNavigate, requestOptions });
  useLayoutEffect(() => {
    latest.current = { canvas, selectPerson, beforeNavigate, requestOptions };
  });

  const clearWatchdog = () => window.clearTimeout(watchdogRef.current);

  /** Acciones para los «Reintentar» (se definen más abajo y se llaman diferidas). */
  const retryRef = useRef<{
    navigateToReveal: (seq: number, location: OrgPersonLocation, hop: number) => void;
    revealLocation: (seq: number, location: OrgPersonLocation, hop: number) => void;
    locatePerson: (personId: string) => void;
  } | null>(null);

  useEffect(() => () => clearWatchdog(), []);

  const notice = useCallback(
    (seq: number, tone: "info" | "error", message: string, retry?: () => void) => {
      if (seq !== seqRef.current) return;
      pendingRef.current = null;
      clearWatchdog();
      setRevealRequest(null);
      setStatus({ kind: "notice", tone, message, ...(retry ? { retry } : {}) });
    },
    [],
  );

  /** Cadena raíz → jefe con nodos reales (identidades y comprobación de la ruta). */
  const loadAncestorChain = useCallback(
    async (location: OrgPersonLocation, upToIndex: number): Promise<OrgNode[] | null> => {
      const options = latest.current.requestOptions;
      const root = await queryClient.fetchQuery({
        queryKey: orgQueryKeys.root(versionId, scopeVersionId),
        queryFn: () =>
          fetchOrgChartRoot(Object.keys(options).length > 0 ? options : undefined),
      });
      if (root.id !== location.path[0]?.personId) return null;
      const chain: OrgNode[] = [root];
      for (let k = 1; k <= upToIndex; k += 1) {
        const parent = chain[k - 1]!;
        const children =
          parent.children.length > 0 || !orgNodeHasDirectReports(parent)
            ? parent.children
            : await queryClient.fetchQuery(
                orgChartChildrenQueryOptions(
                  parent.id,
                  versionId,
                  parent.relation_id ?? null,
                  scopeVersionId,
                ),
              );
        const key = revealStepKey(location.path[k]!);
        const next = children.find((child) => orgMapNodeKey(child) === key);
        if (!next) return null;
        chain.push(next);
      }
      return chain;
    },
    [queryClient, scopeVersionId, versionId],
  );

  /** Ir a la vista que puede mostrar la posición (mapa principal o equipo del jefe). */
  const navigateToReveal = useCallback(
    async (seq: number, location: OrgPersonLocation, hop: number) => {
      const name = locationName(location);
      if (hop >= MAX_REVEAL_HOPS) {
        notice(seq, "info", `No fue posible mostrar a ${name} en el árbol. Su ficha sigue abierta.`);
        return;
      }
      const fromMain = latest.current.canvas.kind === "main";
      const plan = planRevealNavigation(location, { fromMain });
      const bossIndex = plan.kind === "team" ? plan.bossIndex : 0;
      let chain: OrgNode[] | null;
      try {
        chain = await loadAncestorChain(location, bossIndex);
      } catch {
        notice(seq, "error", "No se pudo cargar la rama de la persona.", () =>
          retryRef.current?.navigateToReveal(seq, location, hop),
        );
        return;
      }
      if (seq !== seqRef.current) return;
      if (!chain) {
        notice(
          seq,
          "info",
          `La posición de ${name} ya no coincide con el árbol cargado. Su ficha sigue abierta.`,
        );
        return;
      }
      // Identidad de cada nodo: la propia o la heredada (como el mapa).
      const identities: Array<FlowLoadingIdentity | null> = [];
      chain.forEach((node, i) => {
        identities.push(resolveCoordinationEmblem(node) ?? identities[i - 1] ?? null);
      });
      const focus: OrgRevealFocus = { location, hop: hop + 1 };
      latest.current.beforeNavigate?.();
      // A partir de aquí la navegación es un hecho (la transición ya se mostró).
      if (plan.kind === "main") {
        const rootIdentity = identities[0] ?? null;
        void beginRouteTransition(rootIdentity).then(() => {
          navigate("/org", {
            state: withRouteFlowIdentity(
              { [ORG_REVEAL_FOCUS_STATE_KEY]: focus },
              rootIdentity,
            ),
          });
        });
        return;
      }
      const boss = plan.boss;
      const bossIdentity = identities[bossIndex] ?? null;
      const breadcrumbIndexes = buildRevealBreadcrumb(location, bossIndex).map(
        (_, i) => i + 1,
      );
      void queryClient.prefetchQuery({
        queryKey: orgQueryKeys.node(boss.personId, versionId, boss.relationId, scopeVersionId),
        queryFn: () =>
          fetchOrgChartNode(boss.personId, {
            ...latest.current.requestOptions,
            ...(boss.relationId != null ? { relationId: boss.relationId } : {}),
          }),
      });
      void beginRouteTransition(bossIdentity).then(() => {
        navigate(buildTeamExplorePath(boss.personId, boss.relationId), {
          state: withRouteFlowIdentity(
            {
              breadcrumb: buildRevealBreadcrumb(location, bossIndex),
              paletteTrail: breadcrumbIndexes.map((i) => identities[i] ?? null),
              rootReturnIdentity: identities[0] ?? null,
              [ORG_REVEAL_FOCUS_STATE_KEY]: focus,
            },
            bossIdentity,
          ),
        });
      });
    },
    [beginRouteTransition, loadAncestorChain, navigate, notice, queryClient, scopeVersionId, versionId],
  );

  /** Revela una posición: en este lienzo si la ruta pasa por él; si no, navega. */
  const revealLocation = useCallback(
    (seq: number, location: OrgPersonLocation, hop: number) => {
      if (seq !== seqRef.current) return;
      const target = targetOf(location);
      latest.current.selectPerson(target.personId, target.relationId);
      setStatus({ kind: "revealing", name: locationName(location) });

      const { canvas: current } = latest.current;
      const index =
        current.rootStep && current.tree?.id === current.rootStep.personId
          ? findCanvasStepIndex(location.path, current.rootStep)
          : -1;
      if (index < 0) {
        setRevealRequest(null);
        void navigateToReveal(seq, location, hop);
        return;
      }
      requestIdRef.current += 1;
      const requestId = requestIdRef.current;
      pendingRef.current = { requestId, seq, location, hop };
      setRevealRequest({
        id: requestId,
        steps: location.path
          .slice(index)
          .map((step) => ({ personId: step.personId, relationId: step.relationId })),
      });
      clearWatchdog();
      watchdogRef.current = window.setTimeout(() => {
        if (pendingRef.current?.requestId !== requestId) return;
        notice(seq, "info", `No fue posible mostrar a ${locationName(location)} en el árbol. Su ficha sigue abierta.`, () =>
          retryRef.current?.revealLocation(seq, location, hop),
        );
      }, REVEAL_WATCHDOG_MS);
    },
    [navigateToReveal, notice],
  );

  /** Resultado del lienzo o la lista para la petición vigente. */
  const onRevealResult = useCallback(
    (requestId: number, outcome: OrgRevealOutcome) => {
      const pending = pendingRef.current;
      if (!pending || pending.requestId !== requestId) return;
      if (pending.seq !== seqRef.current) return;
      pendingRef.current = null;
      clearWatchdog();
      const { seq, location, hop } = pending;
      const name = locationName(location);
      if (outcome === "shown") {
        // Con la rama ya en el árbol, la selección recalcula su identidad.
        const target = targetOf(location);
        latest.current.selectPerson(target.personId, target.relationId);
        setStatus({ kind: "idle" });
        return;
      }
      if (outcome === "teamPage") {
        void navigateToReveal(seq, location, hop);
        return;
      }
      if (outcome === "error") {
        notice(seq, "error", `No se pudo cargar la rama de ${name}.`, () =>
          revealLocation(seq, location, hop),
        );
        return;
      }
      notice(
        seq,
        "info",
        `No fue posible mostrar a ${name} en el árbol. Su ficha sigue abierta.`,
      );
    },
    [navigateToReveal, notice, revealLocation],
  );

  /** Selección desde el buscador de personas. */
  const locatePerson = useCallback(
    async (personId: string) => {
      seqRef.current += 1;
      const seq = seqRef.current;
      pendingRef.current = null;
      clearWatchdog();
      setRevealRequest(null);
      // La ficha se abre de inmediato, como siempre.
      latest.current.selectPerson(personId, null);
      setStatus({ kind: "locating" });

      const options = latest.current.requestOptions;
      try {
        const response = await queryClient.fetchQuery({
          queryKey: orgQueryKeys.personLocations(personId, versionId, scopeVersionId),
          queryFn: ({ signal }) =>
            fetchOrgPersonLocations(
              personId,
              Object.keys(options).length > 0 ? options : undefined,
              signal,
            ),
          staleTime: LOCATIONS_STALE_MS,
        });
        if (seq !== seqRef.current) return;
        if (response.status !== "LOCATED" || response.locations.length === 0) {
          notice(
            seq,
            "info",
            response.status === "NOT_IN_TREE"
              ? "Esta persona no tiene una posición vigente en el árbol de esta versión. Su ficha sigue abierta."
              : "No se encontró una posición visible para esta persona en el árbol. Su ficha sigue abierta.",
          );
          return;
        }
        if (response.locations.length === 1) {
          revealLocation(seq, response.locations[0]!, 0);
          return;
        }
        setStatus({
          kind: "choose",
          name: locationName(response.locations[0]!),
          locations: response.locations,
          truncated: response.truncated,
        });
      } catch {
        if (seq !== seqRef.current) return;
        notice(seq, "error", "No se pudo ubicar a la persona en el árbol.", () =>
          retryRef.current?.locatePerson(personId),
        );
      }
    },
    [notice, queryClient, revealLocation, scopeVersionId, versionId],
  );

  useLayoutEffect(() => {
    retryRef.current = {
      navigateToReveal: (seq, location, hop) =>
        void navigateToReveal(seq, location, hop),
      revealLocation,
      locatePerson: (personId) => void locatePerson(personId),
    };
  }, [locatePerson, navigateToReveal, revealLocation]);

  /** Elección en el selector de posiciones. */
  const chooseLocation = useCallback(
    (location: OrgPersonLocation) => {
      revealLocation(seqRef.current, location, 0);
    },
    [revealLocation],
  );

  /** Cierra el aviso o el selector (la ficha sigue abierta). */
  const dismiss = useCallback(() => {
    seqRef.current += 1;
    pendingRef.current = null;
    clearWatchdog();
    setRevealRequest(null);
    setStatus({ kind: "idle" });
  }, []);

  /*
   * Llegada con foco (desde otra vista): se consume una vez, se quita del
   * historial (atrás/adelante no lo repiten) y se revela cuando el lienzo
   * tiene su árbol. Una petición de ubicar a una persona (explorador de
   * competencias) sigue el mismo flujo que el buscador de personas.
   */
  const treeReady =
    canvas.tree != null &&
    canvas.rootStep != null &&
    canvas.tree.id === canvas.rootStep.personId;
  const routeKey = routerLocation.key;
  const routeState = routerLocation.state;
  useEffect(() => {
    if (!treeReady || consumedRevealFocusKeys.has(routeKey)) return;
    const focus = readOrgRevealFocus(routeState);
    if (focus) {
      consumedRevealFocusKeys.add(routeKey);
      seqRef.current += 1;
      revealLocation(seqRef.current, focus.location, focus.hop);
      return;
    }
    const personToLocate = readOrgLocatePersonRequest(routeState);
    if (!personToLocate) return;
    consumedRevealFocusKeys.add(routeKey);
    // Fuera del ciclo del efecto: la búsqueda abre la ficha y cambia el estado.
    queueMicrotask(() => void locatePerson(personToLocate));
  }, [locatePerson, revealLocation, routeKey, routeState, treeReady]);

  return {
    status,
    revealRequest,
    onRevealResult,
    locatePerson,
    chooseLocation,
    dismiss,
  };
}
