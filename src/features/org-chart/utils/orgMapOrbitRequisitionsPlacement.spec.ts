import { describe, expect, it } from "vitest";

import type {
  OrgChartNodeVacancyListResponse,
  OrgChartVacancy,
  OrgChartVacancyPlacement,
} from "../types";
import {
  formatUnresolvedReason,
  formatUnitName,
  groupBranchVacanciesByUnit,
  resolveVacancyUnitName,
  resolveNodeVacancyPanelState,
} from "./orgChartNodeVacancies";
import {
  buildOrbitRequisitionCards,
  collectOrbitRequisitionOwnerIds,
} from "./orgMapOrbitRequisitions";

function placed(personId: string, path: string[]): OrgChartVacancyPlacement {
  return {
    status: "placed",
    personId,
    path,
    via: "school",
    reason: null,
    schoolId: "9521",
    candidateIds: [],
  };
}

const UNRESOLVED: OrgChartVacancyPlacement = {
  status: "unresolved",
  personId: null,
  path: ["900165"],
  via: null,
  reason: "school-without-node",
  schoolId: "9525",
  candidateIds: [],
};

function vacancy(
  id: number,
  quantity: number,
  relation: OrgChartVacancy["relation"],
  placement: OrgChartVacancyPlacement,
  extra: Partial<OrgChartVacancy> = {},
): OrgChartVacancy {
  return {
    id,
    areaId: 9010,
    schoolId: null,
    programId: null,
    positionName: `Cargo ${id}`,
    curricularLine: null,
    quantity,
    operationStatus: "requisition_sent",
    createdAt: null,
    relation,
    placement,
    ...extra,
  };
}

// Operación Académica QA: 1 propia, 2 en escuelas y 1 sin nodo.
const HEAD_ITEMS = [
  vacancy(9904, 1, "direct", placed("900165", ["900165"])),
  vacancy(9911, 1, "descendant", placed("900166", ["900165", "900166"])),
  vacancy(9913, 3, "descendant", placed("900170", ["900165", "900170"]), {
    schoolName: "DISEÑO",
  }),
  vacancy(9914, 1, "unresolved", UNRESOLVED, {
    schoolName: "Escuela QA Negocios",
  }),
];

function response(
  personId: string,
  kind: OrgChartNodeVacancyListResponse["scope"]["kind"],
  items: OrgChartVacancy[],
): OrgChartNodeVacancyListResponse {
  return {
    items,
    scope: { kind, personId, areaName: "OPERACION ACADEMICA" },
  };
}

const stateOf = (data: OrgChartNodeVacancyListResponse) =>
  resolveNodeVacancyPanelState({
    personId: data.scope.personId,
    data,
    isError: false,
  });

describe("tarjetas por nodo", () => {
  it("la cabeza solo dibuja sus requisiciones; las de escuelas y las sin nodo no", () => {
    const cards = buildOrbitRequisitionCards(
      stateOf(response("900165", "coordination", HEAD_ITEMS)),
    );
    expect(cards.map((c) => c.requisitionId)).toEqual([9904]);
  });

  it("una escuela (alcance branch) dibuja las suyas, con varias plazas", () => {
    const cards = buildOrbitRequisitionCards(
      stateOf(
        response("900170", "branch", [
          vacancy(9913, 3, "direct", placed("900170", ["900165", "900170"])),
        ]),
      ),
    );
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      requisitionId: 9913,
      quantityLabel: "3 plazas solicitadas",
    });
  });

  it("una escuela sin requisiciones no dibuja sección", () => {
    expect(
      buildOrbitRequisitionCards(stateOf(response("900177", "branch", []))),
    ).toEqual([]);
  });

  it("sin `relation` (backend anterior) la coordinación conserva todas", () => {
    const legacy = HEAD_ITEMS.map((item) => ({
      ...item,
      relation: undefined,
      placement: undefined,
    }));
    expect(
      buildOrbitRequisitionCards(stateOf(response("900165", "coordination", legacy))),
    ).toHaveLength(4);
  });
});

describe("indicador de la rama", () => {
  it("la cabeza suma toda la rama y separa lo de este nodo", () => {
    const state = stateOf(response("900165", "coordination", HEAD_ITEMS));
    expect(state.kind).toBe("ready");
    if (state.kind !== "ready") return;
    expect(state.totals).toEqual({ requisitions: 4, positions: 6 });
    expect(state.directTotals).toEqual({ requisitions: 1, positions: 1 });
    expect(state.includesDescendants).toBe(true);
    expect(state.unresolvedItems.map((i) => i.id)).toEqual([9914]);
  });

  it("una escuela con solo lo suyo no es «Total de la rama»", () => {
    const state = stateOf(
      response("900166", "branch", [
        vacancy(9911, 1, "direct", placed("900166", ["900165", "900166"])),
      ]),
    );
    expect(state.kind === "ready" && state.includesDescendants).toBe(false);
  });
});

