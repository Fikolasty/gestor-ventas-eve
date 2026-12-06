"""Pruebas del coordinador (sin red, sin tokens). Ejecutar:
python -m unittest discover -s tools/agentes -p "test_*.py" -v
"""
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cadena  # noqa: E402
import simulacion  # noqa: E402

REPO = Path(__file__).resolve().parents[2]


class Utilidades(unittest.TestCase):
    def test_slug(self):
        self.assertEqual(cadena.slug_de("Cambiar el texto del botón «Actualizar precios»"),
                         "cambiar-texto-boton-actualizar-precios")
        self.assertEqual(cadena.slug_de("¿¡!?"), "tarea")

    def test_campos_de_diseno(self):
        texto = "**Tamaño:** M\nUI: sí\nCaptura:\n"
        self.assertEqual(cadena.leer_campo(texto, "Tama[ñn]o"), "M")
        self.assertEqual(cadena.leer_campo(texto, "UI"), "sí")
        self.assertIsNone(cadena.leer_campo("nada", "UI"))

    def test_resumen_de_pruebas(self):
        salida = "Ran 33 tests in 12.5s\n\nOK (skipped=1)\n# pass 353\n# fail 0\n"
        self.assertEqual(cadena.resumen_pruebas(salida), "unittest 33: OK (skipped=1); node 353 pass / 0 fail")
        nodo = "ℹ tests 353\nℹ pass 353\nℹ fail 0\n"
        self.assertEqual(cadena.resumen_pruebas(nodo), "node 353 pass / 0 fail")

    def test_gates_salen_de_los_workflows_reales(self):
        """Los gates ejecutan los mismos pasos que CI; si un paso cambia de nombre, esta prueba avisa."""
        for gate, wf, paso in cadena.GATES:
            bloque = cadena.paso_workflow(REPO / ".github" / "workflows" / wf, paso)
            self.assertTrue(bloque.strip(), f"{gate}: paso vacío {paso}")
        build = cadena.paso_workflow(REPO / ".github/workflows/rebuild-market-moves.yml", "Build single-file app")
        self.assertIn("python3 build.py", build)
        self.assertEqual(cadena.paso_workflow(REPO / ".github/workflows/rebuild-market-moves.yml",
                                              "Finance math regression tests"), "node --test tests/*.test.cjs")

    def test_rutas_criticas(self):
        for ruta in (".github/workflows/x.yml", "src/js/auth/eve-sso.js", "src/js/services/esi.js",
                     "src/js/app/settings-persistence.js", "build.py"):
            self.assertTrue(cadena.RUTAS_C.match(ruta), ruta)
        self.assertFalse(cadena.RUTAS_C.match("src/i18n/ui.json"))

    def test_sin_rutas_personales(self):
        for archivo in Path(cadena.__file__).parent.rglob("*"):
            if archivo.is_file() and archivo.suffix in (".py", ".md"):
                texto = archivo.read_text(encoding="utf-8")
                self.assertNotRegex(texto, r"(?i)[a-z]:[\\/]+users[\\/]", archivo.name)
        # LF en lo versionado (con core.autocrlf=true la copia de trabajo puede estar en CRLF).
        for linea in cadena.git(REPO, "ls-files", "--eol", "tools/agentes").splitlines():
            self.assertTrue(linea.startswith("i/lf"), linea)


