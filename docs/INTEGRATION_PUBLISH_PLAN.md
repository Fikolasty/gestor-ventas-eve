# Plan de publicación · integración v1.0.236

Estado: **SOLO DOCUMENTO — nada de esto se ha ejecutado.** Este documento no autoriza nada: cada acción remota (tag, rama, main, reversión) exige su **propia orden explícita del propietario** (bloque TEMPORAL de `AGENTS.md`, D8).

- **Qué se publica:** la rama `Fikolasty/publicar-1.0.236-v8`. Es un solo commit sobre `47204b5697573fc9492cb50a03e25c71541dc9ec` (main actual, v1.0.235 LIVE), con el árbol de la cadena `Fikolasty/integracion-09-gate-final`. Las ramas `-1.0.236` y `-v2` a `-v7` son versiones revisadas anteriores y no se publican.
- **`APPROVED_SHA`:** el SHA completo (40 caracteres) que dé por aprobado el informe de la revisión D10 de la v8. El plan no puede contenerlo, porque forma parte de ese mismo commit; se toma del informe.
- **`index.html` que se publica:** blob `e232ffbac6fb844bd2166a7fa897a94afc97d082` (2.851.988 bytes LF).
- **Sin reversión automática.** Se eliminó por decisión del propietario tras seis rondas de revisión D10. Si algo sale mal, la reversión se hace en vivo, asistida por un agente y solo con orden explícita del propietario (sección 4).
- **ESI/SSO real:** **NOT_RUN/BLOCKED** hasta la prueba manual del propietario (D3).
- Contexto: [INTEGRATION_DECISIONS.md](INTEGRATION_DECISIONS.md), [INTEGRATION_PENDING.md](INTEGRATION_PENDING.md).

---

## Recorrido

**Preparación, una sola vez:**
1. Abre **Git Bash** en la raíz del repositorio. Escribe `export APPROVED_SHA=` y, pegado a continuación, sin espacios, el SHA de 40 caracteres del informe; pulsa Enter. No escribas los signos menor y mayor. Comprueba con `echo "$APPROVED_SHA"`.
2. Copia cada bloque de la sección 2 a un archivo **fuera del repositorio**, con el nombre que indica la tabla (`~/mm-bloques/comprobar.sh`, `~/mm-bloques/tag.sh`, etc.).
3. Ejecuta cada bloque pegando la orden de la columna «Qué pegar», siempre desde la raíz del repositorio. No pegues los bloques en la terminal: con `set -e`, un fallo la cerraría.

**Cómo leer la salida, en este orden:**
1. Si la salida contiene `INCIERTO`, o un bloque con orden (`tag`, `rama`, `main`) acaba con un error de Git, con la ventana cerrada o sin línea final en mayúsculas: **GitHub puede haber cambiado. No repitas nada.** Ejecuta `git ls-remote origin refs/heads/main refs/tags/rollback/pre-1.0.236 refs/heads/Fikolasty/publicar-1.0.236-v8` y `bash ~/mm-bloques/pages.sh`. Si main ya no es `47204b5…`, sigue la sección 4.
2. Si no, y la última línea **empieza** por el texto de la columna «Debe empezar por», sigue con el paso siguiente.
3. En cualquier otro caso (por ejemplo `DETENERSE: …` sin `INCIERTO`), el bloque paró antes de escribir en GitHub. No sigas; lee el motivo.

| # | Qué | Qué pegar (Git Bash) | Orden del propietario | Debe empezar por |
|---|---|---|---|---|
| 1 | Comprobar la rama y el estado de main | `bash ~/mm-bloques/comprobar.sh` | — | `COMPROBACIONES OK:` |
| 2 | Comprobar las 18 versiones | `bash ~/mm-bloques/versiones.sh` (o `versiones.ps1`, abajo) | — | `VERSIONES OK` |
| 3 | Verificaciones manuales (sección 1) | — | — | todas en PASS y anotadas en el DSS; en la ruta (b), la prueba ESI real se hace en el paso 11 |
| 4 | Crear el tag de vuelta atrás | `bash ~/mm-bloques/tag.sh` | «crear el tag» | `TAG OK` o `TAG YA EXISTE Y ES CORRECTO` |
| 5 | Subir la rama de publicación | `bash ~/mm-bloques/rama.sh` | «subir la rama» | `RAMA OK` |
| 6 | Repetir la comprobación | `bash ~/mm-bloques/comprobar.sh` | — | `COMPROBACIONES OK:` |
| 7 | Comprobar que el bot podrá publicar (sección 1, punto 4), justo antes de publicar | en GitHub; si tienes `gh`, además `bash ~/mm-bloques/permisos-bot.sh` | — | las cinco pantallas como dice el punto 4; con el bloque, `PERMISOS BOT OK` |
| 8 | Publicar: avanzar main | `bash ~/mm-bloques/main.sh` | «avanzar main» | `MAIN ACTUALIZADO A` |
| 9 | Esperar a CI (15–20 min): los cuatro workflows del push de `APPROVED_SHA`, en verde en GitHub Actions | — | — | — |
| 10 | Ver qué sirve Pages | `bash ~/mm-bloques/pages.sh` | — | `PAGES SIRVE 1.0.236 (el HTML probado)` |
| 11 | Revisión pública y, en la ruta (b), prueba ESI real | — | — | todo en PASS, con las omisiones EOS/pyfa de CI anotadas: declarar LIVE en el DSS |

En el paso 7, si una pantalla no coincide o el bloque dice `INCIERTO`: **DETENERSE antes de avanzar main** y decidirlo con el propietario. Si algo falla **después del paso 8**, ve a la sección 4.

