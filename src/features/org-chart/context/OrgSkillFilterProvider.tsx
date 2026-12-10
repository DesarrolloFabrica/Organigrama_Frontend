import { useCallback, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import {
  OrgSkillFilterContext,
  OrgSkillMarksContext,
  type OrgSkillFilterContextValue,
  type OrgSkillMarksValue,
  type OrgSkillSearchStatus,
} from "./OrgSkillFilterContext";
import {
  isOrgSkillForbidden,
  useOrgSkillTreeSearchQuery,
} from "../hooks/useOrgSkillTreeQueries";
import {
  DEFAULT_SKILL_POPULATION,
  ORG_SKILL_FILTER_STORAGE_KEY,
  isSkillFilterActive,
  parseStoredSkillFilter,
  serializeSkillFilter,
  skillFilterReducer,
  skillFilterSignature,
  skillMarksFromResponse,
} from "../utils/orgSkillFilter";

function readStored() {
  try {
    return parseStoredSkillFilter(
      sessionStorage.getItem(ORG_SKILL_FILTER_STORAGE_KEY),
    );
  } catch {
    return parseStoredSkillFilter(null);
  }
}

/**
 * Filtro de skills del árbol. Vive en el layout del organigrama: la selección
 * sigue activa al navegar entre `/org` y las páginas de equipo, y se guarda en
 * `sessionStorage` (por pestaña) para sobrevivir a una recarga.
 */
export function OrgSkillFilterProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(skillFilterReducer, undefined, readStored);
  const active = isSkillFilterActive(state);
  const signature = skillFilterSignature(state);

  // La página vuelve a 1 cuando cambian los criterios.
  const [pageState, setPageState] = useState({ signature, page: 1 });
  const page = pageState.signature === signature ? pageState.page : 1;
  const setPage = useCallback(
    (next: number) => setPageState({ signature, page: Math.max(1, next) }),
    [signature],
  );

  useEffect(() => {
    try {
      // También sin criterios, si se eligió docentes: la recarga la conserva.
      if (active || state.population !== DEFAULT_SKILL_POPULATION) {
        sessionStorage.setItem(
          ORG_SKILL_FILTER_STORAGE_KEY,
          serializeSkillFilter(state),
        );
      } else {
        sessionStorage.removeItem(ORG_SKILL_FILTER_STORAGE_KEY);
      }
    } catch {
      // Sin almacenamiento (modo privado estricto): el filtro sigue en memoria.
    }
  }, [state, active]);

  const query = useOrgSkillTreeSearchQuery(state, page, active);
  const data = active ? query.data : undefined;

  let status: OrgSkillSearchStatus = "idle";
  if (active) {
    if (query.isError && !data) {
      status = isOrgSkillForbidden(query.error) ? "forbidden" : "error";
    } else if (data) {
      status = "ready";
    } else {
      status = "loading";
    }
  }

  const { refetch } = query;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  const marks = useMemo<OrgSkillMarksValue>(() => {
    const { matchKeys, branchCounts } = skillMarksFromResponse(data);
    return { active: Boolean(data?.active), matchKeys, branchCounts };
  }, [data]);

  const value = useMemo<OrgSkillFilterContextValue>(
    () => ({
      state,
      dispatch,
      active,
      status,
      data,
      isFetching: active && query.isFetching,
      error: query.error,
      retry,
      page,
      setPage,
    }),
    [state, active, status, data, query.isFetching, query.error, retry, page, setPage],
  );

  return (
    <OrgSkillFilterContext.Provider value={value}>
      <OrgSkillMarksContext.Provider value={marks}>
        {children}
      </OrgSkillMarksContext.Provider>
    </OrgSkillFilterContext.Provider>
  );
}
