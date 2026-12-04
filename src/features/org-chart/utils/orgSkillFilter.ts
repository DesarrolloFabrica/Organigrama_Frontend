/**
 * Estado y reglas puras del filtro de skills en el árbol (fase 2 del buscador
 * de skills). No hay matching aquí: el backend aplica el motor MC1 del
 * explorador. Este módulo guarda la selección, arma las rutas y agrupa la
 * lista para mostrarla.
 */
import type {
  OrgSkillCatalogParams,
  OrgSkillCoordinationRef,
  OrgSkillLabel,
  OrgSkillRef,
  OrgSkillTreePerson,
  OrgSkillTreeSearchParams,
  OrgSkillTreeSearchResponse,
  OrgSkillWarning,
} from "../types/orgSkillTree";

export const ORG_SKILL_FILTER_STORAGE_KEY = "organigrama.skillFilter.v1";
/** Mismo tope que el backend (`MAX_TREE_SKILLS`). */
export const MAX_SKILL_FILTERS = 12;
/** El explorador admite como máximo 50 por página; la lista usa ese tope. */
export const SKILL_TREE_PAGE_SIZE = 50;
export const SKILL_NAME_SEARCH_PAGE_SIZE = 20;
export const SKILL_AUTOCOMPLETE_DEBOUNCE_MS = 250;
export const SKILL_AUTOCOMPLETE_MIN_CHARS = 2;

export type OrgSkillSpecialtyFilter = OrgSkillLabel & { domainCode: string };

export type OrgSkillFilterState = {
  skills: OrgSkillRef[];
  domain: OrgSkillLabel | null;
  specialty: OrgSkillSpecialtyFilter | null;
};

export const EMPTY_SKILL_FILTER: OrgSkillFilterState = {
  skills: [],
  domain: null,
  specialty: null,
};

export type OrgSkillFilterAction =
  | { type: "add"; skill: OrgSkillRef }
  | { type: "remove"; key: string }
  | { type: "clear" }
  | { type: "setDomain"; domain: OrgSkillLabel | null }
  | { type: "setSpecialty"; specialty: OrgSkillSpecialtyFilter | null }
  /** Sustituye toda la selección (p. ej. «Ver en el árbol» desde el explorador). */
  | { type: "replace"; state: OrgSkillFilterState };

export function skillFilterReducer(
  state: OrgSkillFilterState,
  action: OrgSkillFilterAction,
): OrgSkillFilterState {
  switch (action.type) {
    case "add":
      if (
        state.skills.length >= MAX_SKILL_FILTERS ||
        state.skills.some((s) => s.key === action.skill.key)
      ) {
        return state;
      }
      return { ...state, skills: [...state.skills, action.skill] };
    case "remove": {
      const skills = state.skills.filter((s) => s.key !== action.key);
      return skills.length === state.skills.length ? state : { ...state, skills };
    }
    case "clear":
      return isSkillFilterActive(state) ? EMPTY_SKILL_FILTER : state;
    case "setDomain": {
      const domain = action.domain;
      if ((domain?.code ?? null) === (state.domain?.code ?? null)) return state;
      // Como en el explorador: cambiar el dominio retira la especialidad.
      return { ...state, domain, specialty: null };
    }
    case "setSpecialty": {
      const specialty = action.specialty;
      if (specialty && specialty.domainCode !== state.domain?.code) return state;
      if ((specialty?.code ?? null) === (state.specialty?.code ?? null)) {
        return state;
      }
      return { ...state, specialty };
    }
    case "replace": {
      const next = normalizeSkillFilter(action.state);
      return skillFilterSignature(next) === skillFilterSignature(state) ? state : next;
    }
  }
}

/** Sin duplicados, con el tope de skills y la especialidad dentro de su dominio. */
function normalizeSkillFilter(input: OrgSkillFilterState): OrgSkillFilterState {
  const seen = new Set<string>();
  const skills = input.skills
    .filter((s) => (seen.has(s.key) ? false : (seen.add(s.key), true)))
    .slice(0, MAX_SKILL_FILTERS);
  const domain = input.domain ?? null;
  const specialty =
    domain && input.specialty && input.specialty.domainCode === domain.code
      ? input.specialty
      : null;
  return { skills, domain, specialty };
}

