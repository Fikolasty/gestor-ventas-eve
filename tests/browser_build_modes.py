"""D5 (integration step 05) in a real browser, without network.

Normal build (index.html): even on a host where the candidate could mount (file:,
http://localhost) there is no Plan Omega candidate, no global hook and no Omega cache;
Mining keeps the historical Plan Omega tool and Sales boots normally.
--omega-local build: the candidate mounts on file:/localhost and stays absent on any
other host, with the same omegaCandidateHost() guard as before step 05.
"""
from pathlib import Path
import unittest

from playwright.sync_api import expect, sync_playwright
from omega_build import omega_page

ROOT = Path(__file__).resolve().parents[1]
NORMAL = ROOT / "index.html"
PROBE = """() => ({
  view: typeof OmegaProductView, local: typeof OmegaLocalView, guard: typeof omegaCandidateHost,
  catalog: typeof OmegaCatalog, hook: typeof window.mmOmegaSkills,
  product: Object.keys(UI_TEXT).filter(k => k.startsWith('omega.product.')).length,
  legacy: typeof UI_TEXT['lunar.omegaTitle']
})"""


class BuildModesBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def open(self, path, url=None):
        page = self.browser.new_page(viewport={"width": 1440, "height": 980}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        body = path.read_text(encoding="utf-8")

        def serve(route):
            # The page itself (served under a chosen host, or as file:), nothing else.
            if route.request.url == url:
                route.fulfill(body=body, content_type="text/html")
            elif route.request.url.startswith("file:"):
                route.continue_()
            else:
                route.abort()
        page.route("**/*", serve)
        page.goto(url or path.as_uri(), wait_until="domcontentloaded")
        page.wait_for_selector(".top.mm-ho-root", timeout=10000)
        self.addCleanup(page.close)
        return page, errors

    def open_omega_view(self, page):
        page.locator("#mmTabMining").click()
        page.locator('[data-guide-view="omega"]').click()
        expect(page.locator(".mn-omega-page")).to_be_visible()

    def test_normal_build_has_no_candidate_on_any_host(self):
        for url in (None, "http://localhost/index.html", "http://127.0.0.1:8080/index.html", "https://mm.test/index.html"):
            with self.subTest(url=url):
                page, errors = self.open(NORMAL, url)
                probe = page.evaluate(PROBE)
                self.assertEqual((probe["view"], probe["local"], probe["guard"], probe["catalog"], probe["hook"]),
                                 ("undefined",) * 5)
                self.assertEqual(probe["product"], 0)
                self.assertEqual(probe["legacy"], "object")
                self.open_omega_view(page)
                expect(page.locator('[data-omega-product="candidate"]')).to_have_count(0)
                expect(page.locator(".mn-omega-page .mn-v-plan")).to_be_visible()
                expect(page.locator(".mn-omega-page .mn-scenario-hero h2")).to_have_text("Plan Omega")
                # The ESI login keeps calling the optional hook; without it nothing happens.
                page.evaluate("window.mmOmegaSkills?.(null)")
                self.assertEqual(page.evaluate("typeof window.mmOmegaSkills"), "undefined")
                self.assertEqual(errors, [])

    def test_omega_build_mounts_only_where_the_guard_allows(self):
        for url, local in ((None, True), ("http://localhost/index.html", True), ("http://127.0.0.1:8080/index.html", True),
                           ("https://mm.test/index.html", False), ("https://localhost/index.html", False)):
            with self.subTest(url=url):
                page, errors = self.open(omega_page(), url)
                probe = page.evaluate(PROBE)
                self.assertEqual((probe["view"], probe["guard"], probe["catalog"]), ("object", "function", "object"))
                self.assertEqual(probe["local"], "undefined")
                self.assertGreater(probe["product"], 0)
                self.assertEqual(page.evaluate("omegaCandidateHost()"), local)
                self.assertEqual(probe["hook"], "function" if local else "undefined")
                self.open_omega_view(page)
                expect(page.locator('[data-omega-product="candidate"]')).to_have_count(1 if local else 0)
                if not local:
                    expect(page.locator(".mn-omega-page .mn-v-plan")).to_be_visible()
                self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()
