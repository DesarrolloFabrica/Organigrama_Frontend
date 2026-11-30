import { describe, expect, it } from "vitest";

import {
  ORBIT_LEGIBLE_MIN_ZOOM,
  freeCanvasArea,
  orbitBlockSelector,
  planOrbitBlockFocus,
  planOrbitReveal,
} from "./orgMapOrbitFocus";

const SIZE = { width: 1574, height: 917 };

describe("planOrbitReveal", () => {
  it("encuadra el nodo completo (encabezado y bloque) si cabe con zoom legible", () => {
    // Ingenierías 601 en /org/team: nodo de 651×1078, centrado sobre la tarjeta plegada.
    const nodeRect = { x: -325, y: 0, width: 651, height: 1078 };
    const plan = planOrbitReveal({
      nodeRect,
      current: { x: 787, y: 332, zoom: 0.82 },
      size: SIZE,
      maxZoom: 1.06,
    });
    expect(plan.kind).toBe("fit");
    if (plan.kind !== "fit") return;
    const { x, y, zoom } = plan.viewport;
    expect(zoom).toBeGreaterThanOrEqual(ORBIT_LEGIBLE_MIN_ZOOM);
    expect(nodeRect.y * zoom + y).toBeGreaterThanOrEqual(0);
    expect((nodeRect.y + nodeRect.height) * zoom + y).toBeLessThanOrEqual(SIZE.height);
    expect((nodeRect.x + nodeRect.width / 2) * zoom + x).toBeCloseTo(SIZE.width / 2);
  });

  it("si el equipo es muy alto, ancla el encabezado arriba sin bajar del zoom legible", () => {
    // Transversales 1078: 15 integrantes, nodo de 900×1251.
    const nodeRect = { x: -450, y: 0, width: 900, height: 1251 };
    const plan = planOrbitReveal({
      nodeRect,
      current: { x: 787, y: 332, zoom: 0.82 },
      size: SIZE,
      maxZoom: 1.06,
    });
    expect(plan.kind).toBe("anchor-header");
    if (plan.kind !== "anchor-header") return;
    expect(plan.viewport.zoom).toBe(0.82);
    expect(plan.viewport.y).toBe(28);
  });

  it("no mueve el lienzo si el nodo ya se ve completo", () => {
    expect(
      planOrbitReveal({
        nodeRect: { x: 0, y: 0, width: 400, height: 500 },
        current: { x: 100, y: 100, zoom: 1 },
        size: SIZE,
        maxZoom: 1.06,
      }),
    ).toEqual({ kind: "none" });
  });

  it("sube el zoom al mínimo legible al anclar si el actual es menor", () => {
    const plan = planOrbitReveal({
      nodeRect: { x: 0, y: 0, width: 900, height: 3000 },
      current: { x: 0, y: 0, zoom: 0.4 },
      size: SIZE,
      maxZoom: 1.06,
    });
    expect(plan.kind).toBe("anchor-header");
    if (plan.kind === "anchor-header") {
      expect(plan.viewport.zoom).toBe(ORBIT_LEGIBLE_MIN_ZOOM);
    }
  });

  it("ignora medidas vacías", () => {
    expect(
      planOrbitReveal({
        nodeRect: { x: 0, y: 0, width: 0, height: 0 },
        current: { x: 0, y: 0, zoom: 1 },
        size: SIZE,
        maxZoom: 1,
      }).kind,
    ).toBe("none");
  });
});

describe("freeCanvasArea", () => {
  it("sin panel, todo el lienzo", () => {
    expect(freeCanvasArea(SIZE, null)).toEqual({ left: 0, top: 0, ...SIZE });
  });

  it("con el panel abierto a la izquierda, la franja a su derecha", () => {
    expect(
      freeCanvasArea(SIZE, { left: 20, top: 390, width: 512, height: 510 }),
    ).toEqual({ left: 532, top: 0, width: 1042, height: 917 });
  });

  it("con el panel plegado abajo y ancho, la franja superior si es mayor", () => {
    expect(
      freeCanvasArea(
        { width: 400, height: 900 },
        { left: 0, top: 800, width: 380, height: 90 },
      ),
    ).toEqual({ left: 0, top: 0, width: 400, height: 800 });
  });

  it("un panel fuera del lienzo no cuenta", () => {
    expect(
      freeCanvasArea(SIZE, { left: 2000, top: 0, width: 300, height: 300 }),
    ).toEqual({ left: 0, top: 0, ...SIZE });
  });
});

describe("planOrbitBlockFocus", () => {
  it("centra el bloque y conserva el zoom legible actual", () => {
    const plan = planOrbitBlockFocus({
      blockRect: { x: -440, y: 1100, width: 880, height: 150 },
      current: { x: 0, y: 0, zoom: 0.82 },
      size: SIZE,
    });
    expect(plan.zoom).toBe(0.82);
    expect(plan.x).toBeCloseTo(SIZE.width / 2);
    expect(plan.y).toBeCloseTo(SIZE.height / 2 - 1175 * 0.82);
  });

  it("centra el bloque en la zona libre junto al panel", () => {
    const area = { left: 532, top: 0, width: 1042, height: 917 };
    const block = { x: -440, y: 1100, width: 280, height: 140 };
    const plan = planOrbitBlockFocus({
      blockRect: block,
      current: { x: 0, y: 0, zoom: 0.82 },
      size: SIZE,
      area,
    });
    const left = block.x * plan.zoom + plan.x;
    const right = (block.x + block.width) * plan.zoom + plan.x;
    expect(left).toBeGreaterThanOrEqual(area.left);
    expect((left + right) / 2).toBeCloseTo(area.left + area.width / 2);
  });

  it("acerca hasta el mínimo legible y no pasa del máximo", () => {
    expect(
      planOrbitBlockFocus({
        blockRect: { x: 0, y: 0, width: 230, height: 120 },
        current: { x: 0, y: 0, zoom: 0.4 },
        size: SIZE,
      }).zoom,
    ).toBe(ORBIT_LEGIBLE_MIN_ZOOM);
    expect(
      planOrbitBlockFocus({
        blockRect: { x: 0, y: 0, width: 230, height: 120 },
        current: { x: 0, y: 0, zoom: 1.3 },
        size: SIZE,
      }).zoom,
    ).toBe(1);
  });
});

describe("orbitBlockSelector", () => {
  it("apunta al bloque del nodo por su id", () => {
    expect(orbitBlockSelector("1078")).toBe('section[data-orbit-owner-id="1078"]');
  });
});
