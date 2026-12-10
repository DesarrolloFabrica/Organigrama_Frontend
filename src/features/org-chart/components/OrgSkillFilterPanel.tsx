import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useOrgSkillFilter } from "../context/OrgSkillFilterContext";
import { explorerPathFromSkillFilter } from "../utils/orgSkillExplorerBridge";
import { OrgSkillTruncatedLabel } from "./OrgSkillTruncatedLabel";
import { OrgSkillAreaLegend } from "./OrgSkillAreaLegend";
import { OrgSkillAreaMark } from "./OrgSkillAreaMark";
import { skillAreaChipStyle, skillAreaForDomain } from "../utils/orgSkillAreas";
import {
  describeSkillWarning,
  droppedSkillKeys,
  formatPeopleCount,
  formatSkillCount,
  groupSkillTreePeople,
  skillContextLabel,
  skillContextRefLabel,
  skillCriteriaCount,
  skillTermKey,
} from "../utils/orgSkillFilter";

type Props = {
  /** Localizador de la fase 1: carga niveles, expande, encuadra y abre la ficha. */
  onLocatePerson: (personId: string) => void;
  /** Páginas de equipo: debajo del botón «Volver». */
  belowBackButton?: boolean;
};

/**
 * Panel del filtro de skills sobre el árbol: criterios elegidos (AND entre
 * skills, especialidades/dominios y términos), totales,
 * avisos y la lista agrupada por coordinación. Cada resultado se ubica con el
 * localizador de la fase 1 (no duplica la navegación). Sin filtros activos no
 * se muestra.
 */
