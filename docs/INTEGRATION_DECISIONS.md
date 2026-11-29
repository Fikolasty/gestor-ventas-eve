# Integración origin/main ↔ docs-handoff · decisiones aplicadas

Estado: **rama de integración local, sin publicar**. Base `origin/main` `47204b5` (v1.0.235 LIVE). Cadena `Fikolasty/integracion-00-base` → `…-06-docs`. Fuente local trasplantada: `329b2db` (`Fikolasty/docs-handoff`). Plan y decisiones del propietario: [INTEGRATION_PLAN.md](INTEGRATION_PLAN.md). Pendientes: [INTEGRATION_PENDING.md](INTEGRATION_PENDING.md).

Marcas: **[V]** comprobado en el Paso 06 sobre el código o con un comando; **[C]** tomado del mensaje del commit citado, sin repetirlo en el Paso 06; **[NV]** no verificado.

ESI/SSO real: **NOT_RUN/BLOCKED** hasta la prueba manual del propietario con login real (D3). Nada de este documento lo sustituye.

---

## 1. Dos «Plan Omega»

No confundirlos:

- **Plan Omega histórico de Minería.** Está en main y en LIVE v1.0.235: pestaña `data-guide-view="omega"` de Guías y claves `lunar.omega*`. Sigue en el build normal [V].
- **Candidata Plan Omega (OQS).** Vino de `329b2db`: `src/js/domain/omega-*.js` (15 módulos), `src/js/ui/omega-navigation.js`, `src/js/ui/omega-product-view.js` y las claves `omega.product.*`. Es lo que D5 deja fuera del build normal.

## 2. D5 · dos modos de build

| | Build normal | Build `--omega-local` |
|---|---|---|
| Orden | `python3 build.py <versión>` | `python3 build.py <versión> --omega-local` |
| Salida | `index.html` (lo que publica Pages) | `.qa-previews/omega-local.html` (carpeta en `.gitignore`); nunca escribe `index.html` |
| Candidata Omega | No: ni los 17 módulos, ni `window.mmOmegaSkills=`, ni la caché Omega de `fetchPrice`, ni el montaje de la vista, ni las 263 claves `omega.product.*` | Sí: los 17 módulos y `src/mining.js` byte a byte |
| Dónde monta la vista | — | Solo donde `omegaCandidateHost()` lo permite: `file:` sin host o `http:` con hostname exacto `localhost` o `127.0.0.1` (Paso 03e) |

Fuente: `build.py` líneas 30–63 y 146–161 (recorte), 265–278 (puerta final) [V]. Cualquier opción distinta de `--omega-local` se rechaza sin escribir (`build.py:36`) [V].

**Invariante.** El build `--omega-local` es idéntico al `index.html` que generaba `38463aa` (Paso 04c, último paso con la candidata en el build normal).
- [V] En el Paso 06, sobre copias de `git -c core.autocrlf=false archive` con `python build.py 1.0.235`: `cmp` sin diferencias. SHA-256 normalizado a LF: `b888e325425532d4318cf865d316314e394636908e1bd82f665f843f07953e6a`. El build normal del Paso 06 da `a80dce15f1ec6794f8894fe4e1546f828e2097b8f6031d34aa824d7298a59dbf` (LF) y es idéntico al de `d7d2277`.
- **Cómo verificar en Windows.**
  - Con `core.autocrlf=true`, un `git archive` sin `-c core.autocrlf=false` exporta CRLF. En esa copia, T-node da 332 pruebas con 6 fallos y `financial-accounting.cjs` falla. Ocurre igual en `d7d2277`: es un falso negativo del entorno, no de la rama.
  - `build.py` escribe en modo texto, así que en Windows el HTML sale con CRLF. Hay que comparar hashes tras normalizar a LF, como recoge R10 del plan.
- No hay una prueba automática que compare contra `38463aa`. `tests/test_build_omega_modes.py` comprueba otra cosa: que `--omega-local` incluye `src/mining.js` byte a byte (`test_omega_build_contains_every_candidate_file_and_the_unchanged_guard`).
- La invariante describe este punto de la integración. Cualquier cambio legítimo posterior en `src/mining.js`, `ui.json` o los `omega-*.js` la rompe por diseño. A partir de ahí, la referencia es el build anterior al cambio.

