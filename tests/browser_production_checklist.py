"""FB-CHECKLIST-01 «Paso a paso»: your own price is a real input outside the button, and the chips copy.
Synthetic prices only; no network. Every asynchronous effect is awaited with wait_for_function and a time limit."""
import json,pathlib,unittest
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
KEY='mm.production.checklist.v1'
WAIT=15000
class ProductionChecklistTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch()
 @classmethod
 def tearDownClass(cls):cls.browser.close();cls.pw.stop()
 def setUp(self):
  self.p=self.browser.new_page(viewport={'width':1440,'height':1100},reduced_motion='reduce');self.errors=[]
  self.p.on('pageerror',lambda e:self.errors.append(str(e)))
  self.p.route('https://**/*',lambda r:r.abort())
  self.p.goto((ROOT/'index.html').as_uri(),wait_until='domcontentloaded')
  self.p.locator('#mmTabProduction').click()
  self.p.locator('[data-production-product="fuel-blocks"]').click()
  # Same synthetic quotes as browser_production205.py, plus a sale price for the block.
  self.p.evaluate('''()=>{const s=ProductionUI.state;s.install=100;s.industry=1;
   FUEL_RECIPES.flatMap(f=>[f,...f.materials]).forEach(t=>{S.api[t.name.toLowerCase()]={id:t.id,topBuy:10,topSell:20,queriedAt:1700000000000};});
   S.api['helium fuel block'].topSell=5000;ProductionUI.setTab('steps');}''')
  self.p.wait_for_function('()=>!!document.querySelector("#fp-steps [data-step=pi][data-state=current]")',timeout=WAIT)
 def tearDown(self):
  self.assertEqual(self.errors,[]);self.p.close()
 def test_double_click_edits_the_price_and_enter_saves_it(self):
  self.p.locator('[data-check-done="pi"]').click()
  self.p.wait_for_function('()=>!!document.querySelector("[data-step=ice][data-state=current]")',timeout=WAIT)
  self.p.locator('[data-step="ice"] [data-check-price="ice:order"]').dblclick()
  self.p.wait_for_function('()=>document.activeElement?.matches("input.fp-opt-input")',timeout=WAIT)
  field=self.p.locator('[data-step="ice"] [data-opt="order"] input.fp-opt-input')
  self.assertEqual(field.count(),1)
  # A real input, never inside a button (an input inside a button takes no clicks).
  self.assertTrue(field.evaluate('e=>e.closest("button")===null&&e.closest(".fp-opt").querySelector("button.fp-opt-pick")!==null'))
  self.p.keyboard.type('11111111111')
  self.p.wait_for_function('()=>document.querySelector("input.fp-opt-input")?.value==="11,111,111,111"',timeout=WAIT)
  self.p.keyboard.press('Enter')
  self.p.wait_for_function('()=>!document.querySelector("input.fp-opt-input")&&document.querySelector("[data-step=ice] [data-opt=order]")?.hasAttribute("data-custom")',timeout=WAIT)
  card=self.p.locator('[data-step="ice"] [data-opt="order"]')
  self.assertIn('TU PRECIO',card.inner_text().upper())
  self.assertIn('11,111,111,111',card.inner_text())
  saved=json.loads(self.p.evaluate('k=>localStorage.getItem(k)',KEY))
  self.assertEqual(saved['custom']['ice']['order'],11111111111)
  # Double click also selected it, and transient UI state never reaches storage.
  self.assertEqual(saved['over'],{'ice':'order'})
  self.assertEqual(sorted(saved),['custom','done','includeBp','mode','over','v'])
 def test_chip_copies_name_and_plain_quantity(self):
  self.p.evaluate('()=>{window.__copied=null;Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async v=>{window.__copied=v}}});}')
  self.p.locator('[data-check-done="pi"]').click()
  self.p.wait_for_function('()=>!!document.querySelector("[data-step=ice][data-state=current]")',timeout=WAIT)
  missing=self.p.evaluate('()=>ProductionUI.calculate().rows.find(r=>r.id===16274).missing')
  self.assertGreater(missing,999)
  chip=self.p.locator('[data-step="ice"] [data-chip="16274"]')
  chip.click()
  self.p.wait_for_function('()=>document.querySelector("[data-step=ice] [data-chip=\'16274\']")?.textContent.includes("✔")',timeout=WAIT)
  self.assertEqual(self.p.evaluate('window.__copied'),f'Helium Isotopes {missing}')
  self.assertEqual(chip.inner_text(),self.p.evaluate('tx("production.checkCopied")'))
if __name__=='__main__':unittest.main()
