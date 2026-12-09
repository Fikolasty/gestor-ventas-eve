"""FB-CHECKLIST-01 «Paso a paso»: your own price is a real input outside the button, the chips copy to the real
clipboard, each recipe keeps its own plan and two tabs never overwrite each other's progress.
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
  # Real Chromium clipboard (REVISION-1-1 P1): the page writes it and the test reads it back.
  self.context=self.browser.new_context(viewport={'width':1440,'height':1100},reduced_motion='reduce',permissions=['clipboard-read','clipboard-write'])
  self.errors=[];self.p=self.open_page()
 def open_page(self):
  page=self.context.new_page()
  page.on('pageerror',lambda e:self.errors.append(str(e)))
  page.route('https://**/*',lambda r:r.abort())
  page.goto((ROOT/'index.html').as_uri(),wait_until='domcontentloaded')
  self.prepare(page);return page
 def prepare(self,page):
  self.p,previous=page,getattr(self,'p',None)
  self.p.locator('#mmTabProduction').click()
  self.p.locator('[data-production-product="fuel-blocks"]').click()
  # Same synthetic quotes as browser_production205.py, plus a sale price for the block.
  self.p.evaluate('''()=>{const s=ProductionUI.state;s.install=100;s.industry=1;
   FUEL_RECIPES.flatMap(f=>[f,...f.materials]).forEach(t=>{S.api[t.name.toLowerCase()]={id:t.id,topBuy:10,topSell:20,queriedAt:1700000000000};});
   S.api['helium fuel block'].topSell=5000;ProductionUI.setTab('steps');}''')
  # After a reload the stored plan may already have PI done: wait for the list, whatever its progress.
  self.p.wait_for_function('()=>!!document.querySelector("#fp-steps [data-step=pi]")',timeout=WAIT)
  if previous is not None:self.p=previous
 def tearDown(self):
  self.assertEqual(self.errors,[]);self.context.close()
 def fuel(self,page,fuel):
  # The recipe selector of Plan, as the user changes it.
  page.evaluate('()=>ProductionUI.setTab("plan")')
  page.locator('#fp-plan select[data-state="fuel"]').select_option(str(fuel))
  page.evaluate('()=>ProductionUI.setTab("steps")')
  page.wait_for_function('f=>ProductionUI.state.fuel===f&&!!document.querySelector("#fp-steps [data-step=pi]")',arg=fuel,timeout=WAIT)
 def stored(self,page,fuel):
  raw=page.evaluate('k=>localStorage.getItem(k)',KEY)
  return json.loads(raw)['plans'].get(str(fuel)) if raw else None
 def test_steps_tab_opens_and_keeps_its_state_across_tabs_and_reload(self):
  # CAMBIA: the checklist lives only in «Pasos», third of Planeación · Materiales · Pasos · Resultado.
  self.p.locator('#fp-tab-plan').click()
  self.p.wait_for_function('()=>document.querySelector("#fp-steps")?.hidden===true',timeout=WAIT)
  self.p.locator('#fp-tab-steps').click()
  self.p.wait_for_function('()=>location.hash==="#produccion/pasos"&&!document.querySelector("#fp-steps").hidden&&document.querySelector("#fp-tab-steps").getAttribute("aria-selected")==="true"',timeout=WAIT)
  self.assertEqual(self.p.locator('#fp-result .fp-steps,#fp-result [data-step],#fp-plan .fp-steps,#fp-materials .fp-steps').count(),0)
  self.p.locator('[data-check-done="pi"]').click()
  self.p.wait_for_function('()=>!!document.querySelector("#fp-steps [data-step=pi][data-state=done]")',timeout=WAIT)
  self.p.locator('#fp-tab-result').click()
  self.p.wait_for_function('()=>document.querySelector("#fp-steps").hidden&&!document.querySelector("#fp-result").hidden',timeout=WAIT)
  self.p.locator('#fp-tab-steps').click()
  self.p.wait_for_function('()=>!document.querySelector("#fp-steps").hidden&&!!document.querySelector("#fp-steps [data-step=pi][data-state=done]")',timeout=WAIT)
  # The route remembers the tab as for the others; the plan comes back from mm.production.checklist.v1.
  self.p.reload(wait_until='domcontentloaded')
  self.p.wait_for_function('()=>document.querySelector("#fp-tab-steps")?.getAttribute("aria-selected")==="true"&&!document.querySelector("#fp-steps").hidden',timeout=WAIT)
  self.p.evaluate('''()=>{const s=ProductionUI.state;s.install=100;s.industry=1;
   FUEL_RECIPES.flatMap(f=>[f,...f.materials]).forEach(t=>{S.api[t.name.toLowerCase()]={id:t.id,topBuy:10,topSell:20,queriedAt:1700000000000};});
   S.api['helium fuel block'].topSell=5000;ProductionUI.render();}''')
  self.p.wait_for_function('()=>!!document.querySelector("#fp-steps [data-step=pi][data-state=done]")&&document.querySelector("#fp-steps [data-step=ice]")?.dataset.state==="current"',timeout=WAIT)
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
  saved=self.stored(self.p,4247)
  self.assertEqual(saved['custom']['ice']['order'],11111111111)
  # Double click also selected it, and transient UI state never reaches storage.
  self.assertEqual(saved['over'],{'ice':'order'})
  self.assertEqual(sorted(saved),['custom','done','includeBp','mode','over','v'])
 def test_chip_copies_name_and_plain_quantity(self):
  self.p.evaluate('()=>navigator.clipboard.writeText("before")')
  self.p.locator('[data-check-done="pi"]').click()
  self.p.wait_for_function('()=>!!document.querySelector("[data-step=ice][data-state=current]")',timeout=WAIT)
  missing=self.p.evaluate('()=>ProductionUI.calculate().rows.find(r=>r.id===16274).missing')
  self.assertGreater(missing,999)
  chip=self.p.locator('[data-step="ice"] [data-chip="16274"]')
  chip.click()
  self.p.wait_for_function('()=>document.querySelector("[data-step=ice] [data-chip=\'16274\']")?.textContent.includes("✔")',timeout=WAIT)
  self.assertEqual(self.p.evaluate('()=>navigator.clipboard.readText()'),f'Helium Isotopes {missing}')
  self.assertEqual(chip.inner_text(),self.p.evaluate('tx("production.checkCopied")'))
  # PASOS-HIELO-01: six steps, and Liquid Ozone is a chip of the ice step.
  self.assertEqual(self.p.locator('#fp-steps .fp-step').count(),6)
  self.assertEqual(self.p.locator('[data-step="ice"] [data-chip="16273"]').count(),1)
 def cover_pi(self):
  # «Tienes» = «Se necesitan» for every PI material, with Materials' own fill button, as the user does.
  self.p.evaluate('()=>ProductionUI.setTab("materials")')
  for pid in [9848,44,3689,9832,3683]:
   self.p.wait_for_function('i=>!!document.querySelector(`[data-complete="${i}"]`)',arg=pid,timeout=WAIT)
   self.p.locator(f'[data-complete="{pid}"]').click()
   self.p.wait_for_function('i=>document.querySelector(`[data-complete="${i}"]`)?.disabled===true',arg=pid,timeout=WAIT)
  self.p.evaluate('()=>ProductionUI.setTab("steps")')
 def test_covered_pi_is_rederived_after_reload_and_never_saved(self):
  # REVISION-1-1 (ronda 1) P1: «Tienes» typed by hand lives in the Materials session (no new persistence, as
  # Materials always did). After a reload the covered step is recalculated from Materials, never read from storage.
  self.cover_pi()
  self.p.wait_for_function('()=>document.querySelector("[data-step=pi]")?.dataset.state==="have"&&document.querySelector("[data-step=ice]")?.dataset.state==="current"',timeout=WAIT)
  self.p.locator('[data-check-done="ice"]').click()
  self.p.wait_for_function('()=>document.querySelector("[data-step=ice]")?.dataset.state==="done"',timeout=WAIT)
  self.assertEqual(self.stored(self.p,4247)['done'],{'ice':'make'})
  self.p.reload(wait_until='domcontentloaded');self.prepare(self.p)
  # Same session stock is gone: PI is pending again (current) and the saved progress (ice done) is intact.
  self.p.wait_for_function('()=>document.querySelector("[data-step=pi]")?.dataset.state==="current"&&document.querySelector("[data-step=ice]")?.dataset.state==="done"',timeout=WAIT)
  raw=self.p.evaluate('k=>localStorage.getItem(k)',KEY)
  self.assertNotIn('have',raw);self.assertEqual(self.stored(self.p,4247)['done'],{'ice':'make'})
  # Stock back in Materials → PI derived again, haul derived (nothing travels), stock check current; still not saved.
  self.cover_pi()
  self.p.wait_for_function('()=>document.querySelector("[data-step=pi]")?.dataset.state==="have"&&document.querySelector("[data-step=haul]")?.dataset.state==="have"&&document.querySelector("[data-step=stock]")?.dataset.state==="current"',timeout=WAIT)
  self.assertEqual(self.stored(self.p,4247)['done'],{'ice':'make'})
 def test_each_recipe_keeps_its_own_plan_across_reloads(self):
  # REVISION-1-1 P1: Helium mined in step 2, then Oxygen (whose ice is not in Catch) must not inherit it.
  for step in ['pi','ice']:
   self.p.locator(f'[data-check-done="{step}"]').click()
   self.p.wait_for_function('s=>!!document.querySelector(`[data-step=${s}][data-state=done]`)',arg=step,timeout=WAIT)
  self.assertEqual(self.stored(self.p,4247)['done'],{'pi':'make','ice':'make'})
  self.fuel(self.p,4312)
  self.p.wait_for_function('()=>document.querySelector("[data-step=pi]").dataset.state==="current"&&document.querySelector("[data-step=ice]").dataset.state==="locked"',timeout=WAIT)
  self.assertIsNone(self.stored(self.p,4312))
  self.p.reload(wait_until='domcontentloaded');self.prepare(self.p)
  self.fuel(self.p,4312)
  self.assertEqual(self.p.locator('[data-step="ice"]').get_attribute('data-state'),'locked')
  self.p.locator('[data-check-done="pi"]').click()
  self.p.wait_for_function('()=>document.querySelector("[data-step=ice]")?.dataset.state==="current"',timeout=WAIT)
  # Mining is not offered for Oxygen; the Helium plan is still there when coming back.
  self.assertTrue(self.p.locator('[data-step="ice"] [data-opt="make"]').evaluate('e=>e.hasAttribute("data-off")'))
  self.fuel(self.p,4247)
  # PASOS-FALTA-01: both steps mined, nothing travels from Jita: the haul is derived «have» and the stock check is current.
  self.p.wait_for_function('()=>document.querySelector("[data-step=ice]")?.dataset.state==="done"&&document.querySelector("[data-step=haul]")?.dataset.state==="have"&&document.querySelector("[data-step=stock]")?.dataset.state==="current"',timeout=WAIT)
  self.assertEqual(self.stored(self.p,4247)['done'],{'pi':'make','ice':'make'})
  self.assertEqual(self.stored(self.p,4312)['done'],{'pi':'make'})
 def test_two_tabs_never_overwrite_each_other(self):
  # REVISION-1-1 P1: tab A marks PI done, tab B changes the priority; then A resets and B must not restore it.
  b=self.open_page()
  self.p.locator('[data-check-done="pi"]').click()
  self.p.wait_for_function('()=>!!document.querySelector("[data-step=pi][data-state=done]")',timeout=WAIT)
  b.locator('[data-check-mode="fast"]').click()
  b.wait_for_function('()=>document.querySelector("[data-check-mode=fast]")?.getAttribute("aria-pressed")==="true"',timeout=WAIT)
  saved=self.stored(b,4247)
  self.assertEqual((saved['mode'],saved['done']),('fast',{'pi':'make'}))
  b.wait_for_function('()=>document.querySelector("[data-step=pi]")?.dataset.state==="done"',timeout=WAIT)
  self.p.wait_for_function('()=>document.querySelector("[data-check-mode=fast]")?.getAttribute("aria-pressed")==="true"',timeout=WAIT)
  self.p.locator('[data-check-reset]').click();self.p.locator('[data-check-reset-yes]').click()
  self.p.wait_for_function('()=>document.querySelector("[data-step=pi]")?.dataset.state==="current"',timeout=WAIT)
  self.assertIsNone(self.p.evaluate('k=>localStorage.getItem(k)',KEY))
  b.locator('[data-check-mode="profit"]').click()
  b.wait_for_function('()=>document.querySelector("[data-check-mode=profit]")?.getAttribute("aria-pressed")==="true"',timeout=WAIT)
  self.assertEqual(self.stored(b,4247)['done'],{})
  self.assertEqual(b.locator('[data-step="pi"]').get_attribute('data-state'),'current')
 def done(self,step):
  self.p.locator(f'[data-check-done="{step}"]').click()
  self.p.wait_for_function('s=>!!document.querySelector(`[data-step=${s}][data-state=done]`)',arg=step,timeout=WAIT)
 def test_with_your_plan_card_comes_before_the_controls(self):
  info=self.p.evaluate(ORDER_JS)
  self.assertEqual(info,{'sums':1,'foot':1,'sumFirst':True,'footAfterSum':True,'footFirst':True,'progressFirst':True})
 def test_done_steps_open_read_only_and_not_saved(self):
  self.done('pi')
  toggle=self.p.locator('[data-check-open="pi"]')
  self.assertEqual(toggle.get_attribute('aria-expanded'),'false')
  self.assertEqual(self.p.locator('#fp-step-body-pi').count(),0)
  stored=self.p.evaluate('k=>localStorage.getItem(k)',KEY);keys=self.p.evaluate('()=>Object.keys(localStorage).sort()')
  # A click on the row opens the body, read only: the chosen option, no editable price, nothing that changes the plan.
  self.p.locator('[data-step="pi"] .fp-step-n').click()
  self.p.wait_for_function('()=>document.querySelector("[data-check-open=pi]")?.getAttribute("aria-expanded")==="true"',timeout=WAIT)
  body=self.p.locator('#fp-step-body-pi');self.assertTrue(body.is_visible())
  self.assertGreaterEqual(body.locator('.fp-what').count(),1);self.assertGreaterEqual(body.locator('.fp-chip').count(),1)
  chosen=body.locator('.fp-opt[data-chosen]');self.assertEqual(chosen.count(),1)
  self.assertEqual(chosen.get_attribute('data-opt'),self.stored(self.p,4247)['done']['pi'])
  self.assertEqual((body.locator('[data-check-price]').count(),body.locator('[data-check-done]').count()),(0,0))
  self.assertTrue(body.locator('[data-check-pick]').evaluate_all('l=>l.length>0&&l.every(e=>e.disabled)'))
  body.locator('.fp-opt-price').first.dblclick()
  self.assertEqual(body.locator('input.fp-opt-input').count(),0)
  # Keyboard: Enter closes, Space opens; the focus stays on the toggle.
  toggle.focus();self.p.keyboard.press('Enter')
  self.p.wait_for_function('()=>document.querySelector("[data-check-open=pi]")?.getAttribute("aria-expanded")==="false"',timeout=WAIT)
  self.assertTrue(self.p.evaluate('()=>document.activeElement?.matches("[data-check-open=pi]")'))
  self.p.keyboard.press('Space')
  self.p.wait_for_function('()=>document.querySelector("[data-check-open=pi]")?.getAttribute("aria-expanded")==="true"',timeout=WAIT)
  # Several at once; «Deshacer» only on the last done step.
  self.done('ice')
  self.p.locator('[data-check-open="ice"]').click()
  self.p.wait_for_function('()=>document.querySelector("[data-check-open=ice]")?.getAttribute("aria-expanded")==="true"',timeout=WAIT)
  self.assertEqual(self.p.locator('[data-check-open][aria-expanded=true]').count(),2)
  self.assertEqual(self.p.locator('[data-check-undo]').evaluate_all('l=>l.map(e=>e.dataset.checkUndo)'),['ice'])
  # Never saved: the stored plan only changed by the ice step; opening and closing adds nothing, and a reload closes all.
  after_done=self.p.evaluate('k=>localStorage.getItem(k)',KEY)
  self.p.locator('[data-check-open="ice"]').click();self.p.locator('[data-check-open="ice"]').click()
  self.assertEqual(self.p.evaluate('k=>localStorage.getItem(k)',KEY),after_done)
  self.assertEqual(self.p.evaluate('()=>Object.keys(localStorage).sort()'),keys)
  self.assertNotEqual(stored,after_done)
  self.p.reload(wait_until='domcontentloaded');self.prepare(self.p)
  self.p.wait_for_function('()=>!!document.querySelector("[data-step=pi][data-state=done]")',timeout=WAIT)
  self.assertEqual(self.p.locator('[data-check-open][aria-expanded=true]').count(),0)
  self.assertEqual(self.p.locator('#fp-steps [id^=fp-step-body-]').count(),0)
 def test_done_steps_without_options_and_undo_or_reset_close_them(self):
  for step in ['pi','ice']:self.done(step)
  # PASOS-FALTA-01: nothing travels from Jita, so the haul is «have»: no button, opens read only with «no courier».
  self.p.wait_for_function('()=>document.querySelector("[data-step=haul]")?.dataset.state==="have"&&document.querySelector("[data-step=stock]")?.dataset.state==="current"',timeout=WAIT)
  haul=self.p.locator('[data-step="haul"]')
  self.assertEqual(haul.locator('.fp-step-action button,[data-check-done],.fp-opt').count(),0)
  self.p.locator('[data-check-open="haul"]').click()
  self.p.wait_for_function('()=>!!document.querySelector("#fp-step-body-haul")',timeout=WAIT)
  text=self.p.locator('#fp-step-body-haul').inner_text()
  self.assertIn(self.p.evaluate('tx("production.stepsHaulNone",{system:"|"}).split("|")[0]'),text)
  self.assertIn(self.p.evaluate('tx("production.checkReadOnlyHave")'),text)
  self.done('stock')
  self.p.locator('[data-check-open="stock"]').click()
  self.p.wait_for_function('()=>!!document.querySelector("#fp-step-body-stock")',timeout=WAIT)
  self.assertEqual(self.p.locator('#fp-step-body-stock .fp-step-desc').count(),1)
  self.assertIn(self.p.evaluate('tx("production.checkReadOnly")'),self.p.locator('#fp-step-body-stock').inner_text())
  self.p.locator('[data-check-undo="stock"]').click()
  self.p.wait_for_function('()=>document.querySelector("[data-step=stock]")?.dataset.state==="current"',timeout=WAIT)
  self.done('stock')
  self.assertEqual(self.p.locator('[data-check-open="stock"]').get_attribute('aria-expanded'),'false')
  self.p.locator('[data-check-open="pi"]').click()
  self.p.locator('[data-check-reset]').click();self.p.locator('[data-check-reset-yes]').click()
  self.p.wait_for_function('()=>document.querySelector("[data-step=pi]")?.dataset.state==="current"',timeout=WAIT)
  self.done('pi')
  self.assertEqual(self.p.locator('[data-check-open="pi"]').get_attribute('aria-expanded'),'false')
 def test_done_steps_and_with_your_plan_fit_every_width_language_and_theme(self):
  self.done('pi');self.p.locator('[data-check-open="pi"]').click()
  self.p.wait_for_function('()=>!!document.querySelector("#fp-step-body-pi")',timeout=WAIT)
  for lang in ['es','en']:
   self.p.evaluate('x=>setLang(x)',lang)
   for width in [1440,630]:
    self.p.set_viewport_size({'width':width,'height':1100})
    for light in [False,True]:
     self.p.evaluate('x=>document.documentElement.classList.toggle("light",x)',light)
     info=self.p.evaluate(CUT_JS)
     self.assertEqual(info,{'cut':[],'page':True},(lang,width,light))
ORDER_JS="""()=>{const l=document.querySelector('#fp-steps .fp-steps'),q=s=>l.querySelectorAll(s);
 const before=(a,b)=>!!(l.querySelector(a).compareDocumentPosition(l.querySelector(b))&Node.DOCUMENT_POSITION_FOLLOWING);
 return {sums:q('.fp-steps-sum').length,foot:q('.fp-steps-foot').length,sumFirst:before('.fp-steps-sum','.fp-steps-controls'),footAfterSum:before('.fp-steps-sum','.fp-steps-foot'),footFirst:before('.fp-steps-foot','.fp-steps-controls'),
  progressFirst:before('.fp-steps-progress','.fp-steps-sum')};}"""
# Done steps stay inside the card at the narrowest widths and in both languages and themes (criterion of FIT_JS: nothing cut).
CUT_JS="""()=>{const cut=[...document.querySelectorAll('#fp-steps .fp-steps-sum *,#fp-steps .fp-step-toggle,#fp-steps .fp-step-toggle *')].filter(e=>e.getClientRects().length&&e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.tagName+'.'+e.className);
 return {cut,page:document.documentElement.scrollWidth<=innerWidth+1};}"""
if __name__=='__main__':unittest.main()