**Qué queda inerte en el build normal (decisión por defecto: se quedan).**

- *Reglas CSS `.omega-product*`.*
  - Son 48 apariciones de selector: 45 en `src/mining.css` y 3 en `src/styles/themes/light-components.css` [V].
  - Ningún nodo del build normal recibe esas clases: fuera de `omega-product-view.js`, en `src/` solo aparece la cadena en un comentario de `mining.js:238`, dentro de un tramo recortado [V].
  - `build.py` no las filtra y **no se cambia** en el Paso 06. Quitarlas exigiría filtrar CSS en el build y romper la invariante, o editar las hojas. Se quedan inertes hasta una decisión explícita.
- *Llamadas `window.mmOmegaSkills?.(…)` de `src/js/auth/eve-sso.js`.*
  - Son **7 llamadas en 6 líneas**: 33 (dos), 38, 140, 144, 164 y 202 [V].
  - En el build normal el hook nunca se asigna (0 apariciones de `window.mmOmegaSkills=` [V]). El encadenamiento opcional las convierte en no-op.
  - `tests/browser_build_modes.py:75–76` lo comprueba en Chromium.
  - Llegaron con el Paso 02 (D3). El comportamiento ESI de main (pedir skills con scope, limpiar al desconectar) no depende de ellas.
- *Claves `lunar.omega*`.* Son del Plan Omega histórico (§1). No son candidata.

**Conciliación con el texto de docs-handoff «solo con `--omega-local`».**
- En `329b2db`:
  - el build normal integraba la candidata, montada solo en `file:`/localhost (`docs/SDD.md`, sección «Plan Omega · arquitectura candidata local bajo OQS», incorporada en el Paso 06a);
  - `--omega-local` ensamblaba otra cosa: la vista de diagnóstico `omega-local-view.js` en lugar de `omega-product-view.js`.
- En la integración:
  - el Paso 03b (`58ab598`) mantuvo inicialmente la candidata en el build normal;
  - el Paso 05a (`7cd97ca`) aplicó D5;
  - la decisión (c) del propietario (Paso 05d, `314791b`) retiró la vista de diagnóstico.
- Resultado:
  - «Plan Omega solo con `--omega-local`» es literal para la candidata;
  - `--omega-local` ya **no** produce el diagnóstico de `329b2db`;
  - los textos de `329b2db` que dicen lo contrario quedan como historia, con nota en `SDD.md`, `HANDOFF.md` e `INTEGRATION_PLAN.md`.

**Qué build usa cada prueba** [V, por lectura de `tests/`]:

| Prueba | Build |
|---|---|
| `node --test tests/*.test.cjs`, T-mining | Ninguno: leen `src/` (p. ej. `mining-omega-jita-guards`, `omega-esi-retention-notice`) |
| `tests/test_build_omega_modes.py` | Compila los dos modos en una copia temporal |
| `tests/browser_build_modes.py`, `tests/browser_artifact_independence.py` | Los dos, cada caso con su artefacto |
| `tests/browser_esi_settings.py` | Normal en `https://mm.test`; `--omega-local` en `http://localhost` |
| `tests/browser_theme.py`, `tests/browser_select_chevrons.py` | Los dos, según el caso (`omega_page()` o `index.html`) |
| `tests/browser_omega_product_eos.py`, `tests/test_omega_library_groups.py` | `--omega-local` y referencias EOS/pyfa locales no versionadas |
| `tests/browser_omega_navigation.py` | Ninguno: carga `src/js/ui/omega-navigation.js` |
| Resto de `browser_*.py` / `test_*.py` | Normal (`index.html`) |

Helper común: `tests/omega_build.py`.
- Si falta `.qa-previews/omega-local.html`, la prueba **falla**.
- Si faltan las referencias EOS/pyfa, la prueba se **omite** con su motivo.
- Una omisión no cuenta como PASS.

## 3. Mantenimiento del recorte de `build.py`

