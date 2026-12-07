# Buscador de skills en el árbol (fase 2 del buscador de skills)

Estado (fase 7A, 6-dic-2026): **integrado en local sobre la producción con PDF**, sin desplegar y sin *push*.
- El PDF se publicó el 6-dic-2026 (frontend `c5409a6` al 100 %).
- La rama `integracion/pdf-skills-20261206` parte de `c5409a6ba87b8889777d83f4e660e30916a939f6` e incorpora por `cherry-pick -x` los 7 commits del buscador. No hubo conflictos.
- Detalle, pruebas, comparación del PDF, despliegue al 0 % y reversión en `docs/INTEGRACION-PDF-SKILLS-20261206.md`, igual en el backend.
- La rama original `feat/localizar-persona-arbol-20261204` no se modificó.
- **La validación con la sesión institucional sigue pendiente.**

Estado anterior (fase 6, 4-dic-2026): respaldado en GitHub en la rama propia, sin despliegue y sin integración con el PDF.

Documentación del backend, en la misma rama:
- `docs/BUSCADOR-SKILLS-ARBOL.md`: contratos, reglas, permisos, conteo y la restricción de no desplegar desde una base antigua.
- `docs/BUSCADOR-SKILLS-EXPEDIENTE.md`: el expediente completo. Incluye la auditoría, la validación con datos reales, el rendimiento, las deudas, la integración tras el PDF, la regresión y el *rollback*.

## No desplegar desde una base antigua

Antes de desplegar, la rama debe contener el frontend que sirve el 100 % en producción. Al iniciar esta fase era `b3d2927`, y si entre tanto se despliega el PDF, será `c5409a6` o la que corresponda.

Desplegar esta rama tal como está **retiraría el PDF**. Hay que integrarlo antes, con autorización. Ver el §0 del documento del backend.

Commits exclusivos (rama `feat/localizar-persona-arbol-20261204`, sobre `b3d2927`):
- fase 1: `223fab2`;
- fase 2: `fc44665`;
- fase 5, tooltip de etiquetas truncadas: `3fa8e08`;
- fase 5, documentación: `32960f9`;
- restricción de integración con el PDF: `73162ba`;
- fase 6, puente con el explorador: `b66cae6`;
- fase 6, documentación: el commit siguiente a `b66cae6`.

## Restricción de integración (4-dic-2026; cumplida el 6-dic-2026)

> **Histórico.** El PDF ya está publicado (backend `b710a70-final` y frontend `c5409a6`, 6-dic-2026). La integración se hizo en `integracion/pdf-skills-20261206` (ver `docs/INTEGRACION-PDF-SKILLS-20261206.md`). Lo que sigue documenta la regla de entonces.

El exportador PDF se desarrollaba en otra sesión y **se desplegaba primero**. Los dos desarrollos parten de `b3d2927` (frontend) y `06ecd19` (backend).

Mientras tanto, el buscador:
- avanza solo en local y en QA;
- no integra el PDF;
- no despliega ni toca producción, las ramas o worktrees del PDF ni `main`;
- registra cada cambio en un commit independiente, respaldado en su rama.

Cuando el PDF esté desplegado:
1. El usuario entregará los SHA definitivos.
2. Se creará una rama de integración nueva desde ellos.
3. Se incorporarán solo los commits de `git log --reverse b3d2927..origin/feat/localizar-persona-arbol-20261204`.
4. Antes de desplegar se ejecutará la regresión de las dos funcionalidades y de las anteriores.

**Único archivo compartido con el PDF:** `services/orgChartService.ts`.
- El PDF añade el formato `pdf` y los mensajes de los 503.
- El buscador añade `OrgChartHttpError` y 3 llamadas.
- No hay conflicto textual (`merge-tree`).
- La descarga del PDF usa su propio `fetch` (`requestOrgChartExport`), no `getJson`, así que el cambio de tipo de error no le afecta. Lo verifiqué sobre `c5409a6`.

Detalle en el backend: `docs/BUSCADOR-SKILLS-EXPEDIENTE.md` §11 y `docs/CONTINUIDAD-ORGANIGRAMA.md`.

## Flujo

