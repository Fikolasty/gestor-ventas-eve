"""Pruebas del coordinador (sin red, sin tokens). Ejecutar:
python -m unittest discover -s tools/agentes -p "test_*.py" -v
"""
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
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


if __name__ == "__main__":
    unittest.main()
