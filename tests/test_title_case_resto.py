"""Title Case de 2-3 palabras en títulos, botones, pestañas y encabezados fuera de Producción."""
import json
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / "src"

# Artículos y preposiciones cortas: pueden ir en minúscula dentro del título.
MINOR = {
    "de", "del", "la", "el", "los", "las", "y", "e", "o", "u", "en", "a", "al", "con", "por", "para", "tu", "tus",
    "un", "una", "vs", "and", "or", "the", "of", "in", "to", "for", "your", "with", "on", "at", "by", "a", "an",
}

# Encabezados, pestañas y botones representativos de cada sección fuera de Producción.
KEYS = [
    "picker.chooseTitle", "picker.availablePlans", "picker.analysis", "picker.distributionDestinations",
    "picker.selected", "picker.guideHow", "picker.guideShipping", "picker.noticeHeading",
    "verdict.planTitle", "verdict.selectedTitle", "verdict.recommendedRoute", "verdict.showSteps",
    "verdict.planNetTotal", "verdict.netSales", "freight.lotEquation", "freight.beforeColumn",
    "distribution.sale", "distribution.destinations", "ledger.refresh", "ledger.compare", "ledger.guide",
    "appraisal.heading", "appraisal.partialHeading", "compress.settingsTitle",
    "settings.groupTaxes", "settings.groupPrices", "settings.pilotHeading", "settings.taxesTitle",
    "settings.languageHeading", "settings.general.home", "settings.general.active",
    "settings.pricing.group0.title", "settings.pricing.group1.title", "settings.pricing.group4.title",
    "settings.pricing.group5.title", "sso.syncSettings", "sso.authorizeSettings", "sso.openInventory",
    "sso.access.title", "sso.access.standings", "sso.access.implants", "sso.access.assets",
    "extras.postDiscord", "extras.askingPrice", "jita.title", "jita.options", "jita.itemPrices",
    "jita.itemListingPrices", "guide.gettingStarted", "guide.routes", "guide.privacy",
    "mining.guideOne", "mining.guideThree", "lunar.label15", "lunar.label17", "lunar.fittingsAccent",
]


def words(text):
    return [w for w in text.split() if re.search(r"[A-Za-zÁ-úÑñ]", w)]


class TitleCaseRestoApp(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = (SRC / "i18n" / "ui.json").read_text(encoding="utf-8")
        cls.ui = json.loads(cls.raw)
        cls.shell = (SRC / "shell.html").read_text(encoding="utf-8")

    def test_titles_are_short_title_case_in_both_languages(self):
        for key in KEYS:
            for lang in ("es", "en"):
                with self.subTest(key=key, lang=lang):
                    text = self.ui[key][lang].lstrip("★ ").strip()
                    ws = words(text)
                    self.assertTrue(1 <= len(ws) <= 3, f"{key}.{lang}: {text!r}")
                    self.assertFalse(text.isupper() and len(ws) > 1, f"{key}.{lang} está en mayúsculas: {text!r}")
                    for i, w in enumerate(ws):
                        first = re.sub(r"^[¿¡(\"“«]+", "", w)
                        if i > 0 and first.lower() in MINOR:
                            continue
                        self.assertTrue(first[:1].isupper() or first[:1].isdigit(),
                                        f"{key}.{lang}: {text!r} palabra {w!r}")

    def test_expected_examples_from_design(self):
        ui = self.ui
        self.assertEqual(ui["picker.availablePlans"], {"es": "Planes Disponibles", "en": "Available Plans"})
        self.assertEqual(ui["picker.analysis"]["es"], "Análisis del Plan")
        self.assertEqual(ui["sso.syncSettings"], {"es": "Actualizar Perfil", "en": "Update Profile"})
        self.assertEqual(ui["sso.authorizeSettings"], {"es": "Autorizar Acceso", "en": "Authorize Access"})
        self.assertEqual(ui["sso.openInventory"], {"es": "Abrir Inventario", "en": "Open Inventory"})
        self.assertEqual(ui["sso.access.standings"]["es"], "Relaciones")
        self.assertEqual(ui["sso.access.title"]["es"], "Conexión con EVE")
        self.assertEqual(ui["settings.general.home"]["es"], "Mercado Principal")

    def test_catalog_keeps_its_shape_and_format(self):
        self.assertEqual(len(self.ui), 1740)  # 1694 de cuenta-base-esi + 16 claves lunar.* de mineria-sistema-hielo + 26 claves production.ind* de industria-personajes + 3 production.menu* de manufactura-menu + 1 production.menuBlueprints de manufactura-menu-lateral
        lines = self.raw.replace("\r\n", "\n").split("\n")
        shape = re.compile(r'^(\{|\}|  "[^"]+": \{|    "(es|en)": ".*"(,)?|  \},?|  "[^"]+": \{"es": ?".*", ?"en": ?".*"\},?)$')
        for number, line in enumerate(lines, 1):
            if line == "":
                continue
            self.assertRegex(line, shape, f"ui.json línea {number} reformateada")

    def test_shell_fallbacks_match_catalog_values(self):
        for key in KEYS:
            for m in re.finditer(r'data-i18n="' + re.escape(key) + r'"[^>]*>([^<]+)<', self.shell):
                self.assertEqual(m.group(1), self.ui[key]["es"], key)

    def test_fixed_shell_headings_and_static_subtitles(self):
        for old in ("<h3 class=\"st-sec-t\">Mercado principal</h3>", ">EXTRAS</h2>", ">REPROCESO<",
                    ">CONTRATOS Y DISCORD<", ">INVENTARIO<", ">QUÉ ES PI<", ">PLANES DE HABILIDADES<"):
            self.assertNotIn(old, self.shell, old)
        for new in ("<h3 class=\"st-sec-t\">Mercado Principal</h3>", ">Extras</h2>", ">Reproceso<",
                    ">Contratos y Discord<", ">Qué es PI<"):
            self.assertIn(new, self.shell, new)
        for gone in ("PLANIFICA TU PI Y PRODUCCIÓN DE FUEL BLOCKS", "CONSULTA CONTRATOS, REPROCESO Y OTRAS OPCIONES",
                     "DEL INVENTARIO A LA MEJOR RUTA DE VENTA"):
            self.assertNotIn(gone, self.shell, gone)

    def test_every_new_shell_heading_has_english(self):
        en = json.loads((SRC / "i18n" / "en.json").read_text(encoding="utf-8"))
        for es in ("Mercado Principal", "Mercado Activo", "Extras", "Reproceso", "Contratos y Discord",
                   "Qué es PI", "Planetas y Centros", "Instalaciones", "Primera Colonia", "Inventario"):
            self.assertTrue(en.get(es), es)

    def test_production_is_untouched_by_this_pass(self):
        # Las claves de Producción y Omega conservan su forma original (se editan solo valores ajenos).
        self.assertEqual(sum(1 for k in self.ui if k.startswith("production.")), 469)  # 439 + 26 claves ind* de industria-personajes + 3 menu* de manufactura-menu + 1 menuBlueprints de manufactura-menu-lateral
        self.assertEqual(sum(1 for k in self.ui if k.startswith("omega.")), 263)


if __name__ == "__main__":
    unittest.main()
