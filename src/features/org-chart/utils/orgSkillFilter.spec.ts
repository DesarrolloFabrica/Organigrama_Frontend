import { describe, expect, it } from "vitest";
import type {
  OrgSkillRef,
  OrgSkillTreePerson,
  OrgSkillTreeSearchResponse,
} from "../types/orgSkillTree";
import {
  EMPTY_SKILL_FILTER,
  MAX_SKILL_FILTERS,
  buildSkillCatalogPath,
  buildSkillTreeSearchPath,
  describeSkillWarning,
  droppedSkillKeys,
  groupSkillTreePeople,
  isSkillFilterActive,
  parseStoredSkillFilter,
  serializeSkillFilter,
  skillContextLabel,
  skillFilterReducer,
  skillFilterSignature,
  skillMarksFromResponse,
  skillTreeParamsFromState,
  type OrgSkillFilterState,
} from "./orgSkillFilter";
import { OrgChartHttpError } from "../services/orgChartService";
import { isOrgSkillForbidden, retryOrgSkillQuery } from "./orgSkillQueryErrors";

function skill(code: string, specialty = "FRONTEND_ENGINEERING", domain = "SOFTWARE_ENGINEERING"): OrgSkillRef {
  return {
    key: `${domain}|${specialty}|${code}`,
    domain: { code: domain, label: domain === "SOFTWARE_ENGINEERING" ? "Ingeniería de software" : domain },
    specialty: { code: specialty, label: specialty === "FRONTEND_ENGINEERING" ? "Ingeniería Frontend" : specialty },
    skill: { code, label: code.toUpperCase() },
  };
}

const REACT = skill("react");
const POWER_BI = skill("power_bi_qa", "BUSINESS_INTELLIGENCE", "DATA_ANALYTICS");

function person(
  id: string,
  group: OrgSkillTreePerson["group"],
): OrgSkillTreePerson {
  return {
    personId: id,
    displayName: `Persona ${id}`,
    jobTitle: null,
    matchedSkills: [],
    group,
    locations: [],
    locationsTruncated: false,
  };
}

const coord = (areaName: string, headPersonId: string, headName: string) => ({
  kind: "coordination" as const,
  areaName,
  headPersonId,
  headName,
});

