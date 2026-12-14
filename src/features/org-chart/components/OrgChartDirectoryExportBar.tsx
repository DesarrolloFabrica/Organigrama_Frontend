import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  getAuthUser,
  updateAuthUserPermissions,
} from "../../../auth/authStorage";
import {
  DirectoryExportForbiddenError,
  downloadOrgChartDirectoryExcel,
  downloadOrgChartHtml,
  downloadOrgChartPdf,
  downloadOrgChartTeachersPdf,
  fetchDirectoryExportPermissions,
  type OrgChartExportReport,
} from "../services/orgChartService";
import {
  fetchCurrentDirectoryExportAccess,
  getDirectoryExportAccess,
  hasAnyDirectoryExport,
  resyncDirectoryExportAccess,
  sameDirectoryExportAccess,
  withDirectoryExportAccess,
  type DirectoryExportAccess,
  type DirectoryExportFormat,
} from "../utils/directoryExportAccess";

const FORMAT_LABEL: Record<DirectoryExportFormat, string> = {
  html: "el HTML",
  xls: "el Excel",
  pdf: "los PDF",
};

/** Explicación corta de cada archivo (se muestra al pasar el cursor o enfocar el botón). */
const EXPORT_DESCRIPTION: Record<OrgChartExportReport, string> = {
  xls: "Directorio completo del organigrama vigente: una hoja general y una por coordinación, con cargo, jefe y datos de contacto de cada persona.",
  html: "Organigrama vigente para abrir en el navegador, incluso sin conexión: personas por coordinación y equipo, con un menú para recorrerlo.",
  pdf: "Documento de presentación del personal administrativo: portada, Dirección y una sección por coordinación con sus equipos y fotos. Tarda unos segundos.",
  pdfDocentes:
    "Cada líder con sus docentes directos (nombre y cargo según el contrato), por coordinación y escuela, más los docentes sin líder. Tarda unos segundos.",
};

const BUTTON_CLASS =
  "inline-flex items-center gap-1.5 rounded-md border border-cyan-300/25 bg-cyan-950/50 px-2.5 py-1 font-medium text-cyan-100 transition hover:border-cyan-300/45 hover:bg-cyan-900/40 disabled:cursor-wait disabled:opacity-60";

/**
 * Botón de descarga con su explicación: aparece al pasar el cursor y también
 * al enfocarlo con el teclado (aria-describedby la anuncia a los lectores de
 * pantalla). No usa `title`: el globo nativo tarda en salir y no admite estilo.
 */
function ExportButton({
  report,
  label,
  busyLabel,
  busy,
  description,
  icon = false,
  onClick,
}: {
  report: OrgChartExportReport;
  label: string;
  busyLabel: string;
  busy: OrgChartExportReport | null;
  description: string;
  icon?: boolean;
  onClick: () => void;
}) {
  const tooltipId = `org-chart-export-tip-${report}`;
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        onClick={onClick}
        disabled={busy !== null}
        aria-busy={busy === report}
        aria-describedby={tooltipId}
        className={BUTTON_CLASS}
      >
        {icon ? (
          <svg className="size-3.5" viewBox="0 0 20 20" fill="none" aria-hidden>
            <path
              d="M10 3v9m0 0l-3.5-3.5M10 12l3.5-3.5M4 15.5h12"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : null}
        {busy === report ? busyLabel : label}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className="pointer-events-none invisible absolute left-0 top-full z-50 mt-2 w-72 rounded-md border border-cyan-300/25 bg-[#020617]/95 px-3 py-2 text-[11px] font-normal leading-snug text-slate-200 opacity-0 shadow-lg shadow-black/50 transition-opacity duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        {description}
      </span>
    </span>
  );
}

type MenuExport = {
  report: OrgChartExportReport;
  label: string;
  busyLabel: string;
};

