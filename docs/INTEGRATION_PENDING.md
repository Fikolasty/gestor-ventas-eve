# Integración · pendientes

Consolidado en el Paso 06 (documentación). Decisiones ya aplicadas: [INTEGRATION_DECISIONS.md](INTEGRATION_DECISIONS.md). Plan: [INTEGRATION_PLAN.md](INTEGRATION_PLAN.md).

Todo lo que se lista aquí como «fuera de la integración» sigue disponible en `329b2db` (`Fikolasty/docs-handoff`), que se conserva intacta.

ESI/SSO real: **NOT_RUN/BLOCKED** hasta la prueba manual del propietario con login real (D3).

---

## 1. Fuera de la integración · decisión (c) del propietario (Paso 05d, `314791b`)

No se añade un modo de build nuevo: `build.py <versión> --omega-local` sigue siendo idéntico (LF) al build de `38463aa`. Lo comprobó de nuevo el Paso 06 con `cmp`.

| Elemento | Qué hace / qué cubre | Por qué queda fuera |
|---|---|---|
| `src/js/ui/omega-local-view.js` | Vista OQS de diagnóstico local de Plan Omega (`OmegaLocalView`, `[data-omega-local]`). Solo monta en `file:`/localhost. Con selects de fitting, perfil de skills, apoyo, core, mindlink, implante, dron y cargas, calcula el m³/h recibido y el residuo con `OmegaFitCycles.fleet(OmegaDogma, OmegaExtraction)`, sin mercado ni economía. | En 329b2db solo la ensamblaba `--omega-local`, en lugar de `omega-product-view.js`, y eso rompería la invariante. Entró en el Paso 01 como archivo inerte y se retira en el Paso 05. |
| `tests/browser_omega_local_eos.py` | Prueba Chromium que depende de esa vista. Compara en la UI de diagnóstico 94 fits de gas/hielo con el lote de referencia EOS/pyfa (`.qa-previews/omega-pyfa-2701/reference-increment-rebuilt/reference.json`): m³/h recibidos, residuo y `skill-required`. | Sin la vista no encuentra `[data-omega-local]` (fallo comprobado contra el build `--omega-local`). |

**Restos conocidos dentro de la rama, sin efecto:**

- `src/mining.js` conserva `if(typeof OmegaLocalView!=='undefined')OmegaLocalView.mount(...)`. Hace falta para la invariante. Nunca se ejecuta porque la vista no se ensambla, y el build normal lo corta (sexto tramo de `OMEGA_MINING_BLOCKS`).
- `tools/mining/omega_candidate_gate.py:106–111` (paso `browser-diagnostic`) y `tools/mining/omega_browser_regression.py:44` todavía nombran `browser_omega_local_eos`.
  - Esas herramientas OQS locales no forman parte de las puertas de CI.
  - Su semántica de 329b2db (candidata en el build normal) dejó de aplicar con D5.
  - Hay que revisarlas en un paso posterior si se quieren usar (hallazgo 7, baja).

## 2. Paso 07 · workflows y CI (hallazgo 1 de la revisión del Paso 05, alta) · aplicado en local

**Estado: aplicado en `Fikolasty/integracion-07-workflows` (Pasos 07a y 07f), sin ejecutar en GitHub Actions.** Solo cambian `rebuild-market-moves.yml`, `build-site.yml` y `mining-check.yml`; disparadores, `permissions` y secretos sin cambios. Antes, `rebuild-market-moves.yml` ejecutaba `test_*.py` antes de instalar Playwright, y `tests/test_omega_library_groups.py` lo importa: en una copia limpia sin Playwright, la búsqueda da `ModuleNotFoundError` (reproducido en el Paso 07).

1. **Orden de dependencias (hecho).** En `rebuild-market-moves.yml`, Playwright 1.56.0 (Chromium 141, build 1194, el mismo par que el QA local) se instala antes de cualquier `test_*.py`. `build-site.yml`, `mining-check.yml` y `versiones.yml` no ejecutan pruebas Python ni Playwright: sin cambio por este motivo.
2. **Dos artefactos (hecho en `rebuild-market-moves.yml`).**
   - Construye primero el build normal (`index.html`) y después `build.py <versión> --omega-local` (`.qa-previews/omega-local.html`), antes de las pruebas.
   - El paso Omega comprueba `test -s`, que la ruta está ignorada por Git, que `index.html` no cambia y que no contiene `window.mmOmegaSkills=` (el preview sí).
   - Pages: `_site` debe contener exactamente `index.html` y `.nojekyll`, y su `index.html` no puede llevar la candidata. `upload-artifact` sube solo `tests/artifacts/theme/*.png`. Nada incluye `.qa-previews/`.
3. **Referencias EOS/pyfa: NO se versionan por ahora (decisión del propietario, Paso 07f).**
   - En CI esas pruebas se omiten con el motivo explícito de `unittest.SkipTest`, más un `::notice`; la omisión no hace fallar el job y **no cuenta como PASS** (también lo dice `docs/QA_STATUS.md` que escribe el bot).
   - **Se ejecutan en local, con las referencias, en el gate final del Paso 09** (ver §4).
   - Un build ausente siempre falla: los pasos de build fallan antes que cualquier prueba y `omega_page()` lanza `AssertionError` (comprobado en copia limpia sin `--omega-local`: `FAILED (failures=1, skipped=1)`).
   - El hallazgo 6 (orden referencia/build en las propias pruebas) sigue en `tests/`; en CI no tiene efecto porque el build siempre existe antes.
4. **Versión (D8, provisional).** Decisión del propietario en el Paso 07: alinear a **1.0.235** por ahora. `build-site.yml` (antes 1.0.213) y `mining-check.yml` (antes 1.0.115) pasan a 1.0.235, como `rebuild-market-moves.yml`. El número final, el `CHANGELOG`, el `index.html` y la nueva alineación de los workflows son del Paso 09 (ver §4). Los `grep -Fq` de rebuild pasan contra el build actual. Ningún push a `main` sin orden del propietario.

**`candidate-plan.yml`: sin tocar y dormido (decisión del propietario, Paso 07f).** Es idéntico al de `e1d424b`; los cambios de 07a/07d se revirtieron. Solo se dispara en `feature/elige-tu-plan-1.0.166`, nunca en `main`, y en esa rama GitHub usa el workflow de esa rama, así que un cambio aquí no la afectaría. Conserva su orden antiguo (Playwright después de `test_*.py`) y 1.0.166. **Pendiente, sin relación con la integración:** su benchmark `benchmarks/c5c_financial_equivalence.py` compara contra el `index.html` de v1.0.165 (`feb4051`) y está desfasado de la economía actual (con las fuentes de hoy falla en el primer caso, p. ej. `null` 437.575 frente a 418.600 ISK, por cambios económicos aprobados después de 1.0.165).

**No verificable fuera de GitHub:** `actions/cache`, `playwright install --with-deps` (paquetes apt), `upload-artifact`/`upload-pages-artifact`, `deploy-pages` y la comprobación HTTPS, el paso de publicación (commit/rebase/push del bot) y el registro de fallo, `versiones.yml` (tags y releases con `gh`), y el entorno Ubuntu real.

## 3. Paso 08 · OQS (D6: commit solo tras entregar el diff para revisión previa)

**Aplazado expresamente en el Paso 06:**
- los seis párrafos `**OQS …**` de cabecera de `329b2db:docs/DSS.md`;
- la sección «OQS · punto de reanudación (2026-11-25)» de `329b2db:docs/MARKET_MOVES_EXECUTION_PLAN.md`;
- el párrafo `**OQS v1.0 (2026-11-25, APPROVED_LOCAL)**` de `329b2db:docs/SDD.md`.