class Simulado(unittest.TestCase):
    def setUp(self):
        self.raiz = Path(tempfile.mkdtemp(prefix="cadena-test-"))
        self.previo = os.environ.get("AGENTES_DIR")

    def tearDown(self):
        if self.previo is None:
            os.environ.pop("AGENTES_DIR", None)
        else:
            os.environ["AGENTES_DIR"] = self.previo
        shutil.rmtree(self.raiz, onexc=lambda f, p, _: (os.chmod(p, 0o700), f(p)))

    def test_escenario_S(self):
        self.assertEqual(simulacion.comprobar("S", self.raiz)["etapa"], "publicada")

    def test_escenario_M_dos_rondas_y_rebase(self):
        self.assertEqual(simulacion.comprobar("M", self.raiz)["ronda"], 2)

    def test_escenario_C_ultimo_arreglo_sin_tercera_revision(self):
        self.assertEqual(simulacion.comprobar("C", self.raiz)["etapa"], "publicada")

    def test_arreglo_final_fallido_para(self):
        self.assertEqual(simulacion.comprobar("arreglo-fallido", self.raiz)["etapa"], "esperando")

    def test_tope_de_gates(self):
        self.assertEqual(simulacion.comprobar("tope-gates", self.raiz)["etapa"], "decision")

    def test_guardia_de_tamano(self):
        self.assertEqual(simulacion.comprobar("guardia", self.raiz)["tamano"], "C")

    def test_codex_caido_pausa_y_reanuda(self):
        self.assertEqual(simulacion.comprobar("codex-pausa", self.raiz)["etapa"], "esperando")

    def test_continua_sin_codex_queda_anotado(self):
        self.assertEqual(len(simulacion.comprobar("sin-codex", self.raiz)["sin_codex"]["saltadas"]), 2)

    def _tarea(self, escenario):
        os.environ["AGENTES_DIR"] = str(self.raiz / "estado")
        e = simulacion.EntornoSimulado(self.raiz, escenario)
        slug = e.cadena.iniciar("tarea de prueba")
        return e, slug

    def test_rama_no_puede_tocar_index_html(self):
        e, slug = self._tarea({"tamano": "S"})
        rol, wt, _ = e.cola.pop(0)
        e.disenador(slug, wt, "")
        e.cola.clear()
        (Path(wt) / "index.html").write_text("<html>a mano</html>\n", encoding="utf-8")
        cadena.git(wt, "commit", "--quiet", "-am", "toca index")
        (e.cadena.dir(slug) / "RESUMEN.md").write_text("x\n", encoding="utf-8")
        with self.assertRaisesRegex(cadena.Error, "index.html"):
            e.cadena.hecho(slug)
        self.assertEqual(e.gates_llamadas, 0)

    def test_diseno_sin_tamano_se_rechaza_y_no_puede_tocar_codigo(self):
        e, slug = self._tarea({"tamano": "S"})
        _, wt, _ = e.cola.pop(0)
        (e.cadena.dir(slug) / "DISENO.md").write_text("## Qué\nalgo\n", encoding="utf-8")
        with self.assertRaisesRegex(cadena.Error, "Tamaño"):
            e.cadena.hecho(slug)
        (e.cadena.dir(slug) / "DISENO.md").write_text("Tamaño: S\n", encoding="utf-8")
        (Path(wt) / "README.md").write_text("tocado\n", encoding="utf-8")
        with self.assertRaisesRegex(cadena.Error, "no debe tocar"):
            e.cadena.hecho(slug)

    def test_tamano_del_propietario_prevalece(self):
        os.environ["AGENTES_DIR"] = str(self.raiz / "estado")
        e = simulacion.EntornoSimulado(self.raiz, {"tamano": "S", "revisiones": [[]]})
        slug = e.cadena.iniciar("idea con tamaño fijado", tamano="M")
        e.ejecutar_cola()
        st = e.cadena.leer(slug)
        self.assertEqual((st["tamano"], st["tamano_origen"], st["etapa"]), ("M", "propietario", "esperando"))
        self.assertEqual(e.codex_llamadas, ["CRITICA", "REVISION-1-1"])

    def test_hecho_fuera_de_etapa(self):
        e, slug = self._tarea({"tamano": "S"})
        e.ejecutar_cola()
        with self.assertRaisesRegex(cadena.Error, "no espera ningún agente"):
            e.cadena.hecho(slug)


