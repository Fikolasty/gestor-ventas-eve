#!/usr/bin/env python3
"""Cadena automática de agentes de Market Moves+ (uso en README.md).

Una idea del propietario recorre: diseño -> [crítica Codex] -> implementación ->
gates (script) -> [revisión Codex, máximo 2 rondas] -> PROPUESTA.md -> aviso.
Solo «APRUEBA <slug>» publica en main. El estado vive fuera del repo, en
AGENTES_DIR/<slug>/ (por defecto ~/Backups/agentes/<slug>/).
"""
from __future__ import annotations

import base64
import datetime as _dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve()
PLANTILLAS = AQUI.parent / "prompts"

# --- Decisiones fijas del propietario (no cambiar sin su orden) -------------
MODELOS = {
    "disenador": ("claude", "claude-opus-5-5", "high"),
    "implementador": ("claude", "claude-sonnet-5-5", "high"),
    "implementador_C": ("claude", "claude-opus-5-5", "high"),
}
CODEX_MODELO, CODEX_ESFUERZO = "gpt-6.2-sol", "high"
MAX_RONDAS = 2          # revisiones Codex del diff por ciclo
MAX_GATES = 3           # intentos de gates fallidos antes de parar
RAMA_PREFIJO = "Fikolasty/tarea-"
CUENTA_GITHUB = "Fikolasty"
TAMANOS = ("S", "M", "C")
# STATUS_CONTROL_C_EXIT: con y sin signo según cómo lo informe Windows.
CODIGOS_INTERRUMPIDO = (0xC000013A, 0xC000013A - 2 ** 32)
# Helper de credenciales del push: vacía los helpers heredados y usa solo la sesión de gh.
HELPER_PUSH = ("-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential")
URL_GITHUB = re.compile(r"https://github\.com/[^/@\s]+/[^/@\s]+?(?:\.git)?/?")
BLOQUEANTES = ("P0", "P1")
# Rutas que obligan a tamaño C aunque el diseñador proponga menos.
RUTAS_C = re.compile(r"^(\.github/workflows/|build\.py$|src/js/(auth|services|domain)/|.*persistence)")
# Rutas propiedad del bot de publicación: la rama nunca las cambia.
RUTAS_BOT = ("index.html", "docs/QA_STATUS.md")
# Pasos de workflow que forman cada gate, en el orden de CI.
GATES = [
    ("T-build", "rebuild-market-moves.yml", "Build single-file app"),
    ("T-build", "rebuild-market-moves.yml", "Build Plan Omega local preview for tests (not published)"),
    ("T-build", "build-site.yml", "Verify bundle"),
    ("T-syntax", "build-site.yml", "JavaScript syntax check"),
    ("T-py", "rebuild-market-moves.yml", "Source assembly and JavaScript syntax tests"),
    ("T-node", "rebuild-market-moves.yml", "Finance math regression tests"),
    ("T-mining", "rebuild-market-moves.yml", "Legacy EVE market, mining and skills regressions on assembled sources"),
    ("T-chromium", "rebuild-market-moves.yml", "Validate Light/Dark and EVE login translations in Chromium"),
]

ESQUEMA_REVISION = {
    "type": "object", "additionalProperties": False,
    "required": ["resumen", "hallazgos"],
    "properties": {
        "resumen": {"type": "string"},
        "hallazgos": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["severidad", "archivo", "linea", "descripcion", "propuesta"],
            "properties": {
                "severidad": {"type": "string", "enum": ["P0", "P1", "P2", "P3"]},
                "archivo": {"type": "string"}, "linea": {"type": "integer"},
                "descripcion": {"type": "string"}, "propuesta": {"type": "string"},
            }}},
    },
}


class Error(Exception):
    """Fallo esperado: se muestra al usuario sin traza."""


class SubprocesoInterrumpido(Error):
    """Un subproceso terminó dos veces con 0xC000013A (STATUS_CONTROL_C_EXIT): no es un fallo de la tarea."""


class CodexNoDisponible(Error):
    """Cuota agotada, ejecutable ausente o sin veredicto: la etapa se pausa."""


def ahora() -> str:
    return _dt.datetime.now().astimezone().isoformat(timespec="seconds")


def ejecutar(cmd, cwd=None, entrada=None, env=None, timeout=None, comprobar=True):
    for intento in (1, 2):   # 0xC000013A: un solo reintento del mismo comando
        r = subprocess.run([str(c) for c in cmd], cwd=cwd, input=entrada, env=env, timeout=timeout,
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode not in CODIGOS_INTERRUMPIDO:
            break
        if intento == 2:
            raise SubprocesoInterrumpido(f"{' '.join(map(str, cmd[:4]))}… terminó dos veces con 0xC000013A "
                                         "(proceso interrumpido, p. ej. cierre de consola); no es un fallo del código.")
    if comprobar and r.returncode:
        raise Error(f"Falló {' '.join(map(str, cmd[:4]))}…: {(r.stderr or r.stdout).strip()[-800:]}")
    return r


def git(cwd, *args, comprobar=True):
    return ejecutar(["git", *args], cwd=cwd, comprobar=comprobar).stdout.strip()


def git_bytes(cwd, *args) -> bytes:
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True)
    if r.returncode:
        raise Error(f"Falló git {' '.join(args)}: {r.stderr.decode('utf-8', 'replace')[-400:]}")
    return r.stdout


def _repo_de(url: str) -> str:
    """owner/repo en minúsculas de una URL HTTPS de github.com (sin .git ni barra final)."""
    return re.sub(r"(\.git)?/?$", "", url[len("https://github.com/"):]).lower()


def orden_push(destino, sha, esperado) -> list:
    """Argumentos de `git push` a main condicionados a la punta remota exacta `esperado` (sin follow-tags)."""
    return ["push", "--no-follow-tags", f"--force-with-lease=refs/heads/main:{esperado}", destino, f"{sha}:refs/heads/main"]


def es_ancestro(cwd, a, b) -> bool:
    return ejecutar(["git", "merge-base", "--is-ancestor", a, b], cwd=cwd, comprobar=False).returncode == 0


def slug_de(idea: str) -> str:
    vacias = {"de", "la", "el", "en", "y", "a", "para", "que", "los", "las", "un", "una", "del",
              "con", "por", "al", "se", "lo", "su", "the", "to", "of", "and"}
    plano = unicodedata.normalize("NFKD", idea).encode("ascii", "ignore").decode().lower()
    palabras = [p for p in re.findall(r"[a-z0-9]+", plano) if p not in vacias]
    return "-".join(palabras[:5])[:40].strip("-") or "tarea"


def leer_campo(texto: str, nombre: str) -> str | None:
    m = re.search(rf"^[\s>*_-]*{nombre}[*_]*\s*:\s*[*_]*\s*(.+?)\s*$", texto, re.I | re.M)
    return m.group(1).strip("*_ ").strip() if m else None


def seccion(texto: str, titulo: str, lineas=4) -> str:
    m = re.search(rf"^#+\s*{titulo}[^\n]*\n(.*?)(?=^#+\s|\Z)", texto, re.I | re.M | re.S)
    if not m:
        return ""
    return "\n".join([l for l in m.group(1).strip().splitlines() if l.strip()][:lineas])