El build normal quita de `src/mining.js` seis tramos que solo sirven a la candidata (`OMEGA_MINING_BLOCKS`, `build.py:76–91`). Cada tramo se define por un ancla de inicio y otra de fin (`None` = solo el ancla de inicio) y por un SHA-256 fijado.

El SHA-256 se calcula sobre el **tramo cortado más la línea completa anterior y la siguiente**, codificado en UTF-8. `mining.js` se lee en modo texto: un checkout CRLF de Windows da el mismo hash que el LF de CI [V: el procedimiento de abajo reproduce los seis hashes en el worktree CRLF y en la copia LF].

En los dos modos, antes de cortar, el build comprueba:
- que cada ancla aparece una sola vez, que el fin va después del inicio, y que no hay solapes ni anclas ajenas dentro de un tramo;
- el hash de cada tramo;
- que el resto de `mining.js` no usa identificadores de la candidata.

Las comprobaciones usan `require()`/`BuildError`, así que siguen activas con `python -O` (Paso 05e, `d7d2277`).

**Consecuencia.** Un cambio legítimo dentro de esos tramos o en la línea vecina **hace fallar el build**, el normal y también `--omega-local`. Ocurre aunque el cambio no tenga relación con Omega. El mensaje nombra el tramo: `Omega block of mining.js or its neighbouring lines changed…`.

**Actualizar un hash con seguridad:**

1. Haz el cambio en `src/mining.js` y lee el diff (`git diff src/mining.js`) del tramo nombrado y sus líneas vecinas.
2. Confirma tres cosas:
   - el tramo sigue conteniendo solo código de la candidata;
   - no queda código de la candidata fuera de los tramos;
   - el corte no se lleva código de Ventas/Minería.
   Si el cambio movió o reescribió un ancla, actualiza también el ancla en `OMEGA_MINING_BLOCKS`. Debe seguir apareciendo una sola vez.
3. Calcula el hash nuevo desde la raíz del repo, sin tocar `build.py`:

   ```sh
   python3 - <<'EOF'
   import ast, hashlib
   build = open('build.py', encoding='utf-8').read()
   i = build.index('OMEGA_MINING_BLOCKS = (') + len('OMEGA_MINING_BLOCKS = ')
   blocks = ast.literal_eval(build[i:build.index('\nJS_NOISE', i)])
   source = open('src/mining.js', encoding='utf-8').read()   # modo texto, como build.py
   for start, end, pinned in blocks:
       end = end or start
       a, k = source.index(start), source.index(end)
       j = k + len(end)
       line = source.rfind('\n', 0, a) + 1
       before = source.rfind('\n', 0, line - 1) + 1 if line else 0
       last = source.find('\n', j - 1)
       after = source.find('\n', last + 1)
       now = hashlib.sha256(source[before:after + 1].encode('utf-8')).hexdigest()
       print('OK ' if now == pinned else 'CAMBIO', now, repr(start[:60]))
   EOF
   ```

   Replica la ventana de `omega_mining_spans()` (`build.py:103–130`). Si `build.py` cambia esa función, hay que cambiar también este fragmento. Las validaciones de ancla única y orden las sigue haciendo el build.
4. Sustituye en `build.py` **solo** el hash de los tramos marcados `CAMBIO`, después de la revisión del punto 2. No sustituyas hashes a ciegas para «hacer pasar» el build: eso anula la guarda.
5. Vuelve a construir los dos modos y ejecuta:
   - `python3 -m unittest tests.test_build_omega_modes -v`;
   - T-mining;
   - `node --test tests/mining-omega-jita-guards.test.cjs tests/economy-legacy-equivalence.test.cjs`.
   Compara el build normal con el anterior al cambio. Solo debe diferir en lo que pretendía el cambio.
6. Registra el cambio de hash en el commit, con el motivo.

## 4. D14 · libros de mercado en el build normal

**Decisión del propietario** (revisión del Paso 05, registrada en `d7d2277`). El build normal **conserva** el procesamiento de libros de `fetchPriceCore` en `src/mining.js:189–225`. Ese procesamiento:
- valida `Last-Modified` no vacío e igual en todas las páginas;
- rechaza `order_id` repetidos o no positivos;
- acumula `buyDepth`/`sellDepth`;
- calcula la bandera `complete`.

