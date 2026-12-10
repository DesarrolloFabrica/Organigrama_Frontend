/**
 * Estado y reglas puras del filtro de skills en el árbol (fase 2 del buscador
 * de skills). No hay matching aquí: el backend aplica el motor MC1 del
 * explorador. Este módulo guarda la selección, arma las rutas y agrupa la
 * lista para mostrarla.
 */
import type {
  OrgSkillCatalogParams,
  OrgSkillContextRef,
  OrgSkillMatch,
  OrgSkillCoordinationRef,
  OrgSkillLabel,
  OrgSkillPopulation,
  OrgSkillRef,
  OrgSkillTreePerson,
  OrgSkillTreeSearchParams,
  OrgSkillTreeSearchResponse,
  OrgSkillWarning,
} from "../types/orgSkillTree";

export const ORG_SKILL_FILTER_STORAGE_KEY = "organigrama.skillFilter.v1";
/**
 * Tope de criterios a la vez (skills + especialidades/dominios + términos).
 * Mismo valor que el backend (`MAX_TREE_SKILLS` y `MAX_TREE_CRITERIA`).
 */
export const MAX_SKILL_FILTERS = 12;
/** El explorador admite como máximo 50 por página; la lista usa ese tope. */
export const SKILL_TREE_PAGE_SIZE = 50;
export const SKILL_NAME_SEARCH_PAGE_SIZE = 20;
export const SKILL_AUTOCOMPLETE_DEBOUNCE_MS = 250;
export const SKILL_AUTOCOMPLETE_MIN_CHARS = 2;

export type OrgSkillSpecialtyFilter = OrgSkillLabel & { domainCode: string };

/** «Buscar el texto en todas las skills»: cualquiera de sus skills. */
export type OrgSkillTermCriterion = { text: string };

export type OrgSkillFilterState = {
  /**
   * A quién se busca: personal administrativo (MC1) o docentes. Se elige
   * antes de buscar; cambiarla retira los criterios, que son de otro universo.
   */
  population: OrgSkillPopulation;
  /** Skills exactas. */
  skills: OrgSkillRef[];
  /** Tener ese dominio o esa especialidad. */
  contexts: OrgSkillContextRef[];
  /** Tener cualquiera de las skills que el buscador encuentra para el texto. */
  terms: OrgSkillTermCriterion[];
  /** Filtro avanzado («Filtros»). */
  domain: OrgSkillLabel | null;
  specialty: OrgSkillSpecialtyFilter | null;
};

export const DEFAULT_SKILL_POPULATION: OrgSkillPopulation = "administrativos";

export const EMPTY_SKILL_FILTER: OrgSkillFilterState = {
  population: DEFAULT_SKILL_POPULATION,
  skills: [],
  contexts: [],
  terms: [],
  domain: null,
  specialty: null,
};

/** Criterios elegidos en el buscador (sin contar el filtro avanzado). */
export function skillCriteriaCount(state: OrgSkillFilterState): number {
  return state.skills.length + state.contexts.length + state.terms.length;
}

/** Igualdad de términos sin tildes, mayúsculas ni espacios repetidos. */
export function skillTermKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** «Especialidad · Dominio», o solo el dominio. */
export function skillContextRefLabel(ref: OrgSkillContextRef): string {
  return ref.specialty
    ? `${ref.specialty.label} · ${ref.domain.label}`
    : ref.domain.label;
}

