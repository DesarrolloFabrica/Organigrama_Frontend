import { describe, expect, it } from "vitest";
import type { OrgSkillRef } from "../types/orgSkillTree";
import { readCompetencyPeopleQuery } from "../../competency-explorer/utils/competencyPeopleSearchState";
import {
  explorerPathFromSkillFilter,
  explorerQueryFromSkillFilter,
  explorerSkillKey,
  skillFilterFromExplorerCriteria,
} from "./orgSkillExplorerBridge";
import {
  EMPTY_SKILL_FILTER,
  MAX_SKILL_FILTERS,
  skillFilterReducer,
  type OrgSkillFilterState,
} from "./orgSkillFilter";
import {
  buildOrgLocatePersonState,
  readOrgLocatePersonRequest,
} from "./orgTreeReveal";

const SOFTWARE = { code: "SOFTWARE_ENGINEERING", label: "Ingeniería de software" };
const FRONTEND = { code: "FRONTEND_ENGINEERING", label: "Ingeniería frontend" };
const BACKEND = { code: "BACKEND_ENGINEERING", label: "Ingeniería backend" };
const PROJECTS = { code: "PROJECT_PROGRAM_MGMT", label: "Gestión de proyectos" };
const PM = { code: "PROJECT_MANAGEMENT", label: "Gestión de proyectos" };

function ref(
  skillCode: string,
  specialty = FRONTEND,
  domain = SOFTWARE,
  label = skillCode,
): OrgSkillRef {
  return {
    key: explorerSkillKey(domain.code, specialty.code, skillCode),
    domain,
    specialty,
    skill: { code: skillCode, label },
  };
}

function state(partial: Partial<OrgSkillFilterState>): OrgSkillFilterState {
  return { ...EMPTY_SKILL_FILTER, ...partial };
}

describe("explorador → árbol", () => {
  it("las skills de la consulta pasan como claves exactas del mismo contexto", () => {
    const result = skillFilterFromExplorerCriteria({
      domain: SOFTWARE,
      specialty: FRONTEND,
      skills: [
        { code: "react", label: "React" },
        { code: "typescript", label: "TypeScript" },
      ],
    });
    expect(result).toEqual({
      ...EMPTY_SKILL_FILTER,
      skills: [ref("react", FRONTEND, SOFTWARE, "React"), ref("typescript", FRONTEND, SOFTWARE, "TypeScript")],
      domain: null,
      specialty: null,
    });
    expect(result!.skills[0]!.key).toBe("SOFTWARE_ENGINEERING|FRONTEND_ENGINEERING|react");
  });

  it("sin skills usa el filtro avanzado: dominio, o dominio + especialidad", () => {
    expect(
      skillFilterFromExplorerCriteria({ domain: SOFTWARE, specialty: null, skills: [] }),
    ).toEqual({ ...EMPTY_SKILL_FILTER, domain: SOFTWARE, specialty: null });
    expect(
      skillFilterFromExplorerCriteria({ domain: SOFTWARE, specialty: FRONTEND, skills: [] }),
    ).toEqual({
      ...EMPTY_SKILL_FILTER,
      domain: SOFTWARE,
      specialty: { ...FRONTEND, domainCode: SOFTWARE.code },
    });
  });

  it("sin dominio, skills sin especialidad o por encima del tope no se traduce", () => {
    expect(skillFilterFromExplorerCriteria(null)).toBeNull();
    expect(
      skillFilterFromExplorerCriteria({ domain: null, specialty: null, skills: [] }),
    ).toBeNull();
    expect(
      skillFilterFromExplorerCriteria({
        domain: SOFTWARE,
        specialty: null,
        skills: [{ code: "react", label: "React" }],
      }),
    ).toBeNull();
    const many = Array.from({ length: MAX_SKILL_FILTERS + 1 }, (_, i) => ({
      code: `s${i}`,
      label: `S${i}`,
    }));
    expect(
      skillFilterFromExplorerCriteria({ domain: SOFTWARE, specialty: FRONTEND, skills: many }),
    ).toBeNull();
  });

  it("no repite una skill duplicada", () => {
    const result = skillFilterFromExplorerCriteria({
      domain: SOFTWARE,
      specialty: FRONTEND,
      skills: [
        { code: "react", label: "React" },
        { code: "react", label: "React" },
      ],
    });
    expect(result!.skills).toHaveLength(1);
  });
});