---

## 1. Verificaciones manuales del propietario (antes del paso 4)

1. **Revisión D10 de la v8** aprobada, sin P0/P1 abiertos. Su informe da `APPROVED_SHA`. Cualquier cambio posterior del árbol exige una rama nueva (`-v9`) y otra revisión.
2. **Visibilidad del repositorio** (GitHub → Settings → General). Si es público, todo lo que se suba es visible.
3. **Cuenta y destinos:**
   - `git remote -v` muestra `github.com/Fikolasty/gestor-ventas-eve` para fetch y para push;
   - la sesión de GitHub es la de Fiko/Fikolasty;
   - GitHub → Settings → Collaborators: eres la única cuenta con permiso de escritura. El plan no cubre la suplantación deliberada de la identidad del bot (sección 4).
4. **El bot de CI tiene que poder escribir en main.** El paso 8 lo haces tú, pero después el job `compile` de `rebuild-market-moves.yml` sube su propio commit a main como `github-actions[bot]`, con el token del workflow (`GITHUB_TOKEN`). Sin ese push no hay despliegue (síntoma en la sección 4). En GitHub, repositorio `Fikolasty/gestor-ventas-eve`:
   - **Settings → Branches** («Branch protection rules»): ninguna regla se aplica a `main`. Si hay una, DETENERSE.
   - **Settings → Rules → Rulesets:** ningún ruleset activo («Active») cuyo objetivo incluya `main` o la rama por defecto. Si hay uno, DETENERSE.
   - **Settings → Actions → General → Workflow permissions:** está marcada «Read and write permissions». Si está «Read repository contents and packages permissions», DETENERSE.
   - **Contraste con el workflow** (no se cambia): `rebuild-market-moves.yml` declara `permissions: contents: write` para el job que sube a main, y `contents: read`, `pages: write` e `id-token: write` para el job `deploy`. En principio, ese bloque explícito fija los permisos del token; aun así, se exige «Read and write» para no depender de esa interpretación.
   - **Settings → Pages → Build and deployment → Source:** «GitHub Actions». Si dice «Deploy from a branch», DETENERSE.
   - **Settings → Environments → github-pages:** en «Deployment branches and tags», «No restriction» o una regla que incluya `main`. No hay revisores obligatorios ni tiempo de espera. Si no, DETENERSE.

   DETENERSE aquí significa no avanzar main y decidirlo con el propietario. Si tienes `gh` (GitHub CLI con tu sesión), el bloque `permisos-bot` hace las mismas lecturas. Solo dice `PERMISOS BOT OK` si todas coinciden; si no puede leer algo, dice `INCIERTO`, nunca OK. El bloque no sustituye a mirar las pantallas.
5. **Tags y releases históricos:** en GitHub → Tags y Releases, anota si falta el tag de alguna versión antigua (sección 3, `versiones.yml`). Si falta alguno, decide antes del paso 8 si lo aceptas, porque CI podría crear un release al avanzar main.
6. **Pyfa:** validaciones manuales, o constancia de que no se publica ninguna cifra de la candidata Omega. La candidata no va al sitio publicado (D5); OQ-008 sigue abierto.
7. **Revisión local del sitio:** `git show "$APPROVED_SHA:index.html" > /tmp/mm-1.0.236.html`, y abrirlo a 1440 px en Dark/Light y ES/EN. Recorrer Ventas, Jita, Minería, Producción, Ajustes y Guía. Probar «Copiar Fitting» y los avisos de Ventas con un Item ilíquido.
8. **Ruta de la prueba ESI real**, según el portal de CCP de la aplicación (client_id `114bbd2659384151ac3b0096f183dd3b`):
   - **(a) Hay una URL de localhost registrada**, idéntica a la que usará el navegador (p. ej. `http://localhost:8000/index.html`). Se prueba el HTML exacto **antes del paso 8** con el bloque `esi-local`, y debe dar PASS.
   - **(b) Solo está registrada Pages.** La prueba se hace en el paso 11, en cuanto `pages` diga `PAGES SIRVE 1.0.236`. Antes del paso 8, deja anotado qué resultados son FAIL y llevan a la sección 4.
   - **FAIL de la ruta (b), como mínimo:** falla el login con permisos válidos; salen datos de personaje incorrectos o mezclados; falla la restauración o la renovación; o se acepta el callback inicial sin el permiso de skills. Antes de pedir la reversión, distingue un fallo pasajero de CCP de un fallo de la candidata.
9. **Lista de la prueba ESI real:**
   - conectar un personaje (permisos, skills, standings e implantes; los seis niveles, broker, impuesto y rendimiento);
   - recargar: la sesión se restaura;
   - desconectar y conectar otro personaje: no quedan datos del anterior;
   - renovación tras caducar el token;
   - un callback inicial sin el permiso de skills **se rechaza**. La sesión restaurada o renovada sin ese permiso probablemente no se puede provocar en real: queda cubierta por 3 pruebas Chromium sintéticas y se registra como **NOT_RUN (real)**.

---

## 2. Los bloques

Todos los bloques Git que escriben empiezan por el mismo encabezado (sección 5). Los de solo lectura lo indican en su título.

**`comprobar`** (Git Bash). Comprueba que la rama de publicación es exactamente `APPROVED_SHA`, con el árbol de la cadena, sin adjuntos de Fuel Blocks y con el `index.html` probado; que main remoto sigue en `47204b5`; y que no hay cambios sin commitear.

