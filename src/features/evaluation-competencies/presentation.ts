import type {
  EvaluationCompetenciesStatus,
  EvaluationCompetencyItem,
  EvaluationCompetencyLevel,
} from "./types";

export const LEVEL_CHIP_CLASS: Record<EvaluationCompetencyLevel, string> = {
  EXCELENTE: "border-emerald-400/40 bg-emerald-500/15 text-emerald-100",
  BUENO: "border-sky-400/40 bg-sky-500/15 text-sky-100",
  EN_MEJORA: "border-amber-400/40 bg-amber-500/15 text-amber-100",
  CRITICO: "border-rose-400/40 bg-rose-500/15 text-rose-100",
};

/** Mensaje para los estados sin competencias que mostrar. */
export function emptyStateMessage(
  status: EvaluationCompetenciesStatus,
  months: number,
): string | null {
  switch (status) {
    case "OK":
      return null;
    case "NO_EVALUATIONS":
      return `Sin evaluaciones enviadas en los últimos ${months} meses.`;
    case "NO_EMAIL":
      return "Esta persona no tiene correo institucional para cruzar con Evaluaciones.";
    case "NOT_CONFIGURED":
      return "La conexión con Evaluaciones aún no está configurada.";
    case "UNAVAILABLE":
      return "Evaluaciones no respondió. Intenta de nuevo en unos minutos.";
  }
}

const monthFormatter = new Intl.DateTimeFormat("es-CO", {
  month: "short",
  year: "numeric",
});

/** «3 evaluaciones · última: nov 2026» */
export function competencyDetail(item: EvaluationCompetencyItem): string {
  const count =
    item.evaluations === 1
      ? "1 evaluación"
      : `${item.evaluations} evaluaciones`;
  const last = new Date(item.lastSubmittedAt);
  return Number.isFinite(last.getTime())
    ? `${count} · última: ${monthFormatter.format(last)}`
    : count;
}

/** «5 mejores de 13» cuando hubo recorte; si no, null. */
export function topCaption(shown: number, total: number): string | null {
  if (total <= shown) return null;
  return `${shown} mejores de ${total}`;
}

export function formatScore(score: number): string {
  return score.toLocaleString("es-CO", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}
