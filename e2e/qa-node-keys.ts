/**
 * Claves de nodo de la base QA, leídas de la API en vez de fijarlas.
 *
 * La clave de una tarjeta es `persona::idRelación`, y los ids de
 * `org_visual_relation` son autogenerados: cambian cada vez que se rearma la
 * base QA con los seeds. Las pruebas piden aquí la clave o el `relationId` de
 * una persona (y de su jefe si tiene varias posiciones) a
 * `GET /api/org-chart/person/:id/locations`, con el mismo plan que el mapa
 * principal (`scopeVersionId=none`).
 */
import { expect } from "@playwright/test";

type Location = {
  nodeKey: string;
  relationId: string;
  parentPersonId: string | null;
};

export type QaNodeKeys = {
  /** Clave de la tarjeta de `personId` (bajo `parentPersonId` si tiene varias posiciones). */
  node(personId: string, parentPersonId?: string): Promise<string>;
  /** `relationId` de esa posición, el que va en `/org/team/:id?relationId=`. */
  relation(personId: string, parentPersonId?: string): Promise<string>;
};

export function qaNodeKeys(api: string, email: string): QaNodeKeys {
  let token: Promise<string> | null = null;
  const cache = new Map<string, Promise<Location[]>>();

  const accessToken = () =>
    (token ??= (async () => {
      const res = await fetch(`${api}/api/auth/dev-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      expect(res.ok, "dev-login de la base QA").toBe(true);
      return ((await res.json()) as { accessToken: string }).accessToken;
    })());

  const locations = (personId: string) => {
    let pending = cache.get(personId);
    if (!pending) {
      pending = (async () => {
        const res = await fetch(
          `${api}/api/org-chart/person/${personId}/locations?scopeVersionId=none`,
          { headers: { Authorization: `Bearer ${await accessToken()}` } },
        );
        expect(res.ok, `ubicaciones de ${personId} en la base QA`).toBe(true);
        return ((await res.json()) as { locations: Location[] }).locations;
      })();
      cache.set(personId, pending);
    }
    return pending;
  };

  const find = async (personId: string, parentPersonId?: string) => {
    const all = await locations(personId);
    const matches = parentPersonId
      ? all.filter((l) => l.parentPersonId === parentPersonId)
      : all;
    if (matches.length !== 1) {
      throw new Error(
        `La base QA tiene ${matches.length} posiciones de ${personId}` +
          (parentPersonId ? ` bajo ${parentPersonId}` : "") +
          "; indique el jefe o revise los seeds.",
      );
    }
    return matches[0]!;
  };

  return {
    node: async (personId, parentPersonId) => (await find(personId, parentPersonId)).nodeKey,
    relation: async (personId, parentPersonId) =>
      (await find(personId, parentPersonId)).relationId,
  };
}
