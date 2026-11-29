# Integración rama local ↔ origin/main · mapa de solapamiento

Estado: **análisis de solo lectura — NO certificado**. No se ejecutó merge, rebase, pull ni checkout; el working tree no se tocó (salvo este informe).

| Referencia | Commit | Nota |
|---|---|---|
| Base común | `61ced55` | `git merge-base HEAD origin/main` |
| Rama local (HEAD) | `329b2db` | `Fikolasty/docs-handoff`, 4 commits sobre la base (incluye snapshot WIP `c61044c`) |
| origin/main | `47204b5` | v1.0.235, 150 commits sobre la base (2026-11-15) |

Métodos: `git diff --name-only/--numstat` base→HEAD y base→origin/main; `git merge-tree --write-tree --name-only origin/main HEAD` (git 2.56.1). Líneas expresadas como `+añadidas/-eliminadas`.

## Resumen

| Grupo | Archivos |
|---|---|
| 1. Solo en la rama local | **94** |
| 2. Solo en origin/main | **2** |
| 3. En ambos lados | **133** |
| 3a. — contenido final idéntico en HEAD y origin/main | 99 |
| 3b. — contenido distinto | 34 |
| 4. Conflictos según merge-tree | **28** (todos dentro de 3b) |
| 3b que se fusionan sin conflicto | 6 |

Lectura clave: el snapshot WIP local ya contiene la mayor parte de lo publicado entre v1.0.189 y v1.0.235 (99 archivos byte-idénticos). El riesgo real se concentra en 34 archivos.

## 1. Solo en la rama local (94)

| Bloque | Archivos | Líneas aprox. |
|---|---|---|
| Plan Omega dominio `src/js/domain/omega-*.js` | 15 | +8 716 |
| Plan Omega UI `src/js/ui/omega-*.js` | 3 | +1 407 |
| Tests `tests/omega-*`, `browser_omega_*`, `test_omega_*`, `oqs-governance`, `material-economics` | 25 | +2 617 |
| Herramientas `tools/mining/omega_*` | 15 | +1 703 |
| Docs (OQS, Plan Omega, Fuel Blocks, handoffs, referencias, imágenes, CSV Gas Cloud) | 28 | +4 200 aprox. |
| Raíz: `CLAUDE.md`, `HANDOFF.md`, `build.py` | 3 | +277/-2 |
| Modificados existentes: `src/i18n/en.json` (+32/-32), `src/js/domain/refining.js` (+6/-2), `src/js/ui/format.js` (+12), `src/skills_preview.html` (+3/-3), `src/styles/themes/light-components.css` (+5) | 5 | — |

## 2. Solo en origin/main (2)

| Archivo | Líneas |
|---|---|
| `docs/CI_FAILURE.md` | +1/-1 |
| `docs/QA_STATUS.md` | +3/-3 |

## 3b. En ambos lados con contenido distinto (34)

| Archivo | Local | origin/main | merge-tree |
|---|---|---|---|
| `.github/workflows/build-site.yml` | +1/-1 | +1/-1 | **CONFLICTO** |
| `.github/workflows/rebuild-market-moves.yml` | +17/-13 | +17/-13 | **CONFLICTO** |
| `AGENTS.md` | +181/-9 | +171/-9 | **CONFLICTO** |
| `CHANGELOG.md` | +112/-0 | +120/-0 | **CONFLICTO** |
| `docs/DSS.md` | +1214/-11 | +679/-11 | **CONFLICTO** |
| `docs/HANDOFF_APPRAISAL_200.md` | +86/-0 | +7/-0 | **CONFLICTO** (añadido en ambos) |
| `docs/HANDOFF_CSS_187.md` | +26/-0 | +22/-0 | **CONFLICTO** |
| `docs/MARKET_MOVES_EXECUTION_PLAN.md` | +545/-0 | +41/-0 | **CONFLICTO** (añadido en ambos) |
| `docs/SDD.md` | +69/-0 | +63/-0 | **CONFLICTO** |
| `index.html` | +3376/-827 | +3323/-799 | **CONFLICTO** |
| `src/i18n/ui.json` | +2802/-50 | +1467/-18 | **CONFLICTO** |
| `src/js/auth/eve-sso.js` | +112/-31 | +103/-27 | **CONFLICTO** |
| `src/mining.css` | +51/-114 | +9/-115 | **CONFLICTO** |
| `src/mining.js` | +874/-254 | +701/-232 | **CONFLICTO** |
| `src/shell.html` | +69/-34 | +62/-27 | **CONFLICTO** |
| `src/skills.js` | +150/-1 | +150/-1 | **CONFLICTO** |
| `src/styles/96-mining-guide.css` | +518/-0 | +515/-0 | **CONFLICTO** |
| `tests/browser_global_brand.py` | +55/-0 | +55/-0 | **CONFLICTO** |
| `tests/browser_profile208.py` | +79/-0 | +75/-0 | **CONFLICTO** |
| `tests/browser_select_chevrons.py` | +60/-0 | +53/-0 | **CONFLICTO** |
| `tests/browser_theme.py` | +336/-335 | +269/-366 | **CONFLICTO** |
| `tests/c5c-plans.test.cjs` | +1/-1 | +1/-1 | **CONFLICTO** |
| `tests/ice-settings.cjs` | +33/-1 | +1/-1 | **CONFLICTO** |
| `tests/mining-price-flow.cjs` | +24/-11 | +12/-9 | **CONFLICTO** |
| `tests/mining-smoke.cjs` | +65/-11 | +8/-9 | **CONFLICTO** |
| `tests/mining-types.cjs` | +14/-1 | +1/-1 | **CONFLICTO** |
| `tests/test_modular_sources.py` | +11/-2 | +2/-2 | **CONFLICTO** |
| `tests/test_shared_visual_i18n.py` | +28/-3 | +4/-2 | **CONFLICTO** |
| `src/js/app/refresh.js` | +10/-5 | +9/-4 | auto |
| `src/js/services/esi.js` | +62/-18 | +30/-10 | auto |
| `src/js/ui/refining-view.js` | +7/-7 | +6/-6 | auto |
| `src/js/ui/selling-results.js` | +24/-16 | +23/-15 | auto |
| `tests/browser_c5c_plans.py` | +14/-16 | +11/-15 | auto |
| `tests/browser_esi_settings.py` | +67/-8 | +20/-2 | auto |

