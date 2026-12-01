import { describe, expect, it } from "vitest";

import {
  readRouteFlowIdentity,
  withRouteFlowIdentity,
} from "./routeFlowIdentity";

const wolf = { icon: "lobo.png", label: "Operación Académica", glowColor: "96 210 255" };

describe("identidad de flujo en el estado de la ruta", () => {
  it("viaja junto al estado de navegación sin alterarlo", () => {
    const state = withRouteFlowIdentity({ breadcrumb: ["1077"] }, wolf);

    expect(state.breadcrumb).toEqual(["1077"]);
    expect(readRouteFlowIdentity(state)).toEqual(wolf);
  });

  it("distingue «sin identidad» (null) de «no informada» (undefined)", () => {
    expect(readRouteFlowIdentity(withRouteFlowIdentity({}, null))).toBeNull();
    expect(readRouteFlowIdentity({ breadcrumb: [] })).toBeUndefined();
    expect(readRouteFlowIdentity(null)).toBeUndefined();
  });

  it("ignora identidades mal formadas", () => {
    expect(
      readRouteFlowIdentity({ flowBackgroundIdentity: { label: "x" } }),
    ).toBeUndefined();
  });
});
