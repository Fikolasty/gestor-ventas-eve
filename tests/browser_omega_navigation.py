"""Exercise isolated Plan Omega manual-activation tabs in a real DOM."""
from pathlib import Path
import unittest

from playwright.sync_api import expect, sync_playwright

SOURCE = Path(__file__).resolve().parents[1] / "src/js/ui/omega-navigation.js"


class OmegaNavigationTests(unittest.TestCase):
    def test_keyboard_focus_and_cleanup(self):
        with sync_playwright() as playwright, playwright.chromium.launch() as browser:
            page = browser.new_page()
            page.set_content("""
                <button id="before">Before</button>
                <nav id="tabs" aria-label="Original">
                </nav>
                <section id="legacy" tabindex="-1">Scenario contents</section>
                <section id="result" hidden>Result contents</section>
                <section id="action">Action contents</section>
                <section id="compare">Compare contents</section>
            """)
            page.add_script_tag(path=str(SOURCE))
            page.evaluate("""() => {
                window.selections = [];
                window.navigation = OmegaNavigation.mount({
                    list: document.querySelector('#tabs'),
                    label: 'Omega Plan',
                    labels: {scenario:'Scenario', results:'Results', action:'Action Plan', compare:'Compare'},
                    panels: {
                        scenario: document.querySelector('#legacy'),
                        results: document.querySelector('#result'),
                        action: document.querySelector('#action'),
                        compare: document.querySelector('#compare'),
                    },
                    onSelect: value => selections.push(value),
                });
            }""")
            tablist = page.get_by_role("tablist", name="Omega Plan")
            scenario = tablist.get_by_role("tab", name="Scenario")
            results = tablist.get_by_role("tab", name="Results")
            panel = page.get_by_role("tabpanel", name="Scenario")
            expect(tablist.get_by_role("tab")).to_have_count(4)
            expect(panel).to_be_visible()
            scenario.focus()
            page.keyboard.press("ArrowRight")
            expect(results).to_be_focused()
            expect(scenario).to_have_attribute("aria-selected", "true")
            page.keyboard.press("Tab")
            expect(panel).to_be_focused()
            page.keyboard.press("Shift+Tab")
            expect(scenario).to_be_focused()
            page.keyboard.press("End")
            page.keyboard.press("Space")
            expect(page.get_by_role("tabpanel", name="Compare")).to_be_visible()
            results.click()
            expect(page.get_by_role("tabpanel", name="Results")).to_be_visible()
            self.assertEqual(page.evaluate("selections"), ["compare", "results"])

            page.evaluate("() => { navigation.destroy(); navigation.destroy(); }")
            expect(page.locator("#tabs")).to_have_attribute("aria-label", "Original")
            expect(page.get_by_role("tab")).to_have_count(0)
            expect(page.locator("#legacy")).to_have_attribute("tabindex", "-1")
            expect(page.locator("#result")).to_be_hidden()
            self.assertFalse(page.evaluate("navigation.select('action')"))


if __name__ == "__main__":
    unittest.main()