Ese código no está en ningún tramo recortado; `mining.js` no cambia [V].

Motivo registrado con la decisión (`d7d2277`, antes en INTEGRATION_PENDING):
- su comportamiento ya coincide con main y con `38463aa` en buy/sell, consultas, TTL, deduplicación de solicitudes y errores;
- se revisó dos veces de forma independiente (Pasos 03d `2d683a9` y 03e `98cf9c6`) [C].

La comprobación del Paso 06 es la de abajo.

**Qué está verificado:**

- [V] **Prueba diferencial frente a main.** `tests/economy-legacy-equivalence.test.cjs`, caso «finding 2…». Compara el recorrido de libros de main `47204b5`, copiado literal, con el `fetchPriceCore` real en una VM, sobre 1500 libros sintéticos con `min_volume` de todas las formas y varias páginas. Exige cero diferencias en `buy`, `sell` y la secuencia de páginas pedidas. Además fija `buyDepth` frente a las órdenes elegibles. Se ejecuta en T-node.
- [V] **Comparación textual en el Paso 06.** En el `index.html` normal, `fetchPrice` es idéntico al de main. También lo es la cabecera de `fetchPriceCore`: TTL de 5 min, `get()` con pausa por 420/429 y error por `!resp.ok`. Las tres escrituras de la caché Omega van en tramos recortados.
- [V] La deduplicación en vuelo (`priceInflight`) y la poda de 30 min no cambian respecto de main: el texto desde «Deduplica solicitudes simultáneas» hasta `function fetchPrice(` es idéntico al de `47204b5`.
- [NV] Ninguna prueba diferencial ejecuta concurrencia ni rutas de error contra la copia de main. La igualdad de esas rutas se apoya en la comparación textual, no en una ejecución.

**En el build normal**, `buyDepth`, `sellDepth` y `complete` se calculan pero ningún consumidor los lee. Sus consumidores (cotización y colateral de la candidata) están recortados. Ventas (`jitaBook` de `esi.js`) no usa este camino. El revisor lo aceptó así; no se recorta para no tocar `mining.js` ni la invariante.

## 5. D13 · retención ESI en la candidata

**Decisión del propietario.** Guardar explícitamente un perfil o escenario ESI conserva el ID del personaje, los niveles de habilidad y los SP en la biblioteca local (`localStorage` `marketMoves.omegaLibrary.v1`, `src/js/domain/omega-persistence.js:4`) y en el respaldo exportado.
- La lógica de guardado no cambió.
- El Paso 04c (`38463aa`) añadió el aviso ES/EN: clave `omega.product.saving.an.esi.profile.or.scenario.keeps.the.character.id.skill.levels.and.sp.in.this.browser.and.in.exported.backups`, nota `omega-product-note omega-esi-retention` en `src/js/ui/omega-product-view.js:77`.
- El aviso aparece junto a las acciones de escenario y en «Mis personajes», fuera de `role=status`.
- Pruebas:
  - `tests/omega-esi-retention-notice.test.cjs`, en T-node;
  - `tests/browser_theme.py`, sobre el build `--omega-local`.

**Alcance:** solo existe en la candidata, es decir, en el build `--omega-local`. El build normal no guarda nada de esto.

## 6. D7 · textos

**Regla aplicada en el Paso 03a (`ca09f55`):** texto de main, salvo las claves de funciones nuevas de Omega.
- Se añadieron las claves `omega.product.*` de `329b2db`. Más la de D13 (Paso 04c), suman 263 [V].
- `src/i18n/en.json` es idéntico a main [V].
- Se conservan las dos claves solo de main, `lunar.fleetBaseline` y `lunar.fleetCompare` [V].

