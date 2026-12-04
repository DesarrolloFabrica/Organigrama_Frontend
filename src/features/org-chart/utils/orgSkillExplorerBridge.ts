/**
 * Puente entre el explorador de competencias y el filtro de skills del árbol
 * (fase 6 del buscador de skills). Solo traduce criterios: no hay matching.
 *
 * Equivalencia (verificada con datos reales en la fase 4): con todas las
 * skills en un único contexto dominio + especialidad, el árbol devuelve las
 * mismas personas que el explorador; con dominio, o dominio + especialidad,
 * sin skills, aplica la misma regla del explorador. Fuera de esos casos (skills
 * de varios contextos, o un filtro avanzado que no coincide con su contexto)
 * el explorador no puede expresar la consulta y no se ofrece el enlace.
 */
import type { OrgSkillLabel, OrgSkillRef } from "../types/orgSkillTree";
import type { CompetencyPeopleSearchQuery } from "../../competency-explorer/types/competencyPeopleSearch.types";
import { writeCompetencyPeopleQuery } from "../../competency-explorer/utils/competencyPeopleSearchState";
import { MAX_SKILL_FILTERS, type OrgSkillFilterState } from "./orgSkillFilter";

export const COMPETENCY_EXPLORER_PATH = "/org/competency-explorer";

/** Criterios reconocidos por el explorador (con etiquetas). */
export type ExplorerSelectedCriteria = {
  domain: OrgSkillLabel | null;
  specialty: OrgSkillLabel | null;
  skills: OrgSkillLabel[];
};

/** Misma forma que `buildSkillKey` del backend: `DOMINIO|ESPECIALIDAD|skill`. */
export function explorerSkillKey(
  domainCode: string,
  specialtyCode: string,
  skillCode: string,
): string {
  return `${domainCode}|${specialtyCode}|${skillCode}`;
}

/**
 * Consulta del explorador → filtro del árbol equivalente. `null` si no hay
 * criterios, si hay skills sin especialidad o si superan el tope del árbol.
 */
export function skillFilterFromExplorerCriteria(
  criteria: ExplorerSelectedCriteria | null | undefined,
): OrgSkillFilterState | null {
  const domain = criteria?.domain ?? null;
  if (!criteria || !domain) return null;
  const specialty = criteria.specialty ?? null;
  const skills = criteria.skills ?? [];
  if (skills.length > 0) {
    if (!specialty || skills.length > MAX_SKILL_FILTERS) return null;
    const refs: OrgSkillRef[] = [];
    const seen = new Set<string>();
    for (const skill of skills) {
      const key = explorerSkillKey(domain.code, specialty.code, skill.code);
      if (seen.has(key)) continue;
      seen.add(key);
      refs.push({
        key,
        domain: { code: domain.code, label: domain.label },
        specialty: { code: specialty.code, label: specialty.label },
        skill: { code: skill.code, label: skill.label },
      });
    }
    return { skills: refs, domain: null, specialty: null };
  }
  return {
    skills: [],
    domain: { code: domain.code, label: domain.label },
    specialty: specialty
      ? { code: specialty.code, label: specialty.label, domainCode: domain.code }
      : null,
  };
}

/**
 * Filtro del árbol → consulta del explorador equivalente, o `null` si el
 * explorador no puede expresarla (varios contextos o filtro avanzado distinto
 * del contexto de las skills).
 */
export function explorerQueryFromSkillFilter(
  state: OrgSkillFilterState,
): CompetencyPeopleSearchQuery | null {
  if (state.skills.length === 0) {
    if (!state.domain) return null;
    return {
      domainCode: state.domain.code,
      specialtyCode: state.specialty?.code ?? null,
      skillCodes: [],
    };
  }
  const first = state.skills[0]!;
  const domainCode = first.domain.code;
  const specialtyCode = first.specialty.code;
  const sameContext = state.skills.every(
    (s) => s.domain.code === domainCode && s.specialty.code === specialtyCode,
  );
  if (!sameContext) return null;
  if (state.domain && state.domain.code !== domainCode) return null;
  if (state.specialty && state.specialty.code !== specialtyCode) return null;
  // El explorador separa las skills de la URL por comas.
  if (state.skills.some((s) => s.skill.code.includes(","))) return null;
  return {
    domainCode,
    specialtyCode,
    skillCodes: state.skills.map((s) => s.skill.code),
  };
}

/** Ruta del explorador con la consulta equivalente, o `null`. */
export function explorerPathFromSkillFilter(
  state: OrgSkillFilterState,
): string | null {
  const query = explorerQueryFromSkillFilter(state);
  if (!query) return null;
  const params = writeCompetencyPeopleQuery(new URLSearchParams(), query);
  return `${COMPETENCY_EXPLORER_PATH}?${params.toString()}`;
}