<!-- bloque: comprobar · Git Bash -->
```sh
set -euo pipefail
export GIT_LITERAL_PATHSPECS=1
BASE=47204b5697573fc9492cb50a03e25c71541dc9ec
BRANCH=Fikolasty/publicar-1.0.236-v8
INDEX_236=e232ffbac6fb844bd2166a7fa897a94afc97d082
INDEX_235=0690cbdcb38608b1152a50e2fbc33c148bee7f1d
fail() { echo "DETENERSE: $*"; exit 1; }
[[ "${APPROVED_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || fail "APPROVED_SHA debe ser el SHA completo (40 hexadecimales) del informe de revisión"
test "$(git rev-parse --verify -q "refs/heads/$BRANCH^{commit}" || true)" = "$APPROVED_SHA" || fail "la rama $BRANCH no es exactamente APPROVED_SHA"
test "$(git rev-list --parents -n 1 "$APPROVED_SHA" 2>/dev/null || true)" = "$APPROVED_SHA $BASE" || fail "APPROVED_SHA no es un único commit sobre 47204b5"
test "$(git rev-parse "$APPROVED_SHA:index.html")" = "$INDEX_236" || fail "index.html de APPROVED_SHA no es el probado"
test -z "$(git diff --name-only --diff-filter=U)" || fail "hay conflictos sin resolver: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
INT=$(git rev-parse --verify "refs/heads/Fikolasty/integracion-09-gate-final^{commit}")
test "$(git rev-parse "$APPROVED_SHA^{tree}")" = "$(git rev-parse "$INT^{tree}")" || fail "árbol distinto de la cadena"
objs=$(git rev-list --objects "$APPROVED_SHA")
if printf '%s\n' "$objs" | grep -qE 'docs/references/(fuel-blocks|fuel-material-layout|future-route-header)(/|$)|docs/FUEL_BLOCKS_INTEGRATION_PROPOSAL\.md'; then
  fail "adjuntos de Fuel Blocks alcanzables: NO PUBLICAR"
fi
REMOTE_MAIN=$(git ls-remote origin refs/heads/main | cut -f1)
test "$REMOTE_MAIN" = "$BASE" || fail "main remoto en ${REMOTE_MAIN:-desconocido}, no en 47204b5"
test -z "$(git status --porcelain --untracked-files=no)" || fail "hay cambios sin commitear en archivos del repositorio"
echo "COMPROBACIONES OK: $APPROVED_SHA"
```

Si main avanzó: no se publica. Hay que reintegrar lo nuevo de main, crear una rama de publicación nueva y pedir otra revisión.

**`versiones`** (Git Bash, solo lectura). Debe listar 18 apariciones, todas `1.0.236`: 1 en `build-site.yml`, 1 en `mining-check.yml`, 11 en `rebuild-market-moves.yml`, 1 en `c5c-plans.test.cjs`, 3 en `index.html` y 1 en `CHANGELOG.md`.

<!-- bloque: versiones · Git Bash (solo lectura) -->
```sh
set -euo pipefail
[[ "${APPROVED_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || { echo "DETENERSE: APPROVED_SHA debe ser el SHA completo (40 hexadecimales)"; exit 1; }
B="$APPROVED_SHA"
v() { sed -E 's/.*(1\.0\.[0-9]+).*/\1/'; }
list=$(
  git show "$B:.github/workflows/build-site.yml"           | grep -o 'build\.py 1\.0\.[0-9]*'              | v | sed 's/^/build-site.yml /'
  git show "$B:.github/workflows/mining-check.yml"         | grep -o 'build\.py 1\.0\.[0-9]*'              | v | sed 's/^/mining-check.yml /'
  git show "$B:.github/workflows/rebuild-market-moves.yml" | grep '1\.0\.[0-9]' | grep -v 'B\.21 v1\.0\.158' | v | sed 's/^/rebuild-market-moves.yml /'
  git show "$B:tests/c5c-plans.test.cjs"                   | grep -o 'build\.py 1[^/]*' | sed 's/[\]//g'   | v | sed 's/^/c5c-plans.test.cjs /'
  git show "$B:index.html" | grep -o 'Market Moves+ v1\.0\.[0-9]*\|class="ver">v1\.0\.[0-9]*'       | v | sed 's/^/index.html /'
  git show "$B:CHANGELOG.md" | sed -n '1p'                                                         | v | sed 's/^/CHANGELOG.md /'
) || { echo "VERSIONES DISTINTAS: NO PUBLICAR (falta una referencia de versión en $B)"; exit 1; }
printf '%s\n' "$list" | sort | uniq -c
found=$(printf '%s\n' "$list" | cut -d' ' -f2 | sort -u | tr '\n' ' ')
count=$(printf '%s\n' "$list" | grep -c .)
if [ "$found" != "1.0.236 " ] || [ "$count" -ne 18 ]; then
  echo "VERSIONES DISTINTAS: NO PUBLICAR (versiones encontradas: ${found}referencias: $count de 18)"; exit 1
fi
echo "VERSIONES OK"
```

La misma comprobación en **PowerShell**, como alternativa (`versiones.ps1`, solo lectura). En PowerShell, en la raíz del repositorio: `$env:APPROVED_SHA='SHA'` (pon el SHA completo en lugar de `SHA`) y después `pwsh -NoProfile -File $HOME/mm-bloques/versiones.ps1`.

