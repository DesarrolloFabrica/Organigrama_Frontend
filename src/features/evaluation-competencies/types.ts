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

export type EvaluationCompetenciesStatus =
  "OK" | "NO_EVALUATIONS" | "NO_EMAIL" | "NOT_CONFIGURED" | "UNAVAILABLE";

export type PersonEvaluationCompetencies = {
  source: "EVALUACIONES_360";
  status: EvaluationCompetenciesStatus;
  period: { months: number; from: string; to: string };
  perspectives: EvaluationPerspectiveGroup[];
};