/** Hay criterios de competencias: skills o filtro de dominio. */
export function isSkillFilterActive(state: OrgSkillFilterState): boolean {
  return state.skills.length > 0 || state.domain !== null;
}

export function skillFilterSignature(state: OrgSkillFilterState): string {
  return [
    state.skills.map((s) => s.key).join(","),
    state.domain?.code ?? "",
    state.specialty?.code ?? "",
  ].join("#");
}

function isLabel(value: unknown): value is OrgSkillLabel {
  const v = value as OrgSkillLabel | null;
  return (
    v != null &&
    typeof v === "object" &&
    typeof v.code === "string" &&
    v.code.length > 0 &&
    typeof v.label === "string"
  );
}

function isSkillRef(value: unknown): value is OrgSkillRef {
  const v = value as OrgSkillRef | null;
  return (
    v != null &&
    typeof v === "object" &&
    typeof v.key === "string" &&
    v.key.split("|").length >= 3 &&
    isLabel(v.domain) &&
    isLabel(v.specialty) &&
    isLabel(v.skill)
  );
}

/** Lee la selección guardada; cualquier dato inválido vuelve al estado vacío. */
export function parseStoredSkillFilter(raw: string | null): OrgSkillFilterState {
  if (!raw) return EMPTY_SKILL_FILTER;
  try {
    const parsed = JSON.parse(raw) as Partial<OrgSkillFilterState>;
    const skills = Array.isArray(parsed.skills)
      ? parsed.skills.filter(isSkillRef).slice(0, MAX_SKILL_FILTERS)
      : [];
    const unique = skills.filter(
      (s, i) => skills.findIndex((o) => o.key === s.key) === i,
    );
    const domain = isLabel(parsed.domain) ? parsed.domain : null;
    const specialty =
      domain &&
      isLabel(parsed.specialty) &&
      typeof (parsed.specialty as OrgSkillSpecialtyFilter).domainCode ===
        "string" &&
      (parsed.specialty as OrgSkillSpecialtyFilter).domainCode === domain.code
        ? (parsed.specialty as OrgSkillSpecialtyFilter)
        : null;
    return { skills: unique, domain, specialty };
  } catch {
    return EMPTY_SKILL_FILTER;
  }
}

export function serializeSkillFilter(state: OrgSkillFilterState): string {
  return JSON.stringify({
    skills: state.skills,
    domain: state.domain,
    specialty: state.specialty,
  });
}

export function buildSkillTreeSearchPath(
  params: OrgSkillTreeSearchParams,
): string {
  const query = new URLSearchParams();
  for (const key of params.skillKeys) query.append("skills", key);
  if (params.domainCode) query.set("domain", params.domainCode);
  if (params.domainCode && params.specialtyCode) {
    query.set("specialty", params.specialtyCode);
  }
  const q = params.q?.trim();
  if (q) query.set("q", q);
  if (params.page && params.page > 1) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const text = query.toString();
  return `/api/org-chart/competency-tree-search${text ? `?${text}` : ""}`;
}

export function buildSkillCatalogPath(params: OrgSkillCatalogParams): string {
  const query = new URLSearchParams();
  const q = params.q.trim();
  if (q) query.set("q", q);
  if (params.domainCode) query.set("domain", params.domainCode);
  if (params.domainCode && params.specialtyCode) {
    query.set("specialty", params.specialtyCode);
  }
  if (params.limit) query.set("limit", String(params.limit));
  const text = query.toString();
  return `/api/org-chart/competency-tree-skills${text ? `?${text}` : ""}`;
}

export function skillTreeParamsFromState(
  state: OrgSkillFilterState,
): Pick<OrgSkillTreeSearchParams, "skillKeys" | "domainCode" | "specialtyCode"> {
  return {
    skillKeys: state.skills.map((s) => s.key),
    domainCode: state.domain?.code ?? null,
    specialtyCode: state.domain ? (state.specialty?.code ?? null) : null,
  };
}

