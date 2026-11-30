import { describe, expect, it } from "vitest";

import type {
  OrgChartNodeVacancyListResponse,
  OrgChartVacancy,
  OrgChartVacancyPlacement,
} from "../types";
import {
  formatUnresolvedReason,
  groupVacanciesByOwner,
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
  vacancy(9913, 3, "descendant", placed("900170", ["900165", "900170"])),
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

  it("agrupa por nodo dueño con su nombre", () => {
    const groups = groupVacanciesByOwner(
      HEAD_ITEMS.filter((i) => i.relation === "descendant"),
      new Map([["900166", "Escuela Ingenierías QA"]]),
    );
    expect(groups).toEqual([
      {
        personId: "900166",
        name: "Escuela Ingenierías QA",
        totals: { requisitions: 1, positions: 1 },
      },
      {
        personId: "900170",
        name: "Nodo 900170",
        totals: { requisitions: 1, positions: 3 },
      },
    ]);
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