<!-- bloque: versiones · PowerShell (solo lectura) -->
```powershell
$ErrorActionPreference = 'Stop'
if ($env:APPROVED_SHA -notmatch '^[0-9a-f]{40}$') { Write-Host 'DETENERSE: fija $env:APPROVED_SHA con el SHA completo aprobado'; exit 1 }
$B = $env:APPROVED_SHA
function Get-Blob([string]$Path) {
  $text = git show "${B}:$Path"
  if ($LASTEXITCODE -ne 0) { Write-Host "VERSIONES DISTINTAS: NO PUBLICAR (no se pudo leer $Path)"; exit 1 }
  return $text
}
$refs = [System.Collections.Generic.List[string]]::new()
foreach ($m in (Get-Blob '.github/workflows/build-site.yml' | Select-String 'build\.py (1\.0\.\d+)' -AllMatches).Matches) { $refs.Add("build-site.yml " + $m.Groups[1].Value) }
foreach ($m in (Get-Blob '.github/workflows/mining-check.yml' | Select-String 'build\.py (1\.0\.\d+)' -AllMatches).Matches) { $refs.Add("mining-check.yml " + $m.Groups[1].Value) }
foreach ($line in (Get-Blob '.github/workflows/rebuild-market-moves.yml')) {
  if ($line -match '1\.0\.\d' -and $line -notmatch 'B\.21 v1\.0\.158') { $refs.Add("rebuild-market-moves.yml " + ([regex]::Matches($line, '1\.0\.\d+') | Select-Object -Last 1).Value) }
}
foreach ($m in (Get-Blob 'tests/c5c-plans.test.cjs' | Select-String 'build\.py 1\\\.0\\\.(\d+)' -AllMatches).Matches) { $refs.Add("c5c-plans.test.cjs 1.0." + $m.Groups[1].Value) }
foreach ($m in (Get-Blob 'index.html' | Select-String '(?:Market Moves\+ v|class="ver">v)(1\.0\.\d+)' -AllMatches).Matches) { $refs.Add("index.html " + $m.Groups[1].Value) }
$first = @(Get-Blob 'CHANGELOG.md')[0]
if ($first -match '1\.0\.\d+') { $refs.Add("CHANGELOG.md " + $Matches[0]) }
$refs | Group-Object | Sort-Object Name | ForEach-Object { '{0,7} {1}' -f $_.Count, $_.Name }
$found = @($refs | ForEach-Object { ($_ -split ' ')[1] } | Sort-Object -Unique)
if ($found.Count -ne 1 -or $found[0] -ne '1.0.236' -or $refs.Count -ne 18) {
  Write-Host ("VERSIONES DISTINTAS: NO PUBLICAR (versiones encontradas: {0}; referencias: {1} de 18)" -f ($found -join ' '), $refs.Count)
  exit 1
}
Write-Host 'VERSIONES OK'
```

**`esi-local`** (Git Bash, solo lectura; solo en la ruta (a) de la sección 1; `bash ~/mm-bloques/esi-local.sh`). Sirve el HTML exacto en `http://localhost:8000/index.html` desde una carpeta temporal que se borra al cerrar el servidor con Ctrl+C.

<!-- bloque: esi-local · Git Bash (solo lectura; servidor local; no se ensaya) -->
```sh
set -euo pipefail
[[ "${APPROVED_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || { echo "DETENERSE: fija APPROVED_SHA completo"; exit 1; }
D=$(mktemp -d)
trap 'rm -rf "$D"' EXIT
git show "$APPROVED_SHA:index.html" > "$D/index.html"
test "$(git hash-object "$D/index.html")" = e232ffbac6fb844bd2166a7fa897a94afc97d082
python -m http.server 8000 --bind 127.0.0.1 --directory "$D"
```

**`tag`** (Git Bash; orden «crear el tag»). Crea y sube `rollback/pre-1.0.236` sobre `47204b5`: es el estado de referencia si algo sale mal. Si el tag remoto ya existe y es correcto (repetición, u otro checkout), lo confirma sin tocarlo y lo trae a este checkout. Un tag no dispara ningún workflow.

<!-- bloque: tag · Git Bash -->
```sh
set -euo pipefail
export GIT_LITERAL_PATHSPECS=1
BASE=47204b5697573fc9492cb50a03e25c71541dc9ec
BRANCH=Fikolasty/publicar-1.0.236-v8
INDEX_236=e232ffbac6fb844bd2166a7fa897a94afc97d082
INDEX_235=0690cbdcb38608b1152a50e2fbc33c148bee7f1d
fail() { echo "DETENERSE: $*"; exit 1; }
[[ "${APPROVED_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || fail "APPROVED_SHA debe ser el SHA completo (40 hexadecimales) del informe de revisión"
test "$(git rev-parse --verify -q "refs/heads/$BRANCH^{commit}" || true)" = "$APPROVED_SHA" || fail "la rama $BRANCH no es exactamente APPROVED_SHA"
test "$(git rev-list --parents -n 1 "$APPROVED_SHA" 2>/dev/null || true)" = "$APPROVED_SHA $BASE" || fail "APPROVED_SHA no es un único commit sobre 47204b5"
test "$(git rev-parse "$APPROVED_SHA:index.html")" = "$INDEX_236" || fail "index.html de APPROVED_SHA no es el probado"
test -z "$(git diff --name-only --diff-filter=U)" || fail "hay conflictos sin resolver: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
REMOTE_MAIN=$(git ls-remote origin refs/heads/main | cut -f1)
test "$REMOTE_MAIN" = "$BASE" || fail "main remoto en ${REMOTE_MAIN:-desconocido}, no en 47204b5"
REMOTE_TAG=$(git ls-remote origin 'refs/tags/rollback/pre-1.0.236^{}' | cut -f1)
LOCAL_TAG=$(git rev-parse --verify -q 'refs/tags/rollback/pre-1.0.236^{commit}' || true)
test -z "$LOCAL_TAG" || test "$LOCAL_TAG" = "$BASE" || fail "el tag local existe y no apunta a 47204b5: no tocarlo"
if [ -n "$REMOTE_TAG" ]; then
  test "$REMOTE_TAG" = "$BASE" || fail "el tag remoto existe y no apunta a 47204b5: no tocarlo"
  test -n "$LOCAL_TAG" || git fetch -q origin tag rollback/pre-1.0.236
  test "$(git rev-parse --verify -q 'refs/tags/rollback/pre-1.0.236^{commit}' || true)" = "$BASE" || fail "este checkout no tiene el tag correcto"
  echo "TAG YA EXISTE Y ES CORRECTO (47204b5, también en este checkout): pasar al paso siguiente"
  exit 0
fi
test -n "$LOCAL_TAG" || git tag -a rollback/pre-1.0.236 "$BASE" -m "main antes de la integración 1.0.236 (v1.0.235 LIVE)"
git push origin refs/tags/rollback/pre-1.0.236 || fail "INCIERTO: el push del tag no se completó; comprueba el remoto antes de repetir (Recorrido)"
test "$(git ls-remote origin 'refs/tags/rollback/pre-1.0.236^{}' | cut -f1)" = "$BASE" || fail "INCIERTO: el tag remoto no apunta a 47204b5; comprueba el remoto antes de repetir (Recorrido)"
echo "TAG OK"
```

