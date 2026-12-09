import { useQuery } from "@tanstack/react-query";
import { getAuthUser, hasPermission } from "../../../../auth/authStorage";
import { CompetenciesExplorer } from "../../../competencies";
import {
  PERFORMANCE_READ_PERMISSION,
  getEvaluationCompetenciesAccess,
} from "../../../evaluation-competencies/api";
import { EvaluationCompetenciesSection } from "../../../evaluation-competencies/EvaluationCompetenciesSection";

type Props = {
  personId: string;
};

/**
 * Módulo Competencias: explorador MC1 (CV) y, debajo, las competencias
 * organizacionales de Evaluaciones 360:
 * - con ORG_PERFORMANCE_READ, de cualquier persona, con nota y nivel;
 * - coordinadores (niveles 2 y 3), solo de su equipo y solo los nombres.
 * El backend decide y recorta; aquí solo se evita pintar lo que no aplica.
 */
export function PersonCompetenciesPanel({ personId }: Props) {
  const full = hasPermission(PERFORMANCE_READ_PERMISSION);
  const viewerKey = getAuthUser()?.personId ?? "";
  const access = useQuery({
    queryKey: ["evaluation-competencies-access", viewerKey],
    queryFn: ({ signal }) => getEvaluationCompetenciesAccess(signal),
    enabled: !full,
    staleTime: 30 * 60_000,
    retry: false,
  });

  const mode = full ? "FULL" : (access.data ?? "NONE");

  return (
    <>
      <CompetenciesExplorer personId={personId} />
      {mode === "NONE" ? null : (
        <EvaluationCompetenciesSection
          personId={personId}
          hideWhenForbidden={mode === "TEAM_NAMES_ONLY"}
        />
      )}
    </>
  );
}
