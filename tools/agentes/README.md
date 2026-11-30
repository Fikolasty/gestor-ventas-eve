# Cadena de agentes

Uso (desde cualquier carpeta; te avisa Windows con «Propuesta lista: <slug>»):

1. **Iniciar:** `python tools/agentes/cadena.py iniciar "tu idea en una frase"` (opcional `--tamano S|M|C`).
2. **Aprobar y publicar:** `python tools/agentes/cadena.py APRUEBA <slug>` (en tamaño C: `APRUEBA <slug> probado`).
3. **Pedir cambios:** `python tools/agentes/cadena.py CAMBIA <slug>: lo que quieres distinto`.

## Qué hace

Diseñador (Claude Opus 5.5 High) escribe `DISENO.md` y propone el tamaño. **S**: implementador (Claude Sonnet 5.5 High) + gates. **M**: además crítica del diseño y revisión del diff por Codex gpt-6.2-sol High en solo lectura (`codex exec -s read-only`). **C**: como M, implementador Opus y tu prueba manual antes de publicar. Los gates (T-build, T-syntax, T-py, T-node, T-mining y Chromium completo si toca UI) los ejecuta el script con los mismos pasos de los workflows sobre una copia LF del commit.

Topes fijos: una sola revisión del diseño, máximo **2 rondas** de revisión del diff (solo se corrigen P0/P1; P2/P3 van a `docs/INTEGRATION_PENDING.md`) y 3 intentos de gates. Si la ronda 2 encuentra P0/P1, el implementador hace **un último arreglo** (prueba primero) **sin tercera revisión**; `PROPUESTA.md` lo marca en la cabecera como «Último arreglo sin revisión independiente» y lista lo arreglado. Solo si ese arreglo no pasa sus pruebas o los gates, la cadena **para** y te deja un párrafo con la decisión: arreglar (`CAMBIA`), aceptar riesgo (`APRUEBA <slug> riesgo`) o abandonar (`ABANDONA <slug>`).

Si Codex no está disponible (cuota o error), la etapa se **pausa** y te avisa; nunca se sustituye por un revisor Claude. Respondes `reanudar <slug>` cuando vuelva, o `CONTINUA SIN CODEX <slug>` bajo tu responsabilidad (queda anotado en `estado.json` y en `PROPUESTA.md`). S nunca usa Codex. Nada se publica sin `APRUEBA`: fetch, rebase y gates si main avanzó, push fast-forward de una sola ref con `--no-follow-tags`, `gh run watch` (un reintento de jobs fallidos) y hash de Pages idéntico a `index.html` de main. Ante un fallo para y lo explica; nunca revierte sin tu orden.

## Estado y otras órdenes

Cada tarea vive en `AGENTES_DIR/<slug>/` (por defecto `~/Backups/agentes/<slug>/`): `estado.json`, prompts, `DISENO.md`, `CRITICA.md`, `REVISION-*.md`, registros de gates, capturas y `PROPUESTA.md`. Su rama es `Fikolasty/tarea-<slug>`, en un worktree propio creado con Orca desde `origin/main`.

- `estado [slug]` muestra en qué etapa está; `reanudar <slug>` continúa si un proceso se cortó; `tamano <slug> S|M|C` cambia el tamaño antes de la revisión.
- Los agentes usan `hecho <slug>` y `gates <slug>`; no hace falta que los uses tú.
- Variables opcionales: `AGENTES_DIR`, `AGENTES_CODEX` (ruta de Codex), `AGENTES_QA` (carpeta con `.qa-deps`/`.qa-browsers`; por defecto el checkout principal, en solo lectura), `AGENTES_BASH`, `AGENTES_ORCA_REPO`, `AGENTES_PAGES_URL`, `AGENTES_SIN_REINTENTO=1` (no relanza jobs fallidos: para y diagnostica).

## Pruebas

- `python tools/agentes/cadena.py --simulate` — prueba de humo con agentes, Codex, gh y Pages falsos (sin tokens): recorre S, M, C, la parada tras la ronda 2, el tope de gates y la guardia de tamaño.
- `python -m unittest discover -s tools/agentes -p "test_*.py" -v` — pruebas del coordinador.
