# Cadena de agentes

Uso (desde cualquier carpeta; te avisa Windows con «Propuesta lista: <slug>»):

1. **Iniciar:** `python tools/agentes/cadena.py iniciar "tu idea en una frase"` (opcional `--tamano S|M|C`).
2. **Aprobar y publicar:** `python tools/agentes/cadena.py APRUEBA <slug>` (en tamaño C: `APRUEBA <slug> probado`).
3. **Pedir cambios:** `python tools/agentes/cadena.py CAMBIA <slug>: lo que quieres distinto`.

## Qué hace

Diseñador (Claude Opus 5.5 High) escribe `DISENO.md` y propone el tamaño. **S**: implementador (Claude Sonnet 5.5 High) + gates. **M**: además crítica del diseño y revisión del diff por Codex gpt-6.2-sol High en solo lectura (`codex exec -s read-only`). **C**: como M, implementador Opus y tu prueba manual antes de publicar. Los gates (T-build, T-syntax, T-py, T-node, T-mining y Chromium completo si toca UI) los ejecuta el script con los mismos pasos de los workflows sobre una copia LF del commit.

Topes fijos: una sola revisión del diseño, máximo **2 rondas** de revisión del diff (solo se corrigen P0/P1; P2/P3 van a `docs/INTEGRATION_PENDING.md`) y 3 intentos de gates. Si la ronda 2 encuentra P0/P1, el implementador hace **un último arreglo** (prueba primero) **sin tercera revisión**; `PROPUESTA.md` lo marca en la cabecera como «Último arreglo sin revisión independiente» y lista lo arreglado. Solo si ese arreglo no pasa sus pruebas o los gates, la cadena **para** y te deja un párrafo con la decisión: arreglar (`CAMBIA`), aceptar riesgo (`APRUEBA <slug> riesgo`) o abandonar (`ABANDONA <slug>`).

Si Codex no está disponible (cuota o error), la etapa se **pausa** y te avisa; nunca se sustituye por un revisor Claude. Respondes `reanudar <slug>` cuando vuelva, o `CONTINUA SIN CODEX <slug>` bajo tu responsabilidad (queda anotado en `estado.json` y en `PROPUESTA.md`). S nunca usa Codex. Nada se publica sin `APRUEBA`: fetch, rebase y gates si main avanzó, push fast-forward de una sola ref con `--no-follow-tags`, `gh run watch` de los runs del commit que detecta (los busca durante unos 4 min tras el push y vuelve a listar 20 s después de vigilar cada tanda; un run que aparezca más tarde no se vigila) y hash de Pages idéntico a `index.html` de main. Si un run falla, relanza una vez sus jobs fallidos (`gh run rerun --failed`); con `AGENTES_SIN_REINTENTO=1` no relanza nada. Si alguno sigue en rojo, para (etapa `fallo_publicacion`), anota en `PUBLICACION.md` qué workflows fallaron, sin su log (míralo con `gh run view <id> --log-failed`), te avisa y nunca revierte sin tu orden. Si no detecta ningún run, da la tarea por publicada sin comprobar Pages: en ese caso comprueba tú los runs del commit.

## Controles fuera de `cadena.py`

`APRUEBA` no acredita dos cosas (OQ-017 y OQ-018 en `docs/OQS/QUALITY_LEDGER.md`). Para esta entrega hay **una sola vía** de publicación, y solo con la orden expresa del propietario: no uses `APRUEBA`, porque si `main` avanza `cadena.py` rebasa, repite los gates y publica un SHA que nadie revisó. El cierre (runs y Pages) lo haces tú.

1. **SHA revisado y base aprobada.** Comprueba `git -C <worktree> fetch origin main`; `git -C <worktree> rev-parse origin/main` debe igualar `base_sha` de `estado.json`, `git -C <worktree> rev-parse HEAD` el SHA de la última `REVISION-*.md` y `git -C <worktree> merge-base --is-ancestor <base_sha> <SHA_revisado>` debe terminar sin error. Publica con `git -C <worktree> -c 'credential.helper=' -c 'credential.helper=!gh auth git-credential' push --no-follow-tags --force-with-lease=refs/heads/main:<base_sha> origin <SHA_revisado>:refs/heads/main`. Git comprueba y actualiza la ref de forma atómica y rechaza el push si `main` ya no está en `<base_sha>`. Si cambia la base, el SHA o el push se rechaza, detente: rebasa, pide revisión independiente del diff nuevo y revalida todo antes de publicar.
2. **Identidad del push.** `cadena.py` comprueba la cuenta de `gh`, pero el push lo autentica Git por separado (por ejemplo con `credential.helper=manager`). Los dos `-c 'credential.helper...'` del comando anterior limpian el helper y usan la sesión de `gh` solo en esa invocación; funcionan igual en PowerShell 5.1 (no uses variables de entorno vacías: ahí se eliminan y Git falla con código 128). Antes comprueba que `gh api user --jq .login` da `Fikolasty`, que `gh auth status --hostname github.com` muestra esa sesión activa y que `git remote get-url origin` es una URL HTTPS de ese mismo host.

## Estado y otras órdenes

Cada tarea vive en `AGENTES_DIR/<slug>/` (por defecto `~/Backups/agentes/<slug>/`): `estado.json`, prompts, `DISENO.md`, `CRITICA.md`, `REVISION-*.md`, registros de gates, capturas y `PROPUESTA.md`. Su rama es `Fikolasty/tarea-<slug>`, en un worktree propio creado con Orca desde `origin/main`.

- `estado [slug]` muestra en qué etapa está; `reanudar <slug>` continúa si un proceso se cortó; `tamano <slug> S|M|C` cambia el tamaño antes de la revisión.
- Los agentes usan `hecho <slug>` y `gates <slug>`; no hace falta que los uses tú.
- Variables opcionales: `AGENTES_DIR`, `AGENTES_CODEX` (ruta de Codex), `AGENTES_QA` (carpeta con `.qa-deps`/`.qa-browsers`; por defecto el checkout principal, en solo lectura), `AGENTES_BASH`, `AGENTES_ORCA_REPO`, `AGENTES_PAGES_URL`, `AGENTES_SIN_REINTENTO=1` (no relanza jobs fallidos; ver publicación).

## Pruebas

- `python tools/agentes/cadena.py --simulate` — prueba de humo con agentes, Codex, gh y Pages falsos (sin tokens): recorre S, M, C, la parada tras la ronda 2, el tope de gates y la guardia de tamaño.
- `python -m unittest discover -s tools/agentes -p "test_*.py" -v` — pruebas del coordinador.
