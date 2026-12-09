import { describe, expect, it } from "vitest";
import {
  competencyDetail,
  emptyStateMessage,
  formatScore,
  topCaption,
} from "./presentation";
import type { EvaluationCompetencyItem } from "./types";

const item = (
  over: Partial<EvaluationCompetencyItem>,
): EvaluationCompetencyItem => ({
  key: "TRABAJO EN EQUIPO",
  name: "Trabajo en equipo",
  competencyType: "ORGANIZACIONAL",
  level: "EXCELENTE",
  levelLabel: "Excelente",
  score: 4.6,
  evaluations: 3,
  evaluators: 1,
  lastSubmittedAt: "2026-11-15T15:00:00Z",
  sourceScales: [6],
  ...over,
});

describe("presentación de competencias de Evaluaciones", () => {
  it("sin evaluaciones dice «sin evaluar», no muestra un nivel", () => {
    expect(emptyStateMessage("NO_EVALUATIONS", 6)).toBe(
      "Sin evaluaciones enviadas en los últimos 6 meses.",
    );
    expect(emptyStateMessage("OK", 6)).toBeNull();
  });

  it("describe cuántas evaluaciones respaldan el nivel", () => {
    expect(competencyDetail(item({}))).toMatch(/^3 evaluaciones · última: /);
    expect(competencyDetail(item({ evaluations: 1 }))).toMatch(
      /^1 evaluación · /,
    );
  });

  it("indica el recorte a las mejores solo cuando lo hubo", () => {
    expect(topCaption(5, 13)).toBe("5 mejores de 13");
    expect(topCaption(3, 3)).toBeNull();
  });

  it("muestra la nota con un decimal", () => {
    expect(formatScore(4.6)).toBe("4,6");
    expect(formatScore(5)).toBe("5,0");
  });
});
