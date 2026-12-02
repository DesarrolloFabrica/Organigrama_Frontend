import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  useOrgChartNodeVacancies,
  useOrgChartSummary,
} from "../../../lib/react-query/hooks";
import {
  isOrgSummaryVacancy,
  type OrgChartVacancy,
  type OrgNode,
  type OrgSummaryItem,
} from "../types";
import {
  formatPositionCount,
  formatUnresolvedReason,
  formatVacancyTotals,
  groupBranchVacanciesByUnit,
  resolveNodeVacancyPanelState,
  type VacancyUnitGroup,
  type VacancyUnitNode,
} from "../utils/orgChartNodeVacancies";
import {
  buildCoordinationEmblemIndex,
  resolveVacancyCoordinationBadge,
  sortVacanciesByCoordination,
  type VacancyCoordinationBadge,
} from "../utils/orgChartVacancyCoordination";
import { buildOrbitRequisitionCards } from "../utils/orgMapOrbitRequisitions";
import { requestOrbitBlockFocus } from "../utils/orgMapOrbitFocus";

type Props = {
  personId: string;
  /** Árbol cargado en el mapa: de él salen los emblemas de coordinación. */
  tree?: OrgNode | null;
  className?: string;
};

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function SummaryChevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className={[
        "size-4 shrink-0 text-cyan-200/90 transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
        expanded ? "rotate-180" : "",
      ].join(" ")}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M6 10l6 6 6-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconSummaryChart() {
  return (
    <svg className="size-4 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M3 16V8M8 16V4M13 16v-6M18 16V6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconBriefcase() {
  return (
    <svg className="size-3.5 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M3 7h14v9a1 1 0 01-1 1H4a1 1 0 01-1-1V7zm3-3h8a1 1 0 011 1v2H5V5a1 1 0 011-1z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconPeople({ className = "size-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M16 20v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1M12 11a4 4 0 100-8 4 4 0 000 8zm8 9v-1a3 3 0 00-2.2-2.87M16 3.13a4 4 0 010 7.75"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconTeam({ className = "size-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 11a3 3 0 100-6 3 3 0 000 6zM4 20v-1.5A4.5 4.5 0 019.5 14H14a4.5 4.5 0 014.5 4.5V20M17 8.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM20 20v-1.2a3.3 3.3 0 00-2.4-3.18"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconVacancy({ className = "size-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M20 7H4a1 1 0 00-1 1v10a1 1 0 001 1h16a1 1 0 001-1V8a1 1 0 00-1-1zM8 7V5a2 2 0 012-2h4a2 2 0 012 2v2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type KpiCardProps = {
  icon: ReactNode;
  value: number | string;
  label: string;
  /** Dato secundario bajo la etiqueta (p. ej. «5 plazas»). */
  detail?: string;
  accent: "blue" | "green";
  /** Convierte el indicador en acceso (p. ej. al bloque de Orbit del mapa). */
  action?: { onActivate: () => void; hint: string; ariaLabel: string };
};

function SummaryTeamRow({ item }: { item: OrgSummaryItem }) {
  const vacancy = isOrgSummaryVacancy(item);

  return (
    <li
      className={[
        "flex items-center gap-2 rounded-lg border px-2 py-1.5 shadow-[0_2px_12px_-8px_rgba(0,0,0,0.45)]",
        vacancy
          ? "border-slate-500/25 bg-slate-900/40"
          : "border-cyan-400/12 bg-white/[0.03]",
      ].join(" ")}
    >
      <div
        className={[
          "flex size-9 shrink-0 items-center justify-center rounded-md text-[10px] font-bold",
          vacancy
            ? "bg-slate-800/80 text-slate-300"
            : "bg-cyan-950/60 text-cyan-100/90 ring-1 ring-cyan-400/15",
        ].join(" ")}
        aria-hidden
      >
        {vacancy ? (
          <IconVacancy className="size-4" />
        ) : (
          initialsFromName(item.name)
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-[11px] font-bold leading-tight text-slate-100"
          title={item.name}
        >
          {item.name}
        </p>
        {item.roleName ? (
          <p
            className="truncate text-[10px] leading-tight text-slate-400"
            title={item.roleName}
          >
            {item.roleName}
          </p>
        ) : null}
        {vacancy ? (
          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Plaza vacante
          </p>
        ) : (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0 text-[10px] tabular-nums leading-none">
            <span className="inline-flex items-center gap-0.5 font-semibold text-cyan-200/90">
              <IconPeople className="size-3" />
              {item.totalPeople}
              <span className="font-medium text-slate-500">pers.</span>
            </span>
            <span
              className={[
                "inline-flex items-center gap-0.5 font-semibold",
                item.vacancies > 0 ? "text-cyan-200/90" : "text-slate-500",
              ].join(" ")}
            >
              <IconVacancy className="size-3" />
              {item.vacancies}
              <span className="font-medium text-slate-500">vac.</span>
            </span>
          </div>
        )}
      </div>
    </li>
  );
}

/** Emblema de la coordinación de la requisición (o el ícono de vacante). */
function VacancyCoordinationAvatar({
  badge,
}: {
  badge: VacancyCoordinationBadge | null;
}) {
  const emblem = badge?.emblem ?? null;
  if (!emblem) {
    return (
      <div
        className="flex size-9 shrink-0 items-center justify-center rounded-md bg-slate-800/80 text-slate-300"
        title={badge?.label}
        aria-hidden
      >
        <IconVacancy className="size-4" />
      </div>
    );
  }
  const style = {
    "--vac-emblem-glow": emblem.glowColor,
  } as CSSProperties;
  return (
    <div
      className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[rgb(var(--vac-emblem-glow)/0.4)] bg-[rgb(var(--vac-emblem-glow)/0.14)] shadow-[0_0_12px_rgb(var(--vac-emblem-glow)/0.22)]"
      style={style}
      title={badge?.label}
      data-vacancy-coordination-emblem={badge?.label}
    >
      <img
        src={emblem.icon}
        alt={badge?.label ?? ""}
        className="size-7 object-contain drop-shadow-[0_0_4px_rgb(var(--vac-emblem-glow)/0.55)]"
        decoding="async"
        draggable={false}
      />
    </div>
  );
}

/** Fila de una vacante real del schema `vacancies` (no es un nodo del mapa). */
function VacancyListRow({
  vacancy,
  badge,
  note,
}: {
  vacancy: OrgChartVacancy;
  badge: VacancyCoordinationBadge | null;
  /** Motivo (p. ej. por qué no tiene un nodo inequívoco). */
  note?: string;
}) {
  const positionName = vacancy.positionName?.trim();
  const title = positionName ? `VACANTE — ${positionName}` : "VACANTE";
  const detail =
    vacancy.curricularLine?.trim() ||
    vacancy.programName?.trim() ||
    vacancy.schoolName?.trim() ||
    null;
  const quantity = vacancy.quantity ?? null;
  const badgeStyle = badge?.emblem
    ? ({ "--vac-emblem-hl": badge.emblem.highlightColor } as CSSProperties)
    : undefined;

  return (
    <li
      className="flex items-center gap-2 rounded-lg border border-slate-500/25 bg-slate-900/40 px-2 py-1.5 shadow-[0_2px_12px_-8px_rgba(0,0,0,0.45)]"
      data-requisition-id={vacancy.id}
    >
      <VacancyCoordinationAvatar badge={badge} />
      <div className="min-w-0 flex-1">
        {badge ? (
          <p
            className={[
              "truncate text-[9px] font-bold uppercase leading-tight tracking-[0.12em]",
              badge.emblem
                ? "text-[rgb(var(--vac-emblem-hl)/0.9)]"
                : "text-slate-400",
            ].join(" ")}
            style={badgeStyle}
            title={badge.label}
            data-vacancy-coordination={badge.label}
          >
            {badge.label}
          </p>
        ) : null}
        <p
          className="truncate text-[11px] font-bold leading-tight text-slate-100"
          title={title}
        >
          {title}
        </p>
        {detail ? (
          <p
            className="truncate text-[10px] leading-tight text-slate-400"
            title={detail}
          >
            {detail}
          </p>
        ) : null}
        {note ? (
          <p
            className="mt-0.5 truncate text-[10px] font-semibold leading-tight text-amber-200/85"
            title={note}
            data-vacancy-note
          >
            {note}
          </p>
        ) : null}
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0 text-[10px] leading-none">
          {quantity != null ? (
            <span className="font-semibold tabular-nums text-slate-300">
              {quantity === 1
                ? "1 plaza solicitada"
                : `${quantity} plazas solicitadas`}
            </span>
          ) : null}
          <span className="inline-flex items-center rounded-full border border-amber-400/25 bg-amber-500/10 px-1.5 py-0.5 font-semibold uppercase tracking-wide text-amber-200/90">
            Requisición enviada
          </span>
        </div>
      </div>
    </li>
  );
}

/**
 * Grupo de requisiciones de una unidad (escuela o coordinación) en el resumen
 * de un padre: encabezado con el nombre de la unidad y sus plazas, y la misma
 * fila de requisición del panel. «Sin ubicar» explica el motivo de cada una.
 */
function VacancyUnitGroupSection({ group }: { group: VacancyUnitGroup }) {
  const unresolved = group.kind === "unresolved";
  const totals = formatVacancyTotals(group.totals);
  return (
    <section
      aria-label={`${group.unitName}: ${totals}`}
      data-vacancy-unit-group={group.key}
      data-unit-kind={group.kind}
    >
      <h4
        className={[
          "flex min-w-0 items-baseline gap-1.5 px-1 text-[11px] font-bold leading-tight",
          unresolved ? "text-amber-200/90" : "text-slate-100",
        ].join(" ")}
      >
        <span className="truncate" title={group.unitName} data-unit-name>
          {group.unitName}
        </span>
        <span
          className={[
            "shrink-0 text-[10px] font-semibold tabular-nums",
            unresolved ? "text-amber-200/70" : "text-slate-400",
          ].join(" ")}
          data-unit-positions
        >
          · {totals}
        </span>
      </h4>
      <ul className="mt-1 flex flex-col gap-1.5">
        {group.items.map((vacancy) => (
          <VacancyListRow
            key={vacancy.id}
            vacancy={vacancy}
            badge={null}
            note={unresolved ? formatUnresolvedReason(vacancy) : undefined}
          />
        ))}
      </ul>
    </section>
  );
}

function KpiCard({ icon, value, label, detail, accent, action }: KpiCardProps) {
  const valueColor =
    accent === "green" ? "text-emerald-300" : "text-cyan-200";
  const bg =
    accent === "green"
      ? "border-emerald-400/15 bg-emerald-950/25"
      : "border-cyan-400/15 bg-cyan-950/30";
  const className = `flex min-w-0 flex-1 flex-col gap-1 rounded-xl border px-3 py-2.5 text-left ${bg}`;
  const content = (
    <>
      <div className={valueColor}>{icon}</div>
      <p className={`text-xl font-extrabold tabular-nums leading-none ${valueColor}`}>
        {value}
      </p>
      <p className="text-[11px] font-medium leading-tight text-slate-400">{label}</p>
      {detail ? (
        <p
          className="text-[10px] font-semibold tabular-nums leading-tight text-slate-500"
          data-kpi-detail
        >
          {detail}
        </p>
      ) : null}
    </>
  );

  if (!action) return <div className={className}>{content}</div>;
  return (
    <button
      type="button"
      onClick={action.onActivate}
      aria-label={action.ariaLabel}
      title={action.ariaLabel}
      data-kpi-orbit-focus
      className={`${className} cursor-pointer transition hover:border-cyan-300/45 hover:bg-cyan-900/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/60`}
    >
      {content}
      <span className="mt-0.5 inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-cyan-300/90">
        {action.hint}
        <span aria-hidden>↓</span>
      </span>
    </button>
  );
}

export function NodeSummaryPanel({ personId, tree, className }: Props) {
  const { data, isLoading, isError, error } = useOrgChartSummary(personId);
  const nodeVacancies = useOrgChartNodeVacancies(personId);
  const [isExpanded, setIsExpanded] = useState(false);

  const showSkeleton = isLoading && !data;
  const errorMessage = isError
    ? error instanceof Error
      ? error.message
      : "Error al cargar resumen"
    : null;

  const shellClass = [
    "node-summary-panel__shell pointer-events-auto relative overflow-hidden backdrop-blur-2xl",
    isExpanded
      ? "node-summary-panel__shell--expanded rounded-2xl border border-cyan-400/20 bg-[#020617]/92 shadow-[0_16px_48px_-12px_rgba(34,211,238,0.28)] h-full min-h-0 w-full max-w-lg self-start"
      : "node-summary-panel__shell--collapsed rounded-2xl border border-cyan-300/40 bg-[#071422]/95 shadow-[0_0_0_1px_rgba(125,211,252,0.35),0_22px_56px_-12px_rgba(0,0,0,0.78),0_0_40px_rgba(34,211,238,0.2)] ring-1 ring-cyan-400/25 h-auto min-w-[min(100%,17.5rem)] w-max max-w-[min(100%,22rem)] shrink-0 self-start",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const teamLabel =
    data && data.areas.length === 1 ? "equipo directo" : "equipos directos";
  // Requisiciones de Orbit (`vacancies.vacancy`, requisition_sent) con el
  // alcance que resuelve el backend para ESTE nodo: raíz → todas; cabeza de
  // coordinación → las de su área; otro nodo → bloque omitido. Son distintas
  // de las vacantes del árbol («vac.» de Equipo directo), que no cambian.
  // Indicador y lista salen de la misma respuesta (`vacancyState.items`).
  const vacancyState = resolveNodeVacancyPanelState({
    personId,
    data: nodeVacancies.data,
    isError: nodeVacancies.isError,
    error: nodeVacancies.error,
  });
  const vacancyReady = vacancyState.kind === "ready" ? vacancyState : null;
  // Coordinación o nodo de su rama (escuela): listado = tarjetas del mapa
  // (requisiciones de ESTE nodo); el indicador suma toda la rama.
  const isNodeScope =
    vacancyReady != null &&
    (vacancyReady.scope.kind === "coordination" ||
      vacancyReady.scope.kind === "branch");
  const vacancyTotalsLabel = vacancyReady
    ? formatVacancyTotals(vacancyReady.totals)
    : null;
  // Tarjetas que el mapa dibuja para ESTE nodo: el indicador lleva a ellas.
  const orbitCardsOnMap = buildOrbitRequisitionCards(vacancyState).length;
  // Cifra principal = vacantes (requisiciones, como cuenta Orbit); las plazas
  // pedidas van debajo solo si difieren.
  const vacancyKpiLabel = vacancyReady?.includesDescendants
    ? "Vacantes en la rama"
    : "Vacantes";
  const vacancyKpiDetail =
    vacancyReady &&
    vacancyReady.totals.positions !== vacancyReady.totals.requisitions
      ? formatPositionCount(vacancyReady.totals.positions)
      : undefined;
  const vacancyScopeLabel = !vacancyReady
    ? null
    : vacancyReady.scope.kind === "coordination"
      ? `Coordinación ${vacancyReady.scope.areaName || "sin área"}`
      : vacancyReady.scope.kind === "branch"
        ? `Rama en ${vacancyReady.scope.areaName || "su coordinación"}`
        : vacancyReady.scope.kind === "direction"
          ? "Coordinaciones a cargo"
          : "Toda la institución";
  // Datos organizacionales de los nodos de la rama (árbol del mapa y equipo
  // directo): nombran la unidad de cada grupo de requisiciones.
  const unitNodes = useMemo(() => {
    const nodes = new Map<string, VacancyUnitNode>();
    const visit = (node: OrgNode) => {
      if (!nodes.has(node.id)) {
        nodes.set(node.id, {
          name: node.name,
          school: node.school,
          area: node.area,
        });
      }
      for (const child of node.children ?? []) visit(child);
    };
    if (tree) visit(tree);
    for (const item of data?.areas ?? []) {
      if (!nodes.has(item.id)) nodes.set(item.id, { name: item.name });
    }
    return nodes;
  }, [tree, data]);
  // Padre con requisiciones en su rama: se listan agrupadas por la unidad
  // (escuela o coordinación) donde están ubicadas; las propias, en su grupo.
  const unitGroups: VacancyUnitGroup[] =
    isNodeScope && vacancyReady?.includesDescendants
      ? groupBranchVacanciesByUnit(vacancyReady, (id) => unitNodes.get(id))
      : [];
  const groupedByUnit = unitGroups.length > 0;
  // Emblema de la coordinación de cada requisición, con el resolver del mapa.
  const emblemIndex = useMemo(
    () =>
      buildCoordinationEmblemIndex({
        tree,
        summaryItems: data ? [data.general, ...data.areas] : [],
      }),
    [tree, data],
  );
  // Con varias coordinaciones (raíz, Coordinación General) se agrupan.
  const vacancyRows = !vacancyReady
    ? []
    : (isNodeScope
        ? vacancyReady.directItems
        : sortVacanciesByCoordination(vacancyReady.items, emblemIndex)
      ).map((vacancy) => ({
          vacancy,
          badge: resolveVacancyCoordinationBadge(vacancy, emblemIndex),
        }));
  const hasTeamSection = Boolean(data && data.areas.length > 0);
  const collapsedHint =
    data && !isExpanded
      ? `${data.general.totalPeople} pers. · ${data.areas.length} ${teamLabel}`
      : null;

  return (
    <section className={shellClass} aria-label="Resumen jerárquico">
      {showSkeleton ? (
        <div className="flex items-center gap-3.5 px-4 py-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-300/35 shadow-[0_0_18px_rgba(34,211,238,0.18)]">
            <IconSummaryChart />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-50">
              Resumen general
            </p>
            <p className="mt-0.5 text-[11px] text-slate-300">Cargando…</p>
          </div>
        </div>
      ) : errorMessage ? (
        <div className="px-4 py-3">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-50">
            Resumen general
          </p>
          <p className="mt-1 text-[10px] leading-snug text-rose-300/90" role="alert">
            {errorMessage}
          </p>
        </div>
      ) : data ? (
        <>
          <button
            type="button"
            className="flex w-full shrink-0 cursor-pointer items-center gap-3.5 px-4 py-3 text-left transition hover:bg-cyan-400/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-cyan-300/60"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-controls="node-summary-panel-details"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-300/35 shadow-[0_0_18px_rgba(34,211,238,0.18)]">
              <IconSummaryChart />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-50">
                  Resumen general
                </h2>
                {!isExpanded && collapsedHint ? (
                  <span className="rounded-full border border-cyan-300/30 bg-cyan-500/20 px-2.5 py-0.5 text-[10px] font-bold tabular-nums text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.2)]">
                    {data.general.totalPeople}
                  </span>
                ) : null}
              </span>
              {!isExpanded && collapsedHint ? (
                <p className="mt-1 truncate text-[11px] font-medium text-slate-300">
                  {collapsedHint}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-slate-400">
                  Ver métricas del nivel actual
                </p>
              )}
            </span>
            <SummaryChevron expanded={isExpanded} />
          </button>

          <div
            id="node-summary-panel-details"
            className={[
              "node-summary-panel__expandable",
              isExpanded ? "node-summary-panel__expandable--open" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-hidden={!isExpanded}
          >
            <div className="node-summary-panel__expandable-inner min-w-[18rem] border-t border-cyan-400/10 sm:min-w-[20rem]">
              <div className="flex shrink-0 flex-col gap-3 px-4 pb-3 pt-3">
                <div className="min-w-0">
                  <p
                    className="text-[1.65rem] font-extrabold leading-[1.1] tracking-tight text-slate-50 sm:text-[2rem]"
                    title={data.general.name}
                  >
                    {data.general.name}
                  </p>

                  {data.general.roleName ? (
                    <p
                      className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full border border-cyan-400/15 bg-cyan-950/40 px-3 py-1 text-xs font-semibold text-cyan-100/90"
                      title={data.general.roleName}
                    >
                      <IconBriefcase />
                      <span className="truncate">{data.general.roleName}</span>
                    </p>
                  ) : null}
                </div>

                <div className="flex w-full gap-2 sm:gap-3">
                  <KpiCard
                    icon={<IconPeople />}
                    value={data.general.totalPeople}
                    label="Personas y plazas"
                    accent="blue"
                  />
                  <KpiCard
                    icon={<IconTeam />}
                    value={data.areas.length}
                    label={teamLabel}
                    accent="green"
                  />
                  {vacancyState.kind === "hidden" ? null : (
                    <KpiCard
                      icon={<IconVacancy />}
                      // Cifra principal = requisiciones (lo que Orbit llama
                      // vacantes); la suma de `quantity` va en el detalle.
                      value={
                        vacancyState.kind === "ready"
                          ? vacancyState.totals.requisitions
                          : vacancyState.kind === "loading"
                            ? "…"
                            : "—"
                      }
                      label={vacancyKpiLabel}
                      detail={vacancyKpiDetail}
                      accent="blue"
                      action={
                        orbitCardsOnMap > 0
                          ? {
                              onActivate: () =>
                                requestOrbitBlockFocus(personId),
                              hint: "Ver en el mapa",
                              ariaLabel: `${vacancyKpiLabel}: ${
                                vacancyReady
                                  ? formatVacancyTotals(vacancyReady.totals)
                                  : "0"
                              }. Ver las vacantes Orbit de este nodo en el mapa`,
                            }
                          : undefined
                      }
                    />
                  )}
                </div>
              </div>

              <div className="node-summary-panel__team-scroll flex min-h-0 flex-1 flex-col bg-[#020617]/40">
                {hasTeamSection ? (
                  <>
                    <div className="shrink-0 border-b border-cyan-400/10 bg-cyan-950/20 px-4 py-2">
                      <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Equipo directo
                      </h3>
                    </div>
                    <ul className="flex flex-col gap-1.5 px-3 py-2">
                      {data.areas.map((area) => (
                        <SummaryTeamRow key={area.id} item={area} />
                      ))}
                    </ul>
                  </>
                ) : null}

                {vacancyState.kind === "hidden" ? null : (
                  <>
                    <div
                      className={[
                        "shrink-0 border-b border-cyan-400/10 bg-cyan-950/20 px-4 py-2",
                        hasTeamSection ? "border-t border-cyan-400/10" : "",
                      ].join(" ")}
                    >
                      <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Requisiciones de Orbit
                      </h3>
                      <p
                        className="mt-0.5 text-[10px] text-slate-400"
                        data-vacancy-scope-line
                      >
                        {vacancyReady
                          ? groupedByUnit
                            ? `Total de la rama · ${vacancyTotalsLabel}`
                            : `${vacancyScopeLabel} · ${
                                vacancyReady.includesDescendants
                                  ? "Total de la rama: "
                                  : ""
                              }${vacancyTotalsLabel}`
                          : vacancyState.kind === "loading"
                            ? "Cargando…"
                            : "No disponible"}
                      </p>
                    </div>
                    {vacancyState.kind === "error" ? (
                      <p
                        className="px-5 py-4 text-center text-xs text-rose-300/90"
                        role="alert"
                      >
                        No se pudieron cargar las requisiciones.
                      </p>
                    ) : groupedByUnit ? (
                      <div
                        className="flex flex-col gap-3 px-3 py-2"
                        data-vacancy-unit-groups
                      >
                        {unitGroups.map((group) => (
                          <VacancyUnitGroupSection
                            key={group.key}
                            group={group}
                          />
                        ))}
                      </div>
                    ) : vacancyRows.length > 0 ? (
                      <ul className="flex flex-col gap-1.5 px-3 py-2">
                        {vacancyRows.map(({ vacancy, badge }) => (
                          <VacancyListRow
                            key={vacancy.id}
                            vacancy={vacancy}
                            badge={badge}
                          />
                        ))}
                      </ul>
                    ) : vacancyReady ? (
                      <p className="px-5 py-4 text-center text-xs text-slate-400">
                        No hay requisiciones enviadas
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