export type OrgSkillFilterAction =
  | { type: "add"; skill: OrgSkillRef }
  | { type: "remove"; key: string }
  | { type: "addContext"; context: OrgSkillContextRef }
  | { type: "removeContext"; key: string }
  | { type: "addTerm"; text: string }
  | { type: "removeTerm"; text: string }
  | { type: "clear" }
  | { type: "setPopulation"; population: OrgSkillPopulation }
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
        skillCriteriaCount(state) >= MAX_SKILL_FILTERS ||
        state.skills.some((s) => s.key === action.skill.key)
      ) {
        return state;
      }
      return { ...state, skills: [...state.skills, action.skill] };
    case "remove": {
      const skills = state.skills.filter((s) => s.key !== action.key);
      return skills.length === state.skills.length ? state : { ...state, skills };
    }
    case "addContext":
      if (
        skillCriteriaCount(state) >= MAX_SKILL_FILTERS ||
        state.contexts.some((c) => c.key === action.context.key)
      ) {
        return state;
      }
      return { ...state, contexts: [...state.contexts, action.context] };
    case "removeContext": {
      const contexts = state.contexts.filter((c) => c.key !== action.key);
      return contexts.length === state.contexts.length
        ? state
        : { ...state, contexts };
    }
    case "addTerm": {
      const text = action.text.trim().replace(/\s+/g, " ");
      const key = skillTermKey(text);
      if (
        key.length < SKILL_AUTOCOMPLETE_MIN_CHARS ||
        skillCriteriaCount(state) >= MAX_SKILL_FILTERS ||
        state.terms.some((t) => skillTermKey(t.text) === key)
      ) {
        return state;
      }
      return { ...state, terms: [...state.terms, { text }] };
    }
    case "removeTerm": {
      const key = skillTermKey(action.text);
      const terms = state.terms.filter((t) => skillTermKey(t.text) !== key);
      return terms.length === state.terms.length ? state : { ...state, terms };
    }
    case "clear":
      // Limpiar conserva la población elegida.
      if (!isSkillFilterActive(state)) return state;
      return state.population === DEFAULT_SKILL_POPULATION
        ? EMPTY_SKILL_FILTER
        : { ...EMPTY_SKILL_FILTER, population: state.population };
    case "setPopulation":
      if (action.population === state.population) return state;
      return { ...EMPTY_SKILL_FILTER, population: action.population };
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

/**
 * Sin duplicados, con el tope común de criterios (primero skills, después
 * contextos y términos) y la especialidad dentro de su dominio.
 */
function normalizeSkillFilter(input: OrgSkillFilterState): OrgSkillFilterState {
  const seen = new Set<string>();
  const skills = (input.skills ?? [])
    .filter((s) => (seen.has(s.key) ? false : (seen.add(s.key), true)))
    .slice(0, MAX_SKILL_FILTERS);
  const contexts = (input.contexts ?? [])
    .filter((c) => (seen.has(`ctx:${c.key}`) ? false : (seen.add(`ctx:${c.key}`), true)))
    .slice(0, MAX_SKILL_FILTERS - skills.length);
  const terms = (input.terms ?? [])
    .filter((t) => {
      const key = `term:${skillTermKey(t.text)}`;
      return seen.has(key) ? false : (seen.add(key), true);
    })
    .slice(0, MAX_SKILL_FILTERS - skills.length - contexts.length);
  const domain = input.domain ?? null;
  const specialty =
    domain && input.specialty && input.specialty.domainCode === domain.code
      ? input.specialty
      : null;
  const population = parsePopulation(input.population);
  return { population, skills, contexts, terms, domain, specialty };
}

/** `docentes` o, para cualquier otro valor, administrativos. */
export function parsePopulation(value: unknown): OrgSkillPopulation {
  return value === "docentes" ? "docentes" : DEFAULT_SKILL_POPULATION;
}

/** Hay criterios de competencias: skills, contextos, términos o dominio. */
export function isSkillFilterActive(state: OrgSkillFilterState): boolean {
  return skillCriteriaCount(state) > 0 || state.domain !== null;
}