**`rama`** (Git Bash; orden «subir la rama»). Sube solo la rama de publicación, nunca la cadena `integracion-*` ni `docs-handoff`, que contienen los adjuntos en su historial. Repetirla no cambia nada. No dispara workflows.

<!-- bloque: rama · Git Bash -->
```sh
set -euo pipefail
export GIT_LITERAL_PATHSPECS=1
BASE=47204b5697573fc9492cb50a03e25c71541dc9ec
BRANCH=Fikolasty/publicar-1.0.236-v8
INDEX_236=e232ffbac6fb844bd2166a7fa897a94afc97d082
INDEX_235=0690cbdcb38608b1152a50e2fbc33c148bee7f1d
fail() { echo "DETENERSE: $*"; exit 1; }
[[ "${APPROVED_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || fail "APPROVED_SHA debe ser el SHA completo (40 hexadecimales) del informe de revisión"
test "$(git rev-parse --verify -q "refs/heads/$BRANCH^{commit}" || true)" = "$APPROVED_SHA" || fail "la rama $BRANCH no es exactamente APPROVED_SHA"
test "$(git rev-list --parents -n 1 "$APPROVED_SHA" 2>/dev/null || true)" = "$APPROVED_SHA $BASE" || fail "APPROVED_SHA no es un único commit sobre 47204b5"
test "$(git rev-parse "$APPROVED_SHA:index.html")" = "$INDEX_236" || fail "index.html de APPROVED_SHA no es el probado"
test -z "$(git diff --name-only --diff-filter=U)" || fail "hay conflictos sin resolver: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
REMOTE_MAIN=$(git ls-remote origin refs/heads/main | cut -f1)
test "$REMOTE_MAIN" = "$BASE" || fail "main remoto en ${REMOTE_MAIN:-desconocido}, no en 47204b5"
REMOTE_BRANCH=$(git ls-remote origin "refs/heads/$BRANCH" | cut -f1)
test -z "$REMOTE_BRANCH" || test "$REMOTE_BRANCH" = "$APPROVED_SHA" || fail "la rama remota $BRANCH ya existe con otro SHA"
git push origin "$APPROVED_SHA:refs/heads/$BRANCH" || fail "INCIERTO: el push de la rama no se completó; comprueba el remoto antes de repetir (Recorrido)"
test "$(git ls-remote origin "refs/heads/$BRANCH" | cut -f1)" = "$APPROVED_SHA" || fail "INCIERTO: la rama remota no es el SHA aprobado; comprueba el remoto antes de repetir (Recorrido)"
echo "RAMA OK"
```

**`permisos-bot`** (Git Bash, solo lectura; red; opcional; `bash ~/mm-bloques/permisos-bot.sh`). Necesita `gh` con tu sesión de GitHub. Solo hace lecturas de la API de GitHub de lo mismo que el punto 4 de la sección 1. Dice `PERMISOS BOT OK` solo si todo coincide. Si `gh` no está, no tiene sesión o no puede leer algo, dice `INCIERTO`: entonces vale lo que veas en las pantallas.

