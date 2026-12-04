# Localizar personas dentro del árbol (fase 1 del buscador de skills)

La documentación completa vive en el backend: `docs/LOCALIZACION-PERSONAS-ARBOL.md` de la rama `feat/localizar-persona-arbol-20261204`. Allí están la arquitectura, el contrato de API, las pruebas, los riesgos, el entorno QA y la fase 2. Este archivo resume la parte del frontend.

Rama: `feat/localizar-persona-arbol-20261204`, creada desde `b3d2927` (producción). Sin `push`.

## Flujo

1. El buscador de personas (`OrgChartSearchPanel`, sin cambios) llama a `onSelectSearchHit`. En `/org` y `/org/team/:id` ese callback es `useOrgPersonLocator().locatePerson`.
2. La ficha se abre de inmediato con la selección de la página.
3. `GET /api/org-chart/person/:id/locations` se pide por React Query. La clave es `org-person-locations` (60 s) y se invalida con el token de cambios.
4. Según la respuesta:
   - **1 posición:** se revela.
   - **Varias:** `OrgPersonLocatorPanel` muestra un selector con la coordinación y los jefes intermedios.
   - **Ninguna:** aviso no bloqueante.
5. Revelar:
   - si la ruta pasa por el lienzo actual, `revealRequest` va a `OrgMapView` o a `TeamScrollListView`;
   - si no, o si el lienzo responde `teamPage`, se navega a `/org` o a la página de equipo del jefe directo con `orgRevealFocus` en el estado, que la página destino consume una sola vez.
6. Con el resultado `shown` se vuelve a seleccionar con la rama ya cargada, para que la identidad visual sea la del nodo. El anillo dura 3,2 s.

## Piezas reutilizables para la fase 2

- `utils/orgTreeReveal.ts`: funciones puras con pruebas en `orgTreeReveal.spec.ts`.
  - `planCanvasReveal`, `planListReveal`, `planRevealNavigation` y `buildRevealBreadcrumb`;
  - `findCanvasStepIndex`, `freeAreaAvoiding` y `readOrgRevealFocus`.
- `hooks/useOrgPersonLocator.ts`: `locatePerson(personId)` y `chooseLocation(location)`. Cualquier lista de resultados, como la de skills, puede usarlo para «ir a» una persona.
- `context/OrgRevealHighlightContext.ts`: hoy guarda una clave; en la fase 2 se generaliza a un conjunto para el resaltado múltiple.
- Atributos `data-org-node-key` y `data-reveal-highlight` en `OrgMapNode`, `OrgMapTeamMemberMiniCard` y el líder de `TeamScrollListView`.

## Estética

No hay rediseño:

- se conservan colores, iconos de coordinación, fotos, tarjetas, el panel de detalle, los controles y la distribución de las vacantes de Orbit;
- el resaltado es un anillo blanco neutro: por fuera en las mini tarjetas y por dentro en las tarjetas holográficas, cuyo `clip-path` recortaría un anillo exterior;
- son dos pulsos suaves, sin animación con `prefers-reduced-motion`;
- la cámara usa la duración y el zoom legible del mapa (`CAMERA_DURATION_MS`, `planOrbitBlockFocus`) y centra la tarjeta en la zona que dejan libre el resumen y la ficha.

## Pruebas

```bash
npm test                        # vitest: incluye orgTreeReveal.spec.ts
npx tsc -b && npx vite build
SMOKE_FRONTEND_URL=http://localhost:5187 SMOKE_API_BASE_URL=http://localhost:3063 \
  npx playwright test e2e/localizar-persona-arbol.spec.ts   # solo contra QA aislado
```
