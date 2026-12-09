import { useQuery } from "@tanstack/react-query";
import { getPersonEvaluationCompetencies } from "./api";
import {
  LEVEL_CHIP_CLASS,
  competencyDetail,
  emptyStateMessage,
  formatScore,
  topCaption,
} from "./presentation";

type Props = { personId: string };

/**
 * «Competencias organizacionales» de la persona, calculadas desde Evaluaciones 360.
 * Quien la monta debe comprobar antes ORG_PERFORMANCE_READ; el backend lo exige igual.
 */
export function EvaluationCompetenciesSection({ personId }: Props) {
  const query = useQuery({
    queryKey: ["evaluation-competencies", personId],
    queryFn: ({ signal }) => getPersonEvaluationCompetencies(personId, signal),
    staleTime: 5 * 60_000,
    retry: false,
  });

  return (
    <section
      aria-labelledby={`eval-competencies-${personId}`}
      className="mt-3 min-w-0 rounded-xl border border-violet-400/15 bg-[#0b0f24]/55 px-3 py-3"
    >
      <p
        id={`eval-competencies-${personId}`}
        className="entity-detail-title font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-violet-100/80"
      >
        Competencias organizacionales
      </p>
      <p className="mt-1 text-[12px] text-slate-400">
        Fuente: Evaluaciones 360
        {query.data ? ` · últimos ${query.data.period.months} meses` : ""}
      </p>

      {query.isPending ? (
        <p className="mt-3 text-sm text-slate-400" role="status">
          Cargando evaluaciones…
        </p>
      ) : query.isError ? (
        <p className="mt-3 text-sm text-rose-200/90" role="alert">
          {query.error.message}
        </p>
      ) : (
        (() => {
          const data = query.data;
          const empty = emptyStateMessage(data.status, data.period.months);
          if (empty) {
            return <p className="mt-3 text-sm text-slate-400">{empty}</p>;
          }
          return (
            <div className="mt-3 space-y-4">
              {data.perspectives.map((group) => {
                const caption = topCaption(
                  group.competencies.length,
                  group.totalCompetencies,
                );
                return (
                  <div key={group.perspective}>
                    <div className="mb-2 flex items-baseline justify-between gap-2">
                      <h4 className="entity-detail-title text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {group.label}
                      </h4>
                      {caption ? (
                        <span className="text-[11px] text-slate-500">
                          {caption}
                        </span>
                      ) : null}
                    </div>
                    <ul className="space-y-1.5">
                      {group.competencies.map((item) => (
                        <li
                          key={item.key}
                          className="rounded-lg border border-slate-700/70 bg-slate-900/40 px-3 py-2"
                        >
                          <div className="flex min-w-0 items-start justify-between gap-2">
                            <span className="min-w-0 break-words text-sm leading-snug text-slate-50">
                              {item.name}
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${LEVEL_CHIP_CLASS[item.level]}`}
                              >
                                {item.levelLabel}
                              </span>
                              <span
                                className="font-mono text-[12px] text-slate-300"
                                title="Nota en escala 1 a 5"
                              >
                                {formatScore(item.score)}/5
                              </span>
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {competencyDetail(item)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              <p className="text-[11px] leading-relaxed text-slate-500">
                Nivel con los cortes oficiales de Evaluaciones. Las notas
                anteriores al 29-ago-2026 se dieron en escala 1–5 y las
                posteriores en 1–6; aquí se expresan en 1–5.
              </p>
            </div>
          );
        })()
      )}
    </section>
  );
}
