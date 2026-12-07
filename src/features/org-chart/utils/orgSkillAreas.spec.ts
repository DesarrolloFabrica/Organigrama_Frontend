import { describe, expect, it } from "vitest";
import {
  ORG_SKILL_AREAS,
  ORG_SKILL_AREA_OTHER,
  skillAreaChipStyle,
  skillAreaForDomain,
} from "./orgSkillAreas";

/** Los 14 dominios del catálogo MC1 (`mc1-professional-fields-v2.json`). */
const MC1_DOMAINS = [
  "VISUAL_DESIGN",
  "EDUCATION",
  "AUDIOVISUAL_PRODUCTION",
  "SOFTWARE_ENGINEERING",
  "DATA_ANALYTICS",
  "IT_SYSTEMS",
  "DIGITAL_MARKETING",
  "COMMUNICATIONS",
  "ACADEMIC_RESEARCH",
  "PROJECT_PROGRAM_MGMT",
  "PEOPLE_HR",
  "FINANCE_ADMIN",
  "CUSTOMER_SUCCESS",
  "LEGAL",
];

describe("áreas de color del buscador de skills", () => {
  it("cada dominio MC1 pertenece a exactamente un área", () => {
    const listed = ORG_SKILL_AREAS.flatMap((a) => a.domains.map((d) => d.code));
    expect([...listed].sort()).toEqual([...MC1_DOMAINS].sort());
    for (const code of MC1_DOMAINS) {
      expect(skillAreaForDomain(code)).not.toBe(ORG_SKILL_AREA_OTHER);
    }
  });

  it("los ejemplos del director caen en áreas distintas", () => {
    expect(skillAreaForDomain("SOFTWARE_ENGINEERING").id).toBe("software");
    expect(skillAreaForDomain("EDUCATION").id).toBe("educacion");
    expect(skillAreaForDomain("VISUAL_DESIGN").id).toBe("diseno");
    expect(skillAreaForDomain("DATA_ANALYTICS").id).toBe("datos");
  });

  it("un dominio desconocido o ausente queda en el área neutra", () => {
    expect(skillAreaForDomain("NUEVO_DOMINIO")).toBe(ORG_SKILL_AREA_OTHER);
    expect(skillAreaForDomain(null)).toBe(ORG_SKILL_AREA_OTHER);
  });

  it("colores y formas no se repiten (el color nunca va solo)", () => {
    const all = [...ORG_SKILL_AREAS, ORG_SKILL_AREA_OTHER];
    expect(new Set(all.map((a) => a.color)).size).toBe(all.length);
    expect(new Set(all.map((a) => a.shape)).size).toBe(all.length);
    expect(new Set(all.map((a) => a.id)).size).toBe(all.length);
  });

  it("el chip usa el color del área en borde, fondo y franja", () => {
    const area = skillAreaForDomain("EDUCATION");
    expect(skillAreaChipStyle(area)).toEqual({
      borderColor: `${area.color}66`,
      backgroundColor: `${area.color}1a`,
      boxShadow: `inset 3px 0 0 ${area.color}`,
    });
  });
});
