import { hasPermission } from "../../../../auth/authStorage";
import { CompetenciesExplorer } from "../../../competencies";
import { PERFORMANCE_READ_PERMISSION } from "../../../evaluation-competencies/api";
import { EvaluationCompetenciesSection } from "../../../evaluation-competencies/EvaluationCompetenciesSection";

type Props = {
  personId: string;
};

/**
 * Módulo Competencias: explorador MC1 (CV) y, debajo, las competencias
 * organizacionales de Evaluaciones 360 (solo con ORG_PERFORMANCE_READ).
 */
export function PersonCompetenciesPanel({ personId }: Props) {
  return (
    <>
      <CompetenciesExplorer personId={personId} />
      {hasPermission(PERFORMANCE_READ_PERMISSION) ? (
        <EvaluationCompetenciesSection personId={personId} />
      ) : null}
    </>
  );
}