<!-- bloque: permisos-bot · Git Bash (solo lectura; red) -->
```sh
set -euo pipefail
R=repos/Fikolasty/gestor-ventas-eve
incierto() { echo "INCIERTO: $*. Compruébalo a mano (sección 1, punto 4) y no avances main"; exit 1; }
command -v gh >/dev/null 2>&1 || incierto "la CLI de GitHub no está disponible"
if P=$(gh api "$R/branches/main/protection" 2>&1); then incierto "main tiene protección de rama clásica"; fi
case "$P" in
  *"Branch not protected"*) echo "ok: main sin protección de rama clásica" ;;
  *) incierto "no se pudo leer la protección de main" ;;
esac
N=$(gh api "$R/rules/branches/main" --jq 'length' 2>/dev/null) || incierto "no se pudieron leer las reglas de main"
test "$N" = 0 || incierto "hay $N reglas activas sobre main (Rules → Rulesets)"
echo "ok: ninguna regla activa sobre main"
WP=$(gh api "$R/actions/permissions/workflow" --jq '.default_workflow_permissions' 2>/dev/null) || incierto "no se pudo leer Workflow permissions"
test "$WP" = write || incierto "Workflow permissions es «$WP», no «Read and write permissions»"
echo "ok: Workflow permissions es Read and write permissions"
PB=$(gh api "$R/pages" --jq '.build_type' 2>/dev/null) || incierto "no se pudo leer la configuración de Pages"
test "$PB" = workflow || incierto "Pages no publica desde GitHub Actions ($PB)"
echo "ok: Pages publica desde GitHub Actions"
EP=$(gh api "$R/environments/github-pages" --jq '(.deployment_branch_policy.custom_branch_policies | tostring) + " " + ([.protection_rules[]? | select(.type != "branch_policy")] | length | tostring)' 2>/dev/null) || incierto "no se pudo leer el entorno github-pages"
case "$EP" in
  "null 0") echo "ok: github-pages admite cualquier rama" ;;
  "true 0")
    M=$(gh api "$R/environments/github-pages/deployment-branch-policies" --jq '[.branch_policies[] | select(.name == "main")] | length' 2>/dev/null) || incierto "no se pudieron leer las ramas de github-pages"
    test "$M" = 1 || incierto "github-pages no admite la rama main"
    echo "ok: github-pages admite main" ;;
  *) incierto "github-pages tiene otras reglas ($EP)" ;;
esac
echo "PERMISOS BOT OK: ninguna regla bloquea al bot en main y Pages puede desplegar desde main"
```

**`main`** (Git Bash; orden «avanzar main»). Es la publicación. Antes comprueba que este checkout tiene el tag de vuelta atrás. Si main se movió entretanto, GitHub rechaza el push, porque el único ancestro de `APPROVED_SHA` es `47204b5`. Si el push se envió pero la confirmación falla, dice `INCIERTO`: main puede estar ya publicado.

<!-- bloque: main · Git Bash -->
```sh
set -euo pipefail
export GIT_LITERAL_PATHSPECS=1
BASE=47204b5697573fc9492cb50a03e25c71541dc9ec
BRANCH=Fikolasty/publicar-1.0.236-v8
INDEX_236=e232ffbac6fb844bd2166a7fa897a94afc97d082
INDEX_235=0690cbdcb38608b1152a50e2fbc33c148bee7f1d
fail() { echo "DETENERSE: $*"; exit 1; }
[[ "${APPROVED_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || fail "APPROVED_SHA debe ser el SHA completo (40 hexadecimales) del informe de revisión"
test "$(git rev-parse --verify -q "refs/heads/$BRANCH^{commit}" || true)" = "$APPROVED_SHA" || fail "la rama $BRANCH no es exactamente APPROVED_SHA"
test "$(git rev-list --parents -n 1 "$APPROVED_SHA" 2>/dev/null || true)" = "$APPROVED_SHA $BASE" || fail "APPROVED_SHA no es un único commit sobre 47204b5"
test "$(git rev-parse "$APPROVED_SHA:index.html")" = "$INDEX_236" || fail "index.html de APPROVED_SHA no es el probado"
test -z "$(git diff --name-only --diff-filter=U)" || fail "hay conflictos sin resolver: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
REMOTE_MAIN=$(git ls-remote origin refs/heads/main | cut -f1)
test "$REMOTE_MAIN" = "$BASE" || fail "main remoto en ${REMOTE_MAIN:-desconocido}, no en 47204b5"
test "$(git ls-remote origin "refs/heads/$BRANCH" | cut -f1)" = "$APPROVED_SHA" || fail "la rama remota no es el SHA aprobado (paso 5)"
test "$(git rev-parse --verify -q 'refs/tags/rollback/pre-1.0.236^{commit}' || true)" = "$BASE" || fail "este checkout no tiene el tag rollback/pre-1.0.236 en 47204b5: ejecuta el bloque tag"
test "$(git ls-remote origin 'refs/tags/rollback/pre-1.0.236^{}' | cut -f1)" = "$BASE" || fail "el tag remoto rollback/pre-1.0.236 no está en 47204b5: ejecuta el bloque tag"
git push origin "$APPROVED_SHA:refs/heads/main" || fail "INCIERTO: el push de main no se completó; comprueba el remoto antes de repetir (Recorrido)"
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$APPROVED_SHA" || fail "INCIERTO: main se envió, pero main remoto no está en APPROVED_SHA; ejecuta pages y sigue la sección 4"
echo "MAIN ACTUALIZADO A $APPROVED_SHA"
```

**`pages`** (Git Bash, solo lectura; `bash ~/mm-bloques/pages.sh`). Dice qué `index.html` sirve Pages. Descarga a una carpeta temporal del sistema y la borra siempre al terminar: no deja nada en el repositorio. Se usa en el paso 10 y para diagnosticar cualquier fallo.

<!-- bloque: pages · Git Bash (solo lectura; red) -->
```sh
set -euo pipefail
D=$(mktemp -d)
trap 'rm -rf "$D"' EXIT
curl -fsSL -H 'Cache-Control: no-cache' https://fikolasty.github.io/gestor-ventas-eve/ -o "$D/pages.html"
SERVIDO=$(git hash-object "$D/pages.html")
if grep -q 'window.mmOmegaSkills=' "$D/pages.html"; then echo "CANDIDATA EN PAGES ($SERVIDO): revertir"; exit 1; fi
case "$SERVIDO" in
  e232ffbac6fb844bd2166a7fa897a94afc97d082) echo "PAGES SIRVE 1.0.236 (el HTML probado)" ;;
  0690cbdcb38608b1152a50e2fbc33c148bee7f1d) echo "PAGES SIRVE 1.0.235 (la versión anterior)" ;;
  *) echo "PAGES SIRVE OTRO HTML ($SERVIDO): revisar" ;;
esac
```

