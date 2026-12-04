import { createContext, useContext } from "react";

/**
 * Clave (`orgMapNodeKey`) de la posición recién localizada por el buscador.
 * Las tarjetas la marcan con `data-reveal-highlight` durante unos segundos;
 * el anillo es aditivo (index.css) y no cambia colores ni identidades.
 * Lo proveen el lienzo (`OrgMapView`) y la lista (`TeamScrollListView`).
 */
export const OrgRevealHighlightContext = createContext<string | null>(null);

export function useOrgRevealHighlightKey(): string | null {
  return useContext(OrgRevealHighlightContext);
}
