import type { ReactNode } from "react";

import { Link } from "react-router-dom";

import { OrganigramaOpLogo } from "../../../components/OrganigramaOpLogo";

import { OrgChartConnectionStatus, type OrgChartConnState } from "./OrgChartConnectionStatus";

import { OrgChartSearchPanel } from "./OrgChartSearchPanel";
import { OrgSkillSearchField } from "./OrgSkillSearchField";

import { LogoutButton } from "./LogoutButton";



type SearchLayout = "stacked" | "inline";



type Props = {

  conn: OrgChartConnState;

  onSelectSearchHit: (personId: string) => void;

  searchInputId?: string;

  /** Desktop en fila principal; móvil en segunda fila (página principal). */

  searchLayout?: SearchLayout;

  /** Ruta de inicio al pulsar la marca (mapa raíz del organigrama). */

  homeTo?: string;

  trailingActions?: ReactNode;

};



function OrgChartBrandHomeLink({ homeTo }: { homeTo: string }) {

  return (

    <Link

      to={homeTo}

      className="group flex min-w-0 items-center gap-2.5 rounded-xl outline-none transition sm:gap-3 focus-visible:ring-2 focus-visible:ring-cyan-400/40"

      aria-label="Ir al inicio del organigrama"

    >

      <OrganigramaOpLogo className="h-9 w-auto shrink-0 object-contain drop-shadow-[0_0_14px_rgba(34,211,238,0.22)] transition group-hover:drop-shadow-[0_0_20px_rgba(34,211,238,0.35)] sm:h-10" />

      <div className="min-w-0">

        <h1 className="truncate text-[0.9375rem] font-semibold tracking-tight text-slate-50 transition group-hover:text-white sm:text-base">

          Organigrama OP

        </h1>

        <p className="hidden truncate font-mono text-[0.625rem] font-medium uppercase tracking-[0.18em] text-slate-400 transition group-hover:text-slate-300 sm:block">

          Dirección de Operaciones

        </p>

      </div>

    </Link>

  );

}



function HeaderToolbar({

  conn,

  onSelectSearchHit,

  searchInputId,

  showInlineSearch,

}: {

  conn: OrgChartConnState;

  onSelectSearchHit: (personId: string) => void;

  searchInputId: string;

  showInlineSearch: boolean;

}) {

  return (

    <div className="flex items-center justify-end gap-1 sm:gap-1.5">

      <div className="flex items-center gap-1 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:gap-1.5 sm:px-1.5">

        {showInlineSearch ? (

          <>

            <OrgChartSearchPanel

              inputId={searchInputId}

              onSelectHit={onSelectSearchHit}

            />

            <OrgSkillSearchField inputId={`${searchInputId}-skill`} />

            <span

              className="hidden h-5 w-px shrink-0 bg-white/10 sm:block"

              aria-hidden

            />

          </>

        ) : null}

        <OrgChartConnectionStatus state={conn} />



        <span

          className="hidden h-5 w-px shrink-0 bg-white/10 sm:block"

          aria-hidden

        />



        <Link
          to="/org/mis-datos"
          className="inline-flex items-center rounded-full px-2.5 py-1.5 text-[10px] font-medium tracking-wide text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-200"
        >
          Mis datos
        </Link>

        <LogoutButton />

      </div>

    </div>

  );

}



export function OrgChartHeader({

  conn,

  onSelectSearchHit,

  searchInputId = "org-chart-search",

  searchLayout = "stacked",

  homeTo = "/org",

  trailingActions,

}: Props) {

  const showInlineSearch = searchLayout === "inline";



  return (

    <header className="sticky top-0 z-20 shrink-0 border-b border-white/[0.06] bg-[#020617]/78 shadow-[0_1px_0_0_rgba(34,211,238,0.06),0_16px_48px_-24px_rgba(0,0,0,0.65)] backdrop-blur-2xl">

      <div

        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-cyan-400/35 to-transparent"

        aria-hidden

      />

      <div

        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-white/[0.04] to-transparent"

        aria-hidden

      />



      <div className="mx-auto flex min-h-[var(--app-header-h)] max-w-[90rem] flex-col sm:h-[var(--app-header-h)] gap-2 px-3 py-2 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5 sm:py-0 lg:px-8">

        <OrgChartBrandHomeLink homeTo={homeTo} />



        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2">

          {searchLayout === "stacked" ? (

            <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">

              <OrgChartSearchPanel

                inputId={searchInputId}

                className="w-full min-w-0 flex-1 sm:max-w-xs"

                onSelectHit={onSelectSearchHit}

              />

              <OrgSkillSearchField inputId={`${searchInputId}-skill`} />

            </div>

          ) : null}



          <HeaderToolbar

            conn={conn}

            onSelectSearchHit={onSelectSearchHit}

            searchInputId={searchInputId}

            showInlineSearch={showInlineSearch}

          />



          {trailingActions}

        </div>

      </div>

    </header>

  );

}

