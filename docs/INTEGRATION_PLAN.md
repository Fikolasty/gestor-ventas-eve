# Plan de integración · rama local ↔ origin/main

Estado: **PLAN — NO ejecutado, NO certificado**. Redactado el 2026-11-26 en solo lectura sobre `Fikolasty/docs-handoff` (`329b2db`) frente a `origin/main` (`47204b5`, v1.0.235). No se ha hecho merge, rebase, pull, checkout, rama, commit ni push. Complementa `docs/INTEGRATION_OVERLAP.md`, que sigue siendo el mapa de archivos.


> **Nota de ejecución (Paso 06).** El plan se ejecutó por pasos en la cadena `Fikolasty/integracion-0N-*` (Pasos 00–06 en local, sin push). D5 quedó así: el build normal sin candidata Omega y `--omega-local` con ella; la vista de diagnóstico de H9 quedó fuera (decisión (c)). Ver [INTEGRATION_DECISIONS.md](INTEGRATION_DECISIONS.md) y [INTEGRATION_PENDING.md](INTEGRATION_PENDING.md). El texto de abajo no se modifica.
Regla de lectura: **[V]** = verificado en este análisis con un comando git sobre los commits citados. **[S]** = supuesto o inferencia que hay que confirmar antes de ejecutar.

---

## 0. Hallazgos que cambian el plan respecto al mapa de solapamiento

| # | Hallazgo | Tipo |
|---|---|---|
| H1 | La base `61ced55` es **artificial**: el snapshot WIP `c61044c` contiene casi todo lo publicado hasta v1.0.235, pero copiado y no fusionado. Por eso merge-tree da 28 conflictos cuando ambos lados añadieron casi lo mismo. Lo que importa es la diferencia directa `origin/main → HEAD`. | [V] (99 archivos idénticos; de las 36 líneas que añadió el commit 235 `89119d2` en `src/mining.js`, 35 ya están en HEAD) |
| H2 | Ningún commit de main está más cerca de HEAD que `47204b5` (130 archivos distintos; el siguiente, 136). | [V] |
| H3 | `AGENTS.md`: HEAD = main **+10 líneas y 0 eliminadas** (OQS, continuidad Plan Omega, preferencia del 2026-11-06). El mapa dice "main añade continuidad hasta 235", pero **no es así**: el AGENTS.md de main termina en "202 LIVE". | [V] |
| H4 | `src/mining.js` cambió en **las dos direcciones**: main tiene funciones que HEAD no tiene (`fleetCompare`, `trainingDuration`, del commit `b83e964` del 2026-11-14), y HEAD eliminó `minSec`, que sí estaba en la base. Elegir un solo lado pierde trabajo. | [V] |
| H5 | `src/mining.js` (HEAD) cambia cómo se obtiene el precio Jita: añade `buyDepth/sellDepth` y otro manejo de `X-Pages`. **Es lógica económica**, no estética. | [V] |
| H6 | `src/i18n/ui.json`: hay 2 claves solo en main (`lunar.fleetBaseline`, `lunar.fleetCompare`), 267 solo en HEAD y **45 claves con texto distinto** (`decision.*`, `freight.unallocated`, `jita.partial*`, `compress.*`, `settings.*`…). | [V] |
| H7 | `src/js/auth/eve-sso.js`: los 3 bloques en conflicto son, del lado HEAD, los de main más llamadas `window.mmOmegaSkills?.(…)`, **más un cambio de comportamiento**: si falta el scope de skills, HEAD no pide las skills por ESI (main siempre las pide). | [V] |
| H8 | `src/js/services/esi.js`: merge-tree lo fusiona solo, pero HEAD reescribe el paginado de órdenes (main: hasta 10 páginas) y `history30`. Que se fusione sin conflicto no significa que el resultado sea correcto. | [V] |
| H9 | `build.py` (HEAD) **mete Plan Omega en el `index.html` de producción por defecto** (`omega-product-view.js`) y añade el modo `--omega-local` → `.qa-previews/omega-local.html` (carpeta ya en `.gitignore`). Main no tocó `build.py` desde la base. | [V] |
| H10 | `src/js/domain/refining.js`: `yieldOf(r)` pasa a `yieldOf(r,profile)`. Si se llama sin `profile`, se comporta como antes. Con un `profile` inválido devuelve `null`. | [V] (código leído). Que ningún llamador reciba `null` sin manejarlo: [S] |
| H11 | Versiones en los workflows: en main, `build-site.yml` dice **1.0.213** y `rebuild-market-moves.yml` dice **1.0.235**. En HEAD, los dos dicen 1.0.211. Además, main añade el test focal `browser_production205…test_composition_and_editing`, que existe en HEAD (`tests/browser_production205.py:76`). | [V] |
| H12 | Publicar es automático: `rebuild-market-moves`, `build-site`, `mining-check` y `versiones` se disparan con **push a `main`**. `mining-check` también corre en `pull_request` a main, solo con permisos de lectura. Subir ramas `integracion/*` no publica nada. | [V] |
| H13 | `tests/*.test.cjs`: 76 en HEAD frente a 56 en main. | [V] |