**Lo que el plan ya asigna al Paso 08:**
- `docs/OQS/*`, `tests/oqs-governance.test.cjs` y `CLAUDE.md`;
- en `AGENTS.md`, las secciones «Omega Quality System (OQS)» y «Continuidad permanente de Plan Omega».

**Enlaces rotos hasta el Paso 08.** Textos incorporados en el Paso 06 enlazan a `OQS/…` y no resuelven hasta entonces:
- en `docs/DSS.md` y `docs/MARKET_MOVES_EXECUTION_PLAN.md`, las secciones «Continuidad G08…» y «Checkpoint…»;
- en `docs/SDD.md`, la sección «Plan Omega · arquitectura candidata…».

`tools/mining/omega_g08_package.py` empaqueta `docs/OQS/*.md`.

**Estado del Paso 08: preparado en `Fikolasty/integracion-08-oqs`, en staged y SIN commit, pendiente de la revisión previa del propietario (D6).**

- Incorporado desde `329b2db`: `docs/OQS/*` (6 archivos), `tests/oqs-governance.test.cjs`, `CLAUDE.md`, las dos secciones de cabecera de `AGENTS.md`, los seis párrafos OQS de `DSS.md`, el párrafo OQS de `SDD.md` y la sección «OQS · punto de reanudación» del plan de ejecución, dentro del bloque importado.
- También el párrafo «Integración de calidad OQS v1.0» de `EVE_PRODUCT_DESIGN_PROTOCOL.md` (§4: «el párrafo OQS va con D6»). `oqs-governance` exige que ese documento enlace `OQS/MARKET_MOVES_IMPLEMENTATION.md`. La regla de localización de las mismas 6 líneas sigue fuera (D7).
- Ninguna línea de main ni de `c1a4fb8` se elimina en esos archivos (comprobado línea a línea).
- Enlaces: los 11 enlaces rotos a `OQS/…` ya resuelven. Se corrigieron 3 enlaces autorrelativos `OQS/PLAN_OMEGA_PRODUCT_GATE_MATRIX.md` dentro de `docs/OQS/`. Queda rota el ancla `QUALITY_LEDGER.md#evidencia-de-verificación-no-incidentes` (la sección no existe en ningún commit). Siguen los dos enlaces a `.qa-previews/fuel-phase1-r16.html` (carpeta ignorada, ajenos a OQS).
- Datos privados: `PLAN_OMEGA_PRODUCT_GATE_MATRIX.md` y `PYFA_AUTOMATED_REFERENCE_REPORT.md` contenían una ruta local de python.exe con el usuario de Windows; sustituida por `'<ruta a python.exe>'` (decisión del propietario).

**Decisión del propietario sobre D6 (Paso 08): APROBADO con cambios.** Párrafo OQS de `EVE_PRODUCT_DESIGN_PROTOCOL.md` aprobado (la regla de localización sigue fuera, D7). Ruta personal sustituida por `'<ruta a python.exe>'` y ancla rota retirada (el enlace apunta solo a `QUALITY_LEDGER.md`).

Pendientes de gobernanza derivados:
- **Bloque TEMPORAL de `AGENTS.md`** («ningún push, merge ni publicación a main sin orden explícita del propietario»; suspende la «Autorización continua de publicación» para ese efecto). Retirarlo cuando el propietario declare cerrada la integración.
- **Reorganización de `AGENTS.md`, pendiente tras la integración:** mover los registros de versiones (desde v1.0.175, cerca del byte 30.000) a DSS o a un handoff con enlace, y subir «Productividad» y «Preferencia permanente» por encima del límite de 32.768 bytes que carga Codex.
- **Opción alternativa o complementaria:** subir `project_doc_max_bytes` en la configuración de Codex. Es configuración local del propietario, no del repositorio.

## 4. Paso 09 y publicación · riesgos documentales detectados en el Paso 06

- **Adjuntos Fuel Blocks: autorización de publicación PENDIENTE (decisión del propietario en el Paso 06d: se excluyen).**
  - El DSS de main (cierre v1.0.203) registra que la revisión automática rechazó publicarlos «por ausencia de autorización para exponerlos».
  - El Paso 06a los había incorporado. El Paso 06d los quita con `git rm`:
    - `docs/references/fuel-blocks/`: `Fuel_Blocks_Integracion.md`, `ccp-sde-fuel-3670638.json`, `fuel_desk_v6.html`;
    - `docs/references/fuel-material-layout/`: `Market_Moves_UI_Materiales_Brief.md`, `layout-reference.png`, `mockup_materiales.html`;
    - `docs/references/future-route-header/`: `fine-divider.png`, `route-header-layout.png` (captura de referencia aportada en la misma serie Fuel Blocks para la cabecera de «La ruta más rentable»).
  - Siguen disponibles en `329b2db` (`Fikolasty/docs-handoff`). **Si el propietario autoriza su publicación, se incorporarán en un commit aparte.**
  - Se conservan los textos propios del proyecto `docs/FUEL_BLOCKS_INTEGRATION_PROPOSAL.md` y `docs/FUEL_BLOCKS_PHASE1_AUDIT.md`. No contienen los adjuntos. La auditoría incluye IDs y recetas públicas del SDE de CCP, ya publicados en `docs/PRODUCTION_205.md` de main.
  - **Paso 09: `docs/FUEL_BLOCKS_INTEGRATION_PROPOSAL.md` se retira con `git rm`** hasta que el propietario autorice su publicación (el DSS de v1.0.203 registra que «su propuesta» se excluyó del árbol publicado). Sigue en `329b2db` (`Fikolasty/docs-handoff`); si se autoriza, se incorpora en un commit aparte junto con los adjuntos. Los dos enlaces que apuntaban a ella (`docs/DSS.md`, nota de Fuel Blocks; `docs/HANDOFF_APPRAISAL_200.md`) pasan a ruta en texto con nota, como los enlaces a los adjuntos en el Paso 06d. **Se conserva `docs/FUEL_BLOCKS_PHASE1_AUDIT.md`** (auditoría de fase 1).
  - Los enlaces de la propuesta a los adjuntos pasan a ser rutas en texto con nota. Las menciones de esas rutas en el texto histórico de `DSS.md`, `FUEL_BLOCKS_PHASE1_AUDIT.md` y `HANDOFF_APPRAISAL_200.md` no son enlaces y se conservan tal cual: remiten a `329b2db`.
  - El DSS de v1.0.203 también dice que «su propuesta» se excluyó entonces del árbol publicado. Publicar `FUEL_BLOCKS_INTEGRATION_PROPOSAL.md` en el Paso 09 conviene confirmarlo con el propietario. **Resuelto en el Paso 09: retirada hasta la autorización (ver punto anterior).**
