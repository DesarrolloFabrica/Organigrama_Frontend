import { describe, expect, it } from "vitest";
import type { OrgNode, OrgPersonLocation } from "../types";
import { orgMapNodeKey } from "./orgMapLayout";
import {
  buildRevealBreadcrumb,
  findCanvasStepIndex,
  freeAreaAvoiding,
  planCanvasReveal,
  planListReveal,
  planRevealNavigation,
  revealStepKey,
  type RevealStep,
} from "./orgTreeReveal";

function node(
  id: string,
  relationId: string | null,
  options: { children?: OrgNode[]; reports?: number } = {},
): OrgNode {
  const children = options.children ?? [];
  return {
    id,
    name: `Persona ${id}`,
    nodeKind: "person",
    relation_id: relationId,
    direct_reports_count: options.reports ?? children.length,
    children,
  } as OrgNode;
}

function team(prefix: string, count: number): OrgNode[] {
  return Array.from({ length: count }, (_, i) =>
    node(`${prefix}${i}`, `r${prefix}${i}`),
  );
}

/** Índice clave → nodo de un árbol, con hijos cargados aparte (overlay). */
function indexOf(root: OrgNode, loaded: Record<string, OrgNode[]> = {}) {
  const map = new Map<string, OrgNode>();
  const visit = (n: OrgNode) => {
    map.set(orgMapNodeKey(n), n);
    n.children.forEach(visit);
  };
  visit(root);
  return (key: string) => {
    const found = map.get(key);
    if (!found) return undefined;
    const children = loaded[key];
    if (!children) return found;
    children.forEach(visit);
    return { ...found, children };
  };
}

const step = (personId: string, relationId: string | null = null): RevealStep => ({
  personId,
  relationId,
});

describe("revealStepKey / findCanvasStepIndex", () => {
  it("usa la clave del lienzo", () => {
    expect(revealStepKey(step("7"))).toBe("7");
    expect(revealStepKey(step("7", "-3"))).toBe("7::-3");
  });

  it("encuentra la raíz del lienzo por posición exacta", () => {
    const path = [step("1"), step("2", "10"), step("3", "20")];
    expect(findCanvasStepIndex(path, step("1"))).toBe(0);
    expect(findCanvasStepIndex(path, step("2", "10"))).toBe(1);
    // Otra posición de la misma persona: la ruta no pasa por este lienzo.
    expect(findCanvasStepIndex(path, step("2", "11"))).toBe(-1);
  });

  it("un equipo abierto sin posición acepta la persona", () => {
    const path = [step("1"), step("2", "10"), step("3", "20")];
    expect(findCanvasStepIndex(path, step("2"))).toBe(1);
    expect(findCanvasStepIndex(path, step("9"))).toBe(-1);
  });
});

describe("planCanvasReveal", () => {
  it("la raíz del lienzo", () => {
    const root = node("1", null, { children: team("a", 3) });
    expect(planCanvasReveal([step("1")], "1", indexOf(root))).toEqual({
      kind: "root",
    });
  });

  it("raíz sin hijos cargados: primero los carga", () => {
    const root = node("1", null, { reports: 3 });
    expect(
      planCanvasReveal([step("1"), step("a0", "ra0")], "1", indexOf(root)),
    ).toEqual({ kind: "load", nodeKey: "1" });
  });

  it("raíz con ≤5 hijos: nodo de la fila", () => {
    const root = node("1", null, { children: team("a", 5) });
    expect(
      planCanvasReveal([step("1"), step("a4", "ra4")], "1", indexOf(root)),
    ).toEqual({ kind: "row", targetKey: "a4::ra4" });
  });

  it("raíz con 6–15 hijos: mini tarjeta en la caja de la raíz", () => {
    const root = node("1", null, { children: team("a", 12) });
    expect(
      planCanvasReveal([step("1"), step("a9", "ra9")], "1", indexOf(root)),
    ).toEqual({ kind: "rootBox", targetKey: "a9::ra9" });
  });

  it("raíz con >15 hijos: página de equipo", () => {
    const root = node("1", null, { children: team("a", 16) });
    expect(
      planCanvasReveal([step("1"), step("a9", "ra9")], "1", indexOf(root)),
    ).toEqual({ kind: "teamPage" });
  });

  it("nieto: carga el equipo del nodo de la fila y abre su hub", () => {
    const hub = node("a1", "ra1", { reports: 4 });
    const root = node("1", null, { children: [node("a0", "ra0"), hub] });
    const path = [step("1"), step("a1", "ra1"), step("b2", "rb2")];
    expect(planCanvasReveal(path, "1", indexOf(root))).toEqual({
      kind: "load",
      nodeKey: "a1::ra1",
    });
    const loaded = indexOf(root, { "a1::ra1": team("b", 4) });
    expect(planCanvasReveal(path, "1", loaded)).toEqual({
      kind: "hub",
      hubKey: "a1::ra1",
      targetKey: "b2::rb2",
    });
  });

  it("nieto bajo un equipo de más de 15: página de equipo", () => {
    const hub = node("a1", "ra1", { children: team("b", 20) });
    const root = node("1", null, { children: [hub] });
    const path = [step("1"), step("a1", "ra1"), step("b2", "rb2")];
    expect(planCanvasReveal(path, "1", indexOf(root))).toEqual({
      kind: "teamPage",
    });
  });

  it("nieto cuando la raíz es caja de equipo: página de equipo", () => {
    const root = node("1", null, { children: team("a", 8) });
    const path = [step("1"), step("a1", "ra1"), step("b2", "rb2")];
    expect(planCanvasReveal(path, "1", indexOf(root))).toEqual({
      kind: "teamPage",
    });
  });

  it("más de dos niveles bajo la raíz: página de equipo", () => {
    const root = node("1", null, { children: team("a", 2) });
    const path = [step("1"), step("a1", "ra1"), step("b"), step("c")];
    expect(planCanvasReveal(path, "1", indexOf(root))).toEqual({
      kind: "teamPage",
    });
  });

  it("varias posiciones: distingue la posición por relation_id", () => {
    // La misma persona en dos posiciones de la fila.
    const root = node("1", null, {
      children: [node("6", "31"), node("6", "40")],
    });
    expect(
      planCanvasReveal([step("1"), step("6", "40")], "1", indexOf(root)),
    ).toEqual({ kind: "row", targetKey: "6::40" });
  });

  it("ruta que ya no coincide con el árbol: missing", () => {
    const root = node("1", null, { children: team("a", 3) });
    expect(
      planCanvasReveal([step("1"), step("zz", "rzz")], "1", indexOf(root)),
    ).toEqual({ kind: "missing" });
    expect(planCanvasReveal([step("1")], "no-existe", indexOf(root))).toEqual({
      kind: "missing",
    });
  });
});