# ---------------------------------------------------------------------------
# Entorno real: Orca, Codex, gates, gh, Pages y avisos de Windows
# ---------------------------------------------------------------------------
class EntornoReal:

    def __init__(self):
        self.repo = Path(git(AQUI.parent, "rev-parse", "--show-toplevel"))

    # Agentes Claude vía Orca ------------------------------------------------
    def _orca_json(self, args):
        r = ejecutar([shutil.which("orca") or "orca", *args, "--json"], cwd=self.repo, timeout=300)
        try:
            return json.loads(r.stdout)
        except json.JSONDecodeError as e:
            raise Error(f"Orca no devolvió JSON: {r.stdout[-400:]}") from e

    def _repo_orca(self):
        if os.environ.get("AGENTES_ORCA_REPO"):
            return os.environ["AGENTES_ORCA_REPO"]
        datos = self._orca_json(["worktree", "current"])
        return "id:" + datos["result"]["worktree"]["repoId"]

    def crear_worktree(self, nombre, rama, rol, prompt):
        agente, modelo, esfuerzo = MODELOS[rol]
        git(self.repo, "fetch", "--quiet", "origin", "main")
        datos = self._orca_json(["worktree", "create", "--repo", self._repo_orca(), "--name", nombre,
                                 "--branch", rama, "--base-branch", "origin/main", "--no-parent",
                                 "--agent", agente, "--model", modelo, "--effort", esfuerzo,
                                 "--surface", "chat", "--prompt", prompt])
        ruta = ((datos.get("result") or {}).get("worktree") or {}).get("path")
        if not ruta:
            raise Error(f"Orca no devolvió la ruta del worktree: {json.dumps(datos)[:400]}")
        return str(Path(ruta))

    def lanzar_agente(self, worktree, rol, prompt):
        agente, modelo, esfuerzo = MODELOS[rol]
        self._orca_json(["agent", "launch", "--agent", agente, "--worktree", f"path:{worktree}",
                         "--model", modelo, "--effort", esfuerzo, "--surface", "chat", "--prompt", prompt])

    # Codex en solo lectura ---------------------------------------------------
    def codex(self, prompt, worktree, carpeta: Path, nombre):
        exe = os.environ.get("AGENTES_CODEX") or shutil.which("codex")
        if not exe:
            raiz = Path(os.environ.get("LOCALAPPDATA", "")) / "OpenAI" / "Codex" / "bin"
            candidatos = sorted(raiz.glob("*/codex.exe"), key=lambda p: p.stat().st_mtime)
            exe = str(candidatos[-1]) if candidatos else None
        if not exe:
            raise Error("No encuentro Codex: define AGENTES_CODEX con la ruta del ejecutable.")
        esquema, salida = carpeta / "esquema-revision.json", carpeta / f"{nombre}.json"
        esquema.write_text(json.dumps(ESQUEMA_REVISION), encoding="utf-8", newline="\n")
        r = ejecutar([exe, "exec", "-s", "read-only", "-m", CODEX_MODELO,
                      "-c", f'model_reasoning_effort="{CODEX_ESFUERZO}"', "-c", 'approval_policy="never"',
                      "-C", worktree, "--ephemeral", "--color", "never",
                      "--output-schema", esquema, "-o", salida, "-"],
                     entrada=prompt, timeout=3600, comprobar=False)
        (carpeta / f"{nombre}.log").write_text(r.stdout[-20000:] + r.stderr[-20000:], encoding="utf-8")
        if r.returncode or not salida.exists():
            raise Error(f"Codex terminó con código {r.returncode}; ver {nombre}.log")
        return json.loads(salida.read_text(encoding="utf-8"))

    # Gates: los pasos reales de los workflows sobre una copia LF -------------
    def _bash(self):
        if os.environ.get("AGENTES_BASH"):
            return os.environ["AGENTES_BASH"]
        exec_path = Path(git(self.repo, "--exec-path"))
        for base in exec_path.parents:
            for cand in (base / "usr" / "bin" / "bash.exe", base / "bin" / "bash.exe"):
                if cand.exists():
                    return str(cand)
        return shutil.which("bash") or "bash"

    def _qa(self):
        """Carpeta con .qa-deps/.qa-browsers (Playwright), usada en solo lectura."""
        if os.environ.get("AGENTES_QA"):
            return Path(os.environ["AGENTES_QA"])
        return Path(git(self.repo, "rev-parse", "--path-format=absolute", "--git-common-dir")).parent

    def gates(self, worktree, sha, ui, carpeta: Path):
        carpeta.mkdir(parents=True, exist_ok=True)
        tmp = Path(tempfile.mkdtemp(prefix="mm-gates-"))
        copia = tmp / "repo"
        resultados = []
        try:
            git(tmp, "clone", "--quiet", "--shared", "--no-checkout", "-c", "core.autocrlf=false",
                str(worktree), str(copia))
            git(copia, "-c", "core.autocrlf=false", "checkout", "--quiet", "--detach", sha)
            qa = self._qa()
            env = dict(os.environ, QA_DEPS=str(qa / ".qa-deps"), PATHSEP=os.pathsep,
                       PLAYWRIGHT_BROWSERS_PATH=str(qa / ".qa-browsers"),
                       GITHUB_OUTPUT=str(tmp / "out"), GITHUB_ENV=str(tmp / "env"), PYTHONUTF8="1")
            preludio = ('set -eo pipefail\n'
                        'python3() { PYTHONPATH="${PYTHONPATH:+$PYTHONPATH$PATHSEP}$QA_DEPS" command python3 "$@"; }\n'
                        'python() { PYTHONPATH="${PYTHONPATH:+$PYTHONPATH$PATHSEP}$QA_DEPS" command python "$@"; }\n')
            for nombre in dict.fromkeys(g for g, *_ in GATES):
                if nombre == "T-chromium" and not ui:
                    resultados.append({"gate": nombre, "estado": "NOT_APPLICABLE", "detalle": "no toca UI"})
                    continue
                if any(r["gate"] == "T-build" and r["estado"] != "PASS" for r in resultados):
                    resultados.append({"gate": nombre, "estado": "NOT_RUN", "detalle": "T-build falló"})
                    continue
                guion = preludio + "\n".join(paso_workflow(copia / ".github" / "workflows" / wf, paso)
                                             for g, wf, paso in GATES if g == nombre)
                inicio = time.time()
                r = ejecutar([self._bash(), "-c", guion], cwd=copia, env=env, timeout=3600, comprobar=False)
                salida = r.stdout + r.stderr
                (carpeta / f"{sha[:8]}-{nombre}.log").write_text(salida, encoding="utf-8")
                resultados.append({"gate": nombre, "estado": "PASS" if r.returncode == 0 else "FAIL",
                                   "detalle": resumen_pruebas(salida), "segundos": round(time.time() - inicio),
                                   "cola": "" if r.returncode == 0 else salida[-1500:]})
            construido = copia / "index.html"
            if construido.exists():
                shutil.copyfile(construido, carpeta / "despues.html")
        finally:
            shutil.rmtree(tmp, onexc=lambda f, p, e: (os.chmod(p, 0o700), f(p)))
        return resultados

    # Publicación --------------------------------------------------------------
    def cuenta_github(self):
        return ejecutar(["gh", "api", "user", "--jq", ".login"]).stdout.strip()

    def cuenta_push(self, worktree):
        """Cuenta con la que git empujará de verdad. Resuelve el destino efectivo del push (pushurl/pushInsteadOf),
        exige una sola URL HTTPS del mismo repositorio que el fetch, pide a git la credencial (mismo helper que el
        push) y se la pregunta a la API de GitHub. El push usa después ese destino y esa credencial exactos."""
        self._acreditado = None
        origen = ejecutar(["git", "remote", "get-url", "origin"], cwd=worktree).stdout.strip()
        destinos = ejecutar(["git", "remote", "get-url", "--push", "--all", "origin"], cwd=worktree).stdout.split()
        if len(destinos) != 1:
            raise Error(f"El push de origin debe tener una sola URL; Git resuelve {len(destinos)}. Nada se publica.")
        destino = destinos[0]
        for url in (origen, destino):
            if not URL_GITHUB.fullmatch(url):
                raise Error(f"El remoto origin debe ser una URL HTTPS de github.com para acreditar la cuenta del push ({url}).")
        if _repo_de(origen) != _repo_de(destino):
            raise Error(f"El destino del push ({destino}) no es el repositorio del fetch ({origen}); nada se publica.")
        r = ejecutar(["git", *HELPER_PUSH, "credential", "fill"], cwd=worktree, entrada="protocol=https\nhost=github.com\n\n",
                     env=dict(os.environ, GIT_TERMINAL_PROMPT="0"))
        token = dict(l.split("=", 1) for l in r.stdout.splitlines() if "=" in l).get("password")
        if not token:
            raise Error("Git no obtiene ninguna credencial de gh para github.com; el push no se hace.")
        peticion = urllib.request.Request("https://api.github.com/user", headers={
            "Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json", "User-Agent": "agentes-cadena"})
        with urllib.request.urlopen(peticion, timeout=30) as resp:
            login = json.loads(resp.read().decode("utf-8")).get("login", "")
        self._acreditado = (destino, token)
        return login

    def push(self, worktree, sha, esperado):
        """Push al destino y con la credencial que acreditó cuenta_push, condicionado a que la punta remota de main
        siga siendo `esperado` (lease): si main se movió después del fetch, Git lo rechaza."""
        acreditado, self._acreditado = getattr(self, "_acreditado", None), None   # un solo uso
        if not acreditado:
            raise Error("push sin acreditar: hay que ejecutar cuenta_push justo antes; nada se publica.")
        destino, token = acreditado
        cabecera = base64.b64encode(f"x-access-token:{token}".encode()).decode()
        env = dict(os.environ, GIT_TERMINAL_PROMPT="0", GIT_CONFIG_COUNT="2",
                   GIT_CONFIG_KEY_0="http.extraheader", GIT_CONFIG_VALUE_0="",   # descarta cabeceras heredadas
                   GIT_CONFIG_KEY_1="http.extraheader", GIT_CONFIG_VALUE_1=f"Authorization: Basic {cabecera}")
        ejecutar(["git", "-c", "credential.helper=", *orden_push(destino, sha, esperado)], cwd=worktree, env=env)

    def esperar_actions(self, worktree, sha):
        """Vigila con gh run watch los runs del commit; un solo reintento de jobs fallidos."""
        listar = lambda: json.loads(ejecutar(["gh", "run", "list", "--commit", sha, "--json",
                                              "databaseId,workflowName"], cwd=worktree).stdout or "[]")
        runs = []
        for _ in range(24):
            runs = listar()
            if runs:
                break
            time.sleep(10)
        informe, vistos = [], set()
        while True:   # los workflows no aparecen a la vez: repetir hasta que no surja ninguno nuevo
            nuevos = [r for r in runs if r["databaseId"] not in vistos]
            if not nuevos:
                break
            vistos |= {r["databaseId"] for r in nuevos}
            informe += self._vigilar(worktree, nuevos)
            time.sleep(20)
            runs = listar()
        return informe

    def _vigilar(self, worktree, runs):
        informe = []
        for run in runs:
            rid = str(run["databaseId"])
            ok = ejecutar(["gh", "run", "watch", rid, "--exit-status", "--interval", "30"],
                          cwd=worktree, comprobar=False, timeout=7200).returncode == 0
            if not ok and os.environ.get("AGENTES_SIN_REINTENTO") == "1":   # orden del propietario: sin reintentos
                informe.append({"run": rid, "workflow": run["workflowName"], "ok": False, "reintento": False,
                                "log": ejecutar(["gh", "run", "view", rid, "--log-failed"],
                                                cwd=worktree, comprobar=False).stdout[-3000:]})
            elif not ok:
                ejecutar(["gh", "run", "rerun", rid, "--failed"], cwd=worktree, comprobar=False)
                time.sleep(15)
                ok = ejecutar(["gh", "run", "watch", rid, "--exit-status", "--interval", "30"],
                              cwd=worktree, comprobar=False, timeout=7200).returncode == 0
                informe.append({"run": rid, "workflow": run["workflowName"], "ok": ok, "reintento": True,
                                "log": "" if ok else ejecutar(["gh", "run", "view", rid, "--log-failed"],
                                                              cwd=worktree, comprobar=False).stdout[-3000:]})
            else:
                informe.append({"run": rid, "workflow": run["workflowName"], "ok": True, "reintento": False})
        return informe

    def hash_pages(self, worktree):
        url = os.environ.get("AGENTES_PAGES_URL") or ejecutar(
            ["gh", "api", "repos/{owner}/{repo}/pages", "--jq", ".html_url"], cwd=worktree).stdout.strip()
        with urllib.request.urlopen(f"{url}?cadena={int(time.time())}", timeout=30) as resp:
            return hashlib.sha256(resp.read()).hexdigest()

    # Capturas y avisos -------------------------------------------------------
    def capturas(self, html: Path, destino: Path, prefijo, selector):
        qa = self._qa()
        env = dict(os.environ, PYTHONPATH=str(qa / ".qa-deps"), PLAYWRIGHT_BROWSERS_PATH=str(qa / ".qa-browsers"))
        r = ejecutar([sys.executable, AQUI, "_capturas", html, destino, prefijo, selector or ""],
                     env=env, timeout=600, comprobar=False)
        return r.returncode == 0, (r.stdout + r.stderr)[-600:]

    def notificar(self, titulo, texto):
        print(f"[aviso] {titulo}: {texto}")
        if os.name != "nt":
            return
        x = lambda s: s.replace("&", "&amp;").replace("<", "&lt;").replace("'", "''")
        ps = ("[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime] > $null;"
              "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType=WindowsRuntime] > $null;"
              "$x=New-Object Windows.Data.Xml.Dom.XmlDocument;"
              f"$x.LoadXml('<toast><visual><binding template=\"ToastGeneric\"><text>{x(titulo)}</text><text>{x(texto)}</text></binding></visual></toast>');"
              "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("
              "'{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe')"
              ".Show([Windows.UI.Notifications.ToastNotification]::new($x))")
        r = ejecutar(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", ps], comprobar=False, timeout=60)
        if r.returncode:
            print(f"[aviso] no se pudo mostrar la notificación de Windows: {r.stderr.strip()[:200]}")

    def lanzar_avance(self, slug):
        """Avanza en segundo plano para que el agente que avisó no quede bloqueado."""
        log = open(Cadena.carpeta_base() / slug / "cadena.log", "a", encoding="utf-8")
        flags = 0
        if os.name == "nt":
            flags = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW
        cmd = [sys.executable, str(AQUI), "_avanzar", slug]
        try:
            subprocess.Popen(cmd, stdout=log, stderr=log, stdin=subprocess.DEVNULL, close_fds=True,
                             creationflags=flags | (0x01000000 if os.name == "nt" else 0))
        except OSError:   # el job del agente no permite CREATE_BREAKAWAY_FROM_JOB
            subprocess.Popen(cmd, stdout=log, stderr=log, stdin=subprocess.DEVNULL, close_fds=True,
                             creationflags=flags)


def paso_workflow(ruta: Path, nombre: str) -> str:
    """Devuelve el bloque `run` del paso `nombre` de un workflow (sin dependencias YAML)."""
    lineas = ruta.read_text(encoding="utf-8").splitlines()
    for i, linea in enumerate(lineas):
        if re.fullmatch(rf"\s*- name:\s*{re.escape(nombre)}\s*", linea):
            sangria = len(linea) - len(linea.lstrip())
            for j in range(i + 1, len(lineas)):
                actual = lineas[j]
                nivel = len(actual) - len(actual.lstrip())
                if actual.strip() and nivel <= sangria:
                    break
                m = re.match(r"\s*run:\s*(.*)$", actual)
                if not m:
                    continue
                if m.group(1).strip() not in ("|", "|-", ">"):
                    return m.group(1).strip()
                cuerpo, base = [], None
                for k in range(j + 1, len(lineas)):
                    l = lineas[k]
                    if l.strip():
                        n = len(l) - len(l.lstrip())
                        if n <= nivel:
                            break
                        base = n if base is None else base
                    cuerpo.append(l[base:] if base is not None and l.strip() else "")
                return "\n".join(cuerpo).rstrip()
    raise Error(f"No encuentro el paso «{nombre}» en {ruta.name}")


def resumen_pruebas(salida: str) -> str:
    partes = []
    for ran, estado in re.findall(r"Ran (\d+) tests? in [\d.]+s\s+(OK[^\n]*|FAILED[^\n]*)", salida):
        partes.append(f"unittest {ran}: {estado.strip()}")
    pas = re.findall(r"^(?:#|ℹ) pass (\d+)", salida, re.M)
    fal = re.findall(r"^(?:#|ℹ) fail (\d+)", salida, re.M)
    if pas:
        partes.append(f"node {pas[-1]} pass / {fal[-1] if fal else 0} fail")
    return "; ".join(partes)


def capturar(html, destino, prefijo, selector):
    """Subproceso con Playwright: capturas 1440 px Light y Dark, sin red ESI."""
    from playwright.sync_api import sync_playwright
    destino = Path(destino)
    destino.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        nav = p.chromium.launch(headless=True)
        for tema in ("dark", "light"):
            pag = nav.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
            pag.route("https://esi.evetech.net/**", lambda ruta: ruta.abort())
            pag.goto(Path(html).resolve().as_uri(), wait_until="domcontentloaded")
            pag.wait_for_timeout(1500)
            pag.evaluate("""(dark)=>{const s=document.querySelector('#themeLight');
                if(s){s.checked=dark;s.dispatchEvent(new Event('change',{bubbles:true}));}}""", tema == "dark")
            if selector:
                pag.locator(selector).first.click()
                pag.wait_for_timeout(800)
            pag.screenshot(path=str(destino / f"{prefijo}-{tema}-1440.png"), full_page=True)
            pag.close()
        nav.close()


# ---------------------------------------------------------------------------
# Coordinador
# ---------------------------------------------------------------------------
class Cadena:
    def __init__(self, entorno):
        self.e = entorno

    @staticmethod
    def carpeta_base() -> Path:
        return Path(os.environ.get("AGENTES_DIR") or Path.home() / "Backups" / "agentes")

    # Estado ----------------------------------------------------------------
    def dir(self, slug) -> Path:
        return self.carpeta_base() / slug

    def leer(self, slug) -> dict:
        ruta = self.dir(slug) / "estado.json"
        if not ruta.exists():
            raise Error(f"No existe la tarea «{slug}» en {self.carpeta_base()}")
        return json.loads(ruta.read_text(encoding="utf-8"))

    def guardar(self, st: dict, nota=None):
        st["actualizado"] = ahora()
        if nota:
            st["historial"].append({"fecha": st["actualizado"], "etapa": st["etapa"], "nota": nota})
            print(f"[{st['slug']}] {st['etapa']}: {nota}")
        ruta = self.dir(st["slug"]) / "estado.json"
        tmp = ruta.with_suffix(".tmp")
        tmp.write_text(json.dumps(st, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
        os.replace(tmp, ruta)

    def escribir(self, slug, nombre, texto):
        (self.dir(slug) / nombre).write_text(texto.rstrip() + "\n", encoding="utf-8", newline="\n")

    def prompt(self, st, plantilla, **extra) -> str:
        texto = (PLANTILLAS / f"{plantilla}.md").read_text(encoding="utf-8")
        valores = {"slug": st["slug"], "idea": st["idea"], "estado_dir": str(self.dir(st["slug"])),
                   "cadena": f'python "{AQUI}"', "rama": st["rama"], "base": st.get("base_sha") or "origin/main",
                   "worktree": st.get("worktree") or "", "tamano": st.get("tamano") or "?",
                   "ronda": str(st["ronda"]), "max_rondas": str(MAX_RONDAS), **extra}
        faltan = set(re.findall(r"\{\{(\w+)\}\}", texto)) - set(valores)
        if faltan:
            raise Error(f"Plantilla {plantilla}: sin valor para {', '.join(sorted(faltan))}")
        texto = re.sub(r"\{\{(\w+)\}\}", lambda m: valores[m.group(1)], texto)
        n = len(list(self.dir(st["slug"]).glob("prompt-*.md"))) + 1
        self.escribir(st["slug"], f"prompt-{n:02d}-{plantilla}.md", texto)
        return texto

    # Órdenes ---------------------------------------------------------------
    def iniciar(self, idea, tamano=None, simulacion=None):
        idea = idea.strip()
        if not idea:
            raise Error("Escribe la idea entre comillas.")
        base = slug_de(idea)
        slug, n = base, 2
        while self.dir(slug).exists():
            slug, n = f"{base}-{n}", n + 1
        self.dir(slug).mkdir(parents=True)
        st = {"slug": slug, "idea": idea, "etapa": "diseno", "tamano": tamano, "tamano_origen":
              "propietario" if tamano else None, "ui": False, "ronda": 0, "ciclo": 1, "intentos_gates": 0,
              "rediseno_hecho": False, "rama": RAMA_PREFIJO + slug, "worktree": None, "base_sha": None,
              "veredictos": [], "gates": None, "creada": ahora(), "historial": []}
        if simulacion:
            st["simulacion"] = simulacion
        self.guardar(st, "tarea creada")
        st["worktree"] = self.e.crear_worktree(f"tarea-{slug}", st["rama"], "disenador",
                                               self.prompt(st, "disenador", extra=""))
        st["base_sha"] = git(st["worktree"], "rev-parse", "HEAD")
        self.guardar(st, f"diseñador lanzado en {st['worktree']}")
        return slug

    def hecho(self, slug):
        """Lo llama cada agente al terminar su etapa."""
        st = self.leer(slug)
        etapa = st["etapa"]
        if etapa in ("diseno", "rediseno"):
            diseno = self.dir(slug) / "DISENO.md"
            if not diseno.exists():
                raise Error(f"Falta {diseno}.")
            texto = diseno.read_text(encoding="utf-8")
            propuesto = (leer_campo(texto, "Tama[ñn]o") or "")[:1].upper()
            if propuesto not in TAMANOS:
                raise Error("DISENO.md debe incluir la línea «Tamaño: S|M|C».")
            if st["tamano_origen"] != "propietario":
                st["tamano"], st["tamano_origen"] = propuesto, "disenador"
            st["ui"] = (leer_campo(texto, "UI") or "no").lower().startswith(("s", "y"))
            if git(st["worktree"], "status", "--porcelain", "--untracked-files=no") or \
                    git(st["worktree"], "rev-list", f"{st['base_sha']}..HEAD"):
                raise Error("El diseñador no debe tocar el código: el worktree tiene cambios o commits.")
            st["etapa"] = "implementacion" if (st["tamano"] == "S" or etapa == "rediseno") else "critica"
            self.guardar(st, f"diseño listo (tamaño {st['tamano']}, UI {'sí' if st['ui'] else 'no'})")
        elif etapa in ("implementando", "corrigiendo", "cambiando", "arreglo_final"):
            if git(st["worktree"], "status", "--porcelain", "--untracked-files=no"):
                raise Error("Haz commit de todos los cambios antes de avisar.")
            if not git(st["worktree"], "rev-list", f"{st['base_sha']}..HEAD"):
                raise Error("No hay commits nuevos en la rama.")
            if not (self.dir(slug) / "RESUMEN.md").exists():
                raise Error("Falta RESUMEN.md (qué cambió, máximo 5 líneas).")
            tocados = self.archivos_cambiados(st)
            bot = [f for f in tocados if f in RUTAS_BOT]
            if bot:
                raise Error(f"La rama no puede cambiar {', '.join(bot)} (lo genera el bot de CI). Revierte esos archivos.")
            self.guardia_tamano(st, tocados)
            st["ui"] = st["ui"] or any(re.search(r"\.(css|html)$|src/i18n/|src/js/ui/", f) for f in tocados)
            if not self.asegurar_gates(st, unico=etapa == "arreglo_final"):
                return False
            if etapa == "arreglo_final":
                st["etapa"] = "propuesta"
            else:
                st["etapa"] = "propuesta" if st["tamano"] == "S" else "revision"
                if st["etapa"] == "revision":
                    st["ronda"] += 1
            self.guardar(st, "implementación lista y gates PASS" if etapa != "arreglo_final"
                         else "último arreglo con gates PASS (sin revisión independiente)")
        else:
            raise Error(f"La tarea está en «{etapa}»; no espera ningún agente.")
        self.e.lanzar_avance(slug)
        return True

    def gates_orden(self, slug):
        st = self.leer(slug)
        self.asegurar_gates(st, contar=False)

    def asegurar_gates(self, st, contar=True, unico=False) -> bool:
        """unico: el último arreglo tiene un solo intento; si falla, la cadena para."""
        sha = git(st["worktree"], "rev-parse", "HEAD")
        previo = st.get("gates") or {}
        if previo.get("sha") == sha and previo.get("ok") and previo.get("ui") == st["ui"]:
            return True
        print(f"[{st['slug']}] ejecutando gates sobre {sha[:8]} (copia LF)…")
        try:
            resultados = self.e.gates(st["worktree"], sha, st["ui"], self.dir(st["slug"]) / "gates")
        except SubprocesoInterrumpido as exc:   # no es un resultado de los gates: ni intento gastado ni «FAIL»
            st["interrumpido"] = {"sha": sha, "fecha": ahora(), "detalle": str(exc)[:300]}
            self.guardar(st, f"PARADA: subproceso interrumpido (0xC000013A) dos veces en los gates de {sha[:8]}")
            self.e.notificar("Market Moves+", f"{st['slug']}: proceso interrumpido (0xC000013A) dos veces; "
                             "repite la etapa cuando la consola esté estable. No es un fallo de los gates.")
            raise
        ok = all(r["estado"] in ("PASS", "NOT_APPLICABLE") for r in resultados)
        st["gates"] = {"sha": sha, "ok": ok, "ui": st["ui"], "fecha": ahora(), "resultados": resultados}
        for r in resultados:
            print(f"  {r['gate']}: {r['estado']} {r.get('detalle', '')}")
        if ok:
            self.guardar(st, f"gates PASS en {sha[:8]}")
            return True
        if contar:
            st["intentos_gates"] += 1
            if unico or st["intentos_gates"] >= MAX_GATES:
                st["etapa"], st["motivo_parada"] = "parada", (
                    "el último arreglo (sin tercera revisión) no pasó sus pruebas o los gates" if unico
                    else f"los gates fallaron {MAX_GATES} veces")
                self.guardar(st, "PARADA: tope de gates")
                self.e.lanzar_avance(st["slug"])
                raise Error(("Gates FAIL en el último arreglo" if unico else f"Gates FAIL por {MAX_GATES}.ª vez")
                            + ": la cadena se detiene y avisa al propietario.")
        fallos = [r for r in resultados if r["estado"] == "FAIL"]
        self.guardar(st, "gates FAIL: " + ", ".join(r["gate"] for r in fallos))
        raise Error("Gates FAIL (" + ", ".join(r["gate"] for r in fallos) + "). Corrige, haz commit y vuelve a avisar. "
                    f"Registros en {self.dir(st['slug']) / 'gates'}\n" + "\n".join(r.get("cola", "")[-600:] for r in fallos))

    def archivos_cambiados(self, st, hasta="HEAD"):
        return git(st["worktree"], "diff", "--name-only", f"{st['base_sha']}..{hasta}").splitlines()

    def guardia_tamano(self, st, tocados):
        criticos = [f for f in tocados if RUTAS_C.match(f)]
        if criticos and st["tamano"] != "C":
            antes = st["tamano"]
            st["tamano"], st["tamano_origen"] = "C", "guardia"
            self.guardar(st, f"tamaño {antes}→C por rutas críticas: {', '.join(criticos[:5])}")

    # Avance (proceso en segundo plano) --------------------------------------
    def avanzar(self, slug):
        cerrojo = self.dir(slug) / "avanzando.lock"
        try:
            fd = os.open(cerrojo, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except FileExistsError:
            if time.time() - cerrojo.stat().st_mtime < 7200:
                print(f"[{slug}] ya hay un avance en curso")
                return
            cerrojo.unlink()
            fd = os.open(cerrojo, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        os.close(fd)
        try:
            while self.paso(self.leer(slug)):
                pass
        except Exception as exc:  # deja constancia y avisa: nunca falla en silencio
            st = self.leer(slug)
            st["error"] = f"{type(exc).__name__}: {exc}"
            self.guardar(st, f"ERROR: {st['error'][:300]}")
            self.e.notificar("Cadena detenida por error", f"{slug}: {str(exc)[:120]}")
            if not isinstance(exc, Error):
                raise
        finally:
            cerrojo.unlink(missing_ok=True)

    def paso(self, st) -> bool:
        """Ejecuta una etapa del script. Devuelve False cuando espera a un agente o al propietario."""
        slug, etapa = st["slug"], st["etapa"]
        if etapa in ("critica", "revision") and st.get("sin_codex"):
            return self.saltar_codex(st)
        if etapa == "critica":
            try:
                datos = self.revisar(st, "critico", "CRITICA", diseno=self.leer_doc(slug, "DISENO.md"))
            except CodexNoDisponible as exc:
                return self.pausar_codex(st, exc)
            bloqueo = self.bloqueantes(datos)
            if bloqueo and not st["rediseno_hecho"]:
                st["etapa"], st["rediseno_hecho"] = "rediseno", True
                self.guardar(st, f"crítica con {len(bloqueo)} P1: el diseñador revisa una sola vez")
                self.e.lanzar_agente(st["worktree"], "disenador", self.prompt(
                    st, "disenador", extra="## Revisión única del diseño\n\nLa crítica independiente está en "
                    f"`{self.dir(slug) / 'CRITICA.md'}`. Corrige en DISENO.md todos los P0/P1; los P2/P3 son opcionales. "
                    "No habrá otra crítica: deja el diseño listo para implementar."))
                return False
            st["etapa"] = "implementacion"
            self.guardar(st, "crítica sin bloqueos" if not bloqueo else "crítica: P1 tras la revisión única pasan al implementador")
            return True
        if etapa == "implementacion":
            st["etapa"] = "implementando"
            self.guardar(st, "implementador lanzado")
            self.e.lanzar_agente(st["worktree"], self.rol_impl(st), self.prompt(
                st, "implementador", modo="Implementa el diseño completo de DISENO.md"
                + (" teniendo en cuenta CRITICA.md." if (self.dir(slug) / "CRITICA.md").exists() else "."), extra=""))
            return False
        if etapa == "revision":
            diff = git(st["worktree"], "diff", "--stat", f"{st['base_sha']}..HEAD")
            try:
                datos = self.revisar(st, "revisor", f"REVISION-{st['ciclo']}-{st['ronda']}",
                                     diseno=self.leer_doc(slug, "DISENO.md"), diff=diff)
            except CodexNoDisponible as exc:
                return self.pausar_codex(st, exc)
            self.registrar_pendientes(st, datos)
            bloqueo = self.bloqueantes(datos)
            if not bloqueo:
                self.exigir_solo_pendientes(st, st["veredictos"][-1]["sha"])
                st["etapa"] = "propuesta"
                self.guardar(st, f"revisión {st['ronda']} sin P1")
            elif st["ronda"] < MAX_RONDAS:
                st["etapa"], st["intentos_gates"] = "corrigiendo", 0
                self.guardar(st, f"revisión {st['ronda']} con {len(bloqueo)} P1: corrección (solo P1)")
                self.e.lanzar_agente(st["worktree"], self.rol_impl(st), self.prompt(
                    st, "implementador", modo=f"Corrige SOLO los P0/P1 de REVISION-{st['ciclo']}-{st['ronda']}.md. "
                    "No toques los P2/P3 (ya están en docs/INTEGRATION_PENDING.md).", extra=""))
                return False
            else:
                # Decisión del propietario: un último arreglo de los P0/P1, sin tercera revisión.
                revision = f"REVISION-{st['ciclo']}-{st['ronda']}.md"
                st["etapa"], st["intentos_gates"] = "arreglo_final", 0
                st["arreglo_final"] = {"revision": revision, "hallazgos": [
                    f"[{h['severidad']}]" + (f" `{h['archivo']}:{h['linea']}`" if h.get("archivo") else "")
                    + f" {h['descripcion']}" for h in bloqueo]}
                self.guardar(st, f"revisión {MAX_RONDAS} con {len(bloqueo)} P1: último arreglo, sin tercera revisión")
                self.e.lanzar_agente(st["worktree"], self.rol_impl(st), self.prompt(
                    st, "implementador", modo=f"Último arreglo: corrige SOLO los P0/P1 de {revision}, con la prueba que "
                    "falla primero. No habrá otra revisión: si tus pruebas o los gates fallan al avisar, la cadena se "
                    "detiene y decide el propietario. No toques los P2/P3.", extra=""))
                return False
            return True
        if etapa == "propuesta":
            try:
                self.asegurar_gates(st, contar=False)
            except SubprocesoInterrumpido:
                raise   # avanzar() deja constancia y avisa; la etapa no cambia
            except Error as exc:
                st["etapa"], st["motivo_parada"] = "parada", f"gates finales FAIL: {str(exc)[:200]}"
                self.guardar(st, "PARADA: gates finales")
                return True
            self.generar_propuesta(st)
            st["etapa"] = "esperando"
            self.guardar(st, "PROPUESTA.md lista")
            self.e.notificar("Market Moves+", f"Propuesta lista: {slug}")
            return False
        if etapa == "parada":
            self.generar_propuesta(st, parada=True)
            st["etapa"] = "decision"
            self.guardar(st, "decisión del propietario necesaria")
            self.e.notificar("Market Moves+", f"Decisión necesaria: {slug}")
            return False
        return False   # diseno/rediseno/implementando/...: espera al agente; esperando/decision: al propietario

    def pausar_codex(self, st, motivo):
        """Sin Codex no hay revisor independiente: se pausa y se espera al propietario (nunca se sustituye)."""
        st["etapa_pausada"], st["etapa"] = st["etapa"], "pausa_codex"
        self.guardar(st, f"PAUSA: Codex no disponible en {st['etapa_pausada']} ({str(motivo)[:200]})")
        self.e.notificar("Market Moves+", f"Codex no disponible: {st['slug']}. Responde «reanudar {st['slug']}» "
                         f"o «CONTINUA SIN CODEX {st['slug']}».")
        return False

    def saltar_codex(self, st):
        etapa = st["etapa"]
        st["sin_codex"]["saltadas"].append({"etapa": etapa, "ciclo": st["ciclo"], "ronda": st["ronda"], "fecha": ahora()})
        st["etapa"] = "implementacion" if etapa == "critica" else "propuesta"
        self.guardar(st, f"{etapa} SIN revisión independiente, por orden del propietario")
        return True

    def continua_sin_codex(self, slug):
        st = self.leer(slug)
        if st["etapa"] != "pausa_codex":
            raise Error(f"La tarea está en «{st['etapa']}»; CONTINUA SIN CODEX solo vale con la cadena pausada por Codex.")
        st["sin_codex"] = {"orden": f"CONTINUA SIN CODEX {slug}", "fecha": ahora(), "saltadas": []}
        st["etapa"] = st.pop("etapa_pausada")
        self.guardar(st, "el propietario ordena continuar sin Codex, bajo su responsabilidad")
        self.e.lanzar_avance(slug)

    def reanudar(self, slug):
        st = self.leer(slug)
        if st["etapa"] == "pausa_codex":
            st["etapa"] = st.pop("etapa_pausada")
            self.guardar(st, "reanudar: se reintenta Codex")
        self.avanzar(slug)

    def rol_impl(self, st):
        return "implementador_C" if st["tamano"] == "C" else "implementador"

    def leer_doc(self, slug, nombre):
        ruta = self.dir(slug) / nombre
        return ruta.read_text(encoding="utf-8") if ruta.exists() else ""

    def revisar(self, st, rol, nombre, **extra):
        datos = None
        revisado = git(st["worktree"], "rev-parse", "HEAD")   # el SHA que examina Codex
        for intento in (1, 2):
            try:
                datos = self.e.codex(self.prompt(st, rol, **extra), st["worktree"], self.dir(st["slug"]), nombre)
                break
            except (Error, json.JSONDecodeError, subprocess.TimeoutExpired) as exc:
                self.guardar(st, f"{rol}: intento {intento} sin veredicto ({str(exc)[:150]})")
        if datos is None:
            raise CodexNoDisponible(f"el {rol} Codex no produjo veredicto tras 2 intentos")
        hallazgos = datos.get("hallazgos", [])
        md = [f"# {nombre.replace('-', ' ').title()} · {st['slug']}", "", f"Fecha: {ahora()} · Codex {CODEX_MODELO} "
              f"{CODEX_ESFUERZO}, solo lectura", "", datos.get("resumen", ""), ""]
        for h in hallazgos or [{"severidad": "—", "archivo": "", "linea": 0, "descripcion": "Sin hallazgos.", "propuesta": ""}]:
            lugar = f" `{h['archivo']}:{h['linea']}`" if h.get("archivo") else ""
            md.append(f"- [{h['severidad']}]{lugar} {h['descripcion']}" + (f" → {h['propuesta']}" if h.get("propuesta") else ""))
        self.escribir(st["slug"], f"{nombre}.md", "\n".join(md))
        cuenta = {s: sum(h["severidad"] == s for h in hallazgos) for s in ("P0", "P1", "P2", "P3")}
        st["veredictos"].append({"etapa": rol, "ciclo": st["ciclo"], "ronda": st["ronda"], "archivo": f"{nombre}.md",
                                 "fecha": ahora(), "sha": revisado, **cuenta})
        self.guardar(st, f"{rol}: P0={cuenta['P0']} P1={cuenta['P1']} P2={cuenta['P2']} P3={cuenta['P3']}")
        return datos

    @staticmethod
    def bloqueantes(datos):
        return [h for h in datos.get("hallazgos", []) if h["severidad"] in BLOQUEANTES]

    def registrar_pendientes(self, st, datos):
        menores = [h for h in datos.get("hallazgos", []) if h["severidad"] not in BLOQUEANTES]
        if not menores:
            return
        ruta = Path(st["worktree"]) / "docs" / "INTEGRATION_PENDING.md"
        texto = ruta.read_text(encoding="utf-8") if ruta.exists() else "# Integración · pendientes\n"
        cabecera = f"## Cadena de agentes · {st['slug']}"
        if cabecera not in texto:
            texto = texto.rstrip("\n") + f"\n\n{cabecera}\n\nHallazgos no bloqueantes de la revisión Codex; no se corrigen en la tarea.\n"
        lineas = [f"- [{h['severidad']}] ronda {st['ronda']}"
                  + (f" `{h['archivo']}:{h['linea']}`" if h.get("archivo") else "") + f": {h['descripcion']}"
                  for h in menores]
        partes = texto.split(cabecera)
        partes[1] = partes[1].rstrip("\n") + "\n" + "\n".join(lineas) + "\n"
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.write_bytes(cabecera.join(partes).replace("\r\n", "\n").encode("utf-8"))
        git(st["worktree"], "add", "docs/INTEGRATION_PENDING.md")
        git(st["worktree"], "commit", "--quiet", "-m", f"docs: pendientes P2/P3 de {st['slug']} (ronda {st['ronda']})")

    def exigir_solo_pendientes(self, st, revisado):
        """Tras una revisión sin P1, lo único que puede haber cambiado desde el SHA revisado es el registro de pendientes."""
        extra = [f for f in git(st["worktree"], "diff", "--name-only", f"{revisado}..HEAD").splitlines()
                 if f != "docs/INTEGRATION_PENDING.md"]
        if extra:
            raise Error(f"La rama cambió tras el commit revisado {revisado[:8]} ({', '.join(extra[:5])}); "
                        "no pasa a propuesta sin una revisión nueva.")

    def generar_propuesta(self, st, parada=False):
        slug, wt = st["slug"], st["worktree"]
        st["candidato_sha"] = git(wt, "rev-parse", "HEAD")   # APRUEBA solo publica este commit
        diseno = self.leer_doc(slug, "DISENO.md")
        resumen = [l for l in self.leer_doc(slug, "RESUMEN.md").splitlines() if l.strip()][:5]
        stat = git(wt, "diff", "--stat", f"{st['base_sha']}..HEAD")
        gates = (st.get("gates") or {}).get("resultados", [])
        capturas = ""
        if st["ui"]:
            capturas = self.hacer_capturas(st, leer_campo(diseno, "Captura"))
        menores = []
        for v in st["veredictos"]:
            ruta = self.dir(slug) / v["archivo"]
            if ruta.exists():
                menores += [l for l in ruta.read_text(encoding="utf-8").splitlines() if re.match(r"- \[P[23]\]", l)]
        abiertos = []
        if parada and st["veredictos"]:
            ultimo = self.dir(slug) / st["veredictos"][-1]["archivo"]
            if ultimo.exists():
                abiertos = [l for l in ultimo.read_text(encoding="utf-8").splitlines() if re.match(r"- \[P[01]\]", l)]
        riesgo = seccion(diseno, "Riesgos") or "Sin riesgos declarados en DISENO.md."
        md = [f"# {'Decisión necesaria' if parada else 'Propuesta'} · {slug}", "",
              f"Idea: {st['idea']}", f"Tamaño {st['tamano']} ({st['tamano_origen']}) · rama `{st['rama']}` · "
              f"commit `{git(wt, 'rev-parse', '--short', 'HEAD')}` sobre `{st['base_sha'][:8]}` · "
              f"rondas de revisión: {st['ronda']}/{MAX_RONDAS if st['tamano'] != 'S' else 0}", ""]
        if st.get("arreglo_final") and not parada:
            af = st["arreglo_final"]
            md[1:1] = ["", "> **Último arreglo sin revisión independiente.** Tras la ronda "
                       f"{MAX_RONDAS} se corrigieron estos P0/P1 de `{af['revision']}` (gates PASS, sin tercera revisión):",
                       *[f"> - {h}" for h in af["hallazgos"]]]
        if parada:
            md += ["## Decisión", "", self.parrafo_decision(st, abiertos), ""] + abiertos + [""]
        if st.get("sin_codex"):
            sc = st["sin_codex"]
            md += ["## Sin revisión independiente", "", f"Por orden del propietario («{sc['orden']}», {sc['fecha']}), bajo su "
                   "responsabilidad. Etapas sin Codex: " + (", ".join(f"{s['etapa']} (ciclo {s['ciclo']}, ronda {s['ronda']})"
                                                                     for s in sc["saltadas"]) or "ninguna aún") + ".", ""]
        md += ["## Qué cambió", ""] + (resumen or ["(sin RESUMEN.md)"]) + ["", "```", stat, "```", ""]
        md += ["## Gates (script, copia LF del commit propuesto)", "", "| Gate | Estado | Detalle |", "|---|---|---|"]
        md += [f"| {r['gate']} | {r['estado']} | {r.get('detalle', '')} |" for r in gates] or ["| — | NOT_RUN | |"]
        md += ["", "Las pruebas omitidas (referencias EOS/pyfa no versionadas) no cuentan como PASS.", ""]
        if capturas:
            md += ["## Capturas antes / después (1440 px)", "", capturas, ""]
        md += ["## Hallazgos P2/P3 (a docs/INTEGRATION_PENDING.md)", ""] + (menores or ["Ninguno."]) + [""]
        md += ["## Riesgo", "", riesgo, ""]
        if st["tamano"] == "C":
            md += ["## Prueba manual del propietario (obligatoria en C)", "",
                   seccion(diseno, "Pruebas", 8) or "Ver DISENO.md.", "",
                   f"Abre `{Path(wt) / 'index.html'}` tras `python build.py <versión>` o la copia "
                   f"`{self.dir(slug) / 'gates' / 'despues.html'}`. Al terminar: `APRUEBA {slug} probado`.", ""]
        md += ["## Qué puedes responder", "", f"- `APRUEBA {slug}`" + (" probado" if st["tamano"] == "C" else "")
               + (" riesgo" if parada else "") + " — publica en main (fetch; si main cambió, para sin rebasar; gates, cuenta del push, push ff, Actions, Pages).",
               f"- `CAMBIA {slug}: <texto>` — el implementador aplica tu cambio y la cadena vuelve a entregar.",
               f"- `ABANDONA {slug}` — se archiva sin publicar."]
        self.escribir(slug, "PROPUESTA.md", "\n".join(md))

    def parrafo_decision(self, st, abiertos):
        motivo = st.get("motivo_parada", "")
        return (f"La cadena se detuvo porque {motivo}. El tope de {MAX_RONDAS} rondas impide seguir en bucle, así que "
                f"decides tú: **arreglar** (`CAMBIA {st['slug']}: arregla <qué>`; el implementador corrige y vuelve una "
                f"revisión), **aceptar el riesgo** (`APRUEBA {st['slug']} riesgo`; se publica con {len(abiertos)} "
                f"hallazgo(s) abierto(s) listados abajo) o **abandonar** (`ABANDONA {st['slug']}`). Recomendación: "
                "arreglar si el hallazgo afecta a datos, cálculos o publicación; aceptar solo si es un falso positivo.")

    def hacer_capturas(self, st, selector):
        destino = self.dir(st["slug"]) / "capturas"
        antes = self.dir(st["slug"]) / "gates" / "antes.html"
        antes.parent.mkdir(parents=True, exist_ok=True)
        antes.write_bytes(git_bytes(st["worktree"], "show", f"{st['base_sha']}:index.html"))
        despues = self.dir(st["slug"]) / "gates" / "despues.html"
        filas = []
        for prefijo, html in (("antes", antes), ("despues", despues)):
            if html.exists():
                ok, log = self.e.capturas(html, destino, prefijo, selector)
                if not ok:
                    return f"Capturas BLOCKED: {log}"
        for tema in ("dark", "light"):
            filas.append(f"| {tema} | ![antes](capturas/antes-{tema}-1440.png) | ![después](capturas/despues-{tema}-1440.png) |")
        return "| Tema | Antes | Después |\n|---|---|---|\n" + "\n".join(filas)

    # Órdenes del propietario -----------------------------------------------
    def cambia(self, slug, texto):
        st = self.leer(slug)
        if st["etapa"] not in ("esperando", "decision") and not self.reintentable(st):
            raise Error(f"La tarea está en «{st['etapa']}»; CAMBIA solo vale con una propuesta entregada.")
        if not texto.strip():
            raise Error("Escribe qué quieres cambiar: CAMBIA <slug>: <texto>")
        st["ciclo"] += 1
        st["ronda"], st["intentos_gates"], st["etapa"] = 0, 0, "cambiando"
        st.pop("arreglo_final", None)
        self.escribir(slug, f"CAMBIO-{st['ciclo']}.md", f"# Cambio pedido por el propietario\n\n{texto.strip()}")
        self.guardar(st, f"cambio pedido (ciclo {st['ciclo']})")
        self.e.lanzar_agente(st["worktree"], self.rol_impl(st), self.prompt(
            st, "implementador", modo=f"Aplica el cambio que pidió el propietario en CAMBIO-{st['ciclo']}.md: «{texto.strip()}». "
            "Si afecta al diseño, actualiza también DISENO.md. Reescribe RESUMEN.md.", extra=""))

    @staticmethod
    def reintentable(st):
        """Publicación detenida antes del push: el propietario puede aprobar de nuevo o pedir cambios."""
        return st["etapa"] == "fallo_publicacion" and not st.get("publicado_sha")

    def abandona(self, slug):
        st = self.leer(slug)
        if st["etapa"] in ("publicando", "publicada"):
            raise Error("Ya se publicó; para revertir hace falta tu orden expresa y un procedimiento aparte.")
        st["etapa"] = "abandonada"
        self.guardar(st, "abandonada por el propietario (rama y worktree se conservan)")

    def tamano(self, slug, nuevo):
        st = self.leer(slug)
        nuevo = nuevo.upper()
        if nuevo not in TAMANOS:
            raise Error("Tamaño válido: S, M o C.")
        if st["etapa"] not in ("diseno", "rediseno", "critica", "implementacion", "implementando"):
            raise Error("El tamaño solo puede cambiarse antes de la revisión.")
        st["tamano"], st["tamano_origen"] = nuevo, "propietario"
        self.guardar(st, f"tamaño fijado por el propietario: {nuevo}")

    def aprueba(self, slug, palabras):
        st = self.leer(slug)
        wt = st["worktree"]
        if st["etapa"] == "decision" and "riesgo" not in palabras:
            raise Error(f"Hay P1 abiertos: para publicar igualmente escribe `APRUEBA {slug} riesgo`.")
        if st["etapa"] not in ("esperando", "decision") and not self.reintentable(st):
            raise Error(f"La tarea está en «{st['etapa']}»; no hay propuesta que aprobar.")
        if st["tamano"] == "C" and "probado" not in palabras:
            raise Error(f"Tamaño C: haz la prueba manual de PROPUESTA.md y escribe `APRUEBA {slug} probado`.")
        cuenta = self.e.cuenta_github()
        if cuenta != CUENTA_GITHUB:
            raise Error(f"gh está conectado como «{cuenta}»; solo se publica con {CUENTA_GITHUB}.")
        if git(wt, "status", "--porcelain", "--untracked-files=no"):
            raise Error("El worktree tiene cambios sin commit; no publico.")
        st["etapa"] = "publicando"
        self.guardar(st, "APRUEBA recibido: orden explícita de publicar en main")
        try:
            candidato = st.get("candidato_sha")
            if not candidato or git(wt, "rev-parse", "HEAD") != candidato:
                raise Error("La rama no está en el commit propuesto "
                            f"({(candidato or 'sin registrar')[:8]}): hay cambios sin revisar; no publico, hay que re-revisar.")
            git(wt, "fetch", "--quiet", "--no-tags", "origin", "main")
            main = git(wt, "rev-parse", "origin/main")
            if main != st["base_sha"] or not es_ancestro(wt, "origin/main", candidato):
                raise Error(f"main cambió, hay que re-revisar: origin/main es {main[:8]} y lo revisado partía de "
                            f"{st['base_sha'][:8]}. Nada se rebasa ni se publica.")
            tocados = self.archivos_cambiados(st, candidato)
            if any(f in RUTAS_BOT for f in tocados):
                raise Error("La rama cambia archivos del bot (index.html/QA_STATUS); no publico.")
            self.asegurar_gates(st, contar=False)
            sha = candidato
            if git(wt, "rev-parse", "HEAD") != sha or (st.get("gates") or {}).get("sha") != sha:
                raise Error("Los gates no corresponden al commit propuesto; no publico.")
            empuja = self.e.cuenta_push(wt)
            if empuja != CUENTA_GITHUB:
                raise Error(f"git empuja como «{empuja}»; solo se publica con {CUENTA_GITHUB}. Nada publicado.")
            self.e.push(wt, sha, st["base_sha"])
            st["publicado_sha"] = sha
            self.guardar(st, f"push fast-forward de main a {sha[:8]}")
            actions = self.e.esperar_actions(wt, sha)
            st["actions"] = actions
            if not all(a["ok"] for a in actions):
                raise Error("Actions FAIL tras un reintento: " + ", ".join(a["workflow"] for a in actions if not a["ok"]))
            pages = "sin workflows que publiquen" if not actions else self.comprobar_pages(st)
            st["etapa"], st["pages"] = "publicada", pages
            self.guardar(st, f"publicada: {len(actions)} Actions OK; Pages {pages}")
            self.escribir(slug, "PUBLICACION.md", f"# Publicación · {slug}\n\nCommit `{sha}`\n\n"
                          + "\n".join(f"- {a['workflow']} run {a['run']}: {'OK' if a['ok'] else 'FAIL'}"
                                      + (" (tras reintento)" if a["reintento"] else "") for a in actions)
                          + f"\n\nPages: {pages}\n")
            self.e.notificar("Market Moves+", f"Publicada: {slug}")
        except Exception as exc:
            st = self.leer(slug)
            st["etapa"], st["error"] = "fallo_publicacion", str(exc)
            self.guardar(st, f"PUBLICACIÓN DETENIDA: {str(exc)[:300]}")
            self.escribir(slug, "PUBLICACION.md", f"# Publicación detenida · {slug}\n\n{exc}\n\n"
                          + "\n".join(f"## {a['workflow']} ({a['run']})\n\n```\n{a.get('log', '')}\n```"
                                      for a in st.get("actions", []) if not a["ok"])
                          + "\n\nNo se revierte nada sin tu orden expresa.")
            self.e.notificar("Market Moves+", f"Publicación detenida: {slug}: {str(exc)[:100]}")
            raise Error(f"Publicación detenida: {exc}") from exc

    def comprobar_pages(self, st):
        wt = st["worktree"]
        for _ in range(20):
            git(wt, "fetch", "--quiet", "--no-tags", "origin", "main")
            esperado = hashlib.sha256(git_bytes(wt, "show", "origin/main:index.html")).hexdigest()
            try:
                if self.e.hash_pages(wt) == esperado:
                    return f"sha256 {esperado[:12]} idéntico a main"
            except OSError:
                pass
            time.sleep(15)
        raise Error("Pages no sirve el mismo index.html que main tras 5 minutos.")

    def resumen(self, slug=None):
        base = self.carpeta_base()
        slugs = [slug] if slug else sorted(p.name for p in base.glob("*") if (p / "estado.json").exists())
        for s in slugs:
            st = self.leer(s)
            print(f"{s}: {st['etapa']} · tamaño {st['tamano']} · ronda {st['ronda']}/{MAX_RONDAS} · {st['actualizado']}")
            if slug:
                for h in st["historial"][-8:]:
                    print(f"   {h['fecha']} [{h['etapa']}] {h['nota']}")
        if not slugs:
            print(f"No hay tareas en {base}")


def main(argv=None):
    for flujo in (sys.stdout, sys.stderr):
        if hasattr(flujo, "reconfigure"):
            flujo.reconfigure(encoding="utf-8", errors="replace")
    argv = list(sys.argv[1:] if argv is None else argv)
    if len(argv) == 1 and " " in argv[0] and argv[0].split()[0].upper() in ("APRUEBA", "CAMBIA", "ABANDONA", "CONTINUA"):
        argv = argv[0].split(None, 2) if argv[0].upper().startswith("CAMBIA") else argv[0].split()
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__ + "\nÓrdenes: iniciar \"idea\" [--tamano S|M|C] · APRUEBA <slug> [probado|riesgo] · "
              "CAMBIA <slug>: texto · ABANDONA <slug> · CONTINUA SIN CODEX <slug> · estado [slug] · reanudar <slug> · tamano <slug> S|M|C · "
              "gates <slug> · hecho <slug> (agentes) · --simulate (prueba de humo)")
        return 0
    if argv[0] == "--simulate":
        from simulacion import prueba_de_humo   # noqa: E402  (solo en modo simulado)
        return prueba_de_humo()
    orden, resto = argv[0], argv[1:]
    if orden == "_capturas":
        capturar(*resto)
        return 0
    cadena = Cadena(EntornoReal())
    try:
        o = orden.upper()
        if o == "INICIAR":
            tam = None
            if "--tamano" in resto:
                i = resto.index("--tamano")
                tam = resto[i + 1].upper()
                del resto[i:i + 2]
            slug = cadena.iniciar(" ".join(resto), tam)
            print(f"Tarea «{slug}» en marcha. Te avisaré con «Propuesta lista: {slug}».")
        elif o == "APRUEBA":
            cadena.aprueba(resto[0].rstrip(":"), [p.lower() for p in resto[1:]])
        elif o == "CAMBIA":
            unido = " ".join(resto)
            m = re.match(r"\s*([\w-]+)\s*:?\s*(.*)$", unido, re.S)
            if not m:
                raise Error("Uso: CAMBIA <slug>: <texto>")
            cadena.cambia(m.group(1), m.group(2))
        elif o == "ABANDONA":
            cadena.abandona(resto[0])
        elif o == "ESTADO":
            cadena.resumen(resto[0] if resto else None)
        elif o == "REANUDAR":
            cadena.reanudar(resto[0])
        elif o == "CONTINUA":
            if [p.upper() for p in resto[:2]] != ["SIN", "CODEX"]:
                raise Error("Uso: CONTINUA SIN CODEX <slug>")
            cadena.continua_sin_codex(resto[2])
        elif o == "TAMANO":
            cadena.tamano(resto[0], resto[1])
        elif o == "GATES":
            cadena.gates_orden(resto[0])
        elif o == "HECHO":
            if cadena.hecho(resto[0]):
                print("Etapa registrada; la cadena continúa sola. Puedes terminar.")
        elif orden == "_avanzar":
            cadena.avanzar(resto[0])
        else:
            raise Error(f"Orden desconocida: {orden}")
    except Error as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    except IndexError:
        print("ERROR: faltan argumentos (usa --help)", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