- **Historial de la rama (detectado en el Paso 09, BLOQUEANTE para subirla).** `8d99b30` (Paso 06a) añadió los adjuntos y la propuesta de Fuel Blocks; `e1d424b` y `1f5cfc1` los quitan del árbol, pero siguen en el historial. Subir la rama o avanzar main con ella los publicaría sin autorización. **Resuelto por el propietario: opción B.** Se publica una rama local de un solo commit con padre `47204b5` y el mismo árbol que la punta de esta cadena; la cadena no se sube. La rama vigente es la que nombra el plan (hoy **`Fikolasty/publicar-1.0.236-v8`**); las anteriores (`-1.0.236`, `-v2` a `-v7`) quedan congeladas, sin publicar. Detalle y comprobaciones: [INTEGRATION_PUBLISH_PLAN.md](INTEGRATION_PUBLISH_PLAN.md), secciones 1 y 2.
- **Datos locales en documentos (Paso 09, para el propietario).** Rutas con el usuario de Windows: main ya las tiene en 8 archivos y la integración añade 5 (`HANDOFF.md`, `docs/HANDOFF_MINING_234.md`, `docs/HANDOFF_PRODUCTION_PROFIT.md`, `docs/PLAN_OMEGA_HANDOFF_PROGRAMADOR.md`, `docs/Plan_Omega_Handoff_Asesor.md`). `HANDOFF.md:250` repite la ruta personal de python que el Paso 08 sustituyó en `docs/OQS/`. **Resuelto en el Paso 09g (decisión del propietario):** las 8 rutas nuevas de esos 5 archivos pasan a `'<ruta a python.exe>'` o `<ruta local>`, incluida `HANDOFF.md:250` y la copia del handoff del asesor. Las rutas que ya estaban en main (8 archivos, entre ellos 4 líneas de `docs/DSS.md`) no se tocan.
- **`docs/EVE_PRODUCT_DESIGN_PROTOCOL.md`: las 6 líneas locales de `329b2db` quedan FUERA de la integración.** Son un párrafo OQS y una regla de localización (español latinoamericano, «tú», «costo», «presiona»). Main conserva su versión. Si se quieren, requieren una decisión aparte: el párrafo OQS va con D6 y la regla de copy con D7.
- `CHANGELOG.md` gana main. La entrada de la integración y la versión final son del Paso 09 (D8/D9).
- **Versión final de los workflows (D8; decisión del propietario en el Paso 07: 1.0.235 es provisional).** **Resuelto en el Paso 09: 1.0.236** (decisión del propietario), alineada en los tres workflows, `CHANGELOG.md` e `index.html` ([INTEGRATION_DECISIONS.md §8](INTEGRATION_DECISIONS.md)).
  - El Paso 09 debe decidir el número final de versión y volver a alinear con él `build-site.yml`, `rebuild-market-moves.yml` y `mining-check.yml`. En `rebuild-market-moves.yml`, el número aparece 11 veces: los builds normal y `--omega-local`, los `grep`, `QA_STATUS.md`, los mensajes del bot, `_site`, el registro de fallo y la verificación de Pages.
  - `candidate-plan.yml` **no se toca**: conserva 1.0.166 de su rama de feature y queda fuera de esta alineación.
  - **Gate final local con referencias EOS/pyfa** (decisión del Paso 07f): ejecutar con las referencias presentes las pruebas que en CI se omiten (`browser_omega_product_eos` y `test_omega_library_groups`). Una omisión no cuenta como PASS.
  - **Comprobación previa a publicar:** las versiones de esos tres workflows coinciden entre sí y con la del `index.html` final y la entrada final de `CHANGELOG.md`. Si alguna difiere, no se publica.
- **Revisión final D10 (GPT-6.2-Sol, sobre `6949133`): APROBADO CON CAMBIOS.** Correcciones en la cadena (Pasos 09i–09m) y rama nueva `Fikolasty/publicar-1.0.236-v2`, pendiente de su propia revisión D10:
  - **P2-01** `history30`: `daily`/`avg30` idénticos a main para toda entrada (prueba diferencial con el código de `47204b5` como oráculo) (09i).
  - **P1-01** `rebuild-market-moves.yml`: hash del `index.html` probado fijado de extremo a extremo, frescura de `index.html` y negaciones explícitas; regresión estática y emulador `tools/ci/emulate_rebuild_publish.py` (09j).
  - **P2-02**: tres pruebas Chromium (sesión restaurada, renovada, callback rechazado) (09k) y caso manual corregido en el plan.
  - **P1-02**: plan de publicación por fases, con reversión probada en un ensayo y las dos rutas de la prueba ESI real (09m).
  - **P2-03, excepción documentada (decisión del propietario):** el mensaje del commit único conserva el trailer estándar `Co-Authored-By` de Claude con la dirección técnica `noreply@anthropic.com`. Es atribución estándar de la herramienta, no un correo personal. Autor y committer usan el `noreply` de GitHub de la cuenta Fiko. Anotado en [INTEGRATION_PUBLISH_PLAN.md](INTEGRATION_PUBLISH_PLAN.md), sección 5.
- **Revisión D10 de la v2 (GPT-6.2-Sol, sobre `1eb41c2`): APROBADO CON CAMBIOS.** Correcciones en la cadena (Pasos 09n–09o) y rama nueva `Fikolasty/publicar-1.0.236-v3`, pendiente de su propia revisión D10. `-v2` queda congelada.
  - **P1-01** (09n): ninguna ruta del workflow empuja la historia local del runner. Publicación y registro de fallo construyen un único commit sobre la punta remota, limitado a su lista explícita de archivos y con el `index.html` comprobado. Se añade la comprobación final de main antes del artefacto. Detalle en el DSS.
  - **P2-04** (09n): marcador de estilos buscado literal. **P2-05** (09n): `QA_STATUS.md` concurrente ya no bloquea; main avanzado exactamente al HTML probado sigue deteniendo (regla estricta, aceptada por el revisor: reintentar desde el SHA nuevo).
  - **P1-02, P1-03, P2-06 y Baja-01** (09o): `APPROVED_SHA` obligatorio en cada bloque remoto; versiones en Git Bash y PowerShell; reversión con inventario, restauración decidida y conservación de cambios ajenos; reanudación del tag; ensayo literal `tools/ci/rehearse_publish_plan.py`.
  - **Riesgo residual aceptado, no corregible desde el workflow:** un push ajeno solo de HTML a main entre la comprobación final del job `compile` y el despliegue. Pages sirve igualmente los bytes probados, y el bloque `pages` del plan muestra qué se sirve.
  - **Registro OQS:** los incidentes de las revisiones D10 (v1 y v2) deben registrarse en `docs/OQS/QUALITY_LEDGER.md` mediante el responsable autorizado; este paso no edita el ledger.
- **Revisiones D10 de la v3 a la v5 (GPT-6.2-Sol, sobre `41dedab`, `1a9856c` y `8d48064`): CON CAMBIOS**, todas bloqueadas por la reversión automática del plan. Correcciones en los Pasos 09p a 09s y ramas `-v4` a `-v6`, congeladas. Detalle en el DSS. Resumen:
  - la reversión automática se rediseñó tres veces:
    - en la v3, bloques por fases que conservaban cambios ajenos;
    - en la v4, solo el caso limpio con un registro de la publicación del bot;
    - en la v5, el SHA del commit del bot aportado por el propietario.

    Cada revisión encontró un estado que se aceptaba sin deber. En 09t se eliminó (abajo);
  - de esas rondas siguen vigentes:
    - el encabezado literal común en todos los bloques Git, comprobado por el ensayo;
    - `tag` y `rama` verifican el `index.html` del SHA aprobado;
    - `tag`, repetido o en otro checkout, confirma el tag correcto y lo trae al checkout, y `main` exige el tag local y el remoto;
    - `DETENERSE: INCIERTO` tras cualquier push no confirmado;
    - un solo bloque `pages` que no deja nada en el repositorio;
    - el plan organizado en torno a una tabla de recorrido;
  - **puede esperar** (decisión de los informes):
    - retirar el tag o la rama remota, mientras se dejen intactos; si se decide, con orden separada y comprobación exacta de las refs;
    - **Baja:** formato de `docs/CI_FAILURE.md` (secuencias `\n` literales, `SyntaxWarning`) y finales de línea del emulador en Windows;
    - el trabajo de la candidata: enlaces de Inicio del preview `file:`, utilidades OQS que nombran la prueba retirada, orden referencia/build en pruebas, `candidate-plan.yml`, validación Pyfa de Omega, claves D7, propuestas «234», vista de diagnóstico y limpieza CSS;
    - referencias EOS/pyfa sin versionar, con las omisiones de CI explícitas;
    - deudas de documentación y configuración de AGENTS, hasta el cierre de la integración;
    - adjuntos y propuesta de Fuel Blocks, mientras sigan excluidos;
  - **Registro OQS** de los incidentes de las revisiones v3 a v5 por el responsable autorizado; este paso no edita el ledger.
