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
    | "SPECIALTY_OUTSIDE_DOMAIN";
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

export type OrgSkillTreePerson = {
  personId: string;
  displayName: string;
  jobTitle: string | null;
  matchedSkills: Array<{ key: string; label: string }>;
  group: OrgSkillCoordinationRef;
  locations: OrgSkillTreePersonLocation[];
  locationsTruncated: boolean;
};

export type OrgSkillTreeSearchResponse = {
  query: {
    skillKeys: string[];
    domainCode: string | null;
    specialtyCode: string | null;
    q: string | null;
  };
  selectedCriteria: {
    domain: OrgSkillLabel | null;
    specialty: OrgSkillLabel | null;
    skills: OrgSkillRef[];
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
};

export type OrgSkillCatalogResponse = {
  query: {
    q: string | null;
    domainCode: string | null;
    specialtyCode: string | null;
  };
  authorizedUniverseTotal: number;
  domains: Array<OrgSkillLabel & { count: number }>;
  specialties: Array<OrgSkillLabel & { domainCode: string; count: number }>;
  skills: OrgSkillOption[];
  totalSkills: number;
};

export type OrgSkillTreeSearchParams = {
  skillKeys: string[];
  domainCode: string | null;
  specialtyCode: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
};

export type OrgSkillCatalogParams = {
  q: string;
  domainCode: string | null;
  specialtyCode: string | null;
  limit?: number;
};