1. **«Buscar skill…»**, junto a «Buscar persona…».
   - Desde 2 caracteres, con 250 ms de espera, consulta `competency-tree-skills`.
   - Las sugerencias muestran el contexto («Especialidad · Dominio»), el número de personas y la etiqueta «mismo nombre en otra especialidad».
   - Si el nombre de una skill no cabe, se corta con «…» y muestra el nombre completo como tooltip.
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
7. **Puente con el explorador de competencias (fase 6)**:
   - **Explorador → árbol, la consulta.** «Ver en el árbol» en la barra de consulta activa.
     - Traduce los criterios al filtro del árbol, que los sustituye con la acción `replace`, y abre `/org` con las marcas y contadores.
     - Con skills, las pasa como claves `DOMINIO|ESPECIALIDAD|skill` del mismo contexto; sin skills, como filtro avanzado.
     - Se deshabilita, con una explicación en `title`, mientras carga, con 0 resultados o con más de 12 skills.
   - **Explorador → árbol, una persona.** «Ubicar en el árbol» en cada tarjeta.
     - Navega a `/org` con la petición `orgLocatePerson` en el estado de la ruta.
     - El localizador de la fase 1 la consume una sola vez por entrada del historial y sigue el mismo flujo que el buscador de personas: ficha, selector de posiciones, salto al equipo del jefe y avisos.
   - **Árbol → explorador.** «Abrir esta consulta en el explorador →» en el panel.
     - Solo aparece si la consulta cabe en un único contexto: todas las skills de una especialidad, y un filtro avanzado ausente o igual a ese contexto. Si no, no se ofrece, porque el explorador no podría expresarla.
     - La URL se construye con `writeCompetencyPeopleQuery` del propio explorador.
   - **Reglas.** No cambian: el puente solo traduce criterios (`utils/orgSkillExplorerBridge.ts`).
     - Con un único contexto, el árbol y el explorador devuelven las mismas personas, como se verificó con datos reales en la fase 4.
     - Cada usuario conserva su universo autorizado: la E2E con un coordinador lo comprueba.

## Búsqueda general: términos, especialidades y dominios (7-dic-2026)

Pensada para el director, que busca perfiles con palabras generales («IA», «desarrollo», «diseño ux/ui», «educación»). Las reglas y el contrato están en el backend (`docs/BUSCADOR-SKILLS-ARBOL.md` §3 y §4, reglas 4b–4d).

**Desplegable** (`OrgSkillSearchField.tsx`, lista «Sugerencias de skills»), en tres secciones:
1. **«Buscar en todas las skills»** (✱): «Todas las skills con «texto»», con cuántas skills cubre y cuántas personas. Solo aparece si el texto coincide con 2 o más skills. Va primero, así que **Enter** lo elige.
2. **«Especialidades y dominios»** (◇): hasta 5, con su número de personas.
3. **«Skills»** (◆): como antes. Si la coincidencia no es obvia, una línea explica el motivo: «por «inteligencia artificial»», «por su especialidad», «por su dominio» o «por su código» (`describeSkillMatch`).

**Panel.**
- Chips de contexto (`data-skill-context`) y de término (`data-skill-term`). El chip de término se despliega con las skills que cubre (hasta 30 y «y N más»).
- Con más de un criterio: «Se muestran personas que cumplen todos los criterios a la vez.»
- En la lista, cada persona indica qué skill del término tiene (««documentacion»: Documentación técnica QA»; con varias, «y N más»).
- Nota: «Los docentes aún no tienen perfil de competencias.»

**Estado.** `OrgSkillFilterState` suma `contexts[]` y `terms[]`. Skills, contextos y términos comparten el tope de 12. Se guardan en la misma clave `organigrama.skillFilter.v1`; un valor guardado con el formato anterior se sigue leyendo.

**Puente con el explorador.** Un único contexto sin términos se abre en el explorador como filtro avanzado. Con términos, o con más de un contexto, no se ofrece.

## Identidad visual: colores por área (7-dic-2026)

Pedido del usuario: que cada skill elegida no aparezca siempre en amarillo, sino con el color de su área, con un botón que explique los colores, y un panel más grande.

**Áreas** (`utils/orgSkillAreas.ts`). Los 14 dominios MC1 se agrupan en 6 áreas, cada una con color y forma propios:

| Área | Color | Forma | Dominios MC1 |
|---|---|---|---|
| Software y sistemas | `#3072d0` | cuadrado | Ingeniería de software, Sistemas y operaciones de TI |
| Datos y analítica | `#26afb6` | triángulo | Datos y analítica |
| Diseño y audiovisual | `#db4781` | círculo | Diseño visual, Producción audiovisual |
| Comunicación y marketing | `#e27d36` | rombo | Comunicación institucional y periodística, Marketing digital |
| Educación e investigación | `#279936` | hexágono | Educación, Investigación académica |
| Gestión y organización | `#ad80dd` | pentágono | Gestión de proyectos y programas, Personas y talento, Administración y finanzas operativas, Relación con usuario/cliente, Práctica jurídica |
| Otro dominio (no catalogado) | `#8b95a7` | guion | — |

