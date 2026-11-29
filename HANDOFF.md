# HANDOFF — Market Moves+ (gestor-ventas-eve)

Redactado el 2026-11-26. Corregido el mismo día con el informe de auditoría independiente de HANDOFF.md.
Rama: `Fikolasty/docs-handoff`.

**Fuentes leídas**
- `CLAUDE.md`
- `AGENTS.md`
- `CONTINUIDAD_*.md`
- `CHANGELOG.md`
- `docs/OQS/*`

**Consultadas solo en lectura**
- `docs/MARKET_MOVES_EXECUTION_PLAN.md`
- `docs/HANDOFF_MINING_234.md`
- `build.py`
- los workflows
- los logs de `.qa-previews/` del checkout original `<ruta local>`

**Cómo leer las marcas de procedencia**
- **[auditoría]**: dato tomado del informe de auditoría independiente del 2026-11-26. El auditor solo leyó: `git log/show/ls-remote`, `gh run list`, `curl` a Pages y una ejecución de `node tests/mining-price-flow.cjs`.
- **[verificado]**: lo comprobé yo con `git fetch origin` y `git show origin/main:…`.
- **[observado]**: lo inspeccioné directamente en la primera redacción.
- **no confirmado**: no se puede establecer con los archivos ni con la auditoría.


> **Nota de integración (Paso 06, rama `Fikolasty/integracion-06-docs`).** Este HANDOFF describe `329b2db` y se conserva como historia. Lo que dice sobre el build ya no aplica a la integración: con D5 el build normal no lleva la candidata Plan Omega, y `python build.py <ver> --omega-local` genera `.qa-previews/omega-local.html` con la candidata (no el diagnóstico de §5). Estado de la integración: [docs/INTEGRATION_DECISIONS.md](docs/INTEGRATION_DECISIONS.md) y [docs/INTEGRATION_PENDING.md](docs/INTEGRATION_PENDING.md).
---

## 0. Divergencia con origin/main (leer primero)

- **LIVE es v1.0.235.**
  - `origin/main = 47204b5`, commit «build: publish Market Moves+ 1.0.235 from modular sources» del 2026-11-15 18:52 UTC **[verificado]**.
  - Fuente `8cd3eb0`. Los 4 workflows (Build, Versiones, Verificación minera, Rebuild) terminaron en `success`, run `43748024967` **[auditoría]**.
  - El HTML que sirve `https://fikolasty.github.io/gestor-ventas-eve/` es idéntico byte a byte al `index.html` de `origin/main`: blob `0690cbdc…`, SHA256 `aaf50f66…` **[auditoría]**.
- **Esta rama parte de v1.0.189 y está 150 commits detrás de `origin/main`.**
  - La merge-base es `61ced55` (v1.0.189) **[verificado]**.
  - `git rev-list --left-right --count HEAD...origin/main` devuelve `3 150`: 3 commits propios (`c61044c` WIP no certificado, `fdc6d58` CLAUDE.md y el de este HANDOFF) y 150 por detrás **[verificado]**.
- **Publicar esta rama haría retroceder el CI.** El commit `c61044c` trae archivos más viejos que los del remoto **[auditoría; verificado]**:
  - `rebuild-market-moves.yml`: compila `1.0.211` aquí y `1.0.235` en el remoto.
  - `build-site.yml`: compila `1.0.211` aquí y `1.0.213` en el remoto.
  - `CHANGELOG.md`: aquí faltan las entradas de v1.0.212 y v1.0.213, que el remoto sí tiene, sin etiqueta LIVE.
  - Rebuild en el remoto además ejecuta `browser_production205…test_composition_and_editing`; la copia local no.
- **El `index.html` local no es el LIVE.**
  - El de este worktree (SHA256 `C2A66240…8DDC5`) también dice `v1.0.235`, pero es un build local distinto del publicado (`aaf50f66…`) **[auditoría]**.
- **Hay dos «Plan Omega» distintos. No confundirlos.**
  - El de LIVE: v1.0.235 (`89119d2`) añadió la pestaña con `data-guide-view="omega"` en `shell.html`, sobre el Omega antiguo de `mining.js` **[auditoría]**.
  - El de esta rama: la candidata OQS (`omega-product-view.js`, sección 2), que no existe en el remoto **[auditoría]**.