---

## 3. Qué hace CI al llegar a main

**`rebuild-market-moves.yml`** (publica):
- **Job `compile`:**
  - compila 1.0.236 y **fija el SHA-256 del `index.html`**; compila `--omega-local` sin tocar `index.html`;
  - pasa T-py, T-node, T-mining y Chromium; las pruebas con referencias EOS/pyfa se omiten con aviso (1 en T-py y 4 en Chromium; **no cuentan como PASS**);
  - escribe `docs/QA_STATUS.md`; el bot (`github-actions[bot]`, con el token del workflow) sube a main un único commit que solo puede tocar ese archivo e `index.html`, con el hash probado; se detiene si main cambió `index.html` desde el checkout. Ese push aparece en el log del paso «Publish generated index», en la línea que acaba en `-> main`, y necesita el permiso de la sección 1, punto 4;
  - comprueba `_site` y, justo antes del artefacto, que main conserva el `index.html` probado. Si algo falla, el registro de fallo solo añade `docs/CI_FAILURE.md`.
- **Job `deploy`:** solo si `compile` publicó. Despliega Pages en el entorno `github-pages` y compara el SHA-256 del HTML público con el probado.

**`build-site.yml` y `mining-check.yml`:** compilan 1.0.236 y pasan sus comprobaciones. Solo lectura.

**`versiones.yml`:** el commit único no empieza por `v1.0.236 — …`: no crea tag ni release nuevos. Podría crear un release antiguo si a alguna versión histórica le faltara el tag (sección 1, punto 5).

**Ventana residual:** entre la última comprobación de `compile` y el despliegue, un push ajeno solo de HTML a main no se puede impedir desde el workflow. Pages seguiría sirviendo los bytes probados. Lo muestra `pages`.

---

## 4. Si algo sale mal

| Cuándo | Pages | Qué hacer |
|---|---|---|
| Antes del paso 4 | Sin cambios | Nada salió del equipo. Corregir; si cambia el árbol, rama nueva y otra revisión. |
| Tras el paso 4 o el 5, antes del 8 | Sin cambios | El tag y la rama remota se quedan (no disparan nada). Para seguir, repetir el bloque tras comprobar el remoto (Recorrido). |
| En el paso 7, una pantalla no coincide o `permisos-bot` dice `INCIERTO` | Sin cambios | DETENERSE: no avanzar main. Decidirlo con el propietario. |
| **El bot no pudo publicar.** El paso 8 dijo `MAIN ACTUALIZADO A …`, pero en Actions el job `compile` falla en «Publish generated index». La línea `-> main` sale como `! [remote rejected]` o `[rejected]`, y el paso termina con `Unable to publish after four non-destructive retries`. No hay despliegue, y `pages` sigue diciendo `PAGES SIRVE 1.0.235`. | Sin cambios | Es un **fallo antes de desplegar**: main ya tiene `APPROVED_SHA` y Pages no cambió. Los cuatro pasos de abajo. La causa suele ser una regla o un permiso del punto 4 de la sección 1. |
| Después del paso 8: `INCIERTO`, CI en rojo, Pages distinto de 1.0.236, revisión pública o ESI (ruta b) en FAIL | Comprobar con `pages` | Los cuatro pasos de abajo. |

1. **No ejecutes nada que escriba.** Ningún bloque que suba (`tag`, `rama`, `main`), ningún push y ninguna otra orden de Git que escriba. Sí puedes ejecutar `pages` y las lecturas del punto 4. Anota la hora y lo que viste, y abre Andon OQS (`docs/OQS/QUALITY_LEDGER.md`).
2. **El estado de referencia es el tag `rollback/pre-1.0.236`**, que apunta a `47204b5` (v1.0.235, la versión anterior).
3. **La reversión se hace en vivo, asistida por un agente y solo con tu orden explícita:**
   - parte de la punta remota fijada en el punto 4; si al empezar ya no coincide con GitHub o no contiene `APPROVED_SHA`, se para;
   - en un checkout limpio, el agente revierte, de más nuevo a más antiguo, el commit del bot si lo hubo (el que aparece en la ejecución de Actions de `APPROVED_SHA`, línea `-> main`) y el commit publicado (`APPROVED_SHA`), en un solo commit local, sin subir nada;
   - comprueba que el árbol resultante es igual al del tag: `git rev-parse HEAD^{tree}` y `git rev-parse 'rollback/pre-1.0.236^{tree}'` deben dar el mismo SHA. **Si no es igual, se para:** hay cambios ajenos y la decisión es tuya, con los datos del punto 4;
   - justo antes de subir, vuelve a comprobar que main remoto sigue exactamente en la punta de la que partió; si cambió, se para;
   - solo con tu orden explícita, lo sube con un push normal a main, nunca con `--force` ni ninguna variante de force;
   - después, `pages` debe decir `PAGES SIRVE 1.0.235`; CI compila 1.0.235 con los workflows del tag y redespliega Pages.
4. **Antes de revertir, reúne los datos** de [INTEGRATION_PENDING.md, «Reversión manual»](INTEGRATION_PENDING.md): qué sirve Pages, la punta remota fijada, qué commits hay sobre la publicación y qué toca cada uno, el estado de CI y qué hay que conservar. Todas esas órdenes son de solo lectura.

