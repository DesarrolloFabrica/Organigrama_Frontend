export type EvaluationCompetencyLevel =
  "EXCELENTE" | "BUENO" | "EN_MEJORA" | "CRITICO";

export type EvaluationPerspective = "BOSS" | "TEAM" | "SELF";

export type EvaluationCompetencyItem = {
  key: string;
  name: string;
  competencyType: string | null;
  level: EvaluationCompetencyLevel;
  levelLabel: string;
  /** Nota en escala 1–5. */
  score: number;
  evaluations: number;
  evaluators: number;
  lastSubmittedAt: string;
  sourceScales: Array<5 | 6>;
};

export type EvaluationPerspectiveGroup = {
  perspective: EvaluationPerspective;
  label: string;
  /** Las mejores del grupo, de mayor a menor nota (máx. 5). */
  competencies: EvaluationCompetencyItem[];
  /** Cuántas competencias tiene el grupo antes del recorte. */
  totalCompetencies: number;
};

/** Vista de coordinador: solo el nombre, en el mismo orden (de mayor a menor). */
export type EvaluationCompetencyNameItem = { key: string; name: string };

export type EvaluationPerspectiveNamesGroup = {
  perspective: EvaluationPerspective;
  label: string;
  competencies: EvaluationCompetencyNameItem[];
};

export type EvaluationCompetenciesStatus =
  "OK" | "NO_EVALUATIONS" | "NO_EMAIL" | "NOT_CONFIGURED" | "UNAVAILABLE";

type ResponseBase = {
  source: "EVALUACIONES_360";
  status: EvaluationCompetenciesStatus;
  period: { months: number; from: string; to: string };
};

export type PersonEvaluationCompetencies =
  | (ResponseBase & {
      detail: "FULL";
      perspectives: EvaluationPerspectiveGroup[];
    })
  | (ResponseBase & {
      detail: "NAMES_ONLY";
      perspectives: EvaluationPerspectiveNamesGroup[];
    });

/**
 * - FULL: ve a cualquier persona, con nota y nivel (ORG_PERFORMANCE_READ).
 * - TEAM_NAMES_ONLY: coordinador; solo su equipo y solo nombres.
 * - NONE: no ve la sección.
 */
export type EvaluationCompetenciesAccessMode =
  "FULL" | "TEAM_NAMES_ONLY" | "NONE";