---

## Decisiones del propietario (26-nov-2026)

| ID | Decisión |
|---|---|
| D1 | A, trasplante por bloques. |
| D2 | dejar la versión de main; incluir los cambios locales de refining.js<br>solo si las pruebas de economía Omega lo requieren y hay regresión<br>del camino sin profile. |
| D3 | aceptar tras revisión independiente. ESI real queda BLOCKED hasta una<br>prueba manual del propietario con login real. |
| D4 | aceptar la lógica local del precio Jita con regresión numérica,<br>conservando las funciones de main (fleetCompare, trainingDuration). |
| D5 | Plan Omega solo con --omega-local. Sin aprobación explícita, no va<br>a producción. |
| D6 | aplazar el commit y la publicación de OQS en la rama de integración<br>hasta entregar el diff para revisión previa. |
| D7 | usar el texto de main, salvo en claves de funciones nuevas de Omega;<br>el agente entrega la lista de claves dudosas para que el propietario<br>decida. |
| D8 | ningún push a main sin orden explícita del propietario. La versión<br>se decide al final. |
| D9 | sí, commit del index.html final en la rama de integración. |
| D10 | revisor independiente: Codex (hilo original del proyecto, solo<br>lectura). Alternativa: chat nuevo de Claude con Opus 5.5, High. |
| D11 | no. |

---

## 1. Estrategia recomendada

### Recomendada — A: "trasplante por bloques" sobre origin/main

Se crea una cadena de ramas desde `origin/main`. Cada rama aplica un bloque temático de la diferencia `origin/main → HEAD`. Por archivo, se usa una de estas cuatro operaciones:

- `git checkout <wip> -- <ruta>` para los archivos que solo existen en local;
- el resultado automático de merge-tree para los 6 archivos que se fusionan solos, revisando el diff;
- edición manual guiada por `git diff origin/main <wip> -- <ruta>` para los archivos que cambiaron en las dos direcciones;
- regenerar `index.html` con `build.py`.

`<wip>` = `329b2db` (o la rama `Fikolasty/docs-handoff`). Esa rama se conserva intacta como referencia: no se borra ni se reescribe.

**Por qué:**
1. Con la base artificial (H1), un `git merge` genera 28 conflictos con marcadores engañosos. Comparar en dos direcciones contra `origin/main` muestra solo el trabajo local real: por ejemplo, AGENTS.md queda en +10/-0 en vez de 1 conflicto sobre +181/+171.
2. Cada bloque se prueba y se revierte por separado. Eso encaja con el gate por riesgo de OQS: bajo/medio/alto, revisión independiente por bloque.
3. Las aprobaciones (§5) quedan cada una en su rama, así que se puede aprobar ESI y rechazar `refining.js` sin deshacer nada más.
4. Revisar cada bloque es leer `git diff integracion/0(N-1)..integracion/0N`: diffs acotados, no uno gigante.

