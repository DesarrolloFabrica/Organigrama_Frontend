# Buscador de skills en el árbol (fase 2 del buscador de skills)

Estado: **solo local/QA**. Sin *push*, sin despliegue y sin integración con el PDF.

El documento completo, con contratos, reglas, permisos, conteo, estado de producción y la restricción de no desplegar desde una base antigua, está en el backend: `docs/BUSCADOR-SKILLS-ARBOL.md`.

## No desplegar desde una base antigua

Antes de desplegar, la rama debe contener el frontend que sirve el 100 % en producción. Al iniciar esta fase era `b3d2927`, y si entre tanto se despliega el PDF, será `c5409a6` o la que corresponda.

Desplegar esta rama tal como está **retiraría el PDF**. Hay que integrarlo antes, con autorización. Ver el §0 del documento del backend.

Commits exclusivos (rama `feat/localizar-persona-arbol-20261204`):
- fase 1: `223fab2`;
- fase 2: el commit siguiente.

## Flujo

1. **«Buscar skill…»**, junto a «Buscar persona…».
   - Desde 2 caracteres, con 250 ms de espera, consulta `competency-tree-skills`.
   - Las sugerencias muestran el contexto («Especialidad · Dominio»), el número de personas y la etiqueta «mismo nombre en otra especialidad».
   - Se maneja con el teclado: ↑, ↓, Enter y Escape.
   - **Por debajo de `xl` (1280 px)** el campo se reduce a un botón ◆ junto a «Buscar persona». El botón muestra el número de skills activas y abre el campo como ventana flotante bajo la cabecera. Escape o un clic fuera la cierran, y al elegir una skill se cierra sola. Así los dos campos no se montan uno sobre otro.
2. **El botón «Filtros»** abre los filtros avanzados opcionales de dominio y especialidad.
3. **Al elegir una skill aparece el panel «Skills en el árbol».** Contiene:
   - los chips, que se quitan uno a uno, y el botón «Limpiar»;
   - la nota de AND;
   - los avisos;
   - el total, los ubicados y los que no tienen posición vigente;
   - la nota de que solo se evaluaron perfiles MC1 publicados.
4. **Árbol.** Muestra el contorno punteado ámbar y el chip «◆ Coincide» en las tarjetas que coinciden, y el chip «N en su rama» en los jefes.
   - No oculta nodos ni expande nada por su cuenta.
5. **«Ver lista por coordinación».** Lista agrupada, 50 por página. «Ubicar» usa `useOrgPersonLocator` de la fase 1.
6. **Con skills activas, «Buscar persona» filtra por nombre Y skills** (`OrgSkillNameResults`). Sin skills, usa el mismo código de siempre.

## Estado y datos

**Estado del filtro.**
- `OrgSkillFilterProvider`, dentro de `OrgChartLayout`, comparte el filtro entre `/org`, las páginas de equipo y el explorador del mapa.
- Se guarda en `sessionStorage` bajo la clave `organigrama.skillFilter.v1`, que se valida al leerla. Sobrevive a la navegación y a recargar la pestaña.
- Al limpiar se borra.

**Dos contextos.**
- `OrgSkillFilterContext` lleva el estado, la consulta y la página.
- `OrgSkillMarksContext` lleva las claves marcadas y los contadores. Cambiar de página no vuelve a pintar las tarjetas.

**Consultas.** Son de React Query (`useOrgSkillTreeQueries.ts`).
- Las claves incluyen la versión y el overlay: al cambiar de versión se vuelve a consultar y no quedan marcas de la anterior.
- Solo se conservan los datos previos mientras no cambien los criterios ni la versión.
- Las respuestas viejas no pisan la última.
- Un 4xx no se reintenta; un 5xx o un error de red se reintentan una vez.

**Estados.** `idle | loading | ready | error | forbidden`. Están expuestos en `data-skill-status`.

**Errores.** `getJson` lanza `OrgChartHttpError` con `status`, con el mismo mensaje que antes.

## Archivos

**Nuevos**
- `types/orgSkillTree.ts`
- `utils/orgSkillFilter.ts` (+ `.spec.ts`)
- `utils/orgSkillQueryErrors.ts`
- `context/OrgSkillFilterContext.ts`, `context/OrgSkillFilterProvider.tsx`
- `hooks/useOrgSkillTreeQueries.ts`
- `components/OrgSkillSearchField.tsx`, `OrgSkillFilterPanel.tsx`, `OrgSkillMatchIndicators.tsx`, `OrgSkillNameResults.tsx`
- `e2e/skills-arbol.spec.ts`

