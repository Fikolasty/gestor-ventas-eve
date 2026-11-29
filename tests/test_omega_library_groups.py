"""Local G08 browser controls for fleet allocation, EFT references and scaling."""
import json
import math
import os
from pathlib import Path
import unittest

from playwright.sync_api import sync_playwright, expect
from omega_build import chromium_options, omega_page, reference as omega_reference

ROOT = Path(__file__).resolve().parents[1]
# Build: --omega-local (or OMEGA_CANDIDATE_PAGE), see tests/omega_build.py.


class LibraryGroups(unittest.TestCase):
    def test_five_accounts_with_support_and_custom_reference(self):
        reference = omega_reference("omega-pyfa-2701/reference-increment-rebuilt/reference.json")
        fits = json.loads(reference.read_text(encoding="utf8"))["fits"]
        with sync_playwright() as pw, pw.chromium.launch(**chromium_options()) as browser:
            page = browser.new_page()
            page.route("https://**/*", lambda route: route.abort())
            page.goto(omega_page().as_uri())
            page.locator("#mmTabMining").click()
            page.locator('[data-guide-view="omega"]').click()
            scope = page.locator('[data-omega-product="candidate"]')
            result = scope.locator("#omega-product-panel-results")
            field = lambda key: scope.locator(f'[data-omega-candidate-field="{key}"]')
            field("accounts").fill("5")
            field("accounts").press("Tab")
            for support, miners in [("", 5), ("orca", 4)]:
                field("support").select_option(support)
                if support:
                    field("boosterProfile").select_option("All 5")
                    field("core").select_option("false")
                    field("charges").select_option("range")
                row = next(f for f in fits if f["variant"] == "gas-tech-ii" and f["profile"] == "All 5"
                           and (f["support"] or "") == support and not f["core_active"]
                           and not f["skill_overrides"] and not f["deploy"] and not f["implant"]
                           and not f["mindlink"] and "Mining Equipment Preservation Charge" not in (f["charges"] or []))
                rate = sum(m["yield_m3_s"] for m in row["modules"]) * 3600 * miners
                self.assertTrue(math.isclose(float(result.get_attribute("data-received-per-hour")), rate, abs_tol=1e-8, rel_tol=0))
            scope.get_by_text("Mis fittings", exact=True).click()
            eft = "[Hulk, Fitting de referencia]\nUnknown Module For QA"
            scope.get_by_role("textbox", name="Nombre del fitting").fill("QA")
            scope.get_by_role("textbox", name="EFT").fill(eft)
            scope.get_by_role("button", name="Guardar EFT como referencia").click()
            expect(scope.get_by_text("Los EFT personalizados se conservan", exact=False)).to_be_visible()
            page.wait_for_function("()=>JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1'))?.fittings?.length===1")
            self.assertEqual(page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1')).fittings[0].eft"), eft)
            self.assertEqual(field("variant").input_value(), "gas-tech-ii")
            self.assertAlmostEqual(float(result.get_attribute("data-received-per-hour")), rate, places=7)

    def test_advanced_distribution_and_slider_without_market_traffic(self):
        with sync_playwright() as pw, pw.chromium.launch(**chromium_options()) as browser:
            page = browser.new_page()
            requests = []
            page.on("request", lambda req: requests.append(req.url) if req.url.startswith("https://esi.evetech.net") else None)
            page.route("https://**/*", lambda route: route.abort())
            # D12 (step 03d): a complete Jita book needs positive order_id values and Last-Modified.
            page.route("**/markets/10000002/orders/**", lambda route: route.fulfill(
                status=200, content_type="application/json",
                headers={"X-Pages":"1", "Last-Modified":"Wed, 25 Nov 2026 12:00:00 GMT"},
                json=[{"order_id":1 if side else 2, "location_id":60003760, "volume_remain":1000000, "is_buy_order":side,
                       "price":100 if side else 150, "min_volume":1} for side in (True,False)]))
            page.goto(omega_page().as_uri())
            page.locator("#mmTabMining").click()
            page.locator('[data-guide-view="omega"]').click()
            scope = page.locator('[data-omega-product="candidate"]')
            result = scope.locator("#omega-product-panel-results")
            field = lambda key: scope.locator(f'[data-omega-candidate-field="{key}"]')
            for key, value in {"accounts":"5","plexPrice":"1000","taxPct":"0","brokerPct":"0"}.items():
                field(key).fill(value)
                field(key).press("Tab")
            scope.get_by_text("Grupos mineros adicionales", exact=True).click()
            scope.get_by_role("button", name="Añadir grupo").click()
            scope.get_by_role("button", name="Actualizar cotización").click()
            expect(result).to_have_attribute("data-status","ok")
            scope.locator("#omega-product-tab-results").click()
            cost = result.locator('[data-omega-projection="cost"]')
            cost.fill("200")
            cost.press("Tab")
            slider = result.locator('[data-omega-projection="slider"]')
            prior = len(requests)
            slider.focus()
            slider.press("End")
            expect(result).to_have_attribute("data-projected-accounts", "100")
            expect(result.get_by_role("img", name="Saldo por cuentas proyectadas")).to_be_visible()
            self.assertEqual(len(requests), prior)
            count = result.locator('[data-omega-projection="count"]')
            for invalid in ("-1","5.5"):
                count.fill(invalid)
                count.press("Tab")
                expect(result.get_by_text("La proyección requiere cuentas enteras",exact=False)).to_be_visible()
                expect(result).to_have_attribute("data-projected-accounts","100")
            count.fill("25")
            count.press("Tab")
            result.get_by_text("Distribución avanzada",exact=True).click()
            groups = result.locator("details[open]").filter(has=page.get_by_text("Distribución avanzada",exact=True)).locator("input")
            self.assertEqual(groups.count(),2)
            for index, value in enumerate(("15","5")):
                groups.nth(index).fill(value)
                groups.nth(index).press("Tab")
                if index == 0:
                    self.assertIsNone(result.get_attribute("data-projected-accounts"))
            expect(result).to_have_attribute("data-projected-accounts","25")
            result.get_by_role("button",name="Guardar proyección como escenario").click()
            saved = page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1')).scenarios.at(-1).settings")
            self.assertEqual(saved["accounts"],25)
            self.assertEqual(saved["otherGroups"][0]["count"],6)
            self.assertEqual(len(requests),prior)


if __name__ == "__main__":
    unittest.main(verbosity=2)
