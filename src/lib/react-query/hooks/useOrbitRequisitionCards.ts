import { useMemo } from "react";

import { resolveNodeVacancyPanelState } from "../../../features/org-chart/utils/orgChartNodeVacancies";
import {
  buildOrbitRequisitionCards,
  collectOrbitRequisitionOwnerIds,
  type OrbitRequisitionCardModel,
} from "../../../features/org-chart/utils/orgMapOrbitRequisitions";
import { useOrgChartNodeVacancies } from "./useOrgChartNodeVacancies";

/**
 * Requisiciones de Orbit de la coordinación `personId` como tarjetas del mapa.
 *
 * Reutiliza la consulta del resumen (`useOrgChartNodeVacancies`): misma clave
 * (persona, versión, overlay), mismo alcance del backend e invalidación por el
 * token de cambio de Orbit. Si el resumen ya la pidió, sale de la caché.
 */
export function useOrbitRequisitionCards(
  personId: string,
  enabled = true,
): OrbitRequisitionCardModel[] {
  const { data, isError, error } = useOrgChartNodeVacancies(personId, enabled);
  return useMemo(() => {
    if (!enabled) return [];
    return buildOrbitRequisitionCards(
      resolveNodeVacancyPanelState({ personId, data, isError, error }),
    );
  }, [data, enabled, error, isError, personId]);
}

const NO_OWNERS: ReadonlySet<string> = new Set();

/**
 * Personas con requisiciones propias dentro de la rama de `personId` (misma
 * consulta y caché que las tarjetas). Sirve para que un integrante sin equipo
 * pero con tarjetas pueda abrirse.
 */
export function useOrbitRequisitionOwnerIds(
  personId: string,
  enabled = true,
): ReadonlySet<string> {
  const { data, isError, error } = useOrgChartNodeVacancies(personId, enabled);
  return useMemo(() => {
    if (!enabled) return NO_OWNERS;
    return collectOrbitRequisitionOwnerIds(
      resolveNodeVacancyPanelState({ personId, data, isError, error }),
    );
  }, [data, enabled, error, isError, personId]);
}