**Claves con texto distinto entre main y `329b2db`: 45 [V], todas con el texto de main.** La revisión de textos es un trabajo aparte del propietario y no forma parte de la integración. Lista para decidir:
- `compress`: cost, costHelp, stepBody
- `decision`: collateralQ, otherCharges, planMethodA, production, productionBody, shipping, shippingBody, shippingNone
- `freight`: unallocated
- `jita`: buyBatch, final, finalBatch, finalUnit, guideMissing, ledgerHelp, missingPurchase, noSaving, partialFinalBatch, partialPurchaseNote, priceHelpTitle, savingBefore, sellBatch, shipGuide, stayGuide, totalHelp
- `ledger`: priceContextBody
- `lunar`: effectiveVolume, fitBreakdown, fitOverview, label3, label5, maxUpgrades, paragraph7, trainingBooks
- `picker`: ownerGuard
- `production`: cashCost, econCost, expenses
- `settings`: pricing.cProd.label, skillAbrNote
- `trade`: purchaseUnavailable
- `verdict`: freight

## 7. Aplazado como trabajo nuevo, posterior a la integración

- **Propuestas «234» sin aprobar** [C: `ca09f55`, `58ab598`]:
  - rediseño del apoyo de flota;
  - duración en formato D H M S;
  - panel de precio visible en m³/h;
  - unidad ISK/h en tarjetas de naves;
  - rótulo «Días de Minado»;
  - copy costo/presiona.
  Sus claves `lunar.omegaMiningDays`, `lunar.omegaMiningDaysHelp`, `lunar.fleetPair`, `lunar.fleetCardGain` y `lunar.fleetComparisonDetail` existen en `329b2db` y no en la integración [V]. Requieren aprobación de producto y copy (D7). No se integran.
- **`src/js/ui/omega-local-view.js` y `tests/browser_omega_local_eos.py`.** Decisión (c) del propietario (Paso 05d, `314791b`). Siguen en `329b2db`. Recuperarlos exigiría un modo de build nuevo, porque `--omega-local` no puede cambiar sin romper la invariante. Detalle en [INTEGRATION_PENDING.md](INTEGRATION_PENDING.md).

## 8. D8 · versión en los workflows (Paso 07)

**Decisión del propietario (Paso 07, 2026-11-27):** D8 no fija número («la versión se decide al final»), así que por ahora los workflows se alinean a **1.0.235**, la última LIVE: `build-site.yml` (antes 1.0.213), `mining-check.yml` (antes 1.0.115) y `rebuild-market-moves.yml` (ya 1.0.235). `candidate-plan.yml` queda **sin tocar y dormido** (decisión del propietario, Paso 07f): idéntico al de `e1d424b`, con 1.0.166 y su orden antiguo; solo se dispara en `feature/elige-tu-plan-1.0.166`, nunca en `main`, y allí GitHub usa el workflow de esa rama. Su benchmark contra v1.0.165 está desfasado de la economía actual: pendiente sin relación con la integración.

**Referencias EOS/pyfa (Paso 07f):** no se versionan por ahora. En CI esas pruebas se omiten con motivo explícito y no cuentan como PASS; se ejecutan en local con las referencias en el gate final del Paso 09.

El número final, el `CHANGELOG` y el `index.html` son del Paso 09. Detalle de CI en [INTEGRATION_PENDING.md §2](INTEGRATION_PENDING.md).

**Versión final (Paso 09, decisión del propietario): 1.0.236.** `build-site.yml` (1 aparición), `mining-check.yml` (1) y `rebuild-market-moves.yml` (11: builds normal y `--omega-local`, `grep`, `QA_STATUS.md`, mensajes del bot, `_site`, registro de fallo y verificación de Pages) pasan de 1.0.235 a 1.0.236, igual que la aserción `python3 build.py 1\.0\.236` de `tests/c5c-plans.test.cjs` (main la actualiza en cada versión). Entrada `# v1.0.236` en `CHANGELOG.md` e `index.html` compilado con `python build.py 1.0.236` en copia LF (D9). `candidate-plan.yml` sigue sin tocar (1.0.166). Las menciones de 1.0.235 que describen la LIVE actual, el build de `38463aa` o comandos históricos se conservan: son historia, no la versión a compilar. Comprobación de coincidencia: [INTEGRATION_PUBLISH_PLAN.md](INTEGRATION_PUBLISH_PLAN.md).