- **Revisión D10 de la v6 (GPT-6.2-Sol, sobre `a4197bf`): CON CAMBIOS.** Todos los hallazgos estaban en la reversión automática y en el checklist de Markdown:
  - un commit humano que copiaba la identidad del bot pasaba los tres bloques de reversión;
  - dos fences anidadas válidas en CommonMark pasaban el checklist;
  - se aceptaba un supuesto commit del bot sin cambios;
  - la guarda de archivos sin seguimiento dependía de la configuración de Git;
  - el recorrido tenía instrucciones incompatibles tras una salida incierta.

  Correcciones en el Paso 09t y rama nueva `Fikolasty/publicar-1.0.236-v7`, pendiente de su propia revisión D10; `-v6` queda congelada.
  - **Decisión del propietario tras seis rondas: se elimina la reversión automática** del plan (sus tres bloques y su ensayo). La sustituye la sección «Si algo sale mal»:
    - no ejecutar nada más;
    - el estado de referencia es el tag `rollback/pre-1.0.236` (`47204b5`);
    - la reversión se hace en vivo, asistida por un agente y solo con orden explícita: `git revert` del commit publicado (y del del bot si lo hubo), árbol igual al del tag o parar, y push normal, nunca force ni push sin orden;
    - antes, reunir los datos de «Reversión manual», abajo.
  - **Riesgo residual aceptado:** la reversión es asistida y manual, con el tag como referencia. La suplantación deliberada de la identidad del bot no se cubre: el repositorio tiene un solo propietario con escritura, lo que se verifica en GitHub → Settings → Collaborators antes de publicar (sección 1 del plan).
  - **Checklist con formato estricto:** solo bloques de nivel superior, de tres acentos graves en la columna 0, abiertos y cerrados en la columna 0. Cualquier otra valla, las órdenes Git fuera de los bloques y el HTML se rechazan. 16 mutaciones fuera del repositorio, entre ellas los dos casos anidados del revisor, se rechazan; el checklist de la v6 aceptaba 12.
  - **Recorrido:** orden de diagnóstico único, salida esperada como prefijo y órdenes copiables con nombre concreto.
  - **Antes de publicar, del propietario** (sección 1 del plan):
    - visibilidad, identidad Fiko/Fikolasty, destinos de `git remote -v`, protección de main y colaboradores con escritura;
    - tags y releases históricos;
    - revisión local a 1440 px, Pyfa y ruta ESI;
    - una orden separada por cada acción remota;
    - antes de declarar LIVE, los cuatro workflows, las omisiones EOS/pyfa, la punta resultante y los bytes HTTPS de Pages.
  - **Puede esperar:** lo mismo que en las rondas anteriores (arriba).
  - **Registro OQS** de los incidentes de la revisión v6 por el responsable autorizado; este paso no edita el ledger.

- **Revisión D10 de la v7 (GPT-6.2-Sol, sobre `142d477`): CON CAMBIOS.** Última ronda de correcciones, limitada a lo marcado «antes de publicar» (Paso 09u). Rama nueva `Fikolasty/publicar-1.0.236-v8`, pendiente de su propia revisión D10; `-v7` queda congelada.
  - **P1-01, permiso del bot (corregido):** el plan comprobaba que el propietario podía avanzar main, pero no que `github-actions[bot]`, con el token del workflow, pudiera subir su commit a main antes del despliegue. Cambios en el plan:
    - la sección 1, punto 4, y el paso 7 del recorrido, antes de avanzar main, piden comprobar cinco pantallas: protección de rama, rulesets, Workflow permissions en «Read and write permissions», Pages desde GitHub Actions y el entorno `github-pages` abierto a `main`;
    - se contrastan con el bloque `permissions:` de `rebuild-market-moves.yml`, que no cambia;
    - si algo no coincide: DETENERSE antes de avanzar main y decidirlo con el propietario;
    - el bloque opcional `permisos-bot` hace esas lecturas con `gh api`: solo dice OK si todas coinciden, y `INCIERTO` si `gh` falla o falta un dato;
    - la sección 4 documenta el síntoma (main avanzado, push del bot rechazado, `Unable to publish after four non-destructive retries`, Pages en 1.0.235) como fallo antes de desplegar.

    El ensayo reproduce el caso del revisor con un hook que rechaza al bot y ejecuta el paso real del workflow: el síntoma coincide.
  - **P2-01, checklist (corregido, más estricto):**
    - todos los bloques del plan quedan fijados por SHA-256, con lista blanca de subórdenes Git por bloque;
    - fuera de los bloques no se admite HTML (el signo menor solo dentro de código en línea, salvo los marcadores), ni citas ni líneas con sangría;
    - Git en el texto solo dentro de código en línea y con `ls-remote`, `remote`, `show` o `rev-parse`.

    Las 6 mutaciones del revisor y 11 más se rechazan; el checklist de la v7 las aceptaba todas.
  - **§4 del plan:** al documentar el síntoma, también se precisa que en la recuperación solo se ejecutan lecturas; que se revierte de más nuevo a más antiguo; y que se para si la punta remota cambió, en vez de prometer que GitHub rechazaría cualquier movimiento.
  - **No corregido en 09u** (el informe no lo marca como bloqueante; para decidir con el propietario):
    - **P2-02:** si ya existiera un tag ligero `rollback/pre-1.0.236` correcto, `tag` diría `INCIERTO`. Hoy el tag remoto no existe y el bloque crea uno anotado. Si aparece ese caso, se para y se decide a mano.
    - **P2-03:** `rama` y `main` no repiten la comparación de árbol de `comprobar`, que es obligatorio en los pasos 1 y 6. Con `push.followTags=true`, `rama` subiría también tags anotados; esa opción no está activa en el checkout consultado.
    - **P2-04, resto:** en «Reversión manual», la orden del punto 2 avisa «main cambió: repetir», pero no detiene las siguientes. Se añade la instrucción de no seguir.
  - **Puede esperar** (decisión del informe):
    - retirar la rama o el tag después de la ventana de recuperación;
    - retoques de formato no operativos;
    - en Windows, guardar los `.sh` en UTF-8 sin BOM con LF y crear antes la carpeta;
    - las utilidades y validaciones de la candidata Omega, el preview abierto como archivo, `candidate-plan.yml`, la revisión D7, las propuestas «234», la vista de diagnóstico, la limpieza CSS y la reorganización de AGENTS;
    - adjuntos y propuesta de Fuel Blocks, fuera hasta decisión separada.
  - **Antes de declarar LIVE** (del informe):
    - cuatro Actions correctas para el push aprobado, con sus omisiones de CI explícitas;
    - la punta final de main y el SHA del bot si lo hubo;
    - el HTML exacto por HTTPS;
    - la revisión pública y la prueba ESI real de la ruta (b), justo después de confirmar el despliegue.
  - **Registro OQS** de los incidentes de la revisión v7 por el responsable autorizado; este paso no edita el ledger.

### Reversión manual (decisión del propietario)

El plan no tiene reversión automática (decisión del propietario tras seis rondas de revisión D10). Si algo sale mal, la reversión se hace en vivo, asistida por un agente y solo con orden explícita del propietario (plan, sección 4). Antes de decidir, el propietario reúne esta información. Todas estas órdenes son de solo lectura: no escriben en GitHub ni en el árbol de trabajo. Se ejecutan en Git Bash, en la raíz del repositorio, con `APPROVED_SHA` fijado:

1. **Qué sirve Pages ahora:** bloque `pages` del plan (1.0.236, 1.0.235 u otro).
2. **Una sola punta remota**, fijada y anotada. Todas las lecturas siguientes usan ese SHA, nunca `origin/main`:
   ```sh
   git fetch origin main
   M=$(git rev-parse origin/main); echo "punta fijada: $M"
   test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$M" && echo "coincide con GitHub" || echo "main cambió: repetir"
   git merge-base --is-ancestor "$APPROVED_SHA" "$M" && echo "contiene APPROVED_SHA" || echo "NO contiene APPROVED_SHA"
   ```
   Si dice «main cambió: repetir», no sigas con los puntos 3 a 6: vuelve a empezar este punto. Si dice «NO contiene APPROVED_SHA», no hay nada que revertir automáticamente; decide con el propietario.
3. **Qué commits hay** sobre la publicación, con autor, committer, fecha y asunto:
   ```sh
   git log --format='%H %an <%ae> | %cn <%ce> %ad %s' --date=iso "$APPROVED_SHA..$M"
   ```
4. **Qué toca cada commit** (archivos y tipo de cambio, sin ocultar renombres) y si alguno toca archivos de la integración. Esto es lo que cuenta para decidir:
   ```sh
   git diff --name-only 47204b5697573fc9492cb50a03e25c71541dc9ec "$APPROVED_SHA" > /tmp/alcance-integracion.txt
   for c in $(git rev-list --reverse "$APPROVED_SHA..$M"); do
     echo "== $c"; git show --no-renames --name-status --format='%an <%ae> · %s' "$c"
     git diff-tree --no-commit-id --no-renames --name-only -r "$c" | grep -Fxf /tmp/alcance-integracion.txt | sed 's/^/   toca la integración: /' || true
   done
   ```
5. **Efecto neto** de todos juntos, aparte y rotulado. Dos cambios opuestos se anulan aquí aunque cada commit sí toque el archivo:
   ```sh
   echo "-- efecto neto $APPROVED_SHA..$M (puede ocultar cambios que se anulan):"
   git diff --no-renames --name-status "$APPROVED_SHA" "$M"
   ```
6. **Estado de CI:** workflows en curso o fallidos en GitHub Actions, y `docs/CI_FAILURE.md` en la punta fijada si existe (`git show "$M:docs/CI_FAILURE.md"`).
7. **Qué hay que conservar:** para cada commit, si su autor (bot, propietario u otra persona) necesita que siga en main después de volver a 1.0.235.

Con eso, el propietario elige una de estas opciones. El commit de reversión se prepara en local y no se sube sin su orden explícita. Se sube con un push normal a main, nunca con `--force` ni ninguna variante de force; si main se movió desde `$M`, GitHub lo rechaza y hay que volver a reunir los datos:
- si sobre la publicación solo están el commit único y, si lo hubo, el del bot: revertirlos y comprobar que el árbol es igual al del tag (es el caso de la sección 4 del plan);
- si hay commits ajenos: revertir solo el commit único (y el del bot) y conservar los ajenos, comprobando el resultado archivo por archivo, con revisión independiente antes de subirlo;
- volver al árbol del tag descartando también los ajenos, con su acuerdo expreso;
- corregir hacia delante con un commit nuevo.

## 5. Bajas aplazadas de la revisión del Paso 05

- **Enlaces de Inicio del preview (hallazgo 5).** `src/shell.html:42,51`: cuando el preview se abre como archivo, `href="index.html"` resuelve a `.qa-previews/index.html`, que no existe. Opciones: documentarlo como limitación o servir el preview bajo una ruta que conserve la igualdad de bytes.
- **Orden build/referencia en pruebas EOS/pyfa (hallazgo 6).** Ver §2.3.
- **Herramientas OQS (hallazgo 7).** Ver §1.
- **Revisión final D10, P3-02 (pueden esperar; fuera del sitio publicado):**
  - Enlaces de Inicio del preview `file:` (hallazgo 5, arriba).
  - Utilidades locales que aún apuntan a la prueba retirada `browser_omega_local_eos`: `tools/mining/omega_candidate_gate.py:106–111` y `tools/mining/omega_browser_regression.py:44` (hallazgo 7, §1).
  - Formato: `git diff --check 47204b5` señala saltos de línea Markdown, el CSV `docs/references/Gas Cloud Harvester II (60314).csv` con CRLF (copia original, SHA-256 verificado; no se toca) y un espacio final en `src/js/domain/omega-fit-cycles.js:91`.
  - Revisión D10 de la v2, Baja-02: confirma los tres puntos anteriores, que siguen aplazados.

## 6. Trabajo nuevo posterior a la integración

Necesita una decisión del propietario; no es parte de la integración.

- **Revisión de textos (D7):** 45 claves de `ui.json` con texto de main frente a `329b2db`. Lista en [INTEGRATION_DECISIONS.md §6](INTEGRATION_DECISIONS.md).
- **Propuestas «234»:** apoyo de flota, D H M S, panel de precio m³/h, ISK/h en tarjetas, «Días de Minado», copy costo/presiona, más cinco claves `lunar.*` (ver INTEGRATION_DECISIONS §7).
- **Vista de diagnóstico `omega-local-view.js`:** ver §1.
- **Reglas CSS `.omega-product*` inertes en el build normal.** Decisión por defecto: se quedan; `build.py` no cambia. Quitarlas es una decisión aparte (INTEGRATION_DECISIONS §2).
- **D14:** `buyDepth`, `sellDepth` y `complete` se calculan en el build normal sin consumidor (INTEGRATION_DECISIONS §4). Se aceptó así.

## 7. Historial de este archivo

- Paso 05d: §1.
- Paso 05e: D14, hallazgos 1 y 5–7.
- Paso 06:
  - D14 se documenta en INTEGRATION_DECISIONS §4 y en DSS;
  - se añaden §3, §4 y §6.
- Paso 06d: adjuntos Fuel Blocks excluidos y `EVE_PRODUCT_DESIGN_PROTOCOL.md` fuera de la integración (§4).
- Paso 07: §2 aplicado en los workflows; versión provisional 1.0.235 (D8).
- Paso 07c: §4, versión final y comprobación de coincidencia de versiones antes de publicar.
- Paso 07d: `candidate-plan.yml` limitado al reordenamiento de Playwright (revertido en 07f).
- Paso 07f: `candidate-plan.yml` restaurado desde `e1d424b` y dormido; referencias EOS/pyfa no versionadas, ejecución local en el gate del Paso 09 (§2, §4).
- Paso 08: §3, estado de OQS preparado sin commit (D6).
- Paso 08 (D6 aprobada): bloque TEMPORAL de AGENTS.md, ruta personal, ancla y pendientes de reorganización (§3).
- Paso 09: versión final 1.0.236 (§4); `FUEL_BLOCKS_INTEGRATION_PROPOSAL.md` retirada hasta la autorización del propietario (§4); historial de la rama y datos locales (§4); plan de publicación en [INTEGRATION_PUBLISH_PLAN.md](INTEGRATION_PUBLISH_PLAN.md).
- Paso 09g–09h: rutas personales nuevas sustituidas; opción B (commit único en `Fikolasty/publicar-1.0.236`) y plan de publicación actualizado (§4).
- Pasos 09i–09m: correcciones de la revisión final D10 (§4), P3-02 (§5) y rama `Fikolasty/publicar-1.0.236-v2`.
- Pasos 09n–09o: correcciones de la revisión D10 de la v2 (§4), Baja-02 (§5) y rama `Fikolasty/publicar-1.0.236-v3`.
- Paso 09p: correcciones de la revisión D10 de la v3 (§4), checklist común de los bloques y rama `Fikolasty/publicar-1.0.236-v4`.
- Paso 09q: reversión simplificada al caso limpio por decisión del propietario tras la revisión D10 de la v4 (§4), y rama `Fikolasty/publicar-1.0.236-v5`.
- Paso 09r: checklist por contenido, bloque `pages` sin residuos, plan reorganizado y «Reversión manual» (§4).
- Paso 09s: correcciones de la revisión D10 de la v5 (§4): recorrido con `INCIERTO`, tag reanudado en el checkout, «Reversión manual» con punta fija, y rama `Fikolasty/publicar-1.0.236-v6`.
- Paso 09t: reversión automática eliminada por decisión del propietario tras la revisión D10 de la v6, checklist con formato estricto y rama `Fikolasty/publicar-1.0.236-v7` (§4).
- Paso 09u: permiso del bot comprobado antes de avanzar main, checklist por clases de contenido con bloques fijados y rama `Fikolasty/publicar-1.0.236-v8` (§4).