describe("árbol → explorador", () => {
  it("sin enlace para docentes ni para menciones del perfil", () => {
    const DOCENCIA = { code: "DOCENCIA", label: "Docencia" };
    expect(
      explorerQueryFromSkillFilter(
        state({ population: "docentes", skills: [ref("programa-ingenieria-de-sistemas", DOCENCIA)] }),
      ),
    ).toBeNull();
    expect(
      explorerQueryFromSkillFilter(
        state({ skills: [ref("ia", { code: "MENCION", label: "Menciones" })] }),
      ),
    ).toBeNull();
  });

  it("skills de un solo contexto → consulta del explorador con sus códigos", () => {
    const query = explorerQueryFromSkillFilter(
      state({ skills: [ref("react"), ref("typescript")] }),
    );
    expect(query).toEqual({
      domainCode: SOFTWARE.code,
      specialtyCode: FRONTEND.code,
      skillCodes: ["react", "typescript"],
    });
  });

  it("acepta un filtro avanzado que coincide con el contexto de las skills", () => {
    expect(
      explorerQueryFromSkillFilter(state({ skills: [ref("react")], domain: SOFTWARE })),
    ).not.toBeNull();
    expect(
      explorerQueryFromSkillFilter(
        state({
          skills: [ref("react")],
          domain: SOFTWARE,
          specialty: { ...FRONTEND, domainCode: SOFTWARE.code },
        }),
      ),
    ).not.toBeNull();
  });

  it("varios contextos o un filtro avanzado distinto no se pueden expresar", () => {
    expect(
      explorerQueryFromSkillFilter(state({ skills: [ref("react"), ref("node", BACKEND)] })),
    ).toBeNull();
    expect(
      explorerQueryFromSkillFilter(
        state({ skills: [ref("react"), ref("comunicacion", PM, PROJECTS)] }),
      ),
    ).toBeNull();
    expect(
      explorerQueryFromSkillFilter(state({ skills: [ref("react")], domain: PROJECTS })),
    ).toBeNull();
    expect(
      explorerQueryFromSkillFilter(
        state({
          skills: [ref("react")],
          domain: SOFTWARE,
          specialty: { ...BACKEND, domainCode: SOFTWARE.code },
        }),
      ),
    ).toBeNull();
  });

  it("solo filtro avanzado → dominio y especialidad; sin criterios → nada", () => {
    expect(explorerQueryFromSkillFilter(state({ domain: SOFTWARE }))).toEqual({
      domainCode: SOFTWARE.code,
      specialtyCode: null,
      skillCodes: [],
    });
    expect(explorerQueryFromSkillFilter(EMPTY_SKILL_FILTER)).toBeNull();
  });

  it("un código con coma no se ofrece (la URL del explorador separa por comas)", () => {
    expect(explorerQueryFromSkillFilter(state({ skills: [ref("a,b")] }))).toBeNull();
  });

  it("la ruta usa el formato de URL del propio explorador (ida y vuelta)", () => {
    const filter = state({ skills: [ref("react"), ref("typescript")] });
    const path = explorerPathFromSkillFilter(filter)!;
    expect(path.startsWith("/org/competency-explorer?")).toBe(true);
    const params = new URLSearchParams(path.split("?")[1]);
    expect(readCompetencyPeopleQuery(params)).toEqual(explorerQueryFromSkillFilter(filter));
    expect(explorerPathFromSkillFilter(EMPTY_SKILL_FILTER)).toBeNull();
  });

  it("ida y vuelta: explorador → árbol → explorador conserva la consulta", () => {
    const tree = skillFilterFromExplorerCriteria({
      domain: SOFTWARE,
      specialty: FRONTEND,
      skills: [{ code: "react", label: "React" }],
    })!;
    expect(explorerQueryFromSkillFilter(tree)).toEqual({
      domainCode: SOFTWARE.code,
      specialtyCode: FRONTEND.code,
      skillCodes: ["react"],
    });
  });
});