- **AGENTS.md diverge del remoto.** Las secciones «Omega Quality System (OQS)» y «Continuidad permanente de Plan Omega» (que incluye la regla de que «Continúa» autoriza retomar) solo existen en la copia local **[auditoría]**.
- Los tres `CONTINUIDAD_*.md` de la raíz son históricos: B.20 → C.2, octubre de 2026, v1.0.156–159.

**Consecuencia:** cualquier trabajo que deba publicarse tiene que partir de `origin/main`, trasladando solo los cambios intencionales tras revisar el diff. Es lo mismo que recomienda `docs/HANDOFF_MINING_234.md`.

---

## 1. Terminado y certificado

### Producto LIVE

**Última LIVE: v1.0.235** (sección 0) **[auditoría]**.

Límites de esa certificación **[auditoría]**:
- No hay en el remoto un documento de certificación (DSS/plan) para v1.0.234 ni v1.0.235. El último «LIVE» registrado en documentos remotos es v1.0.233.
- La afirmación «v1.0.234 LIVE» solo aparece en `docs/HANDOFF_MINING_234.md`, que existe solo en local.
- No hubo revisión visual humana documentada de v1.0.235 ni prueba de ESI/SSO real.
- El auditor no leyó el detalle de los pasos de cada workflow, solo su resultado `success`.

**Contenido v1.0.212–v1.0.235**, según los mensajes de commit del remoto, del 12 al 15 de noviembre **[auditoría]**:

| Versiones | Contenido |
|---|---|
| 212–216 | Producción: inventario y comparación de costos, selector de sistema y presupuesto, filtro de stock por estación, cabecera compacta, ajuste tablet, costos de instalación |
| 217 | Rutas de workspace compartibles, que se restauran tras el login de EVE |
| 218–221 | Guía de minería lunar con herramientas nativas, nave ganadora destacada, escenarios editoriales, fondo/tipografía |
| 222–226 | Comparación editorial de naves y soporte de flota, guía de escenarios aprobada, limpieza CSS, guía editorial de fittings |
| 227–229 | Biblioteca de fittings por nave, fittings Hulk, selector anclado, paneles Hulk independientes |
| 230 | Minería y Skills agrupadas bajo Guías, encabezados cobre |
| 231–233 | Entrenamiento y calculadoras en la guía comparativa, compresión on-grid, títulos y patrones de diseño |
| 234 | Primera Operación y protección de la marca global |
| 235 | Sesión minera compacta, chevrons compartidos, pestaña Plan Omega (antigua), etiqueta bilingüe de volumen efectivo |

**Publicaciones con gates fallidos antes de publicar** **[auditoría]**:
- v1.0.222, 223, 228, 234 y 235.
- La 235 falló dos veces: `CI_FAILURE.md` con «source_checks: failure» y una ejecución de Rebuild en failure.

**Versiones anteriores documentadas en local**
- Cierres LIVE certificados v1.0.192–v1.0.211, en `CHANGELOG.md` local.
- Cierres LIVE v1.0.199–v1.0.202, en `AGENTS.md`.
- `CHANGELOG.md` además tiene una entrada «v1.0.199 — candidata» en la línea 1690 **[auditoría]**.
- Límite que se repite en todas: ESI/SSO real de extremo a extremo no se ha probado. Sus fuentes son `AGENTS.md` y `CHANGELOG.md` v1.0.207–v1.0.209.

### OQS (estados confirmados correctos por la auditoría)

- **OQS v1.0 APPROVED_LOCAL** (2026-11-25), como metodología obligatoria. No autoriza commits ni publicación. Fuentes: `docs/OQS/MARKET_MOVES_IMPLEMENTATION.md` y `AGENTS.md` §OQS.
- Piloto OQS-PILOT-001, Hulk Gas Tech II. Fuentes: `docs/OQS/MARKET_MOVES_IMPLEMENTATION.md` y `docs/OQS/QUALITY_LEDGER.md`.
  - **G05 PASS** y **G09 PASS**, con certificación independiente.
  - G01–G04: PASS histórico, pero la certificación OQS sigue en NOT_RUN.
  - G06–G08: NOT_RUN.