### Alternativa — B: un solo `git merge` de HEAD en una rama desde origin/main

- A favor: conserva en el grafo la relación con `c61044c` y es una sola operación.
- En contra: 28 conflictos resueltos en un único commit de merge. Mezcla economía, ESI/SSO, OQS y CSS. No permite aprobar por partes. Revertir es todo o nada (`git revert -m 1`). Mete en la historia de main un snapshot "NO certificado".
- Si el propietario quiere conservar la relación en el grafo con A, hay una opción que **requiere aprobación**: al final, un `git merge -s ours <wip>` sobre la última rama. No cambia ningún contenido; solo registra la ascendencia. Mi recomendación es no hacerlo y citar `c61044c`/`329b2db` en los mensajes de commit.

---

## 2. Orden de pasos

Convenciones del plan (se ejecutarán solo tras aprobación):
- Todo se hace en un **worktree nuevo** dedicado a la integración, para no tocar `docs-handoff`.
- Cadena de ramas `integracion/00-base` → … → `integracion/09-final`. Cada una se crea desde la punta de la anterior.
- **`index.html` nunca se edita a mano.** En cada paso que toque `src/` se regenera con `python3 build.py 1.0.235` solo para probar, y se devuelve a la versión de main antes de hacer commit (`git restore index.html`). Solo en el paso 9 se hace commit del build con la versión final (D8/D9).
- "Gana HEAD" = contenido de `329b2db`. "Gana main" = contenido de `47204b5`. "Manual" = ambos lados aportan cosas que hay que conservar.

