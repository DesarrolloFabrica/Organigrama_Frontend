import type { UseQueryResult } from "@tanstack/react-query";
import { isOrgSkillForbidden } from "../hooks/useOrgSkillTreeQueries";
import type { OrgSkillTreeSearchResponse } from "../types/orgSkillTree";
import { coordinationGroupLabel } from "../utils/orgSkillFilter";

type Props = {
  query: UseQueryResult<OrgSkillTreeSearchResponse, unknown>;
  onSelect: (personId: string) => void;
};

/**
 * Resultados del buscador de personas cuando hay skills activas: el nombre
 * escrito Y las skills (calculado en el servidor). Elegir uno usa el mismo
 * `onSelectHit` del buscador, es decir, el localizador de la fase 1.
 */
export function OrgSkillNameResults({ query, onSelect }: Props) {
  const data = query.data;
  if (!data && query.isError) {
    return (
      <p className="px-3 py-4 text-center text-xs text-rose-300/90" role="alert">
        {isOrgSkillForbidden(query.error)
          ? "No tienes permiso para consultar competencias."
          : "No se pudo buscar con las skills activas."}
      </p>
    );
  }
  if (!data) {
    return (
      <p className="px-3 py-4 text-center text-xs text-slate-400">Buscando…</p>
    );
  }
  const skillsCount = data.query.skillKeys.length;
  const note =
    skillsCount === 0
      ? "Con el filtro de dominio activo"
      : skillsCount === 1
        ? "Con la skill activa"
        : `Con las ${skillsCount} skills activas`;
  return (
    <>
      <p className="border-b border-white/5 px-3 py-1.5 text-[10px] font-medium uppercase tracking-wide text-amber-200/80">
        ◆ {note}
        {data.total > data.people.length ? ` · ${data.people.length} de ${data.total}` : ""}
      </p>
      {data.people.length === 0 ? (
        <p className="px-3 py-4 text-center text-xs text-slate-500">
          Nadie con ese nombre cumple las skills activas.
        </p>
      ) : (
        <ul className="max-h-[min(50vh,280px)] overflow-y-auto py-1">
          {data.people.map((person) => (
            <li key={person.personId} role="option" aria-selected={false}>
              <button
                type="button"
                className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition hover:bg-slate-800/80"
                aria-label={`Abrir ficha de ${person.displayName}`}
                onClick={() => onSelect(person.personId)}
              >
                <span
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-amber-400/25 bg-amber-950/30 font-mono text-[10px] font-bold text-amber-100/90"
                  aria-hidden
                >
                  {person.displayName
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join("")
                    .toUpperCase() || "—"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-100">
                    {person.displayName}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-slate-400">
                    {person.jobTitle ?? "Sin cargo registrado"}
                    {` · ${coordinationGroupLabel(person.group)}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