describe("orgSkillFilter · estado", () => {
  it("3 · agrega varias skills, sin duplicar, y las quita una a una", () => {
    let state = skillFilterReducer(EMPTY_SKILL_FILTER, { type: "add", skill: REACT });
    state = skillFilterReducer(state, { type: "add", skill: POWER_BI });
    const same = skillFilterReducer(state, { type: "add", skill: REACT });
    expect(same).toBe(state);
    expect(state.skills.map((s) => s.key)).toEqual([REACT.key, POWER_BI.key]);
    state = skillFilterReducer(state, { type: "remove", key: REACT.key });
    expect(state.skills).toEqual([POWER_BI]);
    expect(isSkillFilterActive(state)).toBe(true);
    state = skillFilterReducer(state, { type: "remove", key: POWER_BI.key });
    expect(isSkillFilterActive(state)).toBe(false);
  });

  it("respeta el máximo de skills del backend", () => {
    let state: OrgSkillFilterState = EMPTY_SKILL_FILTER;
    for (let i = 0; i < MAX_SKILL_FILTERS + 3; i += 1) {
      state = skillFilterReducer(state, { type: "add", skill: skill(`s${i}`) });
    }
    expect(state.skills).toHaveLength(MAX_SKILL_FILTERS);
  });

  it("16 · limpiar vuelve al estado inicial (y no cambia si ya estaba vacío)", () => {
    const state = skillFilterReducer(EMPTY_SKILL_FILTER, { type: "add", skill: REACT });
    expect(skillFilterReducer(state, { type: "clear" })).toBe(EMPTY_SKILL_FILTER);
    expect(skillFilterReducer(EMPTY_SKILL_FILTER, { type: "clear" })).toBe(
      EMPTY_SKILL_FILTER,
    );
  });

  it("filtros avanzados: cambiar el dominio retira la especialidad; especialidad exige su dominio", () => {
    let state = skillFilterReducer(EMPTY_SKILL_FILTER, {
      type: "setDomain",
      domain: { code: "DATA_ANALYTICS", label: "Datos" },
    });
    expect(isSkillFilterActive(state)).toBe(true);
    const wrong = skillFilterReducer(state, {
      type: "setSpecialty",
      specialty: { code: "FRONTEND_ENGINEERING", label: "FE", domainCode: "SOFTWARE_ENGINEERING" },
    });
    expect(wrong).toBe(state);
    state = skillFilterReducer(state, {
      type: "setSpecialty",
      specialty: { code: "BUSINESS_INTELLIGENCE", label: "BI", domainCode: "DATA_ANALYTICS" },
    });
    expect(state.specialty?.code).toBe("BUSINESS_INTELLIGENCE");
    state = skillFilterReducer(state, {
      type: "setDomain",
      domain: { code: "SOFTWARE_ENGINEERING", label: "SE" },
    });
    expect(state.specialty).toBeNull();
    expect(skillTreeParamsFromState(state)).toEqual({
      skillKeys: [],
      domainCode: "SOFTWARE_ENGINEERING",
      specialtyCode: null,
    });
  });

  it("la firma cambia con los criterios (reinicia la página)", () => {
    const a = skillFilterReducer(EMPTY_SKILL_FILTER, { type: "add", skill: REACT });
    const b = skillFilterReducer(a, { type: "add", skill: POWER_BI });
    expect(skillFilterSignature(a)).not.toBe(skillFilterSignature(b));
  });

  it("20 · persistencia: guarda y restaura; descarta datos corruptos o manipulados", () => {
    const state = skillFilterReducer(
      skillFilterReducer(EMPTY_SKILL_FILTER, { type: "add", skill: REACT }),
      { type: "setDomain", domain: { code: "SOFTWARE_ENGINEERING", label: "SE" } },
    );
    expect(parseStoredSkillFilter(serializeSkillFilter(state))).toEqual(state);
    expect(parseStoredSkillFilter(null)).toEqual(EMPTY_SKILL_FILTER);
    expect(parseStoredSkillFilter("{no json")).toEqual(EMPTY_SKILL_FILTER);
    expect(
      parseStoredSkillFilter(
        JSON.stringify({
          skills: [REACT, REACT, { key: "x" }, 42],
          domain: { code: "DATA_ANALYTICS", label: "Datos" },
          specialty: { code: "FRONTEND_ENGINEERING", label: "FE", domainCode: "SOFTWARE_ENGINEERING" },
        }),
      ),
    ).toEqual({
      skills: [REACT],
      domain: { code: "DATA_ANALYTICS", label: "Datos" },
      specialty: null,
    });
  });
});

describe("orgSkillFilter · rutas", () => {
  it("1 · skills repetidas con la clave exacta codificada, sin dominio", () => {
    const path = buildSkillTreeSearchPath({
      skillKeys: [REACT.key, POWER_BI.key],
      domainCode: null,
      specialtyCode: "IGNORADA_SIN_DOMINIO",
      page: 1,
      pageSize: 50,
    });
    expect(path).toBe(
      "/api/org-chart/competency-tree-search?skills=SOFTWARE_ENGINEERING%7CFRONTEND_ENGINEERING%7Creact&skills=DATA_ANALYTICS%7CBUSINESS_INTELLIGENCE%7Cpower_bi_qa&pageSize=50",
    );
  });

  it("6 · nombre Y skills: q y página", () => {
    const path = buildSkillTreeSearchPath({
      skillKeys: [REACT.key],
      domainCode: "SOFTWARE_ENGINEERING",
      specialtyCode: "FRONTEND_ENGINEERING",
      q: "  Ángela ",
      page: 2,
      pageSize: 20,
    });
    const url = new URL(`http://x${path}`);
    expect(url.searchParams.getAll("skills")).toEqual([REACT.key]);
    expect(url.searchParams.get("domain")).toBe("SOFTWARE_ENGINEERING");
    expect(url.searchParams.get("specialty")).toBe("FRONTEND_ENGINEERING");
    expect(url.searchParams.get("q")).toBe("Ángela");
    expect(url.searchParams.get("page")).toBe("2");
  });

  it("2 · autocompletado", () => {
    expect(
      buildSkillCatalogPath({ q: " power ", domainCode: null, specialtyCode: null, limit: 20 }),
    ).toBe("/api/org-chart/competency-tree-skills?q=power&limit=20");
  });
});