class Ordenes(unittest.TestCase):
    def test_frase_unica_del_propietario(self):
        with mock.patch.object(cadena.Cadena, "cambia") as cambia, \
                mock.patch.object(cadena, "EntornoReal", lambda: None):
            self.assertEqual(cadena.main(["CAMBIA mi-tarea: usa otro color"]), 0)
            cambia.assert_called_once_with("mi-tarea", "usa otro color")
        with mock.patch.object(cadena.Cadena, "aprueba") as aprueba, \
                mock.patch.object(cadena, "EntornoReal", lambda: None):
            self.assertEqual(cadena.main(["APRUEBA", "mi-tarea", "Probado"]), 0)
            aprueba.assert_called_once_with("mi-tarea", ["probado"])
        with mock.patch.object(cadena.Cadena, "continua_sin_codex") as sigue,                 mock.patch.object(cadena, "EntornoReal", lambda: None):
            self.assertEqual(cadena.main(["CONTINUA SIN CODEX mi-tarea"]), 0)
            sigue.assert_called_once_with("mi-tarea")


class Vigilancia(unittest.TestCase):
    """Caracteriza la vigilancia de Actions tras el push y el README que la describe (OQ-016)."""

    @staticmethod
    def _entorno(responder):
        llamadas = []

        def falso(args, **kw):
            llamadas.append(list(args))
            return responder(list(args))

        return llamadas, falso

    def test_sin_reintento_no_relanza(self):
        def responder(args):
            if args[1:3] == ["run", "watch"]:
                return SimpleNamespace(returncode=1, stdout="")
            return SimpleNamespace(returncode=0, stdout="fallo del job")
        llamadas, falso = self._entorno(responder)
        e = cadena.EntornoReal.__new__(cadena.EntornoReal)
        with mock.patch.dict(os.environ, {"AGENTES_SIN_REINTENTO": "1"}), \
                mock.patch.object(cadena, "ejecutar", side_effect=falso), \
                mock.patch.object(cadena.time, "sleep"):
            informe = e._vigilar(".", [{"databaseId": 7, "workflowName": "Versiones"}])
        self.assertFalse(any(a[1:3] == ["run", "rerun"] for a in llamadas))
        self.assertEqual(len(informe), 1)
        self.assertFalse(informe[0]["ok"])
        self.assertFalse(informe[0]["reintento"])
        self.assertTrue(informe[0]["log"])

    def test_por_defecto_un_reintento(self):
        vigilados = []

        def responder(args):
            if args[1:3] == ["run", "watch"]:
                vigilados.append(args)
                return SimpleNamespace(returncode=1 if len(vigilados) == 1 else 0, stdout="")
            return SimpleNamespace(returncode=0, stdout="")
        llamadas, falso = self._entorno(responder)
        e = cadena.EntornoReal.__new__(cadena.EntornoReal)
        with mock.patch.dict(os.environ):
            os.environ.pop("AGENTES_SIN_REINTENTO", None)
            with mock.patch.object(cadena, "ejecutar", side_effect=falso), \
                    mock.patch.object(cadena.time, "sleep"):
                informe = e._vigilar(".", [{"databaseId": 7, "workflowName": "Versiones"}])
        self.assertEqual(llamadas.count(["gh", "run", "rerun", "7", "--failed"]), 1)
        self.assertEqual(len(informe), 1)
        self.assertTrue(informe[0]["reintento"])
        self.assertTrue(informe[0]["ok"])

    def test_cero_runs_devuelve_vacio(self):
        llamadas, falso = self._entorno(lambda args: SimpleNamespace(returncode=0, stdout="[]"))
        e = cadena.EntornoReal.__new__(cadena.EntornoReal)
        with mock.patch.object(cadena, "ejecutar", side_effect=falso), \
                mock.patch.object(cadena.time, "sleep"):
            informe = e.esperar_actions(".", "abc123")
        self.assertEqual(informe, [])
        self.assertEqual(sum(1 for a in llamadas if a[1:3] == ["run", "list"]), 24)

    def test_run_tardio_no_se_vigila(self):
        a = {"databaseId": 1, "workflowName": "Verificacion minera"}
        b = {"databaseId": 2, "workflowName": "Versiones"}
        listados = [[a], [a], [a, b]]
        pedidos = []

        def responder(args):
            if args[1:3] == ["run", "list"]:
                pedidos.append(args)
                return SimpleNamespace(returncode=0, stdout=json.dumps(listados[min(len(pedidos), 3) - 1]))
            return SimpleNamespace(returncode=0, stdout="")
        _, falso = self._entorno(responder)
        e = cadena.EntornoReal.__new__(cadena.EntornoReal)
        with mock.patch.object(cadena, "ejecutar", side_effect=falso), \
                mock.patch.object(cadena.time, "sleep"):
            informe = e.esperar_actions(".", "abc123")
        self.assertEqual([r["run"] for r in informe], ["1"])
        self.assertEqual(len(pedidos), 2)

    def test_readme_describe_publicacion(self):
        lineas = (Path(cadena.__file__).parent / "README.md").read_text(encoding="utf-8").splitlines()
        publicacion = [l for l in lineas if "gh run watch" in l]
        self.assertEqual(len(publicacion), 1)
        for frase in ("AGENTES_SIN_REINTENTO=1", "gh run rerun --failed", "--log-failed", "ningún run"):
            self.assertIn(frase, publicacion[0])
        self.assertNotIn("diagnostica", "\n".join(lineas))

    def test_readme_sin_controles_externos_ni_push_manual(self):
        """CAMBIO-2 punto 1: el README ya no lleva la sección de controles externos ni el push manual."""
        texto = (Path(cadena.__file__).parent / "README.md").read_text(encoding="utf-8")
        for fuera in ("Controles fuera de", "push manual", "--force-with-lease", "force-with-lease",
                      "OQ-017", "OQ-018", "GIT_CONFIG_VALUE"):
            self.assertNotIn(fuera, texto)
        # El README describe el comportamiento nuevo de APRUEBA.
        self.assertNotIn("rebase", texto.lower())
        self.assertIn("main cambió, hay que re-revisar", texto)


