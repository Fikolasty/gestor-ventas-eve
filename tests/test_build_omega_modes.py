"""D5 (integration step 05): the normal build carries no Plan Omega candidate code;
``build.py <version> --omega-local`` carries all of it, in .qa-previews/omega-local.html.

Both builds run in a temporary copy of build.py + src, so the repository's index.html is
never touched. No network, no browser.
"""
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
VERSION = "9.9.999"
OMEGA_FILES = sorted((SRC / "js" / "domain").glob("omega-*.js")) + [
    SRC / "js" / "ui" / "omega-navigation.js", SRC / "js" / "ui" / "omega-product-view.js"]
DECLARATION = re.compile(r"^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)", re.M)


def read(path):
    return path.read_text(encoding="utf-8")


def declared(path):
    """Top-level names a source file declares (the code that would be assembled)."""
    return DECLARATION.findall(read(path))


def declares(html, name):
    return re.search(r"(?:const|let|var|function|class)\s+" + re.escape(name) + r"\b", html) is not None


class OmegaBuildModes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="mm-omega-build-"))
        shutil.copy2(ROOT / "build.py", cls.tmp / "build.py")
        shutil.copytree(SRC, cls.tmp / "src", ignore=shutil.ignore_patterns("__pycache__"))
        cls.normal_run = cls.build()
        cls.normal = read(cls.tmp / "index.html")
        cls.omega_run = cls.build("--omega-local")
        cls.omega = read(cls.tmp / ".qa-previews" / "omega-local.html")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    @classmethod
    def build(cls, *flags, check=True, optimized=False):
        python = [sys.executable, "-O"] if optimized else [sys.executable]
        return subprocess.run([*python, "build.py", VERSION, *flags], cwd=cls.tmp, capture_output=True,
                              text=True, encoding="utf-8", check=check)

    def assert_mining_mutation_stops_both_builds(self, old, new, optimized=False):
        """Applies one edit to a copy of src/mining.js; both build modes must refuse it unchanged."""
        mining = self.tmp / "src" / "mining.js"
        original = mining.read_bytes()
        text = original.decode("utf-8").replace("\r\n", "\n")
        self.assertEqual(text.count(old), 1, old)
        outputs = (self.tmp / "index.html", self.tmp / ".qa-previews" / "omega-local.html")
        before = [path.read_bytes() for path in outputs]
        try:
            mining.write_text(text.replace(old, new, 1), encoding="utf-8")
            for flags in ((), ("--omega-local",)):
                result = self.build(*flags, check=False, optimized=optimized)
                self.assertNotEqual(result.returncode, 0, (flags, result.stdout[-300:]))
                self.assertIn("Omega", result.stderr, flags)
            self.assertEqual([path.read_bytes() for path in outputs], before)
        finally:
            mining.write_bytes(original)

    def test_the_omega_files_under_test_are_the_assembled_set(self):
        source = read(ROOT / "build.py")
        for path in OMEGA_FILES:
            self.assertIn("'" + path.name + "'", source, path.name)
            self.assertTrue(declared(path), path.name)
        # omega-local-view.js is not assembled by either mode (step 05 invariant).
        self.assertNotIn("omega-local-view.js", source)

    def test_normal_build_has_no_omega_candidate_code(self):
        for path in OMEGA_FILES:
            for name in declared(path):
                self.assertFalse(declares(self.normal, name), (path.name, name))
            self.assertNotIn(read(path).strip()[:400], self.normal, path.name)
        for token in ("window.mmOmegaSkills=", "omegaCandidateHost", "omegaPilotSkills", "omegaJitaQuotes",
                      "omegaJitaStale", "omegaMarketQuotes", "omegaHistoryQuotes", "omegaResolvedMarkets",
                      "resolveOmegaMarket", "omegaCandidateRefresh", "OmegaProductView", "OmegaLocalView",
                      "marketMoves.omegaLibrary", "omegaHost"):
            self.assertNotIn(token, self.normal, token)

    def test_normal_build_drops_only_the_candidate_catalog(self):
        catalog = json.loads(read(SRC / "i18n" / "ui.json"))
        candidate = [key for key in catalog if key.startswith("omega.product.")]
        self.assertTrue(candidate)
        for key in candidate:
            self.assertNotIn('"' + key + '"', self.normal, key)
            self.assertIn('"' + key + '"', self.omega, key)
        # The historical Mining Plan Omega keeps its texts in production.
        for key in ("lunar.omegaTitle", "lunar.omegaIntro", "lunar.omegaOptions"):
            self.assertIn(key, catalog)
            self.assertIn('"' + key + '"', self.normal, key)

    def test_mining_sde_catalogs_stay_within_their_size_budget(self):
        # mineria-sistema-hielo: SDE_SYSTEMS <= 170 KB and index.html grows <= 190 KB over the
        # base build of that task (commit 6f8670a: 2,578,864 bytes, LF).
        for html in (self.normal, self.omega):
            start = html.index("const SDE_SYSTEMS=")
            end = html.index(";", html.index("]]}", start))
            self.assertLessEqual(len(html[start:end].encode("utf-8")), 170_000)
            self.assertEqual(html.count("const SDE_ICE="), 1)
        # Integration with cuenta-base-esi: its own growth over the same base (56,895 bytes, LF) is not part
        # of this budget.
        # tarjetas-chip-holgura: +20,000 bytes of headroom for the later UI work (the base was 312 bytes under this limit).
        self.assertLessEqual(len(self.normal.encode("utf-8")), 2_578_864 + 190_000 + 56_895 + 20_000)

    def test_normal_build_keeps_mining_and_sales(self):
        for token in ("function fetchPrice(id,force=false)", "function fetchPriceCore(", "mn-omega-page",
                      "lunar.omegaTitle", "function jitaPurchaseModel(",
                      "function allocateCourier(P)", "const NULL_MARKETS=", "v" + VERSION):
            self.assertIn(token, self.normal, token)
        # fetchPrice without the candidate: same success/failure bookkeeping, no Omega cache.
        fetch = self.normal[self.normal.index("function fetchPrice(id,force=false)"):]
        fetch = fetch[:fetch.index("priceInflight.set(id,promise);")]
        self.assertIn("PRICE_ERRORS.delete(id);return book;", fetch)
        self.assertIn("PRICE_ERRORS.set(id,String(err?.message||err));throw err;", fetch)
        self.assertNotIn("omega", fetch.lower())

    def test_omega_build_contains_every_candidate_file_and_the_unchanged_guard(self):
        for path in OMEGA_FILES:
            self.assertIn(read(path), self.omega, path.name)
        mining = read(SRC / "mining.js")
        # --omega-local assembles src/mining.js byte for byte (the build of 38463aa).
        self.assertIn(mining.strip(), self.omega)
        self.assertIn("omegaCandidateRefresh?.();", mining)
        guard = read(SRC / "js" / "ui" / "omega-product-view.js")
        guard = guard[guard.index("function omegaCandidateHost(){"):guard.index("let omegaPilotSkills=null;")]
        self.assertIn(guard, self.omega)
        self.assertIn("if(omegaCandidateHost())window.mmOmegaSkills=", self.omega)

    def test_both_modes_build_the_same_version_and_shell(self):
        self.assertLess(len(self.normal), len(self.omega))
        for page in (self.normal, self.omega):
            self.assertIn("v" + VERSION, page)
            self.assertIn('id="mmTabMining"', page)

    def test_omega_build_never_writes_index_html(self):
        index = self.tmp / "index.html"
        before = index.read_bytes()
        index.write_bytes(b"sentinel")
        try:
            self.build("--omega-local")
            self.assertEqual(index.read_bytes(), b"sentinel")
        finally:
            index.write_bytes(before)
        self.assertIn("omega-local.html", self.omega_run.stdout)
        self.assertIn("index.html", self.normal_run.stdout)

    def test_unknown_or_misplaced_flags_are_rejected_without_writing(self):
        outputs = (self.tmp / "index.html", self.tmp / ".qa-previews" / "omega-local.html")
        before = [path.read_bytes() for path in outputs]
        for args in ((VERSION, "--omega_local"), (VERSION, "--omega-local", "extra"), ("--omega-local",), ()):
            result = subprocess.run([sys.executable, "build.py", *args], cwd=self.tmp, capture_output=True,
                                    text=True, encoding="utf-8")
            self.assertNotEqual(result.returncode, 0, args)
        self.assertEqual([path.read_bytes() for path in outputs], before)

    def test_changed_mining_anchors_or_stray_candidate_code_stop_the_build(self):
        mining = self.tmp / "src" / "mining.js"
        original = mining.read_bytes()
        text = original.decode("utf-8").replace("\r\n", "\n")
        try:
            for broken in (text.replace("    const cached=PRICE[id];\n", "    const cachedBook=PRICE[id];\n", 1),
                           text.replace("omegaCandidateRefresh?.();", "omegaCandidateRefresh?.();omegaCandidateRefresh?.();", 1),
                           text + "\nconst omegaJitaQuotesMirror=null;\n"):
                self.assertNotEqual(broken, text)
                mining.write_text(broken, encoding="utf-8")
                for flags in ((), ("--omega-local",)):
                    result = self.build(*flags, check=False)
                    self.assertNotEqual(result.returncode, 0, flags)
                    self.assertIn("Omega", result.stderr)
        finally:
            mining.write_bytes(original)

    # Independent review of step 05 (finding 3): each mutation below used to build with exit 0.
    def test_neighbour_validation_inside_a_cut_block_is_not_silently_deleted(self):
        self.assert_mining_mutation_stops_both_builds(
            "    const cached=PRICE[id];\n", "    if(id === 0)return Promise.resolve(null);\n    const cached=PRICE[id];\n")

    def test_new_code_next_to_a_cut_block_is_detected(self):
        self.assert_mining_mutation_stops_both_builds(
            "    max.prepend(localized('h3','lunar.maxTitle')",
            "    globalThis.mmCandidateProbe = 1;\n    max.prepend(localized('h3','lunar.maxTitle')")

    def test_anchor_duplicated_inside_another_cut_block_is_detected(self):
        self.assert_mining_mutation_stops_both_builds(
            "  let omegaCandidateRefresh=null;\n", "  let omegaCandidateRefresh=null;\n  // omegaCandidateRefresh?.();\n")

    def test_guards_hold_under_python_optimize(self):
        self.assert_mining_mutation_stops_both_builds(
            "    const cached=PRICE[id];\n", "    const cachedBook=PRICE[id];\n", optimized=True)
        self.assert_mining_mutation_stops_both_builds(
            "  function scheduleMiningSave(){\n", "  globalThis.omegaJitaQuotesMirror = true;\n  function scheduleMiningSave(){\n",
            optimized=True)

    def test_optimized_build_is_identical_in_both_modes(self):
        for flags, path, expected in (((), "index.html", self.normal),
                                      (("--omega-local",), ".qa-previews/omega-local.html", self.omega)):
            self.build(*flags, optimized=True)
            self.assertEqual(read(self.tmp / path), expected, flags)

    @unittest.skipUnless(shutil.which("node"), "node not available")
    def test_assembled_scripts_parse_in_both_modes(self):
        for name, page in (("normal", self.normal), ("omega", self.omega)):
            scripts = re.findall(r"<script>(.*?)</script>", page, re.S)
            self.assertEqual(len(scripts), 2, name)
            for i, script in enumerate(scripts):
                path = self.tmp / f"check-{name}-{i}.js"
                path.write_text(script, encoding="utf-8")
                result = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, (name, i, result.stderr[-2000:]))


if __name__ == "__main__":
    unittest.main()
