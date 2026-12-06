"""Modo --simulate: agentes, Codex, gates, gh y Pages falsos; git real en repos temporales.

No gasta tokens ni toca GitHub. Recorre S, M y C, el tope de 2 rondas, el tope de gates
y la guardia de tamaño. Uso: python tools/agentes/cadena.py --simulate
"""
from __future__ import annotations

import hashlib
import os
import shutil
import tempfile
from pathlib import Path

from cadena import Cadena, Error, git, git_bytes, orden_push


def _sh(cwd, *args):
    return git(cwd, *args)


class EntornoSimulado:

    def __init__(self, raiz: Path, escenario: dict):
        self.raiz, self.esc = raiz, escenario
        self.cola, self.codex_llamadas, self.avisos, self.lanzamientos, self.gates_llamadas = [], [], [], [], 0
        self.fallos_gates = escenario.get("fallos_gates", 0)
        self.fallos_codex = escenario.get("fallos_codex", 0)
        self.origin = raiz / "origin.git"
        _sh(raiz, "init", "--quiet", "--bare", "-b", "main", str(self.origin))
        self.principal = raiz / "principal"
        _sh(raiz, "clone", "--quiet", str(self.origin), str(self.principal))
        for clave, valor in (("user.name", "Simulación"), ("user.email", "sim@example.invalid"),
                             ("core.autocrlf", "false"), ("init.defaultBranch", "main")):
            _sh(self.principal, "config", clave, valor)
        for ruta, texto in {"README.md": "demo\n", "src/texto.txt": "hola\n", "index.html": "<html>v1</html>\n",
                            "docs/INTEGRATION_PENDING.md": "# Integración · pendientes\n",
                            ".github/workflows/x.yml": "name: x\n"}.items():
            destino = self.principal / ruta
            destino.parent.mkdir(parents=True, exist_ok=True)
            destino.write_text(texto, encoding="utf-8", newline="\n")
        _sh(self.principal, "add", "-A")
        _sh(self.principal, "commit", "--quiet", "-m", "base")
        _sh(self.principal, "push", "--quiet", "origin", "HEAD:main")
        self.slugs = {}
        self.cuenta_del_push, self.pushes = "Fikolasty", []
        self.cadena = Cadena(self)

    # Orca falso ---------------------------------------------------------------
    def crear_worktree(self, nombre, rama, rol, prompt):
        _sh(self.principal, "fetch", "--quiet", "origin", "main")
        ruta = self.raiz / nombre
        _sh(self.principal, "worktree", "add", "--quiet", "-b", rama, str(ruta), "origin/main")
        self.slugs[str(ruta)] = nombre.removeprefix("tarea-")
        self.lanzar_agente(str(ruta), rol, prompt)
        return str(ruta)

    def lanzar_agente(self, worktree, rol, prompt):
        assert "{{" not in prompt, "plantilla sin rellenar"
        self.lanzamientos.append(rol)
        self.cola.append((rol, worktree, prompt))

    def ejecutar_cola(self):
        while self.cola:
            rol, wt, prompt = self.cola.pop(0)
            (self.disenador if rol == "disenador" else self.implementador)(self.slugs[wt], wt, prompt)

    # Agentes falsos -----------------------------------------------------------
    def disenador(self, slug, wt, prompt):
        d = self.cadena.dir(slug)
        (d / "DISENO.md").write_text(f"Tamaño: {self.esc['tamano']}\nUI: {'sí' if self.esc.get('ui') else 'no'}\n"
                                     "Captura:\n\n## Qué\nCambio simulado.\n\n## Riesgos\nNinguno real.\n",
                                     encoding="utf-8", newline="\n")
        self.cadena.hecho(slug)

    def implementador(self, slug, wt, prompt):
        for intento in range(MAX_INTENTOS := 5):
            for ruta in self.esc.get("archivos", ["src/texto.txt"]):
                destino = Path(wt) / ruta
                destino.parent.mkdir(parents=True, exist_ok=True)
                with open(destino, "a", encoding="utf-8", newline="\n") as f:
                    f.write(f"cambio {len(self.lanzamientos)}.{intento}\n")
            _sh(wt, "add", "-A")
            _sh(wt, "commit", "--quiet", "-m", f"sim: {slug} {intento}")
            (self.cadena.dir(slug) / "RESUMEN.md").write_text("Cambio simulado.\n", encoding="utf-8")
            try:
                self.cadena.hecho(slug)
                return
            except Error:
                if self.cadena.leer(slug)["etapa"] not in ("implementando", "corrigiendo", "cambiando", "arreglo_final"):
                    return     # la cadena se detuvo: el agente termina
        raise AssertionError(f"el implementador falso no terminó en {MAX_INTENTOS} intentos")

    # Codex falso ----------------------------------------------------------------
    def codex(self, prompt, worktree, carpeta, nombre):
        assert "{{" not in prompt, "plantilla sin rellenar"
        if self.fallos_codex > 0:
            self.fallos_codex -= 1
            raise Error("cuota semanal de Codex agotada (simulado)")
        lista = self.esc.get("critica" if nombre == "CRITICA" else "revisiones", [])
        indice = sum(1 for n in self.codex_llamadas if (n == "CRITICA") == (nombre == "CRITICA"))
        self.codex_llamadas.append(nombre)
        severidades = lista[indice] if indice < len(lista) else []
        return {"resumen": f"Simulación {nombre}.", "hallazgos": [
            {"severidad": s, "archivo": "src/texto.txt", "linea": 1, "descripcion": f"hallazgo {s} simulado",
             "propuesta": "corregir"} for s in severidades]}

    # Gates, gh, Pages y avisos falsos ------------------------------------------
    def gates(self, worktree, sha, ui, carpeta):
        self.gates_llamadas += 1
        carpeta.mkdir(parents=True, exist_ok=True)
        (carpeta / "despues.html").write_bytes(git_bytes(worktree, "show", f"{sha}:index.html"))
        estado = "FAIL" if self.fallos_gates > 0 else "PASS"
        self.fallos_gates -= 1
        if self.esc.get("falla_arreglo_final") and self.cadena.leer(self.slugs[str(worktree)])["etapa"] == "arreglo_final":
            estado = "FAIL"
        return [{"gate": g, "estado": estado if g == "T-node" else "PASS", "detalle": "simulado", "cola": "fallo simulado"}
                for g in ("T-build", "T-syntax", "T-py", "T-node", "T-mining")] + \
               [{"gate": "T-chromium", "estado": "PASS" if ui else "NOT_APPLICABLE", "detalle": "simulado"}]

    def cuenta_github(self):
        return "Fikolasty"

    def cuenta_push(self, worktree):
        return self.cuenta_del_push

    def push(self, worktree, sha, esperado):
        self.pushes.append(sha)
        orden = orden_push("origin", sha, esperado)   # la misma orden que el real, contra el origin simulado
        git(worktree, orden[0], "--quiet", *orden[1:])

    def esperar_actions(self, worktree, sha):
        return [{"run": "1", "workflow": "Rebuild (simulado)", "ok": True, "reintento": False}]

    def hash_pages(self, worktree):
        return hashlib.sha256(git_bytes(worktree, "show", "origin/main:index.html")).hexdigest()

    def capturas(self, html, destino, prefijo, selector):
        destino.mkdir(parents=True, exist_ok=True)
        for tema in ("dark", "light"):
            (destino / f"{prefijo}-{tema}-1440.png").write_bytes(b"")
        return True, ""

    def notificar(self, titulo, texto):
        self.avisos.append(texto)

    def lanzar_avance(self, slug):
        self.cadena.avanzar(slug)

    # Utilidades de escenario ---------------------------------------------------
    def avanzar_main(self):
        """Otro cambio llega a main mientras la propuesta espera."""
        (self.principal / "README.md").write_text("demo\notro cambio\n", encoding="utf-8", newline="\n")
        _sh(self.principal, "commit", "--quiet", "-am", "otro cambio en main")
        _sh(self.principal, "push", "--quiet", "origin", "HEAD:main")

    def main_remoto(self):
        return git(self.raiz, "--git-dir", str(self.origin), "rev-parse", "main")


