import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useDebouncedValue } from "../../../lib/react-query/hooks";
import { useOrgSkillFilter } from "../context/OrgSkillFilterContext";
import {
  isOrgSkillForbidden,
  useOrgSkillCatalogQuery,
} from "../hooks/useOrgSkillTreeQueries";
import type {
  OrgSkillContextOption,
  OrgSkillOption,
  OrgSkillPopulation,
  OrgSkillTermOption,
} from "../types/orgSkillTree";
import { OrgSkillTruncatedLabel } from "./OrgSkillTruncatedLabel";
import { OrgSkillAreaMark } from "./OrgSkillAreaMark";
import { skillAreaForDomain } from "../utils/orgSkillAreas";
import {
  MAX_SKILL_FILTERS,
  SKILL_AUTOCOMPLETE_DEBOUNCE_MS,
  SKILL_AUTOCOMPLETE_MIN_CHARS,
  describeSkillMatch,
  formatPeopleCount,
  formatSkillCount,
  skillContextLabel,
  skillCriteriaCount,
  skillTermKey,
} from "../utils/orgSkillFilter";

type Props = {
  inputId?: string;
  className?: string;
};

/** Una fila del desplegable: término completo, contexto o skill exacta. */
type Suggestion =
  | { kind: "term"; id: string; term: OrgSkillTermOption; selected: boolean }
  | {
      kind: "context";
      id: string;
      context: OrgSkillContextOption;
      selected: boolean;
    }
  | { kind: "skill"; id: string; option: OrgSkillOption; selected: boolean };

/** Selector de población, antes del campo: a quién se busca. */
const POPULATIONS: ReadonlyArray<{
  id: OrgSkillPopulation;
  short: string;
  label: string;
}> = [
  { id: "administrativos", short: "Admin.", label: "Personal administrativo" },
  { id: "docentes", short: "Docentes", label: "Docentes" },
];

const SECTION_LABEL: Record<Suggestion["kind"], string> = {
  term: "Buscar en todas las skills",
  context: "Especialidades y dominios",
  skill: "Skills",
};

/** Docentes: sus skills son programas (primaria) y asignaturas (Carga Académica). */
const TEACHER_SECTION_LABEL: Record<Suggestion["kind"], string> = {
  term: "Buscar en programas y asignaturas",
  context: "Áreas",
  skill: "Programas y asignaturas",
};

