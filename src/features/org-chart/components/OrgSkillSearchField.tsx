import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useDebouncedValue } from "../../../lib/react-query/hooks";
import { useOrgSkillFilter } from "../context/OrgSkillFilterContext";
import {
  isOrgSkillForbidden,
  useOrgSkillCatalogQuery,
} from "../hooks/useOrgSkillTreeQueries";
import type { OrgSkillOption } from "../types/orgSkillTree";
import { OrgSkillTruncatedLabel } from "./OrgSkillTruncatedLabel";
import {
  MAX_SKILL_FILTERS,
  SKILL_AUTOCOMPLETE_DEBOUNCE_MS,
  SKILL_AUTOCOMPLETE_MIN_CHARS,
  formatPeopleCount,
  skillContextLabel,
} from "../utils/orgSkillFilter";

type Props = {
  inputId?: string;
  className?: string;
};

/**
 * «Buscar skill…»: autocompletado sobre el catálogo MC1 autorizado de todas
 * las especialidades, sin exigir dominio. Cada opción es una identidad exacta
 * (dominio, especialidad, skill); las de igual nombre muestran su contexto.
 * Las skills elegidas se combinan con AND y se ven en el panel del árbol.
 *
 * Por debajo de `xl` la cabecera no tiene sitio para dos campos: el de skills
 * se reduce a un botón ◆ (con el número de skills activas) que lo abre como
 * ventana flotante bajo la cabecera.
 */