export function OrgSkillFilterPanel({ onLocatePerson, belowBackButton = false }: Props) {
  const filter = useOrgSkillFilter();
  const [collapsed, setCollapsed] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [openTerm, setOpenTerm] = useState<string | null>(null);
  const data = filter?.data;
  const groups = useMemo(
    () => (data ? groupSkillTreePeople(data.people) : []),
    [data],
  );
  if (!filter || !filter.active) return null;
  const { state, dispatch, status, isFetching, page, setPage, retry } = filter;

  const labels = new Map<string, string>([
    ...state.skills.map((s) => [s.key, s.skill.label] as const),
    ...state.contexts.map((c) => [c.key, skillContextRefLabel(c)] as const),
  ]);
  const dropped = droppedSkillKeys(state, data);
  const total = data?.total ?? 0;
  const criteriaCount = skillCriteriaCount(state) + (state.domain ? 1 : 0);
  // Para «Sin coincidencias»: quitar el último criterio del buscador.
  const lastCriterion = state.terms.length
    ? {
        label: state.terms[state.terms.length - 1]!.text,
        remove: () =>
          dispatch({ type: "removeTerm", text: state.terms[state.terms.length - 1]!.text }),
      }
    : state.contexts.length
      ? {
          label: skillContextRefLabel(state.contexts[state.contexts.length - 1]!),
          remove: () =>
            dispatch({
              type: "removeContext",
              key: state.contexts[state.contexts.length - 1]!.key,
            }),
        }
      : state.skills.length
        ? {
            label: state.skills[state.skills.length - 1]!.skill.label,
            remove: () =>
              dispatch({ type: "remove", key: state.skills[state.skills.length - 1]!.key }),
          }
        : null;
  const resolvedTerms = new Map(
    (data?.selectedCriteria.terms ?? []).map((t) => [skillTermKey(t.text), t]),
  );
  // Solo si el explorador puede expresar la misma consulta (un único contexto).
  const explorerPath = explorerPathFromSkillFilter(state);
  // Áreas de color de los criterios elegidos (la leyenda las marca «en uso»).
  const activeAreaIds = new Set(
    [
      ...state.skills.map((s) => s.domain.code),
      ...state.contexts.map((c) => c.domain.code),
      ...(state.domain ? [state.domain.code] : []),
    ].map((code) => skillAreaForDomain(code).id),
  );

  return (
    <section
      className={[
        "org-skill-filter-panel pointer-events-auto absolute left-3 z-[25] flex w-[min(calc(100%-1.5rem),27rem)] flex-col overflow-hidden rounded-xl border border-amber-300/20 bg-[#0b1224]/92 text-slate-200 shadow-[0_18px_48px_-18px_rgba(0,0,0,0.7)] backdrop-blur-xl sm:left-4",
        belowBackButton
          ? "top-[4.25rem] max-h-[calc(100%-11rem)]"
          : "top-3 max-h-[calc(100%-7.5rem)] sm:top-4",
      ].join(" ")}
      aria-label="Filtro de skills en el árbol"
      data-skill-status={status}
    >
      <header className="flex items-center gap-2.5 border-b border-white/5 px-4 py-3">
        <span className="text-sm text-amber-200/90" aria-hidden>
          ◆
        </span>
        <h2 className="min-w-0 flex-1 truncate font-mono text-[0.75rem] font-semibold uppercase tracking-[0.18em] text-amber-100/90">
          {state.population === "docentes" ? "Docentes en el árbol" : "Skills en el árbol"}
        </h2>
        {isFetching ? (
          <span className="text-[11.5px] text-slate-400" role="status">
            Actualizando…
          </span>
        ) : null}
        <button
          type="button"
          className="rounded-md px-2.5 py-1.5 text-[13px] text-slate-300 hover:bg-white/5 hover:text-white"
          onClick={() => {
            setListOpen(false);
            dispatch({ type: "clear" });
          }}
        >
          Limpiar
        </button>
        <button
          type="button"
          className="rounded-md px-2 py-1.5 text-[13px] text-slate-400 hover:bg-white/5 hover:text-white"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Mostrar filtro de skills" : "Contraer filtro de skills"}
          onClick={() => setCollapsed((v) => !v)}
        >
          {collapsed ? "▾" : "▴"}
        </button>
      </header>

      {!collapsed ? (
        <div className="min-h-0 overflow-y-auto px-4 py-3 text-[13px]">
          <ul className="flex flex-col gap-2" aria-label="Criterios seleccionados">
            {state.skills.map((s) => {
              const area = skillAreaForDomain(s.domain.code);
              const isDropped = dropped.includes(s.key);
              return (
              <li
                key={s.key}
                className={[
                  "org-skill-filter-chip flex w-full items-start gap-2.5 rounded-lg border py-2 pl-3.5 pr-1.5",
                  isDropped
                    ? "border-rose-400/30 bg-rose-950/30 line-through decoration-rose-300/60"
                    : "",
                ].join(" ")}
                style={isDropped ? undefined : skillAreaChipStyle(area)}
                data-skill-key={s.key}
                data-skill-area={area.id}
              >
                <OrgSkillAreaMark area={area} className="mt-1" />
                <span className="min-w-0 flex-1">
                  <OrgSkillTruncatedLabel
                    className="block truncate text-[14px] font-medium leading-snug text-slate-50"
                    text={s.skill.label}
                  />
                  <span className="mt-0.5 block truncate text-[11.5px] text-slate-400">
                    {skillContextLabel(s)}
                  </span>
                </span>
                <button
                  type="button"
                  className="shrink-0 rounded px-2 py-0.5 text-base leading-none text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label={`Quitar skill ${s.skill.label}`}
                  onClick={() => dispatch({ type: "remove", key: s.key })}
                >
                  ×
                </button>
              </li>
              );
            })}
            {state.contexts.map((c) => {
              const area = skillAreaForDomain(c.domain.code);
              return (
              <li
                key={c.key}
                className="flex w-full items-start gap-2.5 rounded-lg border border-dashed py-2 pl-3.5 pr-1.5"
                style={skillAreaChipStyle(area)}
                data-skill-context={c.key}
                data-skill-area={area.id}
              >
                <OrgSkillAreaMark area={area} className="mt-1" />
                <span className="min-w-0 flex-1">
                  <OrgSkillTruncatedLabel
                    className="block truncate text-[14px] font-medium leading-snug text-slate-50"
                    text={c.specialty ? c.specialty.label : c.domain.label}
                  />
                  <span className="mt-0.5 block truncate text-[11.5px] text-slate-400">
                    {c.specialty
                      ? `Especialidad completa · ${c.domain.label}`
                      : state.population === "docentes"
                        ? "Área completa"
                        : "Dominio completo"}
                  </span>
                </span>
                <button
                  type="button"
                  className="shrink-0 rounded px-2 py-0.5 text-base leading-none text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label={`Quitar ${c.specialty ? "especialidad" : "dominio"} ${skillContextRefLabel(c)}`}
                  onClick={() => dispatch({ type: "removeContext", key: c.key })}
                >
                  ×
                </button>
              </li>
              );
            })}
            {state.terms.map((t) => {
              const key = skillTermKey(t.text);
              const resolved = resolvedTerms.get(key);
              const expanded = openTerm === key;
              return (
                <li
                  key={key}
                  className="flex w-full flex-col rounded-lg border border-slate-400/30 bg-slate-400/10 py-2 pl-3.5 pr-1.5 shadow-[inset_3px_0_0_rgba(148,163,184,0.7)]"
                  data-skill-term={t.text}
                >
                  <span className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0 text-[12px] text-slate-300" aria-hidden>
                      ✱
                    </span>
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      aria-expanded={expanded}
                      aria-label={`Ver las skills que cubre «${t.text}»`}
                      disabled={!resolved?.skillCount}
                      onClick={() => setOpenTerm(expanded ? null : key)}
                    >
                      <span className="block truncate text-[14px] font-medium leading-snug text-slate-50">«{t.text}»</span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-slate-400">
                        {resolved
                          ? `Cualquiera de ${formatSkillCount(resolved.skillCount)}${resolved.skillCount ? (expanded ? " ▴" : " ▾") : ""}`
                          : "Todas las skills que coinciden"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="shrink-0 rounded px-2 py-0.5 text-base leading-none text-slate-300 hover:bg-white/10 hover:text-white"
                      aria-label={`Quitar término ${t.text}`}
                      onClick={() => dispatch({ type: "removeTerm", text: t.text })}
                    >
                      ×
                    </button>
                  </span>
                  {expanded && resolved ? (
                    <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto border-t border-white/5 pt-2 text-[12px] text-slate-300">
                      {resolved.skills.map((s) => (
                        <li
                          key={s.key}
                          className="flex items-center gap-2"
                          title={`${s.skill.label} · ${skillContextLabel(s)}`}
                        >
                          <OrgSkillAreaMark area={skillAreaForDomain(s.domain.code)} size={10} />
                          <span className="min-w-0 truncate">
                            {s.skill.label}
                            <span className="text-slate-500"> · {s.specialty.label}</span>
                          </span>
                        </li>
                      ))}
                      {resolved.skillCount > resolved.skills.length ? (
                        <li className="text-slate-500">
                          y {resolved.skillCount - resolved.skills.length} más
                        </li>
                      ) : null}
                    </ul>
                  ) : null}
                </li>
              );
            })}
            {state.domain ? (
              <li
                className="flex w-full items-center gap-2.5 rounded-lg border py-2 pl-3.5 pr-1.5"
                style={skillAreaChipStyle(skillAreaForDomain(state.domain.code))}
              >
                <OrgSkillAreaMark area={skillAreaForDomain(state.domain.code)} />
                <span className="min-w-0 flex-1 truncate text-slate-100">
                  Dominio: {state.domain.label}
                  {state.specialty ? ` · ${state.specialty.label}` : ""}
                </span>
                <button
                  type="button"
                  className="shrink-0 rounded px-2 py-0.5 text-base leading-none text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label="Quitar filtro de dominio y especialidad"
                  onClick={() => dispatch({ type: "setDomain", domain: null })}
                >
                  ×
                </button>
              </li>
            ) : null}
          </ul>
          {criteriaCount > 1 ? (
            <p className="mt-2.5 text-[12px] text-slate-400">
              Se muestran personas que cumplen todos los criterios a la vez.
            </p>
          ) : null}

          {data?.warnings.length ? (
            <ul className="mt-2.5 space-y-1 text-[12px] text-rose-200/90" role="alert">
              {data.warnings.map((w) => (
                <li key={`${w.code}:${w.value}`}>{describeSkillWarning(w, labels)}</li>
              ))}
            </ul>
          ) : null}

          {status === "loading" ? (
            <p className="mt-4 text-slate-400" role="status">
              Buscando coincidencias…
            </p>
          ) : null}

          {status === "forbidden" ? (
            <p className="mt-4 text-rose-200/90" role="alert">
              No tienes permiso para consultar competencias en esta versión del organigrama.
            </p>
          ) : null}

          {status === "error" ? (
            <div className="mt-4" role="alert">
              <p className="text-rose-200/90">No se pudo consultar las coincidencias.</p>
              <button
                type="button"
                className="mt-2 rounded-full border border-white/15 px-3.5 py-1.5 text-[12.5px] hover:bg-white/10"
                onClick={retry}
              >
                Reintentar
              </button>
            </div>
          ) : null}

          {status === "ready" && data ? (
            <div className="mt-4 border-t border-white/5 pt-4" data-skill-total={total}>
              {data.active && total > 0 ? (
                <>
                  <p className="text-lg font-semibold leading-tight text-slate-50" role="status">
                    {formatPeopleCount(total)} con coincidencia
                  </p>
                  <p className="mt-1 text-[12.5px] leading-snug text-slate-400">
                    {data.locatedTotal} en el árbol
                    {data.unlocatedTotal > 0
                      ? ` · ${data.unlocatedTotal} sin posición vigente`
                      : ""}
                    . Las ramas muestran cuántas hay debajo, aunque no estén abiertas.
                  </p>
                </>
              ) : data.active ? (
                <div role="status">
                  <p className="text-base font-semibold text-slate-100">Sin coincidencias</p>
                  <p className="mt-1 text-[12.5px] text-slate-400">
                    {state.population === "docentes"
                      ? "Ningún docente cumple todos los criterios."
                      : "Ningún perfil publicado cumple todos los criterios."}
                  </p>
                  {criteriaCount > 1 && lastCriterion ? (
                    <button
                      type="button"
                      className="mt-2 rounded-full border border-white/15 px-3.5 py-1.5 text-[12.5px] hover:bg-white/10"
                      onClick={lastCriterion.remove}
                    >
                      Quitar «{lastCriterion.label}»
                    </button>
                  ) : null}
                </div>
              ) : null}
              {state.population === "docentes" ? (
                <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">
                  Se evaluaron {data.authorizedUniverseTotal} docentes dentro de tu
                  alcance. Cada docente tiene una skill primaria, su programa
                  académico, y como skills secundarias las asignaturas que dicta
                  según la Carga Académica; cada una ubicada en un área. Quien no
                  tiene carga registrada solo tiene su programa. Quien no tiene
                  jefe en el organigrama aparece en la lista sin posición en el
                  árbol.
                </p>
              ) : (
                <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">
                  Se evaluaron {data.authorizedUniverseTotal} perfiles MC1 publicados
                  dentro de tu alcance. Quien no tiene perfil publicado no aparece,
                  lo que no significa que carezca de la skill. Para buscar
                  docentes, elige «Docentes» junto al buscador.
                </p>
              )}
              {explorerPath ? (
                <Link
                  to={explorerPath}
                  className="mt-2 inline-block text-[12.5px] text-sky-200/85 underline-offset-2 hover:text-sky-100 hover:underline"
                >
                  Abrir esta consulta en el explorador →
                </Link>
              ) : null}

              <OrgSkillAreaLegend activeAreaIds={activeAreaIds} />

              {total > 0 ? (
                <button
                  type="button"
                  className="mt-3 w-full rounded-lg border border-amber-300/25 bg-amber-400/10 py-2.5 text-[13px] font-medium text-amber-50 hover:bg-amber-400/15"
                  aria-expanded={listOpen}
                  onClick={() => setListOpen((v) => !v)}
                >
                  {listOpen ? "Ocultar lista" : "Ver lista por coordinación"}
                </button>
              ) : null}

              {listOpen && total > 0 ? (
                <div className="mt-3" aria-label="Personas con coincidencia">
                  {groups.map((group) => {
                    const count = data.coordinations.find(
                      (c) =>
                        c.kind === group.ref.kind &&
                        c.areaName === group.ref.areaName &&
                        c.headPersonId === group.ref.headPersonId,
                    )?.count;
                    return (
                      <section key={group.key} className="mb-3" data-skill-group={group.label}>
                        <h3 className="flex items-baseline gap-1.5 border-b border-white/5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          <span className="truncate">
                            {group.label}
                            {group.headName ? ` · ${group.headName}` : ""}
                          </span>
                          {count !== undefined ? (
                            <span className="ml-auto shrink-0 font-mono text-slate-500">
                              {count}
                            </span>
                          ) : null}
                        </h3>
                        <ul>
                          {group.people.map((person) => (
                            <li key={person.personId}>
                              <button
                                type="button"
                                className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-white/5"
                                aria-label={`Ubicar a ${person.displayName} en el árbol`}
                                onClick={() => onLocatePerson(person.personId)}
                              >
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[14px] font-medium text-slate-100">
                                    {person.displayName}
                                  </span>
                                  {person.matchedTerms?.map((m) =>
                                    m.skills.length ? (
                                      <span
                                        key={m.text}
                                        className="mt-0.5 block truncate text-[11.5px] text-slate-300"
                                        title={m.skills.map((s) => s.label).join(" · ")}
                                      >
                                        «{m.text}»: {m.skills[0]!.label}
                                        {m.total > 1 ? ` y ${m.total - 1} más` : ""}
                                      </span>
                                    ) : null,
                                  )}
                                  <span className="mt-0.5 block truncate text-[11.5px] text-slate-400">
                                    {person.jobTitle ?? "Sin cargo registrado"}
                                    {person.locations.length > 1
                                      ? ` · ${person.locations.length} posiciones`
                                      : person.locations[0]?.bossName
                                        ? ` · Equipo de ${person.locations[0].bossName}`
                                        : ""}
                                  </span>
                                </span>
                                <span className="shrink-0 pt-0.5 text-[11.5px] text-amber-200/80" aria-hidden>
                                  {person.locations.length > 0 ? "Ubicar" : "Ficha"}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                  {data.pagination.totalPages > 1 ? (
                    <nav
                      className="mt-2 flex items-center justify-between gap-2 text-[12.5px]"
                      aria-label="Páginas de la lista de skills"
                    >
                      <button
                        type="button"
                        className="rounded-md border border-white/10 px-2.5 py-1.5 disabled:opacity-40"
                        disabled={page <= 1 || isFetching}
                        onClick={() => setPage(page - 1)}
                      >
                        Anterior
                      </button>
                      <span className="text-slate-400">
                        Página {data.pagination.page} de {data.pagination.totalPages}
                      </span>
                      <button
                        type="button"
                        className="rounded-md border border-white/10 px-2.5 py-1.5 disabled:opacity-40"
                        disabled={page >= data.pagination.totalPages || isFetching}
                        onClick={() => setPage(page + 1)}
                      >
                        Siguiente
                      </button>
                    </nav>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