/**
 * «Buscar skill…»: autocompletado sobre el catálogo MC1 autorizado de todas
 * las especialidades, sin exigir dominio. Ofrece tres tipos de criterio:
 * - el texto como término («IA» = cualquiera de sus skills);
 * - especialidades y dominios que coinciden con el texto;
 * - skills exactas `(dominio, especialidad, skill)`, con el motivo de la
 *   coincidencia cuando no es obvio («por «machine learning»»).
 * Los criterios se combinan con AND y se ven en el panel del árbol.
 *
 * Por debajo de `xl` la cabecera no tiene sitio para dos campos: el de skills
 * se reduce a un botón ◆ (con el número de criterios activos) que lo abre como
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
  const population = filter?.state.population ?? "administrativos";
  const typedEnough = trimmed.length >= SKILL_AUTOCOMPLETE_MIN_CHARS;
  const suggestions = useOrgSkillCatalogQuery(
    trimmed,
    domainCode,
    specialtyCode,
    Boolean(filter) && open && typedEnough,
    population,
  );
  // Dominios y especialidades para los filtros avanzados.
  const facets = useOrgSkillCatalogQuery(
    "",
    domainCode,
    null,
    Boolean(filter) && advancedOpen,
    population,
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
  const criteriaCount = skillCriteriaCount(state);
  const full = criteriaCount >= MAX_SKILL_FILTERS;

  // Mientras el texto no se asienta, o mientras llega la respuesta del texto
  // nuevo, no se muestran (ni se pueden elegir) sugerencias de otro texto.
  const pendingText = text.trim() !== trimmed;
  const stale = suggestions.isPlaceholderData;
  const data =
    typedEnough && suggestions.data && !pendingText && !stale
      ? suggestions.data
      : undefined;
  const items = buildSuggestions(data, state, listId);
  const showDropdown = open && text.trim().length >= SKILL_AUTOCOMPLETE_MIN_CHARS;
  const loading =
    showDropdown &&
    (pendingText || (suggestions.isFetching && (!suggestions.data || stale)));

  const closeAfterChoice = () => {
    setText("");
    setOpen(false);
    setNarrowOpen(false);
    setActiveIndex(0);
  };

  const choose = (item: Suggestion) => {
    if (item.selected || full) return;
    if (item.kind === "term") {
      dispatch({ type: "addTerm", text: item.term.text });
    } else if (item.kind === "context") {
      const { key, domain, specialty } = item.context;
      dispatch({ type: "addContext", context: { key, domain, specialty } });
    } else {
      const { key, domain, specialty, skill } = item.option;
      dispatch({ type: "add", skill: { key, domain, specialty, skill } });
    }
    closeAfterChoice();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (showDropdown) setOpen(false);
      else setNarrowOpen(false);
      return;
    }
    if (!showDropdown || items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = items[Math.min(activeIndex, items.length - 1)];
      if (item) choose(item);
    }
  };

  const activeItem =
    showDropdown && items.length > 0
      ? items[Math.min(activeIndex, items.length - 1)]
      : undefined;
  const advancedActive = state.domain !== null;
  const skillCount = items.filter((item) => item.kind === "skill").length;

  return (
    <div ref={rootRef} className={`relative flex items-center ${className}`.trim()}>
      <button
        type="button"
        className={[
          "relative inline-flex size-8 shrink-0 items-center justify-center rounded-full border text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40 xl:hidden",
          narrowOpen || criteriaCount > 0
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
        {criteriaCount > 0 ? (
          <span
            className="absolute -right-1 -top-1 min-w-4 rounded-full bg-amber-400 px-1 font-mono text-[9px] font-bold leading-4 text-slate-950"
            aria-hidden
          >
            {criteriaCount}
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
      <div
        role="radiogroup"
        aria-label="Buscar skills de"
        className="flex shrink-0 overflow-hidden rounded-full border border-white/10 font-mono text-[0.6rem] font-semibold uppercase tracking-wide"
      >
        {POPULATIONS.map((option) => {
          const checked = population === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={option.label}
              title={
                checked
                  ? `Buscando skills de: ${option.label.toLowerCase()}`
                  : `Buscar skills de: ${option.label.toLowerCase()} (retira los criterios actuales)`
              }
              data-population={option.id}
              className={[
                "px-2 py-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400/40",
                checked
                  ? "bg-amber-400/20 text-amber-100"
                  : "text-slate-300 hover:bg-white/5 hover:text-amber-100",
              ].join(" ")}
              onClick={() => {
                if (checked) return;
                dispatch({ type: "setPopulation", population: option.id });
                setActiveIndex(0);
                setAdvancedOpen(false);
                inputRef.current?.focus();
              }}
            >
              {option.short}
            </button>
          );
        })}
      </div>
      <label className="sr-only" htmlFor={inputId}>
        {population === "docentes" ? "Buscar docentes por programa, asignatura o área" : "Buscar skill"}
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
        aria-controls={showDropdown ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={activeItem?.id}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={
          full
            ? "Máximo de criterios alcanzado"
            : population === "docentes"
              ? "Buscar docentes…"
              : "Buscar skill…"
        }
        disabled={full}
        autoComplete="off"
        data-skill-count={criteriaCount}
        className="w-full min-w-0 rounded-full border border-amber-300/25 bg-white/10 py-2 pl-9 pr-3 text-xs font-medium text-slate-50 outline-none transition placeholder:text-slate-300 hover:border-amber-300/40 focus:border-amber-300/60 focus:bg-white/15 focus:ring-2 focus:ring-amber-400/25 disabled:opacity-60 xl:w-[10rem]"
      />
      </div>
      <button
        type="button"
        className={[
          "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1.5 font-mono text-[0.6rem] font-bold uppercase tracking-wide transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60",
          advancedActive || advancedOpen
            ? "border-amber-200/80 bg-amber-400/30 text-amber-50 shadow-[0_0_18px_rgba(251,191,36,0.5)]"
            : "border-amber-300/55 bg-amber-400/15 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.28)] hover:border-amber-200/75 hover:bg-amber-400/25 hover:text-amber-50 hover:shadow-[0_0_18px_rgba(251,191,36,0.45)]",
        ].join(" ")}
        aria-expanded={advancedOpen}
        aria-label="Filtros avanzados de skills por dominio y especialidad"
        onClick={() => {
          setAdvancedOpen((v) => !v);
          setOpen(false);
        }}
      >
        <svg className="size-3" viewBox="0 0 20 20" fill="none" aria-hidden>
          <path
            d="M3 5h8m4 0h2M3 10h3m4 0h7M3 15h9m4 0h1"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="13" cy="5" r="2" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="8" cy="10" r="2" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="14" cy="15" r="2" stroke="currentColor" strokeWidth="1.6" />
        </svg>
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
          ) : items.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-slate-500">
              {population === "docentes"
                ? `Ningún programa ni asignatura coincide con «${text.trim()}».`
                : `Ninguna skill publicada coincide con «${text.trim()}».`}
            </p>
          ) : (
            <>
              <ul
                id={listId}
                role="listbox"
                aria-label="Sugerencias de skills"
                className="max-h-[min(55vh,360px)] overflow-y-auto py-1"
              >
                {items.map((item, index) => {
                  const showHeading = index === 0 || items[index - 1]?.kind !== item.kind;
                  return (
                    <SuggestionRow
                      key={item.id}
                      item={item}
                      heading={
                        showHeading
                          ? (population === "docentes" ? TEACHER_SECTION_LABEL : SECTION_LABEL)[item.kind]
                          : null
                      }
                      teachers={population === "docentes"}
                      active={index === activeIndex}
                      disabled={item.selected || full}
                      onHover={() => setActiveIndex(index)}
                      onChoose={() => choose(item)}
                    />
                  );
                })}
              </ul>
              {data && data.totalSkills > skillCount ? (
                <p className="border-t border-white/5 px-3 py-1.5 text-[10px] text-slate-500">
                  {skillCount} de {data.totalSkills} skills.{" "}
                  {data.term
                    ? "Elige «Buscar en todas las skills» para incluirlas todas, o escribe más para precisar."
                    : "Escribe más para precisar."}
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

/**
 * Filas del desplegable, en orden: el término completo (si el servidor lo
 * ofrece), los contextos y las skills. Un backend anterior no trae `term` ni
 * `contexts`: entonces solo hay skills, como antes.
 */