- **OQ-006, OQ-007 y OQ-009 cerrados**, con segunda revisión independiente (`docs/OQS/QUALITY_LEDGER.md`).

---

## 2. Implementado pero pendiente de certificación

### Plan Omega: candidata canónica OQS (no es el Plan Omega de LIVE)

**OQ-008 OPEN.** No hay paquete de certificación final, commits, publicación ni cambios a LIVE (`docs/OQS/PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`).

**Qué está integrado en local** (`docs/OQS/QUALITY_LEDGER.md` y `PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`)
- `OmegaPlanner.run` y `OmegaPersistence`.
- Cuatro pestañas en `omega-product-view.js`, montadas solo en file/localhost.
- 54 variantes mineras y 3 apoyos.
- Catálogo de 88 materiales y 72 recetas (SDE 3744011). Dogma/EOS sigue en SDE 3724492.
- Moon.

**Último gate documentado: candidata 01 Moon** (`PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`)
- 312/312 Node.
- 16/16 Python.
- 5/5 legacy. Ojo: CI ejecuta 8 pruebas legacy, no 5; las cifras no cuadran **[auditoría]**.
- 5/5 Chromium candidato y 1/1 diagnóstico.
- EOS 76 PASS / 27 N/A, más las matrices T1 23/23, Moon 54/54, gas/ice 40/40 y Moon boost 7/7.
- Iteración 02, SHA256 `35C1074D…6F44`.

**Evidencia posterior, del 26-nov entre 01:08 y 03:58, en el checkout original** **[auditoría]**
- Carpetas `.qa-previews/oqs-candidate-gate-03`, `-04`, `oqs-candidate-product-03` y `-04`.
- **gate-04**:
  - `report.json` tiene **`mining-price-flow` en FAIL** (`ReferenceError: omegaJitaStale is not defined`).
  - Chromium completo 180/180.
- **gate-03**:
  - Una corrida completa dio `FAILED (errors=2)` en `browser_esi_settings`, en pruebas Omega de permisos/snapshot.
  - Una segunda corrida (`browser-full-csp-corrected.log`) pasó 180/180.
- **No confirmado** que gate-03/04 sean la «iteración 03» de la matriz. Ningún documento lo dice; es una suposición del auditor.

**Matriz de aceptación** (`PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`)
- PASS local, con aceptación independiente o del asesor NOT_RUN: M01–M07, T01–T04, E01–E10, S01–S06, P01–P02, A03, U01–U03 y R02.
- **A01 BLOCKED.**
- **A02 PARCIAL.**
- **R01 NOT_RUN** sobre el artefacto final. El 180/180 de gate-03/04 no está registrado en la matriz.
- **Certificación del asesor: NOT_RUN.**

**Bloques B0–B12 con pendientes** (`docs/OQS/QUALITY_LEDGER.md`)
- B0: falta el inventario y la migración.
- B3: falta SP parcial real de ESI y la evolución de barcazas.
- B4: falta cotización real de extremo a extremo y mercados o estructuras privados.
- B6: no hay multipersonaje.
- B8: falta el ranking.
- B9: falta Barge→Exhumer.
- B10: falta el snapshot histórico íntegro.
- B11: falta el benchmark integrado.
- B12: QA en curso.

**Fuera de alcance, no inventado:** Ore convencional, Mercoxit y fits arbitrarios.

### Otros

- **Preview Fuel r6**: pendiente de aprobación según `AGENTS.md`, solo local. **No confirmado** si sigue vigente.

---

## 3. Trabajo en curso y siguiente paso concreto

### A. Producto LIVE (base: `origin/main` v1.0.235)

Pendientes de `docs/HANDOFF_MINING_234.md` §«Qué sigue» **[auditoría señaló que faltaban]**:
1. Rendimiento integrado con MaterialEconomy y selector de apoyo Sin Apoyo/Porpoise/Orca/Rorqual.
2. Cotizador con Sotiyo nullsec y rig T1 como punto inicial.
3. Comprar Naves.
4. Cubrir Omega.
5. Auditoría de desplegables de Minería y de la Biblioteca de Fittings.

Hay además una **auditoría de selectores en curso** (fondo translúcido en el campo cerrado), registrada en `docs/DSS.md` del remoto (`14db52e`) **[auditoría]**.