## Cadena de agentes · publicar-main-herramienta-tools-agentes

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `tools/agentes/cadena.py:755`: Si Codex devuelve `0xC000013A` dos veces, `revisar` captura `SubprocesoInterrumpido` como un error ordinario y vuelve a invocarlo. El proceso puede ejecutarse cuatro veces y acabar registrado como Codex no disponible. Además, `git_bytes` llama directamente a `subprocess.run` y omite el reintento.

## Cadena de agentes · bloque-produccion-fuel-blocks-seccion

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/js/ui/production.js:276`: El formato también redondea entradas manuales con más de cuatro decimales. Al introducir 7.12345 y repintar fuera del campo, la base muestra 7.12345 y la candidata muestra 7.1235, aunque el cálculo sigue usando 7.12345. La prueba con 7.125 no detecta esta diferencia.

## Cadena de agentes · fuel-blocks-perfil-industrial-1

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/styles/95-production.css:368`: En Light, la regla del borde normal tiene más especificidad que la de `:invalid`. Tras escribir `70,50` y salir del campo, el importe se rechaza pero el borde conserva su color normal. La prueba solo comprueba la validez interna.
- [P2] ronda 1 `tests/browser_inventory207.py:377`: La prueba de foco espera a que el catálogo termine de cargar en Materiales antes de abrir el perfil. La aserción del `summary` pasa sin atravesar el repintado asíncrono que dice comprobar.
- [P2] ronda 2 `src/js/ui/production.js:460`: Si falla la resolución del nombre al entrar directamente en Resultado, recuperar la conexión y pulsar «Consultar Costo de Instalación» solo vuelve a pedir los precios ajustados. La comprobación focalizada confirmó que la resolución del sistema no se reintenta y la instalación sigue pendiente.
- [P2] ronda 2 `src/js/services/production.js:161`: Una respuesta de índices con `cost_indices` como objeto hace que `productionSystem()` lance un `TypeError` aunque ESI haya devuelto seguridad válida. Con un rig seleccionado, este fallo deja pendientes las cifras que ya podrían calcularse.
- [P3] ronda 2 `src/js/ui/production.js:515`: La fecha de la consulta se guarda como texto en el idioma activo cuando llega la respuesta. Al cambiar de idioma sigue en el formato anterior. Las capturas ES del perfil marcado muestran la fecha con `PM`.

## Cadena de agentes · produccion-fuel-blocks-1-mostrar

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/js/ui/production.js:466`: El pintado y la decisión de detener el intervalo consultan el reloj por separado. Reproduje que, si el último trabajo vence entre ambas consultas, la tarjeta queda «En curso» con el intervalo detenido hasta otro repintado.
- [P2] ronda 1 `src/js/ui/production.js:367`: Un conflicto sobre un trabajo descarta otras marcas pendientes del mismo lote. Reproduje que A conserva en memoria la marca del trabajo 0 tras fallar el guardado, B termina el trabajo 1 y A intenta cancelar el 1 desde su vista desactualizada. La marca del trabajo 0 desaparece y el aviso de guardado se reemplaza por el de cambio entre pestañas.
- [P2] ronda 2 `src/js/ui/production.js:508`: El clic aplica la acción de la tarjeta sin comprobar su estado al momento de guardar. Con un trabajo válido de 180,61344 s, el tic de los 180 s todavía ofrece «Cancelar» y la mutación guarda esa marca a los 180,807 s, cuando el calendario ya da «Lista».
- [P2] ronda 2 `src/js/ui/production-jobs.js:14`: La lectura acepta un valor finito de perJob cuyo calendario desborda. Con perJob de 1e306, reproduje un lote aceptado cuyo primer trabajo queda «En curso» con tiempo y progreso NaN y mantiene activo el intervalo.

## Cadena de agentes · produccion-fuel-blocks-menu-superior

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/js/ui/production.js:296`: El estado recibe `stockUncertain(r.id) && r.missing`. Si el inventario incluye una ubicación sin resolver para un material cuyo stock conocido ya cubre el lote, la tarjeta muestra «Completo» y una barra del 100 %. El diseño aprobado da prioridad a «Inventario incompleto» y a una barra vacía siempre que el stock sea incierto.
- [P2] ronda 1 `src/js/ui/production.js:116`: Sin autorización de inventario, el selector muestra literalmente la preferencia guardada. Si se configuró el sistema mediante un ID numérico válido como `30000142`, Materiales muestra ese ID como texto visible. La prueba de nombres cubre las opciones del catálogo, pero deja fuera este marcador.
- [P2] ronda 2 `src/styles/50-navigation.css:252`: Con Producción activa, al pasar el puntero sobre «Fuel Blocks», la regla de hover gana por especificidad y sustituye el fondo azul aprobado por --void. Ocurre en ambos temas.
- [P2] ronda 2 `src/js/ui/settings.js:107`: Si el foco está en «Fuel Blocks» tras pulsar Flecha abajo, redimensionar la ventana oculta el botón enfocado y deja el foco en el documento. Se pierde el punto de retorno al disparador.
- [P3] ronda 2 `src/js/ui/production.js:300`: Con 58 unidades de 100, la barra ocupa el 58 %, pero su etiqueta accesible anuncia «Tienes 57 %». La comprobación focal confirmó que Math.floor redondea hacia abajo el error de coma flotante.

## Cadena de agentes · inventario-pegado-inteligente-tipo-janic

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/js/inventory/parser.js:124`: La variante con cantidad intermedia se corta en el primer token numérico. Para `Navy Cap Booster 400 10 Capacitor Booster Charge` se consulta `Navy Cap Booster` y se omite `Navy Cap Booster 400`, por lo que se pierde la fila.
- [P2] ronda 1 `src/js/inventory/parser.js:135`: Sin tabuladores, un doble espacio dentro del nombre se interpreta como un límite de columna. `navy  cap booster 400 2` solo consulta `navy` y termina sin reconocer. La prueba de espacios dobles conserva un tabulador y evita esa ruta.
- [P2] ronda 1 `src/script.js:250`: `pasteSeq` se incrementa cuando empieza el análisis diferido, 500 ms después de `input`. Si la consulta anterior termina en ese intervalo, publica sus items y su estado aunque el textarea ya contenga el pegado nuevo.
- [P2] ronda 1 `src/script.js:256`: Al quitar un item leído en modo de respaldo, la caché inteligente puede devolver un nombre distinto del que figura en el listado. Si ya se cacheó `Navy Cap Booster 400` y luego falla ESI para otro nombre del lote, el lector clásico interpreta `Navy Cap Booster 400` seguido de un tab como `Navy Cap Booster`, pero la acción de quitar compara contra el nombre completo y deja la línea intacta.
- [P2] ronda 1 `src/script.js:142`: Si ESI falla y el lector clásico devuelve cero filas, la condición `pasteNote.count` impide mostrar el aviso de respaldo. El usuario recibe el error de formato y no sabe que se usó el lector clásico.
- [P2] ronda 1 `src/styles/40-sales-ui.css:911`: El estado «No reconocí ningún item» conserva el ámbar de `.status.err` en Dark. En Light con Tasación, la regla de tema para `.paste .status` impone `#292723`. El diseño pide rojo para este estado en ambos temas.
- [P2] ronda 2 `src/script.js:159`: Si un pegado deja líneas sin reconocer y el siguiente espera a ESI, `#pasteMiss` sigue mostrando las líneas del pegado anterior. Si se cambia el idioma durante esa espera, el mensaje «Reconociendo items…» también conserva el idioma anterior hasta que llegue la respuesta.