describe("orgSkillFilter · resultados", () => {
  const response = (overrides: Partial<OrgSkillTreeSearchResponse>): OrgSkillTreeSearchResponse => ({
    query: { skillKeys: [], domainCode: null, specialtyCode: null, q: null },
    selectedCriteria: { domain: null, specialty: null, skills: [] },
    warnings: [],
    active: true,
    rootPersonId: "1144",
    authorizedUniverseTotal: 0,
    total: 0,
    locatedTotal: 0,
    unlocatedTotal: 0,
    matches: [],
    branches: {},
    coordinations: [],
    people: [],
    pagination: { page: 1, pageSize: 50, totalPages: 0 },
    ...overrides,
  });

  it("14 · marcas: todas las posiciones de todas las coincidencias, y nada sin filtros", () => {
    const marks = skillMarksFromResponse(
      response({
        matches: [
          { personId: "7", nodeKeys: ["7::1", "7::2"] },
          { personId: "8", nodeKeys: ["8::3"] },
        ],
        branches: { "1144": 2 },
      }),
    );
    expect([...marks.matchKeys].sort()).toEqual(["7::1", "7::2", "8::3"]);
    expect(marks.branchCounts).toEqual({ "1144": 2 });
    expect(skillMarksFromResponse(undefined).matchKeys.size).toBe(0);
    expect(
      skillMarksFromResponse(response({ active: false, matches: [{ personId: "1", nodeKeys: ["1"] }] }))
        .matchKeys.size,
    ).toBe(0);
  });

  it("skills no aceptadas por el servidor (otra versión o sin permiso)", () => {
    const state = skillFilterReducer(
      skillFilterReducer(EMPTY_SKILL_FILTER, { type: "add", skill: REACT }),
      { type: "add", skill: POWER_BI },
    );
    expect(
      droppedSkillKeys(state, response({ query: { skillKeys: [REACT.key], domainCode: null, specialtyCode: null, q: null } })),
    ).toEqual([POWER_BI.key]);
    expect(droppedSkillKeys(state, undefined)).toEqual([]);
    expect(
      describeSkillWarning(
        { code: "SKILL_INVALID", value: POWER_BI.key },
        new Map([[POWER_BI.key, "Power BI QA"]]),
      ),
    ).toContain("«Power BI QA» no está disponible");
  });

  it("lista agrupada por coordinación en el orden del servidor; cabeza solo si hay homónimas", () => {
    const groups = groupSkillTreePeople([
      person("1", coord("B2B", "40", "Supervisor")),
      person("2", coord("B2B", "40", "Supervisor")),
      person("3", coord("OPERACIONES", "10", "Coord Uno")),
      person("4", coord("OPERACIONES", "20", "Coord Dos")),
      person("5", { kind: "unlocated", areaName: null, headPersonId: null, headName: null }),
    ]);
    expect(groups.map((g) => [g.label, g.headName, g.people.length])).toEqual([
      ["B2B", null, 2],
      ["OPERACIONES", "Coord Uno", 1],
      ["OPERACIONES", "Coord Dos", 1],
      ["Sin posición vigente en el árbol", null, 1],
    ]);
  });

  it("mismo nombre en dos especialidades: el contexto las diferencia", () => {
    expect(skillContextLabel(skill("documentacion_tecnica_qa"))).toBe(
      "Ingeniería Frontend · Ingeniería de software",
    );
  });
});

describe("orgSkillFilter · errores", () => {
  it("18 y 19 · sin reintentos para permisos; uno para red o 5xx", () => {
    const forbidden = new OrgChartHttpError(403, "HTTP 403");
    expect(isOrgSkillForbidden(forbidden)).toBe(true);
    expect(retryOrgSkillQuery(0, forbidden)).toBe(false);
    expect(retryOrgSkillQuery(0, new OrgChartHttpError(503, "HTTP 503"))).toBe(true);
    expect(retryOrgSkillQuery(1, new TypeError("Failed to fetch"))).toBe(false);
    expect(retryOrgSkillQuery(0, new TypeError("Failed to fetch"))).toBe(true);
    expect(isOrgSkillForbidden(new Error("x"))).toBe(false);
  });
});