export function OrgSkillSearchField({
  inputId = "org-skill-search-input",
  className = "",
}: Props) {
  const filter = useOrgSkillFilter();
  const listId = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [narrowOpen, setNarrowOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounced = useDebouncedValue(text, SKILL_AUTOCOMPLETE_DEBOUNCE_MS);
  const trimmed = debounced.trim();

  const domainCode = filter?.state.domain?.code ?? null;
  const specialtyCode = filter?.state.specialty?.code ?? null;
  const typedEnough = trimmed.length >= SKILL_AUTOCOMPLETE_MIN_CHARS;
  const suggestions = useOrgSkillCatalogQuery(
    trimmed,
    domainCode,
    specialtyCode,
    Boolean(filter) && open && typedEnough,
  );
  // Dominios y especialidades para los filtros avanzados.
  const facets = useOrgSkillCatalogQuery(
    "",
    domainCode,
    null,
    Boolean(filter) && advancedOpen,
  );

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setAdvancedOpen(false);
        setNarrowOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (narrowOpen) inputRef.current?.focus();
  }, [narrowOpen]);

  if (!filter) return null;
  const { state, dispatch } = filter;
  const selectedKeys = new Set(state.skills.map((s) => s.key));
  const full = state.skills.length >= MAX_SKILL_FILTERS;

  // Mientras el texto no se asienta, no se muestran opciones de otro texto.
  const pendingText = text.trim() !== trimmed;
  const options: OrgSkillOption[] =
    typedEnough && suggestions.data && !pendingText ? suggestions.data.skills : [];
  const showDropdown = open && text.trim().length >= SKILL_AUTOCOMPLETE_MIN_CHARS;
  const loading =
    showDropdown && (pendingText || (suggestions.isFetching && !suggestions.data));

  const choose = (option: OrgSkillOption) => {
    if (selectedKeys.has(option.key) || full) return;
    dispatch({
      type: "add",
      skill: {
        key: option.key,
        domain: option.domain,
        specialty: option.specialty,
        skill: option.skill,
      },
    });
    setText("");
    setOpen(false);
    setNarrowOpen(false);
    setActiveIndex(0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (showDropdown) setOpen(false);
      else setNarrowOpen(false);
      return;
    }
    if (!showDropdown || options.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + options.length) % options.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const option = options[Math.min(activeIndex, options.length - 1)];
      if (option) choose(option);
    }
  };

  const optionId = (index: number) => `${listId}-opt-${index}`;
  const advancedActive = state.domain !== null;

  return (
    <div ref={rootRef} className={`relative flex items-center ${className}`.trim()}>
      <button
        type="button"
        className={[
          "relative inline-flex size-8 shrink-0 items-center justify-center rounded-full border text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40 xl:hidden",
          narrowOpen || state.skills.length > 0
            ? "border-amber-300/50 bg-amber-400/15 text-amber-100"
            : "border-amber-300/25 text-amber-200/80 hover:border-amber-300/45",
        ].join(" ")}
        aria-expanded={narrowOpen}
        aria-label={narrowOpen ? "Cerrar búsqueda de skills" : "Abrir búsqueda de skills"}
        onClick={() => {
          setNarrowOpen((v) => !v);
          setOpen(false);
          setAdvancedOpen(false);
        }}
      >
        <span aria-hidden>◆</span>
        {state.skills.length > 0 ? (
          <span
            className="absolute -right-1 -top-1 min-w-4 rounded-full bg-amber-400 px-1 font-mono text-[9px] font-bold leading-4 text-slate-950"
            aria-hidden
          >
            {state.skills.length}
          </span>
        ) : null}
      </button>
      <div
        className={[
          "items-center gap-1",
          narrowOpen
            ? "absolute right-0 top-[calc(100%+6px)] z-50 flex w-[min(100vw-1.5rem,22rem)] rounded-xl border border-slate-600/40 bg-[#0f172a]/98 p-2 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.55)] backdrop-blur-xl xl:relative xl:right-auto xl:top-auto xl:z-auto xl:w-auto xl:rounded-none xl:border-0 xl:bg-transparent xl:p-0 xl:shadow-none xl:backdrop-blur-none"
            : "relative hidden xl:flex",
        ].join(" ")}
      >
      <label className="sr-only" htmlFor={inputId}>
        Buscar skill
      </label>
      <div className="relative min-w-0 flex-1">
      <span
        className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-amber-200/80"
        aria-hidden
      >
        ◆
      </span>
      <input
        ref={inputRef}
        id={inputId}
        type="search"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showDropdown && options.length > 0 ? optionId(activeIndex) : undefined
        }
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={full ? "Máximo de skills alcanzado" : "Buscar skill…"}
        disabled={full}
        autoComplete="off"
        data-skill-count={state.skills.length}
        className="w-full min-w-0 rounded-full border border-amber-300/25 bg-white/10 py-2 pl-9 pr-3 text-xs font-medium text-slate-50 outline-none transition placeholder:text-slate-300 hover:border-amber-300/40 focus:border-amber-300/60 focus:bg-white/15 focus:ring-2 focus:ring-amber-400/25 disabled:opacity-60 xl:w-[10rem]"
      />
      </div>
      <button
        type="button"
        className={[
          "shrink-0 rounded-full border px-2 py-1.5 font-mono text-[0.6rem] font-semibold uppercase tracking-wide transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40",
          advancedActive
            ? "border-amber-300/50 bg-amber-400/15 text-amber-100"
            : "border-white/10 text-slate-300 hover:border-amber-300/35 hover:text-amber-100",
        ].join(" ")}
        aria-expanded={advancedOpen}
        aria-label="Filtros avanzados de skills por dominio y especialidad"
        onClick={() => {
          setAdvancedOpen((v) => !v);
          setOpen(false);
        }}
      >
        Filtros
      </button>

      {showDropdown ? (
        <div
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-[min(100vw-1.5rem,360px)] overflow-hidden rounded-lg border border-slate-600/40 bg-[#0f172a]/98 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:left-0 sm:right-auto"
        >
          {loading ? (
            <p className="px-3 py-4 text-center text-xs text-slate-400" role="status">
              Buscando skills…
            </p>
          ) : suggestions.isError && !suggestions.data ? (
            <div className="px-3 py-3 text-center text-xs" role="alert">
              <p className="text-rose-300/90">
                {isOrgSkillForbidden(suggestions.error)
                  ? "No tienes permiso para consultar competencias."
                  : "No se pudo cargar el catálogo de skills."}
              </p>
              {!isOrgSkillForbidden(suggestions.error) ? (
                <button
                  type="button"
                  className="mt-2 rounded-full border border-white/15 px-3 py-1 text-[11px] text-slate-200 hover:bg-white/10"
                  onClick={() => void suggestions.refetch()}
                >
                  Reintentar
                </button>
              ) : null}
            </div>
          ) : options.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-slate-500">
              Ninguna skill publicada coincide con «{text.trim()}».
            </p>
          ) : (
            <>
              <ul
                id={listId}
                role="listbox"
                aria-label="Skills sugeridas"
                className="max-h-[min(50vh,320px)] overflow-y-auto py-1"
              >
                {options.map((option, index) => {
                  const selected = selectedKeys.has(option.key);
                  return (
                    <li
                      key={option.key}
                      id={optionId(index)}
                      role="option"
                      aria-selected={index === activeIndex}
                      aria-disabled={selected || full}
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        disabled={selected || full}
                        className={[
                          "flex w-full items-start gap-2 px-3 py-2 text-left transition",
                          index === activeIndex ? "bg-slate-800/80" : "hover:bg-slate-800/60",
                          selected ? "opacity-55" : "",
                        ].join(" ")}
                        aria-label={`Agregar skill ${option.skill.label} (${skillContextLabel(option)})`}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => choose(option)}
                      >
                        <span className="min-w-0 flex-1">
                          <OrgSkillTruncatedLabel
                            className="block truncate text-sm font-medium text-slate-100"
                            text={option.skill.label}
                          />
                          <span className="mt-0.5 block truncate text-[10px] text-slate-400">
                            {skillContextLabel(option)}
                            {option.ambiguousLabel ? (
                              <span className="ml-1 text-amber-200/80">
                                · mismo nombre en otra especialidad
                              </span>
                            ) : null}
                          </span>
                        </span>
                        <span className="shrink-0 pt-0.5 font-mono text-[10px] text-slate-400">
                          {selected ? "✓ elegida" : formatPeopleCount(option.count)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {suggestions.data && suggestions.data.totalSkills > options.length ? (
                <p className="border-t border-white/5 px-3 py-1.5 text-[10px] text-slate-500">
                  {options.length} de {suggestions.data.totalSkills}. Escribe más para precisar.
                </p>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {advancedOpen ? (
        <div
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-[min(100vw-1.5rem,320px)] rounded-lg border border-slate-600/40 bg-[#0f172a]/98 p-3 text-xs text-slate-200 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.55)] backdrop-blur-xl"
          role="dialog"
          aria-label="Filtros avanzados de skills"
        >
          <p className="mb-2 text-[11px] text-slate-400">
            Opcional. Limita las sugerencias y exige el dominio o la especialidad en el perfil publicado.
          </p>
          <label className="block text-[10px] uppercase tracking-wide text-slate-400" htmlFor={`${inputId}-domain`}>
            Dominio
          </label>
          <select
            id={`${inputId}-domain`}
            className="mt-1 w-full rounded-md border border-white/10 bg-slate-900 px-2 py-1.5 text-xs"
            value={state.domain?.code ?? ""}
            onChange={(e) => {
              const code = e.target.value;
              const domain = facets.data?.domains.find((d) => d.code === code);
              dispatch({
                type: "setDomain",
                domain: domain ? { code: domain.code, label: domain.label } : null,
              });
            }}
          >
            <option value="">Todos los dominios</option>
            {state.domain &&
            !facets.data?.domains.some((d) => d.code === state.domain?.code) ? (
              <option value={state.domain.code}>{state.domain.label}</option>
            ) : null}
            {(facets.data?.domains ?? []).map((d) => (
              <option key={d.code} value={d.code}>
                {d.label} ({d.count})
              </option>
            ))}
          </select>
          <label
            className="mt-2 block text-[10px] uppercase tracking-wide text-slate-400"
            htmlFor={`${inputId}-specialty`}
          >
            Especialidad
          </label>
          <select
            id={`${inputId}-specialty`}
            className="mt-1 w-full rounded-md border border-white/10 bg-slate-900 px-2 py-1.5 text-xs disabled:opacity-50"
            value={state.specialty?.code ?? ""}
            disabled={!state.domain}
            onChange={(e) => {
              const code = e.target.value;
              const specialty = facets.data?.specialties.find(
                (s) => s.code === code && s.domainCode === state.domain?.code,
              );
              dispatch({
                type: "setSpecialty",
                specialty: specialty
                  ? { code: specialty.code, label: specialty.label, domainCode: specialty.domainCode }
                  : null,
              });
            }}
          >
            <option value="">
              {state.domain ? "Todas las especialidades" : "Elige primero un dominio"}
            </option>
            {state.specialty &&
            !facets.data?.specialties.some((s) => s.code === state.specialty?.code) ? (
              <option value={state.specialty.code}>{state.specialty.label}</option>
            ) : null}
            {(facets.data?.specialties ?? [])
              .filter((s) => s.domainCode === state.domain?.code)
              .map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label} ({s.count})
                </option>
              ))}
          </select>
          {facets.isFetching && !facets.data ? (
            <p className="mt-2 text-[10px] text-slate-500" role="status">
              Cargando dominios…
            </p>
          ) : null}
          {facets.isError && !facets.data ? (
            <p className="mt-2 text-[10px] text-rose-300/90" role="alert">
              {isOrgSkillForbidden(facets.error)
                ? "No tienes permiso para consultar competencias."
                : "No se pudieron cargar los dominios."}
            </p>
          ) : null}
          {advancedActive ? (
            <button
              type="button"
              className="mt-3 w-full rounded-md border border-white/10 py-1.5 text-[11px] text-slate-300 hover:bg-white/5"
              onClick={() => dispatch({ type: "setDomain", domain: null })}
            >
              Quitar filtros avanzados
            </button>
          ) : null}
        </div>
      ) : null}
      </div>
    </div>
  );
}
