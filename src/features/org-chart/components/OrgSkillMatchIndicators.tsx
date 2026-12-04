import { useOrgSkillNodeMarks } from "../context/OrgSkillFilterContext";

type Props = {
  nodeKey: string;
  size?: "sm" | "xs";
  className?: string;
};

/**
 * Indicadores aditivos del filtro de skills en una tarjeta: «Coincide» si el
 * perfil MC1 publicado de esa posición cumple los criterios, y cuántas
 * personas coinciden por debajo (incluye niveles aún no cargados). Sin
 * filtros activos no pinta nada; no sustituye colores, fotos ni insignias.
 */
export function OrgSkillMatchIndicators({ nodeKey, size = "sm", className = "" }: Props) {
  const { active, matched, branchCount } = useOrgSkillNodeMarks(nodeKey);
  if (!active || (!matched && branchCount === 0)) return null;
  return (
    <div
      className={[
        "org-skill-marks pointer-events-none flex flex-wrap items-center justify-center gap-1",
        size === "xs" ? "org-skill-marks--xs" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {matched ? (
        <span
          className="org-skill-chip org-skill-chip--match"
          title="Su perfil MC1 publicado cumple las skills seleccionadas"
        >
          <span aria-hidden>◆</span> Coincide
        </span>
      ) : null}
      {branchCount > 0 ? (
        <span
          className="org-skill-chip org-skill-chip--branch"
          data-skill-branch-count={branchCount}
          title="Personas con coincidencia en su rama, incluidos niveles sin abrir"
          aria-label={
            branchCount === 1
              ? "1 coincidencia de skills en su rama"
              : `${branchCount} coincidencias de skills en su rama`
          }
        >
          {branchCount} en su rama
        </span>
      ) : null}
    </div>
  );
}