Los 99 archivos de 3a (docs de auditoría 191–210, `src/js/domain/{planning,courier,production*}.js`, estilos 10–95, `src/script.js`, tests de planes/fletes/producción, etc.) no requieren decisión: ambos lados ya coinciden.

## 5. Archivos marcados

| Archivo | Grupo | Diferencia residual HEAD↔main | Riesgo |
|---|---|---|---|
| `index.html` | 3b · CONFLICTO | 183 líneas | Artefacto compilado: no resolver a mano; regenerar con `build.py` tras resolver fuentes |
| `build.py` | 1 · solo local (+12/-2) | 14 líneas | Sin conflicto; verificar que la lista de partes incluye todos los `omega-*` y lo nuevo de main |
| `.github/workflows/build-site.yml` | 3b · CONFLICTO | 2 líneas | CI/publicación: mismas líneas editadas distinto en cada lado |
| `.github/workflows/rebuild-market-moves.yml` | 3b · CONFLICTO | 22 líneas | Ídem; preferir la versión que publicó v1.0.235 salvo cambio local justificado |
| `AGENTS.md` | 3b · CONFLICTO | 10 líneas | Local añade OQS; main añade continuidad hasta 235 — unir ambos |
| `src/mining.js` | 3b · CONFLICTO | 247 líneas | Mayor conflicto de código; precios/rendimientos de minería |
| `src/js/services/esi.js` | 3b · auto | 40 líneas | Gate ESI: se fusiona solo, pero revisar semántica y `omega-esi-recovery` |
| `src/js/auth/eve-sso.js` | 3b · CONFLICTO | 15 líneas | Gate SSO: resolución manual con revisión independiente |

### Archivos de economía

| Archivo | Grupo | Estado |
|---|---|---|
| `src/js/domain/omega-economy.js` + `tests/omega-economy.test.cjs` | 1 | Solo local, nuevo |
| `tests/material-economics.test.cjs` | 1 | Solo local, nuevo |
| `src/js/domain/refining.js` | 1 | Solo local (+6/-2) — cambio de fórmula a justificar con regresión |
| `src/js/ui/format.js` | 1 | Solo local (+12) |
| `src/mining.js`, `tests/mining-price-flow.cjs` | 3b | **CONFLICTO** |
| `src/js/ui/selling-results.js`, `src/js/ui/refining-view.js` | 3b | Auto, contenido distinto |
| `src/js/domain/{planning,courier,production,production-data,production-materials}.js`, `src/js/services/production.js` | 3a | Idénticos en ambos lados |
| Tests `plan-optimizer`, `freight-rounded199`, `plan-decision`, `jita-*` | 3a | Idénticos |

## Orden de integración sugerido (no ejecutado)

1. Rama nueva desde origin/main; nunca sobre `main` directamente.
2. Fusionar HEAD; aceptar automáticamente los 6 archivos sin conflicto y revisar `esi.js`.
3. Resolver primero fuentes: `src/mining.js`, `eve-sso.js`, `src/shell.html`, `src/skills.js`, CSS de minería, `src/i18n/ui.json`.
4. Docs (`AGENTS.md`, `DSS.md`, `SDD.md`, `CHANGELOG.md`, handoffs, plan de ejecución): unión de ambos lados.
5. Workflows: partir de la versión de main.
6. Tests en conflicto: unir casos.
7. Regenerar `index.html` con `build.py`; nunca resolverlo a mano.
8. Ejecutar suites Node/Python/Chromium y `tests/oqs-governance.test.cjs`; revisión independiente antes de cualquier publicación.