/** Skills elegidas que el servidor no aceptó (otra versión o sin permiso). */
export function droppedSkillKeys(
  state: OrgSkillFilterState,
  response: OrgSkillTreeSearchResponse | undefined,
): string[] {
  if (!response) return [];
  const accepted = new Set(response.query.skillKeys);
  return state.skills.map((s) => s.key).filter((key) => !accepted.has(key));
}

/** «Especialidad · Dominio»: diferencia skills con el mismo nombre. */
export function skillContextLabel(ref: Pick<OrgSkillRef, "domain" | "specialty">): string {
  return `${ref.specialty.label} · ${ref.domain.label}`;
}

export function coordinationGroupKey(ref: OrgSkillCoordinationRef): string {
  return [ref.kind, ref.areaName ?? "", ref.headPersonId ?? ""].join("#");
}

export function coordinationGroupLabel(ref: OrgSkillCoordinationRef): string {
  switch (ref.kind) {
    case "unlocated":
      return "Sin posición vigente en el árbol";
    case "none":
      return "Sin coordinación";
    case "direction":
      return ref.areaName ?? "Dirección";
    case "coordination":
      return ref.areaName ?? "Coordinación";
  }
}

export type OrgSkillPeopleGroup = {
  key: string;
  ref: OrgSkillCoordinationRef;
  label: string;
  /** Cabeza, cuando distingue dos coordinaciones con la misma área. */
  headName: string | null;
  people: OrgSkillTreePerson[];
};

/**
 * Agrupa la página (ya ordenada por coordinación en el servidor) sin reordenar.
 * Si dos grupos comparten etiqueta, se añade el nombre de su cabeza.
 */
export function groupSkillTreePeople(
  people: OrgSkillTreePerson[],
): OrgSkillPeopleGroup[] {
  const groups: OrgSkillPeopleGroup[] = [];
  for (const person of people) {
    const key = coordinationGroupKey(person.group);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.people.push(person);
      continue;
    }
    const existing = groups.find((g) => g.key === key);
    if (existing) {
      existing.people.push(person);
      continue;
    }
    groups.push({
      key,
      ref: person.group,
      label: coordinationGroupLabel(person.group),
      headName: null,
      people: [person],
    });
  }
  for (const group of groups) {
    const twins = groups.filter((g) => g.label === group.label);
    if (twins.length > 1) group.headName = group.ref.headName;
  }
  return groups;
}

export function formatPeopleCount(count: number): string {
  return count === 1 ? "1 persona" : `${count.toLocaleString("es-CO")} personas`;
}

/** Texto para un aviso del servidor; `labels` traduce claves a nombres. */
export function describeSkillWarning(
  warning: OrgSkillWarning,
  labels: ReadonlyMap<string, string>,
): string {
  const name = labels.get(warning.value) ?? warning.value;
  switch (warning.code) {
    case "SKILL_INVALID":
      return `«${name}» no está disponible en tu alcance para esta versión del organigrama.`;
    case "SKILL_KEY_INVALID":
      return `«${name}» no es una skill válida del catálogo.`;
    case "TOO_MANY_SKILLS":
      return `Se ignoró «${name}»: el máximo es ${MAX_SKILL_FILTERS} skills.`;
    case "DOMAIN_INVALID":
    case "SPECIALTY_INVALID":
    case "SPECIALTY_OUTSIDE_DOMAIN":
    case "SPECIALTY_REQUIRES_DOMAIN":
      return `Se retiró el filtro «${name}».`;
  }
}

/** Marcas del árbol a partir de una respuesta (todas las coincidencias). */
export function skillMarksFromResponse(
  response: OrgSkillTreeSearchResponse | undefined,
): { matchKeys: ReadonlySet<string>; branchCounts: Readonly<Record<string, number>> } {
  if (!response?.active) return { matchKeys: new Set(), branchCounts: {} };
  const matchKeys = new Set<string>();
  for (const match of response.matches) {
    for (const key of match.nodeKeys) matchKeys.add(key);
  }
  return { matchKeys, branchCounts: response.branches };
}
