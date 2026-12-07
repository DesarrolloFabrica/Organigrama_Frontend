import type { OrgSkillArea } from "../utils/orgSkillAreas";

const SHAPES: Record<OrgSkillArea["shape"], string> = {
  square: "M2 2h8v8H2z",
  triangle: "M6 1.2 11 10.4H1z",
  circle: "M6 1.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z",
  diamond: "M6 .8 11.2 6 6 11.2.8 6z",
  hexagon: "M6 .9l4.5 2.6v5L6 11.1 1.5 8.5v-5z",
  pentagon: "M6 .9l5 3.6-1.9 5.9H2.9L1 4.5z",
  dash: "M1.5 5h9v2h-9z",
};

/**
 * Marca del área de una skill: forma propia rellena con su color. La forma
 * distingue el área aunque el color no se perciba (daltonismo, impresión).
 */
export function OrgSkillAreaMark({
  area,
  size = 12,
  className,
}: {
  area: OrgSkillArea;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      className={["shrink-0", className].filter(Boolean).join(" ")}
      aria-hidden
      data-skill-area={area.id}
    >
      <path d={SHAPES[area.shape]} fill={area.color} />
    </svg>
  );
}