describe("planListReveal", () => {
  it("ubica al integrante y su índice", () => {
    const leader = node("1", null, { children: team("a", 30) });
    expect(planListReveal(leader, [step("1"), step("a17", "ra17")])).toEqual({
      kind: "member",
      index: 17,
      targetKey: "a17::ra17",
    });
  });

  it("líder, carga pendiente, nivel inferior y ausente", () => {
    const leader = node("1", null, { reports: 30 });
    expect(planListReveal(leader, [step("1")])).toEqual({ kind: "leader" });
    expect(planListReveal(leader, [step("1"), step("a1", "ra1")])).toEqual({
      kind: "load",
    });
    const loaded = node("1", null, { children: team("a", 20) });
    expect(
      planListReveal(loaded, [step("1"), step("a1", "ra1"), step("x")]),
    ).toEqual({ kind: "teamPage" });
    expect(planListReveal(loaded, [step("1"), step("zz")])).toEqual({
      kind: "missing",
    });
  });
});

function location(path: RevealStep[]): Pick<OrgPersonLocation, "path"> {
  return { path: path.map((s) => ({ ...s, name: `Persona ${s.personId}` })) };
}

describe("planRevealNavigation / buildRevealBreadcrumb", () => {
  it("desde una página de equipo, lo que cabe en el mapa principal va a /org", () => {
    expect(
      planRevealNavigation(location([step("1"), step("2", "10")]), {
        fromMain: false,
      }),
    ).toEqual({ kind: "main" });
    expect(
      planRevealNavigation(
        location([step("1"), step("2", "10"), step("3", "20")]),
        { fromMain: false },
      ),
    ).toEqual({ kind: "main" });
  });

  it("desde el mapa principal (o más profundo) va al equipo del jefe", () => {
    expect(
      planRevealNavigation(location([step("1"), step("2", "10")]), {
        fromMain: true,
      }),
    ).toEqual({ kind: "team", bossIndex: 0, boss: step("1") });
    const deep = location([
      step("1"),
      step("2", "10"),
      step("3", "20"),
      step("4", "30"),
      step("5", "40"),
    ]);
    expect(planRevealNavigation(deep, { fromMain: false })).toEqual({
      kind: "team",
      bossIndex: 3,
      boss: step("4", "30"),
    });
    expect(buildRevealBreadcrumb(deep, 3)).toEqual(["2", "3"]);
    expect(buildRevealBreadcrumb(deep, 1)).toEqual([]);
  });

  it("la raíz siempre está en el mapa principal", () => {
    expect(
      planRevealNavigation(location([step("1")]), { fromMain: false }),
    ).toEqual({ kind: "main" });
  });
});

describe("freeAreaAvoiding", () => {
  const size = { width: 1400, height: 800 };

  it("sin paneles, el lienzo completo", () => {
    expect(freeAreaAvoiding(size, [])).toEqual({
      left: 0,
      top: 0,
      width: 1400,
      height: 800,
    });
  });

  it("evita la ficha a la derecha y el resumen a la izquierda", () => {
    const ficha = { left: 900, top: 16, width: 484, height: 768 };
    const resumen = { left: 16, top: 16, width: 280, height: 420 };
    expect(freeAreaAvoiding(size, [ficha, resumen])).toEqual({
      left: 296,
      top: 0,
      width: 604,
      height: 800,
    });
  });

  it("ignora un panel que dejaría una franja inútil", () => {
    const hoja = { left: 0, top: 100, width: 1400, height: 700 };
    expect(freeAreaAvoiding({ width: 1400, height: 800 }, [hoja])).toEqual({
      left: 0,
      top: 0,
      width: 1400,
      height: 800,
    });
  });
});