**No confirmado** cuáles de estos puntos ya están cubiertos por v1.0.235. Por ejemplo, la 235 incluye «chevrons compartidos en los selectores».

### B. Candidata Plan Omega OQS (esta rama, sin publicar)

1. **Partir de la evidencia más reciente**, no del `report.json` del 25-nov que citaba la versión anterior de este documento.
   - Revisar `.qa-previews/oqs-candidate-gate-04/report.json` en `<ruta local>`.
   - Confirmar con un gate nuevo el FAIL de `mining-price-flow`. El archivo de la prueba se modificó a las 03:49, justo después de que empezara gate-04 (03:48). Hoy la prueba pasa en este worktree, pero solo con una ejecución del auditor, sin gate posterior que lo confirme **[auditoría]**.
2. Ejecutar la suite Chromium global final sobre la candidata final y registrar R01 en la matriz.
3. Revisar capturas finales únicas: Dark/Light, ES/EN, estados abiertos y cerrados (`AGENTS.md`).
4. Resolver OQ-014, OQ-015 y los bloqueos M01/M04/T03/A01. Después, revisión independiente del asesor (G08).
5. **Antes de cualquier publicación**, trasladar la candidata sobre `origin/main` (sección 0). No publicar esta rama tal cual.

Siguen vigentes:
- No repetir Pyfa/EOS ni G05/G09.
- No sobrescribir el `index.html` raíz.
- No hacer commit, publicar ni modificar LIVE sin autorización (`PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`).

---

## 4. Defectos abiertos

Fuente: `docs/OQS/QUALITY_LEDGER.md`. La auditoría confirma estos estados.

| ID | Sev. | Estado | Resumen | Condición de cierre |
|---|---|---|---|---|
| **OQ-008** | P2 | **OPEN** | Lógica duplicada en el comparador y falta de una ruta final canónica de Omega | Ruta canónica, integración real, matriz completa y revisión independiente G08 |
| **OQ-012** | P1 | **OPEN** (ruta histórica) | Ventas trata el *Compressed* moderno como lote Batch 100:1. Confunde volumen con cantidad: CCP 2022 confirma 1:1 en unidades. La candidata Omega ya usa 1:1 | Corrección autorizada en Ventas (`src/js/domain/refining.js` `resolveOre`) con el Batch histórico separado y verificación de Ventas antes de publicar |
| **OQ-013** | P1 | **OPEN** (ruta histórica) | Recetas de Bitumens, Coesite, Sylvite y Zeolites desactualizadas frente a SDE 3744011; faltan grados lunares y de hielo | Corregir el catálogo legado con autorización y regresión de Ventas |
| **OQ-014** | P2 | Corrección local, pendiente del último gate | Título Omega todo en naranja; details negros con texto oscuro en Light | Verificación visual con contraste en ambos temas |
| **OQ-015** | P1 | Corrección en pruebas, no certificada | Una página o permiso ESI fallido podía borrar cotizaciones válidas o conservar una identidad no autorizada (`src/mining.js`) | Retener la lectura stale, rechazar libros parciales y limpiar el snapshot revocado (matriz A02) |
| OQ-010 | P2 | Corregido, «reiterar final» | «Copiar plan mínimo» copiaba el EFT | Repetir en el gate final |
| OQ-011 | P2 | Corregido, «reiterar final» | Tabla Comparar desborda a 390 px | Repetir en el gate final |

Otros pendientes:
- **`mining-price-flow` en FAIL en gate-04** (`omegaJitaStale is not defined`). Hoy pasa en un único intento sin gate posterior; el cierre **no está confirmado** **[auditoría]**.
- **`browser_esi_settings` con errors=2 en la primera corrida de gate-03.** La segunda corrida pasó **[auditoría]**. La causa **no está confirmada**.
- **Publicación con gates fallidos** en v1.0.222, 223, 228, 234 y 235 (sección 1) **[auditoría]**. **No confirmado** que haya causa raíz documentada.
- **A01 BLOCKED** y **A02 PARCIAL** (`PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`).
- **Regresiones heredadas `mn-toolbar` y `VM toolsOpen`.** Más tarde se registra que las aserciones se corrigieron y que legacy pasa 5/5 (`PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`). El cierre de `VM toolsOpen` **no está confirmado**.
- **ESI/SSO real nunca certificado de extremo a extremo** (`CHANGELOG.md`, `AGENTS.md`).
- **Métricas institucionales OQS**: NOT_RUN (`docs/OQS/QUALITY_LEDGER.md`).
- **Revisión pendiente** de la serialización canónica y de las habilidades independientes (`docs/OQS/PYFA_AUTOMATED_REFERENCE_REPORT.md`).