## Cadena de agentes · produccion-fuel-blocks-trabajos-personaj

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P3] ronda 1 `src/js/domain/production.js:16`: El validador acepta arrays dispersos porque `every` y `reduce` omiten los huecos. Reproduje que una llamada directa con `[12,,1]` y 13 trabajos devuelve `valid: true`, pero las tandas y la duración son `NaN`.

## Cadena de agentes · produccion-fuel-blocks-pestana-resultado

- [P3] `src/js/ui/production.js`: Resultado conserva debajo de los bloques nuevos (§5) la comparación anterior por bloque, «Ganancia según cómo vendes» y el análisis de venta. Decidir si se integran o se retiran. — Resuelto en produccion-fuel-blocks-plan-paso (FB-CHECKLIST-01): los dos primeros se retiran y el análisis se conserva en azul.

## Cadena de agentes · produccion-fuel-blocks-plan-paso

- [P3] `tests/browser_global_brand.py`: el subcaso 630 px · EN · oscuro falla de forma intermitente en gates al abrir Ajustes/Ayuda (también en produccion-fuel-blocks-trabajos-personaj); pasa 5/5 en local. Revisar la espera tras la animación del panel.
- [P2] ronda 1 `src/js/ui/production.js:399`: El redondeo independiente impide comprobar en pantalla que GANASTE es VENDES POR menos GASTASTE. Con un ingreso de 359.60 ISK y un gasto de 1.20 ISK, la cabecera muestra 360, 1 y 358, aunque 360 menos 1 da 359. La copia también toma los valores redondeados.
- [P2] ronda 1 `src/styles/95-production.css:449`: La cifra copiable de TOTAL hereda white-space: nowrap de la línea 246 y puede rebasar su tarjeta. A 390 px, un importe unitario aceptado de 90,000,000,000,000 ISK produjo un total que sobresalió 35 px de la tarjeta en ambos temas, aunque la comprobación de scroll horizontal de la página pasó.
- [P2] ronda 1 `src/js/ui/production.js:830`: El lector acepta pagos de hasta 1e15 ISK, pero parseIskInput rechaza cualquier importe superior a Number.MAX_SAFE_INTEGER / 100 antes de que se evalúe el límite de Resultado. Confirmé que 100,000,000,000,000 ISK se restaura desde almacenamiento y se rechaza al introducirlo en el campo.
- [P2] ronda 1 `src/js/ui/production.js:549`: Si se produce en Jita y se elige una orden o compra instantánea, el paso 4 indica transportar material «desde Jita a Jita». Reproduje 254.7 m³ de volumen con 0 ISK de courier.
- [P2] ronda 1 `src/js/ui/production.js:1044`: Dos copias del mismo chip dentro de 1.2 segundos dejan «✔ Copiado» como texto permanente hasta el siguiente repintado. El segundo clic guarda el aviso como si fuera el nombre original del chip.
- [P2] ronda 1 `src/shell.html:139`: Los dos ajustes nuevos se añaden bajo «Sistema de Producción» en General. Falta el grupo «Producción» aprobado, que da a ambos campos un encabezado y un nombre accesible compartidos.

## Cadena de agentes · produccion-plan-rediseno-personajes-tarj

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/js/ui/production.js:42`: `savePlan()` guarda planes que el estimador rechaza por superar el límite de 10.000 trabajos. Verifiqué que un plan de 910 personajes con 11 trabajos se serializa y vuelve a cargar con 10.010 trabajos, dejando la estimación inválida tras recargar.

## Cadena de agentes · pasos-hielo-ozono-faltantes-produccion

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/js/ui/production.js:653`: Con PI cubierto, hielo marcado como hecho con «Orden» y Liquid Ozone como única cantidad desconocida, el transporte queda correctamente como paso actual. Sin embargo, haulFigures convierte la falta desconocida en 0 m³ y 0 ISK, y la descripción afirma «No necesitas courier».
- [P2] ronda 1 `src/js/ui/production.js:1175`: Si el usuario marca PI como hecho, después cubre sus faltantes en Materiales y activa «Deshacer» con el teclado, PI pasa a «Ya lo tienes». El repintado elimina el botón enfocado y el selector de retorno busca «Ya lo conseguí», que ya no existe en ese estado.

## Cadena de agentes · fuel-blocks-implante-repetir-lote

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/js/ui/production.js:679`: Con ×3, Pasos calcula materiales y tiempo para tres lotes, pero «Instala los trabajos» sigue mostrando únicamente los trabajos y runs de un lote. Quien siga esa instrucción solo fabricará un tercio de los bloques previstos.
- [P2] ronda 1 `src/js/ui/production-jobs.js:70`: `readJobsBatch` valida `repeat` solo en v:2. Un registro v:1 con `repeat:0` se acepta y uno con `repeat:3` puede mostrar «Lote 1 de 3» mientras su calendario conserva la duración de un solo lote.
- [P2] ronda 1 `src/js/ui/production.js:465`: Con inventario ESI parcial fuera de Jita, Resultado calcula el courier a partir de `row.missing` aunque el stock de ese material siga sin resolverse. La tarjeta deja pendiente el coste del material, pero el total de Transporte muestra un importe que puede incluir unidades ya presentes en el hangar.
- [P2] ronda 1 `src/js/domain/production.js:88`: `productionEstimate` acepta `repeat:null` y devuelve un lote válido con `repeat:1`. El contrato reserva ese valor por defecto para un campo ausente y exige `valid:false` para valores explícitos fuera de 1 a 99.
- [P2] ronda 1 `src/i18n/ui.json:5760`: La ayuda de Resultado afirma en ambos idiomas que el stock del hangar vale lo que costaría hoy en Jita. Fuera de Jita, el cálculo descuenta el courier evitado, por lo que el texto ya no explica el coste real mostrado.
- [P3] ronda 1 `docs/DSS.md:3469`: La rama no incluye el `RESUMEN.md` previsto. El DSS registra el factor del implante y que «Mi Precio» sigue siendo entero, pero no deja trazada la cadena multiplicativa completa en el resumen solicitado.
- [P2] ronda 1 `src/js/ui/production.js:498`: Con compra de materiales en Jita y producción fuera de Jita, la línea de Resultado dice «sin transporte» al vender localmente aunque la inversión incluya el courier de entrada. Con 150 ISK de entrada y 500 ISK de salida, al vender en Jita esa línea muestra 500 ISK y el total de Transporte muestra 650 ISK. La discrepancia existe en ES y EN.
- [P3] ronda 1 `src/styles/95-production.css:397`: El botón «×» mide 28 px de ancho y 40 px de alto. La regla más específica `#production .fp-fields button` impone `min-height:var(--control-h)` y prevalece sobre los 28 px del botón.