| Paso | Rama | Archivos y quién gana | build.py | Riesgo OQS |
|---|---|---|---|---|
| **0** | `integracion/00-base` | Desde `origin/main`. Antes: `git fetch` y confirmar que `origin/main` sigue en `47204b5`. Si cambió, rehacer `INTEGRATION_OVERLAP.md`. Sin cambios de contenido. Obtener la línea base de las suites. | Sí (línea base) | Bajo |
| **1** | `integracion/01-omega-inerte` | **Gana HEAD (archivos nuevos)**: `src/js/domain/omega-*.js` (15), `src/js/ui/omega-*.js` (3), `tools/mining/omega_*` (15), tests Node `tests/omega-*.test.cjs` y `tests/material-economics.test.cjs`. Si `build.py` no cambia, este código no entra en `index.html` (H9). **Excluidos**: `browser_omega_*`/`test_omega_*` (paso 5), `oqs-governance` (paso 8). | No afecta al build | Bajo |
| **2** | `integracion/02-esi-sso` ⚠ D3 | `src/js/auth/eve-sso.js`: **gana HEAD** en los 3 bloques, porque contiene lo de main (H7), sujeto a D3. `src/js/services/esi.js`: **resultado de merge-tree** (`git show <tree>:src/js/services/esi.js`), revisado línea a línea contra las 8 líneas solo de main (H8). `tests/browser_esi_settings.py`: merge-tree (automático). | Sí | **Alto** |
| **3** | `integracion/03-economia-mineria` ⚠ D2 D4 D7 | `src/mining.js`: **manual**. Partir de HEAD y reincorporar lo de main que falta, como mínimo `fleetCompare`, `trainingDuration` y su UI/paint (`b83e964`, H4); confirmar que quitar `minSec` es intencionado. `src/js/domain/refining.js`: **gana HEAD** si se aprueba D2; si no, **gana main**. `src/js/ui/format.js`: HEAD. `src/js/ui/selling-results.js`, `src/js/ui/refining-view.js`, `src/js/app/refresh.js`: merge-tree. `src/i18n/ui.json`: **manual a nivel de clave**: unión de claves + las 2 de main (H6); las 45 con texto distinto según D7. `src/i18n/en.json`: según D7. Tests en conflicto (unir casos de ambos lados): `mining-price-flow.cjs`, `mining-smoke.cjs`, `mining-types.cjs`, `ice-settings.cjs`. | Sí | **Alto** |
| **4** | `integracion/04-ui-css` | `src/shell.html` (±10), `src/skills.js` (±3), `src/styles/96-mining-guide.css` (+22/-19): **manual**, diff pequeño en las dos direcciones. `src/mining.css`: **gana HEAD** (+43/-0). `src/styles/themes/light-components.css`, `src/skills_preview.html`: HEAD. Tests en conflicto (unir): `browser_theme.py` (+134/-36), `browser_global_brand.py`, `browser_profile208.py`, `browser_select_chevrons.py`, `c5c-plans.test.cjs`, `test_modular_sources.py`, `test_shared_visual_i18n.py`; `browser_c5c_plans.py`: merge-tree. | Sí | Medio |
| **5** | `integracion/05-build-omega` ⚠ D5 | `build.py`: **gana HEAD** si se aprueba D5. Si no, main + solo el modo `--omega-local`. Añadir `tests/browser_omega_*`, `tests/test_omega_*`. | Sí, también `build.py 1.0.235 --omega-local` | Medio-alto |
| **6** | `integracion/06-docs` | **Unión** en `docs/DSS.md` (+560/-25), `docs/MARKET_MOVES_EXECUTION_PLAN.md` (+518/-14), `docs/SDD.md` (+6/-0), `docs/HANDOFF_APPRAISAL_200.md` (+80/-1), `docs/HANDOFF_CSS_187.md` (+4/-0), `CHANGELOG.md` (+1/-9: **gana main** y se añade la entrada local). `docs/CI_FAILURE.md`, `docs/QA_STATUS.md`: **gana main** (los genera el bot). HEAD para los docs solo locales que no son OQS (Plan Omega, Fuel Blocks, handoffs, referencias, imágenes, CSV), `HANDOFF.md`, este plan y `INTEGRATION_OVERLAP.md`. `AGENTS.md`: añadir **solo** la "Preferencia permanente del propietario (2026-11-06)". | No | Bajo |
| **7** | `integracion/07-workflows` ⚠ D8 | `.github/workflows/rebuild-market-moves.yml` y `build-site.yml`: **gana main** (contiene el test focal adicional, H11); solo cambia el número de versión según D8. Revisar los `grep -Fq` de rebuild frente al nuevo build. | Sí | Medio |
| **8** | `integracion/08-oqs` ⚠ D6 | `docs/OQS/*`, `tests/oqs-governance.test.cjs`, `CLAUDE.md`, y en `AGENTS.md` las secciones "Omega Quality System (OQS)" y "Continuidad permanente de Plan Omega" (HEAD, H3). | No | Bajo técnico / alto de gobierno |
| **9** | `integracion/09-final` | Build final con la versión de D8; commit de `index.html` regenerado (D9); entrada en CHANGELOG/DSS; ledger OQS si hubo defectos. | **Sí, versión final** | Alto (candidata a publicar) |

Comprobación global antes del paso 9: `git diff --stat origin/main integracion/08-oqs` debería coincidir con `git diff --stat origin/main 329b2db`, salvo diferencias explicables: lo reincorporado de main en mining.js/ui.json/docs, las versiones y `index.html`. Cada diferencia de más o de menos se justifica por escrito.

---

## 3. Pruebas por paso (las mismas órdenes que CI)

Grupos definidos a partir de los workflows de `origin/main` [V]:

- **T-syntax** (build-site): `node --check src/script.js src/mining.js src/refine.js src/mining_data.js src/skills.js` (un archivo por llamada, como en CI).
- **T-py** (rebuild): `python3 -m unittest discover -s tests -p 'test_*.py' -v`
- **T-node** (rebuild): `node --test tests/*.test.cjs` (incluye `oqs-governance` cuando exista).
- **T-mining** (mining-check / rebuild): `node tests/mining-smoke.cjs`, `mining-types.cjs`, `ice-settings.cjs`, `mining-price-flow.cjs`, `trading-unit-prices.cjs`, `market-scenarios.cjs`, `financial-accounting.cjs`, `skills-integration.cjs`.
- **T-build**: `python3 build.py <ver>`, los `grep -q/-Fq` de "Build single-file app" en `rebuild-market-moves.yml` y el gate Python en línea de `build-site.yml` (líneas 43–66). build-site además ejecuta `pip install Pillow opencv-python-headless` y `python tools/create_hulk_icon.py`. Ese bloque Python **no lo he leído**: hay que leerlo antes de usarlo [S].
- **T-chromium**: `PYTHONPATH=tests python3 -m unittest browser_production205.ProductionTests.test_five_navigation_tabs_fit_mobile_with_font_stress browser_production205.ProductionTests.test_composition_and_editing -v` y después `python3 -m unittest discover -s tests -p 'browser_*.py' -v` (Playwright 1.56.0).

| Paso | Debe pasar | Además |
|---|---|---|
| 0 | T-syntax, T-py, T-node, T-mining, T-build, T-chromium | Guardar recuentos PASS/FAIL como línea base. Si algo falla ya en main, registrarlo **antes** de seguir. No cuenta como fallo de la integración. |
| 1 | T-node (56 + nuevos omega/material-economics), T-build sin cambios en `index.html` | `git diff --quiet origin/main -- index.html` tras el build |
| 2 | T-syntax, T-py, T-node, T-build, T-chromium completo, `browser_esi_settings.py` | Casos adversos manuales o con fixture: sin scope de skills, 401/403, logout limpia `mmOmegaSkills`. **ESI/SSO real no se puede probar en CI** (lo dice el propio workflow) |
| 3 | T-syntax, **T-mining completo**, T-node (`omega-economy`, `material-economics`), T-py, T-build, T-chromium | Regresión numérica: mismos precios de entrada ⇒ mismos totales que main en los flujos que no cambian. Si se aprueba D2: casos de `yieldOf` con y sin `profile` |
| 4 | T-py (`test_modular_sources`, `test_shared_visual_i18n`), T-node, T-build, T-chromium completo | Capturas 1440 Light/Dark del mismo estado, más la matriz 390/630/980/1440 (AGENTS, gate medio) |
| 5 | T-build normal **y** `--omega-local`, T-chromium completo (incluye `browser_omega_*`), T-py (`test_omega_*`) | Comparar el tamaño de `index.html` con main |
| 6 | T-py (si algún test lee docs) y T-node | Revisar el diff de docs: no perder párrafos de main (`-25` en DSS, `-14` en el plan de ejecución) |
| 7 | T-build con los greps actualizados | Que build-site y rebuild usen la misma versión |
| 8 | `node --test tests/oqs-governance.test.cjs` + T-node | — |
| 9 | **Todo**: T-syntax, T-py, T-node, T-mining, T-build, T-chromium | Revisión Braintrust independiente (§6). Un PASS local no equivale a CI ni a LIVE (OQS) |

Estados OQS: NOT_RUN / PASS / FAIL / BLOCKED / NOT_APPLICABLE. NOT_RUN, FAIL y BLOCKED nunca cuentan como PASS.

[S] En este Windows, `python3` puede no existir y llamarse `python`. Playwright y Chromium tienen que estar instalados localmente. Hay que comprobar ambos en el paso 0.

---

## 4. Riesgos y vuelta atrás