describe("reducer: replace", () => {
  it("sustituye toda la selección", () => {
    const before = state({ skills: [ref("node", BACKEND)], domain: PROJECTS });
    const next = skillFilterReducer(before, {
      type: "replace",
      state: state({ skills: [ref("react")] }),
    });
    expect(next).toEqual(state({ skills: [ref("react")] }));
  });

  it("deduplica, aplica el tope y descarta una especialidad de otro dominio", () => {
    const many = Array.from({ length: MAX_SKILL_FILTERS + 3 }, (_, i) => ref(`s${i}`));
    const next = skillFilterReducer(EMPTY_SKILL_FILTER, {
      type: "replace",
      state: {
        ...EMPTY_SKILL_FILTER,
        skills: [ref("s0"), ...many],
        domain: PROJECTS,
        specialty: { ...FRONTEND, domainCode: SOFTWARE.code },
      },
    });
    expect(next.skills).toHaveLength(MAX_SKILL_FILTERS);
    expect(new Set(next.skills.map((s) => s.key)).size).toBe(MAX_SKILL_FILTERS);
    expect(next.domain).toEqual(PROJECTS);
    expect(next.specialty).toBeNull();
  });

  it("la misma selección devuelve el mismo estado (sin nuevas consultas)", () => {
    const current = state({ skills: [ref("react")] });
    expect(
      skillFilterReducer(current, { type: "replace", state: state({ skills: [ref("react")] }) }),
    ).toBe(current);
  });
});

describe("petición de ubicar a una persona al llegar al mapa", () => {
  it("ida y vuelta, y rechazo de valores inválidos", () => {
    expect(readOrgLocatePersonRequest(buildOrgLocatePersonState("1144"))).toBe("1144");
    expect(readOrgLocatePersonRequest(null)).toBeNull();
    expect(readOrgLocatePersonRequest({})).toBeNull();
    expect(readOrgLocatePersonRequest({ orgLocatePerson: { personId: 7 } })).toBeNull();
    expect(readOrgLocatePersonRequest({ orgLocatePerson: { personId: "  " } })).toBeNull();
    expect(
      readOrgLocatePersonRequest({ orgLocatePerson: { personId: "x".repeat(65) } }),
    ).toBeNull();
  });
});

describe("árbol → explorador con especialidades, dominios y términos", () => {
  const FE_CONTEXT = { key: `${SOFTWARE.code}|${FRONTEND.code}`, domain: SOFTWARE, specialty: FRONTEND };
  const PROJECTS_CONTEXT = { key: PROJECTS.code, domain: PROJECTS, specialty: null };

  it("un único contexto equivale al filtro avanzado del explorador", () => {
    expect(explorerQueryFromSkillFilter(state({ contexts: [FE_CONTEXT] }))).toEqual({
      domainCode: SOFTWARE.code,
      specialtyCode: FRONTEND.code,
      skillCodes: [],
    });
    expect(
      explorerQueryFromSkillFilter(state({ contexts: [FE_CONTEXT], skills: [ref("react")] })),
    ).toEqual({
      domainCode: SOFTWARE.code,
      specialtyCode: FRONTEND.code,
      skillCodes: ["react"],
    });
  });

  it("términos, varios contextos o contexto + filtro avanzado: sin enlace", () => {
    expect(explorerQueryFromSkillFilter(state({ terms: [{ text: "IA" }] }))).toBeNull();
    expect(
      explorerQueryFromSkillFilter(state({ contexts: [FE_CONTEXT, PROJECTS_CONTEXT] })),
    ).toBeNull();
    expect(
      explorerQueryFromSkillFilter(state({ contexts: [FE_CONTEXT], domain: SOFTWARE })),
    ).toBeNull();
    // Una skill de otro contexto que el elegido no se puede expresar.
    expect(
      explorerQueryFromSkillFilter(
        state({ contexts: [PROJECTS_CONTEXT], skills: [ref("react")] }),
      ),
    ).toBeNull();
  });
});