Todos están bajo `src/features/org-chart/`, salvo la especificación E2E.

**Modificados**
- `services/orgChartService.ts`: `OrgChartHttpError` y las dos llamadas.
- `lib/react-query/queryKeys.ts`: claves `org-skill-tree`, dentro de `allOrgData`.
- `layout/OrgChartLayout.tsx`: el proveedor.
- `OrgChartHeader.tsx`:
  - el campo de skills, en la cabecera en línea y en la apilada; en la apilada va en la misma fila que «Buscar persona»;
  - la insignia de contexto pasa de `md` a `xl` para que no se monten los campos;
  - la cuadrícula pasa a `1fr auto auto`.
- `OrgChartSearchPanel.tsx`: el modo nombre Y skills.
- `OrgMapNode.tsx`, `OrgMapTeamMemberMiniCard.tsx` y `TeamScrollListView.tsx`: `data-skill-match` y los chips.
- `OrgMapView.tsx`: el encuadre evita el panel nuevo.
- `pages/OrgChartPage.tsx` y `pages/OrgChartExplorePage.tsx`: el panel.
- `index.css`: el contorno de coincidencia y los chips. Van antes del bloque de revelación de la fase 1, para que el anillo de 3,2 s quede encima.

## Pruebas

| Prueba | Resultado |
|---|---|
| `npx vitest run` | 52 archivos y 411 pruebas, todas en verde. Incluye las 14 de `orgSkillFilter.spec.ts`. |
| `npx tsc -b` | Sin errores |
| `npx vite build` | Correcto |
| ESLint | Los archivos nuevos no tienen problemas. En los modificados, los 23 errores y 3 avisos (`react-hooks/*`) son los mismos que había en la base `223fab2`; ninguno es nuevo. |
| E2E de la fase 2 (`e2e/skills-arbol.spec.ts`) | 22 en verde, incluida la cabecera estrecha |
| E2E de la fase 1 (`e2e/localizar-persona-arbol.spec.ts`) | 14 en verde |

**Cambio en la E2E de la fase 1.** `expectInsideCanvas` ahora espera, hasta 5 s, a que termine la animación de encuadre, en vez de medir una sola vez.
- La prueba 3 fallaba de forma intermitente: 3 de 10 ejecuciones, también con la cabecera original.
- La causa: medía a mitad del movimiento de la cámara, que tarda unos 1,8 s cuando antes se abre un hub.
- Midiendo cada 200 ms, la tarjeta siempre termina encuadrada.
- El criterio de la prueba no cambia.

**Ejecutar `vitest` en Windows.** Hay que lanzarlo desde una ruta con la unidad en mayúscula (`C:\...`). Con `c:\` falla con «Cannot read properties of undefined (reading 'config')».

**Ejecutar las E2E.** Deben correr contra el entorno QA aislado: frontend en 5187, backend en 3063 y base en 5438, con el seed `test/qa/skills-tree` del backend.

```bash
SMOKE_FRONTEND_URL=http://localhost:5187 SMOKE_API_BASE_URL=http://localhost:3063 \
  npx playwright test e2e/skills-arbol.spec.ts e2e/localizar-persona-arbol.spec.ts
```

Las especificaciones se niegan a correr contra 5173, 5174, 3000 o 3001. Con este Chromium local hizo falta una configuración temporal no versionada con `executablePath`; ver la fase 1.

## Límites conocidos

- **Cabecera.**
  - Por debajo de `xl` (1280 px), la insignia de contexto se oculta y el campo de skills pasa a ser el botón ◆.
  - A 768 px el botón resta unos 40 px al logotipo, que queda en 51 px en vez de 91.
  - **Esto ya pasaba antes de esta fase:**
    - a 640 px el logotipo queda con ancho 0;
    - en móvil (390 px) el contenido de la cabecera (131 px) desborda su altura fija (53 px) y la barra de herramientas queda bajo la barra de versión.
  - El panel de skills, flotante, tapa esa fila desbordada.
  - El refinamiento visual definitivo, con una cabecera móvil de altura variable, quedó fuera de esta fase.
- **Panel.**
  - Es flotante y el encuadre del mapa lo evita.
  - En pantallas bajas, la lista abierta tapa parte del lienzo. Se puede contraer.