export function skillFilterSignature(state: OrgSkillFilterState): string {
  return [
    state.population,
    state.skills.map((s) => s.key).join(","),
    state.contexts.map((c) => c.key).join(","),
    state.terms.map((t) => skillTermKey(t.text)).join("\u0001"),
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

function isContextRef(value: unknown): value is OrgSkillContextRef {
  const v = value as OrgSkillContextRef | null;
  return (
    v != null &&
    typeof v === "object" &&
    typeof v.key === "string" &&
    v.key.length > 0 &&
    isLabel(v.domain) &&
    (v.specialty === null || isLabel(v.specialty)) &&
    v.key ===
      (v.specialty ? `${v.domain.code}|${v.specialty.code}` : v.domain.code)
  );
}

function isTermCriterion(value: unknown): value is OrgSkillTermCriterion {
  const v = value as OrgSkillTermCriterion | null;
  return (
    v != null &&
    typeof v === "object" &&
    typeof v.text === "string" &&
    skillTermKey(v.text).length >= SKILL_AUTOCOMPLETE_MIN_CHARS &&
    v.text.length <= 120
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
      ? parsed.skills.filter(isSkillRef)
      : [];
    // Lo guardado por la versión anterior no trae contextos ni términos.
    const contexts = Array.isArray(parsed.contexts)
      ? parsed.contexts.filter(isContextRef)
      : [];
    const terms = Array.isArray(parsed.terms)
      ? parsed.terms
          .filter(isTermCriterion)
          .map((t) => ({ text: t.text.trim() }))
      : [];
    const domain = isLabel(parsed.domain) ? parsed.domain : null;
    const specialty =
      domain &&
      isLabel(parsed.specialty) &&
      typeof (parsed.specialty as OrgSkillSpecialtyFilter).domainCode ===
        "string" &&
      (parsed.specialty as OrgSkillSpecialtyFilter).domainCode === domain.code
        ? (parsed.specialty as OrgSkillSpecialtyFilter)
        : null;
    return normalizeSkillFilter({
      population: parsePopulation(parsed.population),
      skills,
      contexts,
      terms,
      domain,
      specialty,
    });
  } catch {
    return EMPTY_SKILL_FILTER;
  }
}

export function serializeSkillFilter(state: OrgSkillFilterState): string {
  return JSON.stringify({
    population: state.population,
    skills: state.skills,
    contexts: state.contexts,
    terms: state.terms,
    domain: state.domain,
    specialty: state.specialty,
  });
}

export function buildSkillTreeSearchPath(
  params: OrgSkillTreeSearchParams,
): string {
  const query = new URLSearchParams();
  if (params.population === "docentes") query.set("population", "docentes");
  for (const key of params.skillKeys) query.append("skills", key);
  for (const key of params.contexts ?? []) query.append("contexts", key);
  for (const text of params.terms ?? []) query.append("terms", text);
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
  if (params.population === "docentes") query.set("population", "docentes");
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
): Pick<
  OrgSkillTreeSearchParams,
  "population" | "skillKeys" | "contexts" | "terms" | "domainCode" | "specialtyCode"
> {
  return {
    population: state.population,
    skillKeys: state.skills.map((s) => s.key),
    contexts: state.contexts.map((c) => c.key),
    terms: state.terms.map((t) => t.text),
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

/**
 * Por qué coincidió una sugerencia, en palabras; `null` si es obvio (lo
 * escrito aparece en el nombre de la skill).
 */
export function describeSkillMatch(
  match: readonly OrgSkillMatch[] | undefined,
): string | null {
  if (!match?.length) return null;
  const parts: string[] = [];
  const add = (text: string) => {
    if (!parts.includes(text)) parts.push(text);
  };
  for (const m of match) {
    if (m.via) add(`por «${m.via}»`);
    else if (m.field === "specialty") add("por su especialidad");
    else if (m.field === "domain") add("por su dominio");
    else if (m.field === "skillCode") add("por su código");
  }
  return parts.length ? parts.slice(0, 2).join(" · ") : null;
}

export function formatSkillCount(count: number): string {
  return count === 1 ? "1 skill" : `${count.toLocaleString("es-CO")} skills`;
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
    case "TOO_MANY_CRITERIA":
      return `Se ignoró «${name}»: el máximo es ${MAX_SKILL_FILTERS} criterios.`;
    case "TERM_EMPTY":
      return `«${name}» no coincide con ninguna skill publicada en tu alcance.`;
    case "CONTEXT_INVALID":
      return `«${name}» no es un dominio ni una especialidad del catálogo.`;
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