ESCENARIOS = {
    "S": {"tamano": "S"},
    "M": {"tamano": "M", "ui": True, "critica": [[]], "revisiones": [["P1", "P2"], ["P3"]]},
    "C": {"tamano": "C", "critica": [["P1"]], "revisiones": [["P1"], ["P1", "P2"]]},
    "arreglo-fallido": {"tamano": "M", "critica": [[]], "revisiones": [["P1"], ["P1"], []], "falla_arreglo_final": True},
    "tope-gates": {"tamano": "S", "fallos_gates": 3},
    "guardia": {"tamano": "S", "archivos": [".github/workflows/x.yml"], "revisiones": [[]]},
    "codex-pausa": {"tamano": "M", "fallos_codex": 2, "critica": [[]], "revisiones": [[]]},
    "sin-codex": {"tamano": "M", "fallos_codex": 99},
}


def correr(nombre, raiz: Path):
    """Ejecuta un escenario y devuelve (entorno, slug). AGENTES_DIR apunta a la raíz temporal."""
    os.environ["AGENTES_DIR"] = str(raiz / "estado")
    e = EntornoSimulado(raiz, ESCENARIOS[nombre])
    slug = e.cadena.iniciar(f"Prueba {nombre} de la cadena")
    e.ejecutar_cola()
    return e, slug