---

## 5. Cómo construir y probar

### Build

- Comando: `python build.py <versión>` genera `index.html` desde `src/` (`build.py`; `AGENTS.md`). No edite `index.html` a mano. En CI, el HTML lo genera el bot.
- **Versión a compilar:** el remoto usa `1.0.235` en Rebuild y `1.0.213` en build-site **[verificado]**. Los `1.0.211` de esta rama están desactualizados.
- Build diagnóstico Omega: `python build.py 1.0.235 --omega-local` genera `.qa-previews/omega-local.html`. El build canónico de la candidata se hace en una copia aislada (`docs/OQS/PYFA_REPRODUCE.md`).

### Pruebas, según `.github/workflows/rebuild-market-moves.yml` de **origin/main**

```sh
python3 -m unittest discover -s tests -p 'test_*.py' -v
node --test tests/*.test.cjs
python3 build.py 1.0.235
node tests/mining-smoke.cjs && node tests/mining-types.cjs && node tests/ice-settings.cjs \
  && node tests/mining-price-flow.cjs && node tests/trading-unit-prices.cjs \
  && node tests/market-scenarios.cjs && node tests/financial-accounting.cjs \
  && node tests/skills-integration.cjs                       # 8 legacy en CI (las docs Omega citan 5)
python3 -m pip install playwright==1.56.0 && python3 -m playwright install chromium
PYTHONPATH=tests python3 -m unittest \
  browser_production205.ProductionTests.test_five_navigation_tabs_fit_mobile_with_font_stress \
  browser_production205.ProductionTests.test_composition_and_editing -v
python3 -m unittest discover -s tests -p 'browser_*.py' -v
```

- La línea `browser_production205` con las dos pruebas está verificada en el workflow remoto **[verificado]**.
- Los demás pasos están copiados de la versión local del workflow. **No confirmado** que sean idénticos en el remoto: la auditoría solo señaló como diferencia la prueba adicional.
- Control documental OQS: `node --test tests/oqs-governance.test.cjs`. Subconjunto Omega: `node --test tests/oqs-governance.test.cjs tests/omega-*.test.cjs` (`AGENTS.md`; `docs/OQS/PYFA_REPRODUCE.md`). Estos tests existen solo en esta rama.

### Gate de la candidata Plan Omega (`docs/OQS/PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`)

```powershell
$p = '<ruta a python.exe>'
$env:PYTHONPATH = (Resolve-Path .qa-deps).Path
$env:OMEGA_CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
& $p tools/mining/omega_candidate_gate.py --browser
& $p tools/mining/omega_browser_regression.py --full
```

- `.qa-deps/` y `.qa-previews/` están en `.gitignore` y no existen en este worktree; están en el checkout original **[observado]**.
- **No confirmado** que la ruta del intérprete Codex siga siendo válida en Orca.
- Proyección canónica y comparador EOS, sin repetir Pyfa: ver `docs/OQS/PYFA_REPRODUCE.md`. Hash esperado `1ffb869dcfb1b6a1a388708e4a495e93ffe9ba1b98379652f23038302e67cf2d`.

### Publicación

- Usar solo la conexión **Fiko (Fikolasty)**, con `expected_sha` y `force:false`.
- Antes de decir LIVE: 4 Actions SUCCESS y HTML HTTPS idéntico al build (`AGENTS.md`; `docs/OQS/MARKET_MOVES_IMPLEMENTATION.md`).
- **Nunca publicar desde esta rama** (sección 0).
- Hoy `gh` funciona: `gh run list` respondió en la auditoría. Eso contradice la credencial inválida que registra `docs/HANDOFF_MINING_234.md` **[auditoría]**.
