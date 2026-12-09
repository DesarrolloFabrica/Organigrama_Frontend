import { getAccessToken } from "../../auth/authStorage";
import type { PersonEvaluationCompetencies } from "./types";

const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

/** Permiso que habilita la sección (se concede persona por persona). */
export const PERFORMANCE_READ_PERMISSION = "ORG_PERFORMANCE_READ";

export class EvaluationCompetenciesApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "EvaluationCompetenciesApiError";
    this.status = status;
  }
}

export async function getPersonEvaluationCompetencies(
  personId: string,
  signal?: AbortSignal,
): Promise<PersonEvaluationCompetencies> {
  const token = getAccessToken();
  const res = await fetch(
    `${BASE_URL}/api/org-chart/person/${encodeURIComponent(personId)}/evaluation-competencies`,
    {
      signal,
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    },
  );
  if (!res.ok) {
    throw new EvaluationCompetenciesApiError(
      res.status,
      res.status === 403
        ? "No tienes permiso para ver esta información."
        : "No se pudo cargar la información de Evaluaciones.",
    );
  }
  return res.json() as Promise<PersonEvaluationCompetencies>;
}