| Riesgo | Base | Mitigación |
|---|---|---|
| R1 Perder la comparación de flota y el tiempo de entrenamiento de main en `mining.js` | H4 [V] | Paso 3 manual; en el diff final, buscar con grep `fleetCompare`, `trainingDuration` y `lunar.fleet*` |
| R2 Cambiar copy publicado sin aprobación (45 claves) | H6 [V] | D7; gate de copywriting de AGENTS |
| R3 Plan Omega aparece en producción al publicar | H9 [V] | D5; el paso 5 se aísla |
| R4 Regresión ESI/SSO (scope gating, paginado, history30) | H7, H8 [V] | D3; revisión independiente; ESI real queda NOT_RUN/BLOCKED si no hay prueba manual |
| R5 `yieldOf` devuelve `null` y rompe a un llamador | H10; el impacto es [S] | D2; regresión de refinado; buscar con grep los llamadores de `yieldOf` en el paso 3 |
| R6 Publicación accidental: un push a `main` = LIVE | H12 [V] | Prohibido hacer push a `main` sin D8. Solo se suben ramas `integracion/*` (opcional) |
| R7 `origin/main` avanza durante la integración | [S] | `git fetch` en el paso 0 y antes del 9. Si cambia, se reaplica sobre la nueva punta |
| R8 El snapshot WIP tiene trabajo a medias | `HANDOFF.md`: "NO certificado" [V] | Los bloques no aprobados se quedan fuera; no se certifica lo que no se ha revisado |
| R9 Pérdida de texto al unir docs grandes | Cifras [V] | Revisar el lado `-` de cada diff de docs |
| R10 `index.html` local distinto del de CI (LF/CRLF) | AGENTS habla de "bytesLF" [V]; la causa es [S] | Comparar el hash de `index.html` del build local con el del bot tras la publicación |

**Vuelta atrás:**
- **Antes de publicar** (ramas sin subir o sin fusionar): borrar la rama del paso que falla y recrearla desde la anterior (`git branch -D integracion/0N` y luego `git switch -c integracion/0N integracion/0(N-1)`). No toca `main` ni la rama WIP. El worktree de integración se puede tirar entero.
- **Después de publicar**: `git revert` del commit o commits en `main`, con un push normal y **nunca forzado** (AGENTS prohíbe reescribir historial y `reset --hard`). El bot regenera y republica. Abrir un Andon OQS sobre la operación afectada (P0/P1 si toca economía o ESI) y registrarlo en `docs/OQS/QUALITY_LEDGER.md`.
- La rama `Fikolasty/docs-handoff` queda siempre como fuente para reconstruir cualquier bloque.

---

## 5. Decisiones que requieren tu aprobación explícita antes de ejecutar

| ID | Decisión | Opciones | Mi recomendación |
|---|---|---|---|
| **D1** | Estrategia | A trasplante por bloques / B merge único | **A** |
| **D2** | `src/js/domain/refining.js` (`yieldOf(r,profile)`) | Incluir con regresión / dejar la versión de main | Incluir **solo** si los tests de economía Omega dependen de ello y hay regresión del camino sin `profile` |
| **D3** | ESI/SSO: no pedir skills sin scope + hooks `mmOmegaSkills` + reescritura de `esi.js` (paginado de órdenes, `history30`) | Aceptar todo / solo los hooks / main | Aceptar después de revisión independiente; ESI real BLOCKED hasta una prueba manual del propietario |
| **D4** | Precio Jita en `mining.js` (profundidad, `X-Pages`) y conservar las funciones de main | Aceptar la lógica de HEAD + reincorporar lo de main / main | Aceptar con regresión numérica |
| **D5** | Plan Omega en el `index.html` de producción | Producción / solo `--omega-local` | Decisión de producto tuya; sin aprobación, solo `--omega-local` |
| **D6** | Hacer commit y publicar OQS (AGENTS §OQS, §Continuidad, `docs/OQS/`, `oqs-governance`, `CLAUDE.md`) | Sí / aplazar | OQS dice expresamente que la aprobación local "no autoriza commits ni publicación" y que la reforma "requiere entregar diff para revisión previa": hace falta tu sí explícito |
| **D7** | Copy: 45 claves de `ui.json` con texto distinto + `en.json` (±32) | Texto de HEAD / de main / por clave | Revisar por clave; te entrego la lista en el paso 3 |
| **D8** | Versión y publicación | p. ej. 1.0.236 [S] en los dos workflows; push a `main` con la cuenta Fiko | Ningún push a `main` sin tu orden |
| **D9** | Commit de `index.html` en la rama final o dejar que lo haga el bot | — | Hacer commit del build final para que local y CI se puedan comparar |
| **D10** | Revisor independiente (Braintrust) para los pasos 2, 3, 5 y 9 | Designarlo | Una sesión distinta de la que ejecuta; sin revisor, la certificación queda BLOCKED |
| D11 (opcional) | `merge -s ours` para registrar la ascendencia del WIP | Sí / no | No |