## Cadena de agentes · cuenta-base-esi

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/styles/92-settings-general-header.css:113`: El diseño aprobado pide tabla desde 630 px. La captura de 630 px muestra tarjetas y la prueba espera que la tabla aparezca únicamente a 1440 px entre los anchos probados. Los navegadores que carecen de consultas de contenedor reciben la rejilla de nueve columnas también en móvil.
- [P2] ronda 1 `src/js/services/esi.js:220`: Borrar Caché conserva las promesas `catWait` y `ccpWait`. Si hay una consulta en curso, la siguiente reutiliza esa promesa y la respuesta anterior puede volver a poblar la caché después del borrado.

Riesgo aceptado por el propietario (CAMBIO-5, 2026-12-10): los 4 bloqueantes de la revisión 4-2 quedan sin corregir y se integra main tal cual.
- [P0] ronda 4-2 `src/js/services/accounts.js:141`: Si EVE responde HTTP 200 tras consumir el refresh y el cuerpo se trunca o agota el plazo, el rechazo de resp.json() deja guardado el refresh consumido. La ficha sigue mostrando acceso y «Reconectar» solo aparece tras otro intento fallido.
- [P0] ronda 4-2 `src/js/auth/eve-sso.js:91`: Si una ficha importada recibe un refresh rotado, agota el plazo de JWKS y la cuota impide guardar el refresh nuevo, Accounts guarda refresh:null y lanza el error. La pestaña que inició la renovación no recibe un evento storage por su propia escritura y queda mostrando acceso sin «Reconectar».
- [P1] ronda 4-2 `src/js/auth/eve-sso.js:83`: Con el primer refresco de A retenido en el modo sin Web Locks, cambiar de A a B y volver a A invalida la renovación original. La continuación de B vuelve a leer el activo e instala una sesión de A, pero ninguna activación ejecuta syncAlliance() ni sync(). A aparece conectado con valores manuales y sin detectar su mercado automático.
- [P1] ronda 4-2 `src/js/services/accounts.js:75`: El respaldo acepta cualquier clave booleana dentro de Ajustes.ui. Una copia con ui.unknown:true supera la validación aunque la aplicación solo lee y escribe ui.light. Al confirmarla, la restauración sustituye los ajustes y elimina los planes ausentes pese a que el archivo incumple el esquema.

## Cadena de agentes · mineria-sistema-hielo

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/js/domain/ice-mining.js:11`: El redondeo previo a Math.ceil altera la fórmula para volúmenes válidos. Con bloques de 1 000 m³, 1 000,0000001 m³ devuelve 1 u en vez de 2 u y 0,0000001 m³ devuelve 0 u en vez de 1 u.
- [P2] ronda 1 `src/js/domain/ice-mining.js:25`: El formato decide si muestra segundos después de redondearlos. Reproduje que 59,25 s aparecen como «1 min», aunque el diseño pide mostrar en segundos toda duración inferior a un minuto.
- [P2] ronda 1 `src/mining.css:650`: El campo de sistema declara 36 px, pero la regla de sesión de mayor especificidad fija el alto en 32 px. Su rejilla también coloca la entrada 4 px por debajo del selector de Material, como se ve en las capturas de escritorio de ambos temas.
- [P2] ronda 2 `src/mining.js:106`: Si un guardado v1 trae iceUnit igual a «u» y un iceAmount ausente, nulo o de tipo texto, la restauración conserva el número predeterminado 100 000 y lo interpreta como unidades. Reproduje que los tres casos terminan en 100 000 000 m³, mil veces el volumen predeterminado.
- [P2] ronda 2 `docs/INTEGRATION_PENDING.md:386`: El defecto de restauración de la unidad de hielo sigue listado como pendiente aunque `383b395` lo corrigió. Falta registrar su resolución y la prueba de regresión en `docs/OQS/QUALITY_LEDGER.md`.

## Cadena de agentes · industria-personajes

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/styles/95-production.css:681`: Las filas de trabajos reservan y muestran iconos de 24 px frente a los 32 px aprobados. En las capturas con imágenes fallidas tampoco se ve el respaldo neutro de los iconos de trabajo.
- [P2] ronda 2 `src/js/ui/production.js:1520`: El temporizador inicia la recarga sin solicitar un repintado. Si ESI tarda, la tarjeta y Planeación siguen mostrando el chip, el implante y el tiempo caducados aunque el cálculo ya los trate como pendientes.
- [P2] ronda 2 `src/js/ui/production.js:439`: Con `pending:'chars'`, Producción Prevista oculta el impuesto por trabajo y por lote aunque ambos importes estén calculados. La espera de un implante o una habilidad solo debe afectar el tiempo y sus derivados.
- [P2] ronda 2 `src/js/ui/production.js:998`: Cuando «Reintentar» tiene éxito, el botón desaparece. La búsqueda por acción e id queda sin destino y el respaldo por posición tampoco recupera el foco si en ese lugar ya no hay un botón. La prueba espera que desaparezca el error, pero no comprueba el foco final.
- [P2] ronda 2 `src/js/services/industry.js:238`: El catálogo deduplica los nombres ya resueltos, pero no las consultas en curso. Confirmé dos peticiones para un mismo tipo con dos llamadas simultáneas. En Industria, la llegada sucesiva de lecturas de varios personajes puede repetir ese POST.
- [P2] ronda 1 `src/js/services/industry.js:282`: Reproduje que una sola carga inicial de un personaje no activo ejecuta tres renovaciones de token. Las tres lecturas llegan al `await` antes de que exista el memo, se serializan bajo el candado global y consumen parte del plazo de 20 segundos.
- [P2] ronda 1 `src/js/ui/production.js:962`: Un trabajo `paused` con `end_date` en el pasado aparece como «Listo» aunque siga ocupando un slot. CCP confirma que los trabajos pausados por un servicio fuera de línea esperan a que vuelva el servicio. [Soporte oficial de EVE Online](https://support.eveonline.com/hc/es/articles/209985225-Estructuras-de-Upwell-Datos-b%C3%A1sicos)
- [P2] ronda 2 `src/js/ui/production.js:64`: Mientras se esperan las habilidades vinculadas, `holdTime()` oculta la duración pero conserva `jobLong`, calculado con niveles de relleno. Reproduje con 3500 runs de Helium Fuel Block que Planeación avisa que el trabajo supera 30 días durante la carga, aunque con Industry V y Advanced Industry V dura 24 días y 19 horas.
- [P2] ronda 2 `src/js/ui/production.js:435`: La caja de tipo de Estación Producción usa el nombre completo de la estructura. Una selección válida como «Upwell Palatine Keepstar» rebasa sus 84 px y queda recortada por `white-space: nowrap` y `overflow: hidden` en ambos temas.

## Cadena de agentes · alineacion-trabajos-principal

Defecto pendiente, no relacionado con esta tarea; no se corrige aquí.
- [P2] carrera de Ajustes entre pestañas tras importación deshecha: `tests/browser_accounts_esi.py` `AccountsTests.test_a_rolled_back_import_never_rewrites_a_settings_save_already_done_in_the_other_page`, aserción en la línea 622, síntoma `AssertionError: '70' != '71'` («the page with nothing pending never writes its older Settings again»). Falla en la batería completa local, también en la base `5d1392f`; sola es intermitente en Windows (2 de 4); en GitHub pasa. Causa diagnosticada en la tarea `estabilizar-prueba-cuentas`: `src/js/services/accounts.js:324` borra `mm.eve.accounts.v1` al deshacer la importación y `src/js/services/eve-sso.js:435` hace `reconcile` en la página congelada → `restoreManual` → `stSave` guarda los Ajustes viejos. Arreglo de la app pendiente: tarea C no abierta por decisión del propietario. El propietario dio la orden ACEPTA FALLO para esta única prueba en el gate T-chromium.

## Cadena de agentes · tarjetas-personaje

Mejora pendiente, aceptada por el propietario para publicar; no se corrige en la tarea.
- [P2] Planeación → Tu Lote, `src/styles/95-production.css` y `src/js/ui/production.js`: con un Alt plegado («Igual» marcado) la tarjeta muestra solo la cabecera, así que el aviso ámbar de «sin slots libres» no se ve hasta desplegarla. Mejora pendiente: mostrar un punto ámbar en la cabecera plegada.

## Cadena de agentes · menu-manufactura-lateral

Hallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.
- [P2] ronda 1 `src/styles/50-navigation.css:94`: Al pasar el puntero por el engranaje o la Guía, el icono conserva `--txt` en ambos temas. Al retirar el fondo de hover se perdió la respuesta visual que el diseño pedía mantener mediante un cambio de color. La prueba compara fondo, borde y sombra, pero omite el color.