- **Por qué 6 y no 14.** Con 14 tonos en pantalla a la vez no se distinguen, ni con visión normal. La paleta se validó con el validador de la guía de visualización sobre la superficie del panel (`#0b1224`, modo oscuro, todos los pares): luminosidad, croma, contraste ≥ 3:1 y ΔE ≥ 15 con visión normal entre cualquier par.
- **El color nunca va solo.** Con daltonismo, 6 tonos simultáneos no se pueden separar todos (verde y naranja colisionan en protanopía). Por eso cada chip escribe el dominio y lleva la forma de su área.
- **Colores reservados.** Se evitan el ámbar (marca «◆ Coincide» del árbol e identidad del panel) y el rojo (avisos).
- **«IA» no es un dominio MC1.** Sus skills están en varios dominios (por ejemplo, «Automatización e Integración de IA…» es de Diseño visual) y toman el color de ese dominio. El chip de un término («Todas las skills con…») es neutro, gris azulado, porque puede cruzar áreas; al desplegarlo, cada skill muestra la forma de su área.
- Es solo una agrupación visual: no cambia qué se busca ni crea equivalencias.

**Panel.**
- Ancho 27rem (antes 22rem), texto base 13 px y etiquetas de 14 px (antes 12 y 9,5 px), con más espacio.
- Chips a todo el ancho, con franja izquierda, borde y fondo del color de su área y la forma (`OrgSkillAreaMark`). Las especialidades o dominios elegidos como criterio llevan borde punteado y el subtítulo «Especialidad completa · Dominio» o «Dominio completo».
- **«Colores por área»** (`OrgSkillAreaLegend`) despliega la leyenda: color, forma, nombre y dominios de cada área, con «en uso» en las de los criterios elegidos.
- El desplegable de sugerencias usa la misma forma y color por área en skills y contextos.

**Pruebas.** `utils/orgSkillAreas.spec.ts` (5): los 14 dominios en exactamente un área, áreas de los ejemplos del director, dominio desconocido neutro, colores y formas sin repetir, estilo del chip. E2E «colores por área…»: `data-skill-area` de los chips y la leyenda con «en uso». Resultado: vitest 298, E2E `localizar-persona-arbol` + `skills-arbol` 47/47.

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
- `components/OrgSkillTruncatedLabel.tsx` (fase 5): pone `title` solo si la etiqueta está truncada
- `utils/orgSkillExplorerBridge.ts` (+ `.spec.ts`, 15 pruebas), fase 6: traducción entre el explorador y el filtro del árbol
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
| `npx vitest run` | Fase 6: 53 archivos y 426 pruebas, todas en verde. Incluye las 14 de `orgSkillFilter.spec.ts` y las 15 de `orgSkillExplorerBridge.spec.ts`. |
| `npx tsc -b` | Sin errores |
| `npx vite build` | Correcto |
| ESLint | Los archivos nuevos no tienen problemas. En los modificados, los 23 errores y 3 avisos (`react-hooks/*`) son los mismos que había en la base `223fab2`; ninguno es nuevo. |
| E2E de la fase 2 (`e2e/skills-arbol.spec.ts`) | 27 en verde en la fase 6: las 23 anteriores, incluida la del tooltip, y 4 del puente con el explorador |
| E2E de la fase 1 (`e2e/localizar-persona-arbol.spec.ts`) | 14 en verde |

**Búsqueda general (7-dic-2026).**
- `npx vitest run src/features/org-chart`: 28 archivos y 293 pruebas en verde; `npx tsc -b` y `npx vite build` correctos; ESLint sin errores nuevos (el de `OrgChartSearchPanel.tsx:77`, `react-hooks/set-state-in-effect`, ya estaba en la base).
- E2E: bloque nuevo «Búsqueda general: términos, especialidades y dominios» (5 pruebas) y pruebas 2 y 3/4 actualizadas (lista «Sugerencias de skills», nota «cumplen todos los criterios a la vez»). Las 7 pasan.
- **Las claves de nodo ya no se fijan en las E2E.** La clave de una tarjeta es `persona::idRelación` y los ids de `org_visual_relation` son autogenerados: al rearmar la base QA con los seeds cambian (900100 quedó en la relación 1; las pruebas esperaban `900100::9`). Con claves fijas, 19 pruebas fallaban, igual con el frontend de producción `c677f63`. Ahora `e2e/qa-node-keys.ts` las lee de `GET /api/org-chart/person/:id/locations` (con `scopeVersionId=none`, como el mapa principal), junto con el `relationId` de las URLs de equipo. Para una persona con varias posiciones hay que indicar el jefe.
- Resultado sobre la base rearmada: `localizar-persona-arbol` y `skills-arbol`, 46 de 46 en verde, en dos corridas seguidas.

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

## Diseño aprobado (fase 4)