def comprobar(nombre, raiz: Path):
    e, slug = correr(nombre, raiz)
    c, st = e.cadena, e.cadena.leer(slug)
    leer = lambda ruta: ruta.read_text(encoding="utf-8") if ruta.exists() else ""
    propuesta = leer(c.dir(slug) / "PROPUESTA.md")
    pendientes = leer(Path(st["worktree"]) / "docs" / "INTEGRATION_PENDING.md")
    if nombre == "S":
        assert st["etapa"] == "esperando" and e.codex_llamadas == [], st
        assert e.avisos == [f"Propuesta lista: {slug}"], e.avisos
        assert e.lanzamientos == ["disenador", "implementador"], e.lanzamientos
        c.aprueba(slug, [])
        st = c.leer(slug)
        assert st["etapa"] == "publicada" and e.main_remoto() == git(st["worktree"], "rev-parse", "HEAD")
    elif nombre == "M":
        assert e.codex_llamadas == ["CRITICA", "REVISION-1-1", "REVISION-1-2"], e.codex_llamadas
        assert st["etapa"] == "esperando" and st["ronda"] == 2, st["etapa"]
        assert e.lanzamientos == ["disenador", "implementador", "implementador"], e.lanzamientos
        assert "[P2] ronda 1" in pendientes and "[P3] ronda 2" in pendientes, pendientes
        assert "capturas/antes-dark-1440.png" in propuesta
        e.avanzar_main()
        gates_antes, origen, cabeza = e.gates_llamadas, e.main_remoto(), git(st["worktree"], "rev-parse", "HEAD")
        try:
            c.aprueba(slug, [])
            raise AssertionError("si main cambió, APRUEBA debe parar")
        except Error as exc:
            assert "main cambió, hay que re-revisar" in str(exc), exc
        st = c.leer(slug)
        assert st["etapa"] == "fallo_publicacion" and e.pushes == [], "ni push ni publicada"
        assert e.gates_llamadas == gates_antes and e.main_remoto() == origen, "sin rebase, sin gates, sin push"
        assert git(st["worktree"], "rev-parse", "HEAD") == cabeza, "prohibido el rebase automático"
    elif nombre == "C":
        # Ronda 2 con P1: último arreglo SIN tercera revisión; pasa los gates y se entrega marcado.
        assert e.codex_llamadas == ["CRITICA", "REVISION-1-1", "REVISION-1-2"], "nunca una 3.ª revisión"
        assert st["etapa"] == "esperando" and e.avisos == [f"Propuesta lista: {slug}"], (st["etapa"], e.avisos)
        assert e.lanzamientos == ["disenador", "disenador"] + ["implementador_C"] * 3, e.lanzamientos
        cabecera = propuesta.split("## ")[0]
        assert "Último arreglo sin revisión independiente" in cabecera and "[P1]" in cabecera, cabecera
        assert "[P2] ronda 2" in pendientes, pendientes
        origen = e.main_remoto()
        for palabras in ([], ["riesgo"]):
            try:
                c.aprueba(slug, palabras)
                raise AssertionError(f"APRUEBA {palabras} debía rechazarse en C (falta «probado»)")
            except Error:
                pass
        assert e.main_remoto() == origen, "nada se publica sin la orden completa"
        c.aprueba(slug, ["probado"])
        assert c.leer(slug)["etapa"] == "publicada"
    elif nombre == "arreglo-fallido":
        # El último arreglo no pasa los gates: la cadena PARA con las tres salidas; nunca 3.ª revisión.
        assert e.codex_llamadas == ["CRITICA", "REVISION-1-1", "REVISION-1-2"], e.codex_llamadas
        assert st["etapa"] == "decision" and e.avisos == [f"Decisión necesaria: {slug}"], (st["etapa"], e.avisos)
        assert e.lanzamientos == ["disenador", "implementador", "implementador", "implementador"], e.lanzamientos
        for salida in ("**arreglar**", "riesgo", "ABANDONA", "último arreglo", "[P1]"):
            assert salida in propuesta, salida
        assert "Último arreglo sin revisión independiente" not in propuesta.split("## ")[0]
        origen = e.main_remoto()
        try:
            c.aprueba(slug, [])
            raise AssertionError("sin «riesgo» no se publica con el arreglo fallido")
        except Error:
            pass
        assert e.main_remoto() == origen
        c.cambia(slug, "arregla el P1")
        e.ejecutar_cola()
        st = c.leer(slug)
        assert st["etapa"] == "esperando" and st["ciclo"] == 2 and e.codex_llamadas[-1] == "REVISION-2-1", st["etapa"]
        assert "arreglo_final" not in st
    elif nombre == "tope-gates":
        assert st["etapa"] == "decision" and e.gates_llamadas == 3, (st["etapa"], e.gates_llamadas)
        assert "gates fallaron 3 veces" in propuesta and e.avisos == [f"Decisión necesaria: {slug}"]
    elif nombre == "guardia":
        assert st["tamano"] == "C" and st["tamano_origen"] == "guardia", st["tamano"]
        assert e.codex_llamadas == ["REVISION-1-1"] and st["etapa"] == "esperando"
    elif nombre == "codex-pausa":
        assert st["etapa"] == "pausa_codex" and st["etapa_pausada"] == "critica", st["etapa"]
        assert e.avisos and "Codex no disponible" in e.avisos[0], e.avisos
        assert e.lanzamientos == ["disenador"], "nunca un revisor Claude en lugar de Codex"
        c.reanudar(slug)
        e.ejecutar_cola()
        st = c.leer(slug)
        assert st["etapa"] == "esperando" and e.codex_llamadas == ["CRITICA", "REVISION-1-1"], st["etapa"]
        assert not st.get("sin_codex")
    elif nombre == "sin-codex":
        assert st["etapa"] == "pausa_codex" and e.lanzamientos == ["disenador"], st["etapa"]
        try:
            c.aprueba(slug, [])
            raise AssertionError("no hay propuesta que aprobar durante la pausa")
        except Error:
            pass
        c.continua_sin_codex(slug)
        e.ejecutar_cola()
        st = c.leer(slug)
        assert st["etapa"] == "esperando" and e.codex_llamadas == [], st["etapa"]
        assert [s["etapa"] for s in st["sin_codex"]["saltadas"]] == ["critica", "revision"], st["sin_codex"]
        assert e.lanzamientos == ["disenador", "implementador"], e.lanzamientos
        propuesta = (c.dir(slug) / "PROPUESTA.md").read_text(encoding="utf-8")
        assert "Sin revisión independiente" in propuesta and "CONTINUA SIN CODEX" in propuesta
    return c.leer(slug)


def prueba_de_humo():
    fallos = 0
    for nombre in ESCENARIOS:
        raiz = Path(tempfile.mkdtemp(prefix=f"cadena-sim-{nombre}-"))
        previo = os.environ.get("AGENTES_DIR")
        try:
            st = comprobar(nombre, raiz)
            print(f"PASS {nombre:<11} etapa final {st['etapa']}, tamaño {st['tamano']}, ronda {st['ronda']}")
        except Exception as exc:   # informe completo de la prueba
            fallos += 1
            print(f"FAIL {nombre:<11} {type(exc).__name__}: {exc}")
        finally:
            if previo is None:
                os.environ.pop("AGENTES_DIR", None)
            else:
                os.environ["AGENTES_DIR"] = previo
            shutil.rmtree(raiz, onexc=lambda f, p, _: (os.chmod(p, 0o700), f(p)))
    print("Prueba de humo:", "PASS" if not fallos else f"FAIL ({fallos})")
    return 1 if fallos else 0
