import { createContext, useContext } from "react";
import type { OrgSkillTreeSearchResponse } from "../types/orgSkillTree";
import type {
  OrgSkillFilterAction,
  OrgSkillFilterState,
} from "../utils/orgSkillFilter";

export type OrgSkillSearchStatus =
  | "idle"
  | "loading"
  | "ready"
  | "error"
  | "forbidden";

/** Selección, consulta y lista. Lo consumen el campo, el panel y el buscador. */
export type OrgSkillFilterContextValue = {
  state: OrgSkillFilterState;
  dispatch: (action: OrgSkillFilterAction) => void;
  active: boolean;
  status: OrgSkillSearchStatus;
  /** Respuesta de los criterios actuales (nunca de otros criterios o versión). */
  data: OrgSkillTreeSearchResponse | undefined;
  isFetching: boolean;
  error: unknown;
  retry: () => void;
  page: number;
  setPage: (page: number) => void;
};

/**
 * Marcas para las tarjetas. Contexto aparte para que cambiar de página de la
 * lista no vuelva a pintar todas las tarjetas del árbol.
 */
export type OrgSkillMarksValue = {
  active: boolean;
  matchKeys: ReadonlySet<string>;
  branchCounts: Readonly<Record<string, number>>;
};

export const OrgSkillFilterContext =
  createContext<OrgSkillFilterContextValue | null>(null);

const NO_MARKS: OrgSkillMarksValue = {
  active: false,
  matchKeys: new Set(),
  branchCounts: {},
};

export const OrgSkillMarksContext = createContext<OrgSkillMarksValue>(NO_MARKS);

/** `null` fuera del layout del organigrama. */
export function useOrgSkillFilter(): OrgSkillFilterContextValue | null {
  return useContext(OrgSkillFilterContext);
}

/** Coincidencia propia y conteo de la rama de una tarjeta. */
export function useOrgSkillNodeMarks(nodeKey: string): {
  active: boolean;
  matched: boolean;
  branchCount: number;
} {
  const marks = useContext(OrgSkillMarksContext);
  if (!marks.active) return { active: false, matched: false, branchCount: 0 };
  return {
    active: true,
    matched: marks.matchKeys.has(nodeKey),
    branchCount: marks.branchCounts[nodeKey] ?? 0,
  };
}