El usuario aprobó la cabecera actual con los dos buscadores. **No se rediseña:** se conservan dimensiones, colores, iconos, bordes y distribución.

El único ajuste posterior es el tooltip de la fase 5 (`3fa8e08`):
- Se aplica a las sugerencias del autocompletado y a los chips del panel.
- `OrgSkillTruncatedLabel` mide si el texto no cabe (`scrollWidth > clientWidth`) al montar, al cambiar el texto y al entrar el puntero. Solo entonces añade `title`.
- El texto completo sigue en el DOM, y los botones conservan su `aria-label` con el nombre completo, así que los lectores de pantalla lo leen entero.
- **Límite:** el tooltip nativo no aparece con el foco del teclado.
- No cambia clases, dimensiones ni reglas de búsqueda.

## Validación con datos reales (fase 4)

Se hizo en una instancia local de solo lectura: frontend 5173 → backend 3066 → proxy 5443. El procedimiento está en `_integracion/real-localizacion/README.md`, fuera del repositorio.

- El buscador coincide con el explorador y con conteos SQL independientes en todos los casos.
- Visualmente, con etiquetas de longitud real (hasta 83 caracteres):
  - no hay desbordes en opciones, chips, lista ni panel;
  - la cabecera mide 57 px a 1920, 1280, 1024 y 768 px.
- Rendimiento con 146 coincidencias y 400 ramas: las marcas aparecen en ~0,9 s, y en ~1,5 s con la CPU cuatro veces más lenta.

Las cifras completas están en el expediente del backend, §7.

## Pendiente con la sesión institucional

Estas comprobaciones **no se han hecho**: las hace el usuario en `http://localhost:5173` con su cuenta.

- inicio de sesión real y permisos reales;
- autocompletado y AND con skills reales;
- marcas y contadores en el mapa;
- «Ubicar» y navegación de equipo;
- persistencia y «Limpiar»;
- vacantes de Orbit con filtros activos;
- tooltip;
- cabecera en su resolución.

La lista completa está en el expediente del backend, §9.2.

## Integración, regresión y rollback

**Integración.** Se hará después del despliegue del PDF.
- Crear una rama nueva desde el frontend que esté al 100 % en ese momento.
- Aplicar con *cherry-pick* `223fab2`, `fc44665`, `3fa8e08` y el commit de documentación.
- Archivo compartido con el PDF: `services/orgChartService.ts`.

**Regresión.**
- `npx vitest run`, `npx tsc -b` y `npx vite build`.
- E2E de las fases 1 y 2, las del PDF, `smoke-react-query` y `org-versioning-security` en QA.
- Prueba manual por la URL de la etiqueta al 0 %.

**Rollback.**
- Devolver el tráfico del frontend a la revisión anterior, y después el del backend.
- No hay migraciones.
- El filtro vive en `sessionStorage` (`organigrama.skillFilter.v1`) y una versión anterior lo ignora.

El detalle está en el expediente del backend, §11–§13.

## Fase 6: puente con el explorador

**Archivos modificados**
- `competency-explorer/components/ActiveQueryBar.tsx`: «Ver en el árbol», opcional.
- `CompetencyPersonCard.tsx` y `CompetencyPeopleResults.tsx`: «Ubicar en el árbol», opcional.
- `pages/CompetencyExplorerPage.tsx`: conecta los botones.
- `org-chart/utils/orgSkillFilter.ts`: acción `replace`, que deduplica, aplica el tope y quita una especialidad de otro dominio.
- `utils/orgTreeReveal.ts`: `orgLocatePerson`.
- `hooks/useOrgPersonLocator.ts`: consume esa petición al llegar, en un *microtask*, fuera del ciclo del efecto.
- `components/OrgSkillFilterPanel.tsx`: el enlace al explorador.

**E2E nuevas** (`skills-arbol.spec.ts`, bloque «Puente con el explorador de competencias»):
1. Explorador → árbol con la misma consulta: mismo total, mismas personas y contador de la raíz.
2. Coordinador: mismo total y mismo universo autorizado en el explorador y el árbol.
3. Árbol → explorador: mismo total; el enlace desaparece con skills de dos contextos.
4. «Ubicar en el árbol»: ficha abierta y tarjeta resaltada.

**Sin cambios:** backend, reglas, permisos y el archivo compartido con el PDF (`orgChartService.ts`).
- `merge-tree` contra `c5409a6` sigue sin conflictos.

**Diseño**
- Los botones nuevos usan los estilos existentes del explorador. No cambia nada de la cabecera aprobada.
- Capturas en `_integracion/qa-localizacion/capturas/fase6/`: sin desborde horizontal a 1280 ni a 390 px.

**Pendiente con la sesión institucional:** probar los tres caminos con datos reales en `http://localhost:5173`.