function buildSuggestions(
  data: ReturnType<typeof useOrgSkillCatalogQuery>["data"],
  state: NonNullable<ReturnType<typeof useOrgSkillFilter>>["state"],
  listId: string,
): Suggestion[] {
  if (!data) return [];
  const items: Suggestion[] = [];
  const termKeys = new Set(state.terms.map((t) => skillTermKey(t.text)));
  const contextKeys = new Set(state.contexts.map((c) => c.key));
  const skillKeys = new Set(state.skills.map((s) => s.key));
  if (data.term) {
    items.push({
      kind: "term",
      id: `${listId}-term`,
      term: data.term,
      selected: termKeys.has(skillTermKey(data.term.text)),
    });
  }
  for (const context of data.contexts ?? []) {
    items.push({
      kind: "context",
      id: `${listId}-ctx-${items.length}`,
      context,
      selected: contextKeys.has(context.key),
    });
  }
  for (const option of data.skills) {
    items.push({
      kind: "skill",
      id: `${listId}-opt-${items.length}`,
      option,
      selected: skillKeys.has(option.key),
    });
  }
  return items;
}

function SuggestionRow({
  item,
  heading,
  teachers,
  active,
  disabled,
  onHover,
  onChoose,
}: {
  item: Suggestion;
  heading: string | null;
  /** Población docentes: «programas y asignaturas» y «área» en lugar de «skills» y «dominio». */
  teachers: boolean;
  active: boolean;
  disabled: boolean;
  onHover: () => void;
  onChoose: () => void;
}) {
  let title: string;
  let detail: string;
  let aside: string;
  let ariaLabel: string;
  let note: string | null = null;
  if (item.kind === "term") {
    title = teachers
      ? `Programas y asignaturas con «${item.term.text}»`
      : `Todas las skills con «${item.term.text}»`;
    detail = `${formatSkillCount(item.term.skillCount)} · cualquiera de ellas`;
    aside = formatPeopleCount(item.term.peopleCount);
    ariaLabel = `Buscar «${item.term.text}» en todas las skills (${formatSkillCount(item.term.skillCount)})`;
  } else if (item.kind === "context") {
    const { context } = item;
    const isDomain = context.kind === "domain";
    title = isDomain ? context.domain.label : (context.specialty?.label ?? "");
    detail = isDomain
      ? teachers
        ? "Área completa"
        : "Dominio completo"
      : `Especialidad · ${context.domain.label}`;
    aside = formatPeopleCount(context.count);
    note = describeSkillMatch(context.match);
    ariaLabel = `Agregar ${isDomain ? "dominio" : "especialidad"} ${title}`;
  } else {
    const { option } = item;
    title = option.skill.label;
    detail = skillContextLabel(option);
    aside = formatPeopleCount(option.count);
    note = describeSkillMatch(option.match);
    ariaLabel = `Agregar skill ${option.skill.label} (${skillContextLabel(option)})`;
  }
  return (
    <>
      {heading ? (
        <li
          role="presentation"
          className="px-3 pb-0.5 pt-2 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500 first:pt-1"
        >
          {heading}
        </li>
      ) : null}
      <li
        id={item.id}
        role="option"
        aria-selected={active}
        aria-disabled={disabled}
        data-suggestion-kind={item.kind}
      >
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          className={[
            "flex w-full items-start gap-2 px-3 py-2 text-left transition",
            active ? "bg-slate-800/80" : "hover:bg-slate-800/60",
            item.selected ? "opacity-55" : "",
          ].join(" ")}
          aria-label={ariaLabel}
          onMouseEnter={onHover}
          onClick={onChoose}
        >
          {item.kind === "term" ? (
            <span className="mt-0.5 shrink-0 text-[10px] text-slate-300" aria-hidden>
              ✱
            </span>
          ) : (
            <OrgSkillAreaMark
              area={skillAreaForDomain(
                item.kind === "skill" ? item.option.domain.code : item.context.domain.code,
              )}
              size={10}
              className="mt-1"
            />
          )}
          <span className="min-w-0 flex-1">
            <OrgSkillTruncatedLabel
              className="block truncate text-sm font-medium text-slate-100"
              text={title}
            />
            <span className="mt-0.5 block truncate text-[10px] text-slate-400">
              {detail}
              {item.kind === "skill" && item.option.ambiguousLabel ? (
                <span className="ml-1 text-amber-200/80">
                  · mismo nombre en otra especialidad
                </span>
              ) : null}
            </span>
            {note ? (
              <span className="mt-0.5 block truncate text-[10px] text-cyan-200/70">
                {note}
              </span>
            ) : null}
          </span>
          <span className="shrink-0 pt-0.5 font-mono text-[10px] text-slate-400">
            {item.selected ? "✓ elegida" : aside}
          </span>
        </button>
      </li>
    </>
  );
}