describe("dueños y motivos", () => {
  it("los dueños permiten abrir a un integrante sin equipo con tarjetas", () => {
    const owners = collectOrbitRequisitionOwnerIds(
      stateOf(response("900165", "coordination", HEAD_ITEMS)),
    );
    expect([...owners].sort()).toEqual(["900165", "900166", "900170"]);
  });

  it("agrupa la rama por unidad: propia, escuelas y sin ubicar, una vez cada una", () => {
    const state = stateOf(response("900165", "coordination", HEAD_ITEMS));
    if (state.kind !== "ready") throw new Error("estado");
    const nodes: Record<string, { name: string; school?: { name: string }; area?: { name: string } }> = {
      "900165": { name: "Persona 165", area: { name: "OPERACION ACADEMICA QA" } },
      "900166": { name: "Persona 166", school: { name: "Escuela QA Ingenierías" } },
    };
    const groups = groupBranchVacanciesByUnit(state, (id) => nodes[id]);
    expect(
      groups.map((g) => [g.kind, g.key, g.unitName, g.items.map((i) => i.id), g.totals.positions]),
    ).toEqual([
      ["own", "900165", "Operacion Academica QA", [9904], 1],
      ["descendant", "900166", "Escuela QA Ingenierías", [9911], 1],
      // 900170 sin cargar en el árbol: nombre de la requisición que resolvió la API.
      ["descendant", "900170", "Escuela Diseño", [9913], 3],
      ["unresolved", "unresolved", "Sin ubicar", [9914], 1],
    ]);
    const all = groups.flatMap((g) => g.items.map((i) => i.id));
    expect(new Set(all).size).toBe(HEAD_ITEMS.length);
  });

  it("un padre solo con requisiciones de sus escuelas no tiene grupo propio", () => {
    const items = HEAD_ITEMS.filter((i) => i.relation === "descendant");
    const state = stateOf(response("1077", "coordination", items));
    if (state.kind !== "ready") throw new Error("estado");
    const groups = groupBranchVacanciesByUnit(state, () => null);
    expect(groups.map((g) => g.kind)).toEqual(["descendant", "descendant"]);
    expect(state.includesDescendants).toBe(true);
  });

  it("nombra la unidad con la escuela del nodo y, si no fue por escuela, con su área", () => {
    const bySchool = [vacancy(178, 1, "descendant", placed("601", ["1077", "601"]), { schoolName: "INGENIERIA" })];
    expect(resolveVacancyUnitName("601", bySchool, { name: "Persona", school: { name: "INGENIERIA" } })).toBe(
      "Escuela Ingenieria",
    );
    const byArea = [
      vacancy(176, 1, "direct", { ...placed("1081", ["1081"]), via: "area" }, { areaName: "ESPECIALIZACIONES" }),
    ];
    expect(resolveVacancyUnitName("1081", byArea, null)).toBe("Especializaciones");
    // Solo con programa: el nombre de la escuela que resolvió la API.
    const byProgram = [
      vacancy(9911, 1, "descendant", { ...placed("900166", ["900165", "900166"]), via: "program-school", schoolName: "Escuela QA Ingenierías" }),
    ];
    expect(resolveVacancyUnitName("900166", byProgram, { name: "Persona", school: null })).toBe("Escuela QA Ingenierías");
    expect(resolveVacancyUnitName("9", [vacancy(1, 1, "direct", { ...placed("9", ["9"]), via: null })], null)).toBe(
      "Nodo 9",
    );
    // Por mayoría (escuela repartida): la escuela de la requisición, no la del nodo dueño.
    const byMajority = [
      vacancy(129, 2, "descendant", {
        ...placed("2", ["49", "2"]),
        via: "school-majority",
        schoolName: "PRODUCCION AUDIOVISUAL",
      }),
    ];
    expect(resolveVacancyUnitName("2", byMajority, { name: "Persona", school: { name: "DESARROLLO" } })).toBe(
      "Escuela Produccion Audiovisual",
    );
  });

  it("formato de nombre: mayúsculas a título; mixto se respeta", () => {
    expect(formatUnitName("OPERACION  ACADEMICA")).toBe("Operacion Academica");
    expect(formatUnitName("TRANSFORMACIÓN DE NEGOCIOS Y ARTES")).toBe("Transformación de Negocios y Artes");
    expect(formatUnitName("Escuela QA Bellas Artes")).toBe("Escuela QA Bellas Artes");
  });

  it("explica por qué una requisición no tiene nodo", () => {
    expect(formatUnresolvedReason(HEAD_ITEMS[3])).toBe(
      "Escuela QA Negocios: sin nodo en esta rama",
    );
    expect(
      formatUnresolvedReason(
        vacancy(1, 1, "unresolved", {
          ...UNRESOLVED,
          reason: "school-ambiguous",
          candidateIds: ["1", "2"],
        }),
      ),
    ).toBe("Escuela 9525: varios nodos posibles (2)");
  });
});
