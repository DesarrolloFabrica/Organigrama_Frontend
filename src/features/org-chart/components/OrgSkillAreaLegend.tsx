import { useId, useState } from "react";
import { ORG_SKILL_AREAS } from "../utils/orgSkillAreas";
import { OrgSkillAreaMark } from "./OrgSkillAreaMark";

/**
 * Botón «Colores por área» y su leyenda: qué color y forma representa cada
 * área y qué dominios MC1 incluye. Las áreas de los criterios elegidos se
 * marcan como «en uso».
 */
export function OrgSkillAreaLegend({ activeAreaIds }: { activeAreaIds: ReadonlySet<string> }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="mt-3">
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-md border border-white/10 px-2.5 py-1.5 text-[12px] text-slate-300 transition hover:border-white/20 hover:bg-white/5 hover:text-white"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="flex items-center gap-0.5" aria-hidden>
          {ORG_SKILL_AREAS.slice(0, 3).map((a) => (
            <OrgSkillAreaMark key={a.id} area={a} size={9} />
          ))}
        </span>
        {open ? "Ocultar colores por área" : "Colores por área"}
      </button>
      {open ? (
        <ul
          id={panelId}
          className="mt-2 space-y-2 rounded-lg border border-white/5 bg-white/[0.03] p-3"
          aria-label="Colores por área"
        >
          {ORG_SKILL_AREAS.map((area) => {
            const active = activeAreaIds.has(area.id);
            return (
              <li key={area.id} className="flex items-start gap-2.5" data-skill-area-legend={area.id}>
                <OrgSkillAreaMark area={area} size={14} className="mt-0.5" />
                <span className="min-w-0">
                  <span className="flex items-baseline gap-2 text-[13px] font-medium text-slate-100">
                    {area.label}
                    {active ? (
                      <span className="rounded-full bg-white/10 px-1.5 py-px text-[10px] font-normal text-slate-300">
                        en uso
                      </span>
                    ) : null}
                  </span>
                  <span className="block text-[11.5px] leading-snug text-slate-400">
                    {area.domains.map((d) => d.label).join(" · ")}
                  </span>
                </span>
              </li>
            );
          })}
          <li className="pt-1 text-[11px] leading-snug text-slate-500">
            El color agrupa los dominios de MC1; no cambia qué se busca. Las
            búsquedas generales («Todas las skills con…») pueden cruzar varias
            áreas y van en gris azulado.
          </li>
        </ul>
      ) : null}
    </div>
  );
}
