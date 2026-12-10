import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  useOrgChartRequestOptions,
  useOrgChartScopeVersionQueryId,
  useOrgChartVersionQueryId,
  useOrgChartVersionReady,
} from "../context/OrgChartVersionContext";
import { orgQueryKeys } from "../../../lib/react-query/queryKeys";
import {
  fetchOrgSkillCatalog,
  fetchOrgSkillTreeSearch,
} from "../services/orgChartService";
import { retryOrgSkillQuery } from "../utils/orgSkillQueryErrors";
import {
  SKILL_NAME_SEARCH_PAGE_SIZE,
  SKILL_TREE_PAGE_SIZE,
  skillTreeParamsFromState,
  type OrgSkillFilterState,
} from "../utils/orgSkillFilter";
import type { OrgSkillPopulation } from "../types/orgSkillTree";

export { isOrgSkillForbidden } from "../utils/orgSkillQueryErrors";

function useVersionRequest() {
  const versionId = useOrgChartVersionQueryId();
  const scopeVersionId = useOrgChartScopeVersionQueryId();
  const requestOptions = useOrgChartRequestOptions();
  const ready = useOrgChartVersionReady();
  return {
    versionId,
    scopeVersionId,
    ready,
    options: Object.keys(requestOptions).length > 0 ? requestOptions : undefined,
  };
}

/**
 * Conserva la respuesta anterior solo si las primeras `length` posiciones de
 * la clave coinciden (misma versión y mismos criterios).
 */
function placeholderWhileSame(
  queryKey: readonly unknown[],
  length: number,
) {
  return <T>(
    previous: T | undefined,
    previousQuery: { queryKey: readonly unknown[] } | undefined,
  ): T | undefined => {
    const prevKey = previousQuery?.queryKey;
    if (!prevKey) return undefined;
    for (let i = 0; i < length; i += 1) {
      if (prevKey[i] !== queryKey[i]) return undefined;
    }
    return previous;
  };
}

/**
 * Clave de búsqueda: [.., versión, ámbito, población, skills, contextos,
 * términos, dominio, especialidad, q, página, tamaño].
 */
const KEY_UNTIL_SPECIALTY = 10;
const KEY_UNTIL_Q = 11;

/**
 * Coincidencias del árbol + página de la lista. Cambiar de página conserva la
 * respuesta anterior mientras llega la nueva (mismas marcas); cambiar
 * criterios o versión NO: así nunca se pintan marcas de otra consulta.
 */
export function useOrgSkillTreeSearchQuery(
  state: OrgSkillFilterState,
  page: number,
  enabled: boolean,
) {
  const { versionId, scopeVersionId, ready, options } = useVersionRequest();
  const params = skillTreeParamsFromState(state);
  const queryKey = orgQueryKeys.skillTreeSearch(
    params.skillKeys,
    params.contexts,
    params.terms,
    params.domainCode,
    params.specialtyCode,
    null,
    page,
    SKILL_TREE_PAGE_SIZE,
    versionId,
    scopeVersionId,
    params.population,
  );
  return useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      fetchOrgSkillTreeSearch(
        { ...params, page, pageSize: SKILL_TREE_PAGE_SIZE },
        options,
        signal,
      ),
    enabled: enabled && ready,
    staleTime: 30_000,
    retry: retryOrgSkillQuery,
    placeholderData: placeholderWhileSame(queryKey, KEY_UNTIL_Q),
  });
}

/** Autocompletado de skills (todas las especialidades del universo autorizado). */
export function useOrgSkillCatalogQuery(
  q: string,
  domainCode: string | null,
  specialtyCode: string | null,
  enabled: boolean,
  population: OrgSkillPopulation = "administrativos",
) {
  const { versionId, scopeVersionId, ready, options } = useVersionRequest();
  const trimmed = q.trim();
  return useQuery({
    queryKey: orgQueryKeys.skillCatalog(
      trimmed,
      domainCode,
      specialtyCode,
      versionId,
      scopeVersionId,
      population,
    ),
    queryFn: ({ signal }) =>
      fetchOrgSkillCatalog(
        { population, q: trimmed, domainCode, specialtyCode, limit: 20 },
        options,
        signal,
      ),
    enabled: enabled && ready,
    staleTime: 60_000,
    retry: retryOrgSkillQuery,
    placeholderData: keepPreviousData,
  });
}

/** Buscador de personas con skills activas: nombre Y skills, en el servidor. */
export function useOrgSkillNameSearchQuery(
  state: OrgSkillFilterState,
  q: string,
  enabled: boolean,
) {
  const { versionId, scopeVersionId, ready, options } = useVersionRequest();
  const params = skillTreeParamsFromState(state);
  const trimmed = q.trim();
  const queryKey = orgQueryKeys.skillTreeSearch(
    params.skillKeys,
    params.contexts,
    params.terms,
    params.domainCode,
    params.specialtyCode,
    trimmed,
    1,
    SKILL_NAME_SEARCH_PAGE_SIZE,
    versionId,
    scopeVersionId,
    params.population,
  );
  return useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      fetchOrgSkillTreeSearch(
        { ...params, q: trimmed, page: 1, pageSize: SKILL_NAME_SEARCH_PAGE_SIZE },
        options,
        signal,
      ),
    enabled: enabled && ready && trimmed.length >= 2,
    staleTime: 30_000,
    retry: retryOrgSkillQuery,
    // Al escribir conserva lo anterior; al cambiar las skills, no.
    placeholderData: placeholderWhileSame(queryKey, KEY_UNTIL_SPECIALTY),
  });
}