**Riesgo residual aceptado (decisión del propietario tras seis rondas de revisión D10):** la reversión es asistida y manual, con el tag como referencia; no hay bloques automatizados. Tampoco se cubre la suplantación deliberada de la identidad del bot: el repositorio tiene un solo propietario con escritura, lo que se verifica en Settings → Collaborators antes de publicar (sección 1, punto 3).

---

## 5. Checklist común (para revisores)

Todos los bloques Git que escriben (`comprobar`, `tag`, `rama`, `main`) empiezan por el mismo encabezado literal y la guarda de conflictos:
- `APPROVED_SHA` completo, que debe ser exactamente la rama de publicación y un único commit sobre `47204b5`;
- el `index.html` probado;
- rutas literales (`GIT_LITERAL_PATHSPECS=1`);
- `set -euo pipefail` y `fail`.

El ensayo (sección 6) aplica un checklist **por clases de contenido**:
- **Bloques:**
  - solo de nivel superior, con una línea de tres acentos graves en la columna 0 seguida de `sh`, `powershell` o `text`, y otra de exactamente tres acentos graves en la columna 0 que lo cierra; cualquier otra valla se rechaza, esté donde esté;
  - cada bloque está fijado por el SHA-256 de su contenido en el propio test: editarlo hace fallar el checklist hasta que se revise;
  - cada llamada a Git usa, sin opciones globales, una suborden de la lista blanca de ese bloque;
  - `push` solo aparece en `tag`, `rama` y `main`, y `gh` solo como lectura en `permisos-bot`.
- **Fuera de los bloques:**
  - ningún HTML: el signo menor solo puede aparecer dentro de código en línea; la única excepción es la línea marcador de cada bloque, justo antes de él;
  - ni citas ni líneas con sangría de código;
  - Git solo dentro de código en línea y solo con `ls-remote`, `remote`, `show` o `rev-parse`.

Encabezado común:

```text
set -euo pipefail
export GIT_LITERAL_PATHSPECS=1
BASE=47204b5697573fc9492cb50a03e25c71541dc9ec
BRANCH=Fikolasty/publicar-1.0.236-v8
INDEX_236=e232ffbac6fb844bd2166a7fa897a94afc97d082
INDEX_235=0690cbdcb38608b1152a50e2fbc33c148bee7f1d
fail() { echo "DETENERSE: $*"; exit 1; }
[[ "${APPROVED_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || fail "APPROVED_SHA debe ser el SHA completo (40 hexadecimales) del informe de revisión"
test "$(git rev-parse --verify -q "refs/heads/$BRANCH^{commit}" || true)" = "$APPROVED_SHA" || fail "la rama $BRANCH no es exactamente APPROVED_SHA"
test "$(git rev-list --parents -n 1 "$APPROVED_SHA" 2>/dev/null || true)" = "$APPROVED_SHA $BASE" || fail "APPROVED_SHA no es un único commit sobre 47204b5"
test "$(git rev-parse "$APPROVED_SHA:index.html")" = "$INDEX_236" || fail "index.html de APPROVED_SHA no es el probado"
```

Guarda de conflictos (la línea siguiente al encabezado):

```text
test -z "$(git diff --name-only --diff-filter=U)" || fail "hay conflictos sin resolver: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
```

**Excepción documentada (P2-03).** El mensaje del commit único termina con el trailer estándar `Co-Authored-By` de Claude, con la dirección técnica `noreply@anthropic.com`: es atribución estándar de la herramienta, no un correo personal. Autor y committer usan el `noreply` de GitHub de la cuenta Fiko. D11 sigue en «no»: no hay relación de historia con la cadena ni con `329b2db`.

---

## 6. Revisión D10 de la v8 y ensayo

La revisión es de solo lectura, sobre el SHA de `Fikolasty/publicar-1.0.236-v8`. Puntos mínimos:
- `comprobar` y `versiones` (Git Bash y PowerShell);
- el workflow (`tools/ci/emulate_rebuild_publish.py`, también `--expect-defects S4,S11,S13,S14,S15,S16` contra el de `1eb41c2`);
- el ensayo literal;
- el gate completo en una copia LF con referencias.

`python tools/ci/rehearse_publish_plan.py` (desde la raíz de un checkout con la cadena) hace lo siguiente, sin red ni GitHub y sin tocar el repositorio real:
- clona el repositorio en un directorio temporal y crea un `origin` desechable con main en `47204b5`;
- ejecuta sin modificarlos los bloques de este documento (Git Bash y PowerShell);
- aplica el checklist, también sobre copias mutadas (`--checklist-only --plan` seguido de la ruta de la copia lo aplica a cualquier archivo);
- comprueba que `tag`, `rama` y `main` se detienen ante entradas incorrectas, main avanzado o conflictos sin resolver;
- comprueba que el tag reanudado queda también en el checkout y que `main` avisa `INCIERTO` si main cambia tras su push;
- reproduce el caso de la sección 4 en el que una regla deja avanzar main al propietario y rechaza al bot. Ejecuta el paso «Publish generated index» del workflow contra ese remoto: falla, no deja nada que desplegar y main se queda en `APPROVED_SHA`;
- ejecuta `permisos-bot` con respuestas simuladas de GitHub: solo da OK si todas son las esperadas, y `INCIERTO` en los demás casos (sin `gh`, sin sesión, protección, ruleset, permisos de solo lectura, Pages desde una rama o entorno restringido);
- comprueba que `pages` no deja nada en el repositorio.