/**
 * Botón «⋯» con las descargas secundarias (Excel y HTML) para despejar la
 * barra. Se cierra con Escape, al hacer clic fuera o al elegir una opción;
 * las flechas recorren las opciones.
 */
function MoreExportsMenu({
  items,
  busy,
  onSelect,
}: {
  items: MenuExport[];
  busy: OrgChartExportReport | null;
  onSelect: (report: OrgChartExportReport) => void;
}) {
  // Posición fija calculada al abrir: el menú no se sale de la pantalla en
  // celular, donde el botón puede quedar a mitad de fila.
  const [placement, setPlacement] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const open = placement !== null;
  const setOpen = (next: boolean) => {
    if (!next) {
      setPlacement(null);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const margin = 12;
    const width = Math.min(320, window.innerWidth - margin * 2);
    const left = Math.max(
      margin,
      Math.min(rect.left, window.innerWidth - width - margin),
    );
    setPlacement({ top: rect.bottom + 8, left, width });
  };
  const rootRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[0]?.focus();
    // Captura: el lienzo del mapa (d3) detiene la propagación del puntero.
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onResize = () => setPlacement(null);
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  if (items.length === 0) return null;

  const busyItem = items.find((item) => item.report === busy);

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const buttons = itemRefs.current.filter(
      (b): b is HTMLButtonElement => b !== null,
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      buttons[(index + 1) % buttons.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      buttons[(index - 1 + buttons.length) % buttons.length]?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <span ref={rootRef} className="relative inline-flex" onKeyDown={onMenuKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        disabled={busy !== null}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Más opciones de descarga (Excel y HTML)"
        title="Más opciones de descarga"
        className={`${BUTTON_CLASS} ${open ? "border-cyan-300/45 bg-cyan-900/40" : ""}`}
      >
        <svg className="size-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
          <circle cx="4.5" cy="10" r="1.6" />
          <circle cx="10" cy="10" r="1.6" />
          <circle cx="15.5" cy="10" r="1.6" />
        </svg>
        {busyItem ? busyItem.busyLabel : null}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Más opciones de descarga"
          style={placement ?? undefined}
          className="fixed z-50 overflow-hidden rounded-md border border-cyan-300/25 bg-[#020617]/95 py-1 shadow-lg shadow-black/50 backdrop-blur-xl"
        >
          {items.map((item, i) => (
            <button
              key={item.report}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSelect(item.report);
              }}
              className="flex w-full items-start gap-2 px-3 py-2 text-left transition hover:bg-cyan-900/35 focus-visible:bg-cyan-900/35 focus-visible:outline-none"
            >
              <svg className="mt-0.5 size-3.5 shrink-0 text-cyan-200" viewBox="0 0 20 20" fill="none" aria-hidden>
                <path
                  d="M10 3v9m0 0l-3.5-3.5M10 12l3.5-3.5M4 15.5h12"
                  stroke="currentColor"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="min-w-0">
                <span className="block font-medium text-cyan-100">{item.label}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-300">
                  {EXPORT_DESCRIPTION[item.report]}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
}

/**
 * Descargas del organigrama activo. Cada botón aparece solo si la sesión
 * tiene su permiso (ORG_DIRECTORY_EXPORT_HTML / _XLS / _PDF).
 * La autorización real la hace el backend en cada descarga: si responde 403
 * (permiso revocado con JWT vigente) se consultan los permisos vigentes y se
 * actualiza la sesión guardada.
 */
export function OrgChartDirectoryExportBar() {
  const [access, setAccess] = useState<DirectoryExportAccess>(() =>
    getDirectoryExportAccess(getAuthUser()),
  );
  const [busy, setBusy] = useState<OrgChartExportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Guardia síncrona: un doble clic antes de que React deshabilite los
  // botones no debe lanzar dos descargas (el PDF tarda varios segundos).
  const inFlight = useRef(false);

  // Los permisos del JWT se fijan al iniciar sesión. Al montar se consultan
  // los vigentes (BD) para mostrar concesiones/revocaciones posteriores sin
  // reiniciar sesión. Si la consulta falla se conserva lo de la sesión.
  useEffect(() => {
    let cancelled = false;
    void fetchCurrentDirectoryExportAccess(fetchDirectoryExportPermissions).then(
      (fresh) => {
        if (cancelled || !fresh) return;
        setAccess((current) =>
          sameDirectoryExportAccess(current, fresh) ? current : fresh,
        );
        const user = getAuthUser();
        if (
          user &&
          !sameDirectoryExportAccess(getDirectoryExportAccess(user), fresh)
        ) {
          updateAuthUserPermissions(
            withDirectoryExportAccess(user.permissions, fresh),
          );
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  // Sin permisos no hay acciones; el mensaje de un rechazo reciente sí se
  // mantiene visible para explicar por qué desaparecieron los botones.
  if (!hasAnyDirectoryExport(access) && !error) return null;

  const handleForbidden = async (format: DirectoryExportFormat) => {
    const next = await resyncDirectoryExportAccess(
      format,
      access,
      fetchDirectoryExportPermissions,
    );
    setAccess(next);
    const user = getAuthUser();
    if (user) {
      updateAuthUserPermissions(
        withDirectoryExportAccess(user.permissions, next),
      );
    }
    setError(
      `Acceso denegado: ya no tienes permiso para descargar ${FORMAT_LABEL[format]}.`,
    );
  };

  const runDownload = async (
    report: OrgChartExportReport,
    action: () => Promise<void>,
    fallback: string,
  ) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setBusy(report);
    try {
      await action();
    } catch (err) {
      if (err instanceof DirectoryExportForbiddenError) {
        await handleForbidden(err.format);
      } else {
        setError(err instanceof Error ? err.message : fallback);
      }
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const secondaryExports: MenuExport[] = [
    ...(access.xls
      ? [{ report: "xls" as const, label: "Descargar Excel", busyLabel: "Generando Excel…" }]
      : []),
    ...(access.html
      ? [{ report: "html" as const, label: "Descargar HTML", busyLabel: "Generando HTML…" }]
      : []),
  ];

  return (
    <div
      className="flex flex-wrap items-center gap-2 border-b border-cyan-300/10 bg-[#020617]/70 px-3 py-2 text-xs sm:px-4 lg:px-6"
      aria-label="Descarga del organigrama activo"
    >
      <span className="font-medium text-slate-200">Directorio activo</span>
      {access.pdf ? (
        <ExportButton
          report="pdf"
          label="Descargar PDF administrativo"
          busyLabel="Generando PDF administrativo…"
          busy={busy}
          description={EXPORT_DESCRIPTION.pdf}
          icon
          onClick={() =>
            void runDownload(
              "pdf",
              downloadOrgChartPdf,
              "No se pudo descargar el PDF administrativo.",
            )
          }
        />
      ) : null}
      {access.pdf ? (
        <ExportButton
          report="pdfDocentes"
          label="Descargar PDF de docentes"
          busyLabel="Generando PDF de docentes…"
          busy={busy}
          description={EXPORT_DESCRIPTION.pdfDocentes}
          onClick={() =>
            void runDownload(
              "pdfDocentes",
              downloadOrgChartTeachersPdf,
              "No se pudo descargar el PDF de docentes.",
            )
          }
        />
      ) : null}
      <MoreExportsMenu
        busy={busy}
        items={secondaryExports}
        onSelect={(report) =>
          void (report === "html"
            ? runDownload("html", downloadOrgChartHtml, "No se pudo descargar el HTML.")
            : runDownload(
                "xls",
                downloadOrgChartDirectoryExcel,
                "No se pudo descargar el Excel.",
              ))
        }
      />
      {error ? (
        <span role="alert" className="text-rose-300">
          {error}
        </span>
      ) : null}
    </div>
  );
}