---

## 6. Asignación de modelos

Los modelos son los disponibles en este entorno (Claude 5): Haiku 5.5 `claude-haiku-5-5`, Sonnet 5.5 `claude-sonnet-5-5` y Opus 5.5 `claude-opus-5-5`. Los niveles de esfuerzo son los de la herramienta de agentes (low/medium/high/xhigh/max). La asignación es **criterio mío**, no algo medido.

| Paso | Modelo | Esfuerzo | Por qué |
|---|---|---|---|
| 0 Base + línea base de tests | Haiku 5.5 | low | Ejecutar órdenes y anotar resultados |
| 1 Omega inerte | Haiku 5.5 | low | Checkout de una lista cerrada de archivos nuevos |
| 2 ESI/SSO | **Opus 5.5** | **xhigh** | Seguridad/autenticación; casos adversos |
| 3 Economía/minería/i18n | **Opus 5.5** | **xhigh** | Fusión en las dos direcciones con lógica económica (H4–H6, H10) |
| 4 UI/CSS/tests | Sonnet 5.5 | high | Diffs pequeños, pero hay paridad Light/Dark y capturas |
| 5 build.py Omega | Sonnet 5.5 | medium | Cambio acotado; la decisión es D5 |
| 6 Docs | Sonnet 5.5 | medium | Unión de textos largos sin perder párrafos |
| 7 Workflows/versión | Haiku 5.5 | low | Gana main + número de versión |
| 8 OQS | Haiku 5.5 | low | Copiar el contenido aprobado y correr un test |
| 9 Gate final | Haiku 5.5 low para ejecutar; **Sonnet 5.5 high** si algo falla | — | Diagnosticar fallos de Chromium exige criterio |
| Braintrust de 2, 3, 5 y 9 | **Opus 5.5** | **high** | Revisión independiente, en una sesión distinta de la que ejecuta |

---

## 7. Verificado frente a supuesto

**Verificado [V]** (comandos git sobre `61ced55`, `329b2db` y `47204b5`): H1–H13; las cifras de la tabla por archivo `origin/main→HEAD`; los 3 bloques de `eve-sso.js` y el bloque de `AGENTS.md` (merge-tree `47ced91`); las órdenes de prueba y los disparadores de los 5 workflows de main; el contenido del diff de `build.py` y de `refining.js`; las claves de `ui.json`.

**Supuesto [S]:**
- qué parte de la diferencia en `mining.js`, CSS y docs es trabajo local intencionado y cuál es atraso frente a main (solo comprobé `fleetCompare`, `trainingDuration` y `minSec`);
- que los tests `browser_omega_*` y `test_omega_*` necesitan el cambio de `build.py`;
- el efecto de `null` en los llamadores de `yieldOf`;
- el contenido del gate Python en línea de `build-site.yml`;
- el número de versión siguiente;
- las herramientas del entorno local (python3, Playwright);
- que `origin/main` siga en `47204b5` cuando se ejecute.

**No revisado:** el contenido de `index.html` en conflicto (se regenera, no se resuelve), `docs/DSS.md` y `MARKET_MOVES_EXECUTION_PLAN.md` en detalle, y ESI/SSO real.
