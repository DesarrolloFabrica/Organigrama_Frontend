/**
 * Contratos de la búsqueda de skills en el árbol (fase 2 del buscador de
 * skills). Espejo de `dto/competency-tree-search.response.dto.ts` del backend.
 */

export type OrgSkillLabel = { code: string; label: string };

/** Identidad exacta MC1: `DOMINIO|ESPECIALIDAD|skill`. */
export type OrgSkillRef = {
  key: string;
  domain: OrgSkillLabel;
  specialty: OrgSkillLabel;
  skill: OrgSkillLabel;
};

export type OrgSkillWarning = {
  code:
    | "SKILL_KEY_INVALID"
    | "SKILL_INVALID"
    | "TOO_MANY_SKILLS"
    | "DOMAIN_INVALID"
    | "SPECIALTY_REQUIRES_DOMAIN"
    | "SPECIALTY_INVALID"
    | "SPECIALTY_OUTSIDE_DOMAIN"
    | "CONTEXT_INVALID"
    | "TERM_EMPTY"
    | "TOO_MANY_CRITERIA";
  value: string;
};

export type OrgSkillCoordinationRef = {
  kind: "direction" | "coordination" | "none" | "unlocated";
  areaName: string | null;
  headPersonId: string | null;
  headName: string | null;
};

export type OrgSkillTreePersonLocation = {
  nodeKey: string;
  depth: number;
  bossName: string | null;
  path: Array<{ personId: string; relationId: string | null; name: string }>;
  coordination: OrgSkillCoordinationRef;
};

/** Por qué una sugerencia coincidió con un término de la consulta. */
export type OrgSkillMatch = {
  term: string;
  field: "skill" | "skillCode" | "specialty" | "domain";
  /** Forma del léxico que coincidió; `null` si coincidió lo escrito. */
  via: string | null;
};

/** Criterio de contexto: tener ese dominio, o esa especialidad. */
export type OrgSkillContextRef = {
  /** `DOMINIO` o `DOMINIO|ESPECIALIDAD`. */
  key: string;
  domain: OrgSkillLabel;
  specialty: OrgSkillLabel | null;
};

/** Criterio de término, tal como lo resolvió el servidor. */
export type OrgSkillTermRef = {
  text: string;
  skillCount: number;
  /** Las primeras skills que cubre, por relevancia. */
  skills: OrgSkillRef[];
};

export type OrgSkillTreePerson = {
  personId: string;
  displayName: string;
  jobTitle: string | null;
  matchedSkills: Array<{ key: string; label: string }>;
  /** Por cada término, las skills de la persona que lo cumplen. */
  matchedTerms?: Array<{
    text: string;
    skills: Array<{ key: string; label: string }>;
    total: number;
  }>;
  group: OrgSkillCoordinationRef;
  locations: OrgSkillTreePersonLocation[];
  locationsTruncated: boolean;
};

export type OrgSkillTreeSearchResponse = {
  query: {
    skillKeys: string[];
    contexts?: string[];
    terms?: string[];
    domainCode: string | null;
    specialtyCode: string | null;
    q: string | null;
    /** Un backend anterior no la envía: administrativos. */
    population?: OrgSkillPopulation;
  };
  selectedCriteria: {
    domain: OrgSkillLabel | null;
    specialty: OrgSkillLabel | null;
    skills: OrgSkillRef[];
    contexts?: OrgSkillContextRef[];
    terms?: OrgSkillTermRef[];
  };
  warnings: OrgSkillWarning[];
  active: boolean;
  rootPersonId: string;
  authorizedUniverseTotal: number;
  total: number;
  locatedTotal: number;
  unlocatedTotal: number;
  matches: Array<{ personId: string; nodeKeys: string[] }>;
  branches: Record<string, number>;
  coordinations: Array<OrgSkillCoordinationRef & { count: number }>;
  people: OrgSkillTreePerson[];
  pagination: { page: number; pageSize: number; totalPages: number };
};

export type OrgSkillOption = OrgSkillRef & {
  count: number;
  ambiguousLabel: boolean;
  /** Un elemento por término de la consulta. */
  match?: OrgSkillMatch[];
};

export type OrgSkillContextOption = OrgSkillContextRef & {
  kind: "domain" | "specialty";
  count: number;
  match: OrgSkillMatch[];
};

/** «Buscar el texto en todas las skills». */
export type OrgSkillTermOption = {
  text: string;
  skillCount: number;
  peopleCount: number;
};

export type OrgSkillCatalogResponse = {
  query: {
    q: string | null;
    domainCode: string | null;
    specialtyCode: string | null;
    population?: OrgSkillPopulation;
  };
  authorizedUniverseTotal: number;
  domains: Array<OrgSkillLabel & { count: number }>;
  specialties: Array<OrgSkillLabel & { domainCode: string; count: number }>;
  skills: OrgSkillOption[];
  totalSkills: number;
  /** Dominios y especialidades que coinciden con `q`. */
  contexts?: OrgSkillContextOption[];
  term?: OrgSkillTermOption | null;
};

/**
 * Población del buscador de skills: personal administrativo (perfiles MC1) o
 * docentes (una skill primaria: su programa académico).
 */
export type OrgSkillPopulation = "administrativos" | "docentes";

export type OrgSkillTreeSearchParams = {
  /** Sin valor o `administrativos`: no se envía (contrato anterior). */
  population?: OrgSkillPopulation;
  skillKeys: string[];
  /** `DOMINIO` o `DOMINIO|ESPECIALIDAD`. */
  contexts: string[];
  terms: string[];
  domainCode: string | null;
  specialtyCode: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
};

export type OrgSkillCatalogParams = {
  population?: OrgSkillPopulation;
  q: string;
  domainCode: string | null;
  specialtyCode: string | null;
  limit?: number;
};
