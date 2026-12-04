import { useEffect } from "react";
import type { OrgPersonLocation } from "../types";
import type { OrgPersonLocatorStatus } from "../hooks/useOrgPersonLocator";

/** Los avisos informativos se retiran solos; los de error esperan al usuario. */
const INFO_NOTICE_MS = 7000;

const SHELL =
  "pointer-events-auto w-full max-w-md rounded-xl border border-cyan-300/15 bg-[#020617]/88 px-4 py-3 text-xs text-cyan-50/85 shadow-[0_10px_30px_rgba(0,0,0,0.35)] backdrop-blur-xl";
const BUTTON =
  "rounded-md border border-cyan-300/20 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-50/85 transition hover:border-cyan-200/40 hover:bg-cyan-400/10 hover:text-white";

/** Ruta legible de una posición: jefes intermedios (sin la raíz ni la persona). */
function pathLabel(location: OrgPersonLocation): string {
  const middle = location.path.slice(1, -1).map((step) => step.name);
  if (middle.length > 0) return middle.join(" › ");
  return `Equipo directo de ${location.path[0]?.name ?? "la dirección"}`;
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Cerrar"
      className="shrink-0 rounded-md px-1.5 text-sm leading-none text-cyan-50/60 transition hover:text-white"
    >
      ×
    </button>
  );
}

/**
 * Estado del buscador → árbol, sobre el lienzo (arriba, centrado): progreso,
 * selector de posiciones cuando hay varias y avisos no bloqueantes. No tapa
 * la ficha ni cambia la estética del mapa.
 */
export function OrgPersonLocatorPanel({
  status,
  onChoose,
  onDismiss,
}: {
  status: OrgPersonLocatorStatus;
  onChoose: (location: OrgPersonLocation) => void;
  onDismiss: () => void;
}) {
  const autoDismiss = status.kind === "notice" && status.tone === "info";
  useEffect(() => {
    if (!autoDismiss) return;
    const timeoutId = window.setTimeout(onDismiss, INFO_NOTICE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [autoDismiss, onDismiss, status]);

  if (status.kind === "idle") return null;

  let content;
  if (status.kind === "locating" || status.kind === "revealing") {
    content = (
      <div className={SHELL} role="status" aria-live="polite">
        <p className="flex items-center gap-2">
          <span
            className="org-map-mini-card__pulse size-1.5 shrink-0 rounded-full bg-cyan-300/80"
            aria-hidden
          />
          {status.kind === "locating"
            ? "Ubicando a la persona en el árbol…"
            : `Mostrando a ${status.name} en el árbol…`}
        </p>
      </div>
    );
  } else if (status.kind === "choose") {
    content = (
      <div
        className={SHELL}
        role="dialog"
        aria-label={`Posiciones de ${status.name}`}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="font-semibold text-cyan-50/95">
            {status.name} ocupa {status.locations.length} posiciones. ¿Cuál
            quieres ver?
          </p>
          <CloseButton onClick={onDismiss} />
        </div>
        <ul className="mt-2 flex max-h-64 flex-col gap-1.5 overflow-y-auto">
          {status.locations.map((location) => (
            <li key={location.nodeKey}>
              <button
                type="button"
                onClick={() => onChoose(location)}
                className="w-full rounded-lg border border-cyan-300/10 bg-slate-900/50 px-3 py-2 text-left transition hover:border-cyan-200/35 hover:bg-cyan-400/10"
              >
                {location.coordination ? (
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-200/80">
                    {location.coordination.areaName}
                  </span>
                ) : null}
                <span className="block text-[11px] text-slate-300/90">
                  {pathLabel(location)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {status.truncated ? (
          <p className="mt-2 text-[10px] text-slate-400">
            Se muestran las primeras posiciones.
          </p>
        ) : null}
      </div>
    );
  } else {
    content = (
      <div
        className={SHELL}
        role={status.tone === "error" ? "alert" : "status"}
        aria-live="polite"
      >
        <div className="flex items-start justify-between gap-3">
          <p className={status.tone === "error" ? "text-rose-200" : undefined}>
            {status.message}
          </p>
          <CloseButton onClick={onDismiss} />
        </div>
        {status.retry ? (
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={status.retry} className={BUTTON}>
              Reintentar
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center px-3">
      {content}
    </div>
  );
}
