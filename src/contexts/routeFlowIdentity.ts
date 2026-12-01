import type { FlowLoadingIdentity } from "../components/PageLoadingScreen";

/** Clave del estado de navegación con la identidad visual de la ruta. */
const FLOW_BACKGROUND_STATE_KEY = "flowBackgroundIdentity";

/**
 * Añade al estado de navegación la identidad con la que se abre la ruta. Vive
 * en la entrada del historial (sobrevive a recarga y atrás/adelante), así una
 * vista nunca hereda la identidad de la última coordinación visitada.
 */
export function withRouteFlowIdentity<T extends object>(
  state: T,
  identity: FlowLoadingIdentity | null,
): T & { [FLOW_BACKGROUND_STATE_KEY]: FlowLoadingIdentity | null } {
  return { ...state, [FLOW_BACKGROUND_STATE_KEY]: identity };
}

/** `undefined`: la ruta no trae identidad (p. ej. URL escrita a mano). */
export function readRouteFlowIdentity(
  state: unknown,
): FlowLoadingIdentity | null | undefined {
  if (!state || typeof state !== "object") return undefined;
  if (!Object.prototype.hasOwnProperty.call(state, FLOW_BACKGROUND_STATE_KEY)) {
    return undefined;
  }

  const identity = (state as Record<string, unknown>)[FLOW_BACKGROUND_STATE_KEY];
  if (identity === null) return null;
  if (!identity || typeof identity !== "object") return undefined;

  const candidate = identity as Partial<FlowLoadingIdentity>;
  return typeof candidate.icon === "string" &&
    typeof candidate.label === "string" &&
    typeof candidate.glowColor === "string" &&
    (candidate.highlightColor === undefined ||
      typeof candidate.highlightColor === "string")
    ? (candidate as FlowLoadingIdentity)
    : undefined;
}
