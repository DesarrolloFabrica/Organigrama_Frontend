/**
 * Áreas de color del buscador de skills.
 *
 * Los 14 dominios MC1 se agrupan en 6 áreas, cada una con un color y una
 * forma. Con 14 tonos en pantalla a la vez no se distinguen (ni con visión
 * normal); con 6 sí. La paleta se validó con el validador de la guía de
 * visualización sobre la superficie del panel (`#0b1224`, modo oscuro, todos
 * los pares): banda de luminosidad, croma, contraste ≥ 3:1 y ΔE ≥ 15 con
 * visión normal entre cualquier par.
 *
 * Con daltonismo, 6 tonos simultáneos no pueden separarse todos (verde y
 * naranja colisionan en protanopía). Por eso el color nunca va solo: cada
 * chip escribe el dominio y lleva la forma de su área (`shape`).
 *
 * Se evitan a propósito el ámbar (marca «◆ Coincide» del árbol) y el rojo
 * (avisos y errores). Es solo una agrupación visual: no cambia qué skills se
 * buscan ni crea equivalencias entre dominios.
 */
export type OrgSkillAreaShape =
  | "square"
  | "triangle"
  | "circle"
  | "diamond"
  | "hexagon"
  | "pentagon"
  | "dash";

export type OrgSkillArea = {
  id: string;
  label: string;
  /** Color del área (modo oscuro). El texto nunca usa este color. */
  color: string;
  shape: OrgSkillAreaShape;
  /** Dominios MC1 del área, en el orden en que se listan en la leyenda. */
  domains: ReadonlyArray<{ code: string; label: string }>;
};

export const ORG_SKILL_AREAS: readonly OrgSkillArea[] = [
  {
    id: "software",
    label: "Software y sistemas",
    color: "#3072d0",
    shape: "square",
    domains: [
      { code: "SOFTWARE_ENGINEERING", label: "Ingeniería de software" },
      { code: "IT_SYSTEMS", label: "Sistemas y operaciones de TI" },
    ],
  },
  {
    id: "datos",
    label: "Datos y analítica",
    color: "#26afb6",
    shape: "triangle",
    domains: [{ code: "DATA_ANALYTICS", label: "Datos y analítica" }],
  },
  {
    id: "diseno",
    label: "Diseño y audiovisual",
    color: "#db4781",
    shape: "circle",
    domains: [
      { code: "VISUAL_DESIGN", label: "Diseño visual" },
      { code: "AUDIOVISUAL_PRODUCTION", label: "Producción audiovisual" },
    ],
  },
  {
    id: "comunicacion",
    label: "Comunicación y marketing",
    color: "#e27d36",
    shape: "diamond",
    domains: [
      { code: "COMMUNICATIONS", label: "Comunicación institucional y periodística" },
      { code: "DIGITAL_MARKETING", label: "Marketing digital" },
    ],
  },
  {
    id: "educacion",
    label: "Educación e investigación",
    color: "#279936",
    shape: "hexagon",
    domains: [
      { code: "EDUCATION", label: "Educación" },
      { code: "ACADEMIC_RESEARCH", label: "Investigación académica" },
    ],
  },
  {
    id: "gestion",
    label: "Gestión y organización",
    color: "#ad80dd",
    shape: "pentagon",
    domains: [
      { code: "PROJECT_PROGRAM_MGMT", label: "Gestión de proyectos y programas" },
      { code: "PEOPLE_HR", label: "Personas y talento" },
      { code: "FINANCE_ADMIN", label: "Administración y finanzas operativas" },
      { code: "CUSTOMER_SUCCESS", label: "Relación con usuario/cliente" },
      { code: "LEGAL", label: "Práctica jurídica" },
    ],
  },
];

/** Dominio que no está en el catálogo conocido (nuevo en MC1): neutro. */
export const ORG_SKILL_AREA_OTHER: OrgSkillArea = {
  id: "otro",
  label: "Otro dominio",
  color: "#8b95a7",
  shape: "dash",
  domains: [],
};

const AREA_BY_DOMAIN = new Map(
  ORG_SKILL_AREAS.flatMap((area) => area.domains.map((d) => [d.code, area] as const)),
);

export function skillAreaForDomain(domainCode: string | null | undefined): OrgSkillArea {
  return (domainCode && AREA_BY_DOMAIN.get(domainCode)) || ORG_SKILL_AREA_OTHER;
}

/**
 * Estilo del chip de un área: borde y fondo tenues del color y una franja
 * izquierda sólida. El texto conserva los colores de texto del panel.
 */
export function skillAreaChipStyle(area: OrgSkillArea): {
  borderColor: string;
  backgroundColor: string;
  boxShadow: string;
} {
  return {
    borderColor: `${area.color}66`,
    backgroundColor: `${area.color}1a`,
    boxShadow: `inset 3px 0 0 ${area.color}`,
  };
}