class Publicacion(unittest.TestCase):
    """CAMBIO-2 puntos 2-4: APRUEBA para si main avanzó, el push comprueba su cuenta y 0xC000013A se reintenta una vez."""

    def setUp(self):
        self.raiz = Path(tempfile.mkdtemp(prefix="cadena-pub-"))
        self.previo = os.environ.get("AGENTES_DIR")

    def tearDown(self):
        if self.previo is None:
            os.environ.pop("AGENTES_DIR", None)
        else:
            os.environ["AGENTES_DIR"] = self.previo
        shutil.rmtree(self.raiz, onexc=lambda f, p, _: (os.chmod(p, 0o700), f(p)))

    def test_main_cambio_para_sin_rebase(self):
        """Punto 2: si main avanzó desde la revisión, APRUEBA para, avisa y no rebasa ni publica."""
        e, slug = simulacion.correr("S", self.raiz)
        c = e.cadena
        antes = c.leer(slug)
        cabeza = cadena.git(antes["worktree"], "rev-parse", "HEAD")
        e.avanzar_main()
        origen, gates = e.main_remoto(), e.gates_llamadas
        with self.assertRaisesRegex(cadena.Error, "main cambió, hay que re-revisar"):
            c.aprueba(slug, [])
        st = c.leer(slug)
        self.assertEqual(st["etapa"], "fallo_publicacion")
        self.assertIn("main cambió, hay que re-revisar", st["error"])
        self.assertEqual(cadena.git(st["worktree"], "rev-parse", "HEAD"), cabeza)   # sin rebase
        self.assertEqual(st["base_sha"], antes["base_sha"])
        self.assertEqual(e.main_remoto(), origen)                                    # sin push
        self.assertEqual(e.gates_llamadas, gates)                                    # sin repetir gates
        self.assertNotIn("publicado_sha", st)
        self.assertTrue(any("Publicación detenida" in a for a in e.avisos))          # avisa

    def test_push_comprueba_la_cuenta_que_usa_git(self):
        """Punto 3: la cuenta del push se verifica con la credencial de git, no solo con gh."""
        # a) Si git empuja con otra cuenta, PARA antes del push (aunque gh sea Fikolasty).
        e, slug = simulacion.correr("S", self.raiz)
        e.cuenta_del_push = "otra-cuenta"
        origen = e.main_remoto()
        with self.assertRaisesRegex(cadena.Error, "git empuja como «otra-cuenta»"):
            e.cadena.aprueba(slug, [])
        self.assertEqual(e.main_remoto(), origen)
        self.assertEqual(e.cadena.leer(slug)["etapa"], "fallo_publicacion")
        self.assertEqual(e.pushes, [])
        # b) Con la cuenta esperada el push se hace una vez y se publica.
        e.cuenta_del_push = cadena.CUENTA_GITHUB
        e.cadena.aprueba(slug, [])
        self.assertEqual(len(e.pushes), 1)
        self.assertEqual(e.cadena.leer(slug)["etapa"], "publicada")
        # c) La comprobación real pregunta a git (credential fill con el mismo helper del push), consulta la API
        #    con ese token y el push usa ese mismo token y el destino efectivo acreditado, con lease sobre la base.
        real = cadena.EntornoReal.__new__(cadena.EntornoReal)
        llamadas = []

        def falso(args, **kw):
            llamadas.append((list(args), kw))
            if args[1:3] == ["remote", "get-url"]:
                return SimpleNamespace(returncode=0, stdout="https://github.com/Fikolasty/gestor-ventas-eve.git\n")
            if "credential" in args:
                return SimpleNamespace(returncode=0, stdout="protocol=https\nhost=github.com\nusername=x\npassword=tok123\n")
            return SimpleNamespace(returncode=0, stdout="")

        class Resp:
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def read(self): return b'{"login": "otra-cuenta"}'
        with mock.patch.object(cadena, "ejecutar", side_effect=falso), \
                mock.patch.object(cadena.urllib.request, "urlopen", return_value=Resp()) as abrir:
            self.assertEqual(real.cuenta_push("."), "otra-cuenta")
            real.push(".", "abc123", "base456")
        fill = next(a for a, _ in llamadas if "credential" in a)
        self.assertEqual(fill[:5], ["git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential"])
        self.assertEqual(fill[-2:], ["credential", "fill"])
        peticion = abrir.call_args[0][0]
        self.assertEqual(peticion.full_url, "https://api.github.com/user")
        self.assertEqual(peticion.get_header("Authorization"), "Bearer tok123")
        push, kw = next((a, k) for a, k in llamadas if "push" in a and "credential" not in a and "remote" not in a)
        self.assertEqual(push, ["git", "-c", "credential.helper=", "push", "--no-follow-tags",
                                "--force-with-lease=refs/heads/main:base456",
                                "https://github.com/Fikolasty/gestor-ventas-eve.git", "abc123:refs/heads/main"])
        self.assertNotIn("tok123", " ".join(push))                      # el token no viaja en la línea de órdenes
        import base64
        cabecera = base64.b64encode(b"x-access-token:tok123").decode()
        entorno = kw["env"]                                             # la credencial que acreditó la API
        self.assertEqual(entorno["GIT_CONFIG_VALUE_1"], f"Authorization: Basic {cabecera}")
        self.assertEqual(entorno["GIT_CONFIG_KEY_1"], "http.extraheader")
        with self.assertRaisesRegex(cadena.Error, "cuenta_push"):       # sin acreditar de nuevo no hay segundo push
            real.push(".", "abc123", "base456")
        # d) Un remoto que no es HTTPS de github.com no se acredita: PARA.
        with mock.patch.object(cadena, "ejecutar", side_effect=lambda a, **kw: SimpleNamespace(
                returncode=0, stdout="git@github.com:Fikolasty/x.git\n")):
            with self.assertRaisesRegex(cadena.Error, "HTTPS"):
                real.cuenta_push(".")

    def test_push_con_destino_distinto_del_fetch_para(self):
        """REVISION-2-1 P1: el destino efectivo del push (pushurl) debe ser una sola URL HTTPS del mismo repositorio."""
        real = cadena.EntornoReal.__new__(cadena.EntornoReal)
        fetch = "https://github.com/Fikolasty/gestor-ventas-eve.git"

        def con_push(destino):
            llamadas = []

            def falso(args, **kw):
                llamadas.append(list(args))
                if args[1:3] == ["remote", "get-url"]:
                    return SimpleNamespace(returncode=0, stdout=(destino if "--push" in args else fetch) + "\n")
                return SimpleNamespace(returncode=0, stdout="password=tok123\n")
            return falso, llamadas
        for destino, patron in (("https://github.com/otro/repositorio.git", "destino del push"),
                                ("https://github.com/Fikolasty/gestor-ventas-eve.git\nhttps://github.com/x/y.git",
                                 "una sola URL"),
                                ("ssh://git@github.com/Fikolasty/gestor-ventas-eve.git", "HTTPS")):
            falso, llamadas = con_push(destino)
            with mock.patch.object(cadena, "ejecutar", side_effect=falso), \
                    mock.patch.object(cadena.urllib.request, "urlopen") as abrir:
                with self.assertRaisesRegex(cadena.Error, patron):
                    real.cuenta_push(".")
            abrir.assert_not_called()                                    # ni siquiera se pide la credencial
            self.assertFalse(any("credential" in a for a in llamadas))
            with self.assertRaisesRegex(cadena.Error, "cuenta_push"):
                real.push(".", "abc123", "base456")
        # El destino efectivo se pregunta con --push (pushurl / pushInsteadOf), no solo con la URL de fetch.
        falso, llamadas = con_push(fetch)
        with mock.patch.object(cadena, "ejecutar", side_effect=falso), \
                mock.patch.object(cadena.urllib.request, "urlopen", side_effect=OSError("sin red")):
            with self.assertRaises(OSError):
                real.cuenta_push(".")
        self.assertIn(["git", "remote", "get-url", "--push", "--all", "origin"], llamadas)

    def test_commit_posterior_a_la_propuesta_no_se_publica(self):
        """REVISION-2-1 P1: el push usa el commit propuesto; un commit añadido después, con main intacto, para."""
        e, slug = simulacion.correr("M", self.raiz)
        c = e.cadena
        st = c.leer(slug)
        cabeza = cadena.git(st["worktree"], "rev-parse", "HEAD")
        self.assertEqual(st["candidato_sha"], cabeza)                    # la propuesta registra el SHA candidato
        revisados = [v for v in st["veredictos"] if v["etapa"] == "revisor"]
        self.assertTrue(revisados and all(len(v["sha"]) == 40 for v in revisados))   # y cada veredicto el suyo
        (Path(st["worktree"]) / "src" / "texto.txt").write_text("sin revisar\n", encoding="utf-8", newline="\n")
        cadena.git(st["worktree"], "commit", "--quiet", "-am", "commit posterior a la revisión")
        origen, gates = e.main_remoto(), e.gates_llamadas
        with self.assertRaisesRegex(cadena.Error, "commit propuesto"):
            c.aprueba(slug, [])
        self.assertEqual(e.main_remoto(), origen)
        self.assertEqual((e.pushes, e.gates_llamadas), ([], gates))
        self.assertEqual(c.leer(slug)["etapa"], "fallo_publicacion")
        self.assertNotIn("publicado_sha", c.leer(slug))

    def test_commit_durante_la_revision_no_llega_a_propuesta(self):
        """Un commit que aparece mientras se revisa y que no es el registro de pendientes no pasa a propuesta."""
        os.environ["AGENTES_DIR"] = str(self.raiz / "estado")
        e = simulacion.EntornoSimulado(self.raiz, {"tamano": "M", "critica": [[]], "revisiones": [[]]})
        original = e.codex

        def con_commit(prompt, worktree, carpeta, nombre):
            datos = original(prompt, worktree, carpeta, nombre)
            if nombre == "REVISION-1-1":
                (Path(worktree) / "src" / "texto.txt").write_text("colado\n", encoding="utf-8", newline="\n")
                cadena.git(worktree, "commit", "--quiet", "-am", "commit durante la revisión")
            return datos
        e.codex = con_commit
        slug = e.cadena.iniciar("tarea de prueba")
        e.ejecutar_cola()
        st = e.cadena.leer(slug)
        self.assertNotEqual(st["etapa"], "esperando")
        self.assertNotIn("candidato_sha", st)
        self.assertIn("revisado", st["error"])

    def test_main_avanza_tras_el_fetch_a_un_ancestro_del_candidato(self):
        """REVISION-2-1 P1: el push es condicional a la punta exacta base_sha; un avance intermedio lo rechaza."""
        e, slug = simulacion.correr("M", self.raiz)
        c = e.cadena
        st = c.leer(slug)
        intermedio = cadena.git(st["worktree"], "rev-parse", "HEAD~1")
        self.assertNotEqual(intermedio, st["base_sha"])
        self.assertTrue(cadena.es_ancestro(st["worktree"], intermedio, "HEAD"))
        original = e.cuenta_push

        def mueve_main(worktree):   # justo entre el fetch y el push, otro actor adelanta main al commit intermedio
            cadena.git(worktree, "push", "--quiet", "origin", f"{intermedio}:refs/heads/main")
            return original(worktree)
        e.cuenta_push = mueve_main
        with self.assertRaisesRegex(cadena.Error, "Publicación detenida"):
            c.aprueba(slug, [])
        self.assertEqual(e.main_remoto(), intermedio)                    # no se llegó a la punta de la rama
        st = c.leer(slug)
        self.assertEqual(st["etapa"], "fallo_publicacion")
        self.assertNotIn("publicado_sha", st)

    def test_codigo_0xC000013A_un_reintento_y_para_sin_gates_fail(self):
        """Punto 4: 0xC000013A (con y sin signo) se reintenta una sola vez; si se repite, PARA sin «gates FAIL»."""
        sin_signo, con_signo = 0xC000013A, 0xC000013A - 2 ** 32
        self.assertEqual(con_signo, -1073741510)
        for codigo in (sin_signo, con_signo):
            respuestas = [SimpleNamespace(returncode=codigo, stdout="", stderr=""),
                          SimpleNamespace(returncode=0, stdout="bien", stderr="")]
            with mock.patch.object(cadena.subprocess, "run", side_effect=respuestas) as ejecutado:
                r = cadena.ejecutar(["cmd", "a", "b"], comprobar=False, entrada="x")
            self.assertEqual((r.returncode, r.stdout), (0, "bien"))
            self.assertEqual(ejecutado.call_count, 2)
            self.assertEqual(ejecutado.call_args_list[0], ejecutado.call_args_list[1])   # el mismo comando
        # Otros códigos de error no se reintentan.
        with mock.patch.object(cadena.subprocess, "run", return_value=SimpleNamespace(
                returncode=1, stdout="", stderr="")) as ejecutado:
            self.assertEqual(cadena.ejecutar(["cmd"], comprobar=False).returncode, 1)
        self.assertEqual(ejecutado.call_count, 1)
        # Si vuelve a ocurrir, para con un error propio: ni FAIL ni tercer intento.
        with mock.patch.object(cadena.subprocess, "run", return_value=SimpleNamespace(
                returncode=con_signo, stdout="", stderr="")) as ejecutado:
            with self.assertRaises(cadena.SubprocesoInterrumpido):
                cadena.ejecutar(["cmd"], comprobar=False)
        self.assertEqual(ejecutado.call_count, 2)
        # La cadena no marca «gates FAIL»: no cuenta intento, no guarda resultados y avisa.
        os.environ["AGENTES_DIR"] = str(self.raiz / "estado")
        avisos = []

        class Entorno:
            def gates(self, *a):
                raise cadena.SubprocesoInterrumpido("bash terminó con 0xC000013A dos veces")

            def notificar(self, titulo, texto):
                avisos.append(texto)
        c = cadena.Cadena(Entorno())
        st = {"slug": "t", "etapa": "implementando", "ui": False, "intentos_gates": 0, "gates": None,
              "worktree": ".", "historial": []}
        (self.raiz / "estado" / "t").mkdir(parents=True)
        with mock.patch.object(cadena, "git", return_value="abc123"):
            with self.assertRaises(cadena.SubprocesoInterrumpido):
                c.asegurar_gates(st)
        self.assertEqual(st["intentos_gates"], 0)
        self.assertIsNone(st["gates"])
        self.assertEqual(st["etapa"], "implementando")
        self.assertFalse(any("FAIL" in h["nota"] for h in st["historial"]))
        self.assertTrue(avisos and "0xC000013A" in avisos[0])


if __name__ == "__main__":
    unittest.main()
