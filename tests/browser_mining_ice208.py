"""Minería · Sistema De Minería y Tiempo De Minado (mineria-sistema-hielo).

Chromium sin red real: ESI simulado, iconos abortados (queda el cuadro neutro) y ninguna
fuente de Windows. Ejecutar después de build.py.
"""
import json
import re
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "index.html"
SHOTS = ROOT / ".qa-previews" / "mineria-sistema-hielo"
WAIT = 20000
SYSTEMS = json.loads((ROOT / "src" / "data" / "sde" / "systems.json").read_text(encoding="utf-8"))
REGION = {row[1]: SYSTEMS["regions"][row[2]] for row in SYSTEMS["systems"]}
LAYOUT = """()=>{
  const card=document.querySelector('#mnRoot .mn-ice-time'),field=document.querySelector('#mnRoot .mn-system-field');
  const box=el=>{const r=el.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height].map(v=>Math.round(v*2)/2);};
  const nodes=[field,card,...card.querySelectorAll('select,input,.mn-ice-units button,.mn-chip,.mn-ice-products li,.mn-ice-result>div')];
  return nodes.map(box);
}"""
OVERFLOW = """()=>{
  const card=document.querySelector('#mnRoot .mn-ice-time'),field=document.querySelector('#mnRoot .mn-system-field');
  const cut=[...field.querySelectorAll('*'),...card.querySelectorAll('*')].filter(el=>el.offsetParent&&
    !['SELECT','INPUT','OPTION','DATALIST','IMG'].includes(el.tagName)&&el.scrollWidth>el.clientWidth+1)
    .map(el=>el.className||el.tagName);
  const chip=card.querySelector('.mn-chip').getBoundingClientRect(),row=card.querySelector('.mn-ice-type-row').getBoundingClientRect();
  const icons=[...card.querySelectorAll('.mn-ice-icon')].map(el=>{const r=el.getBoundingClientRect();return [r.width,r.height];});
  const cols=[...card.querySelectorAll('.mn-ice-products li')].map(li=>[...li.children].map(c=>Math.round(c.getBoundingClientRect().x)));
  const qtyRight=[...card.querySelectorAll('.mn-ice-qty')].map(el=>Math.round(el.getBoundingClientRect().right));
  // REVISION-1-1 P1: el nombre del hielo (los más largos del SDE) cabe entero en el selector,
  // descontando el relleno (el derecho ya reserva la flecha).
  const type=card.querySelector('#mnIceType'),cs=getComputedStyle(type);
  const ctx=document.createElement('canvas').getContext('2d');
  ctx.font=[cs.fontStyle,cs.fontWeight,cs.fontSize,cs.fontFamily].join(' ');
  const longest=Math.max(...[...type.options].map(o=>ctx.measureText(o.text).width));
  const room=type.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
  return {cut,page:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    chip:chip.width,row:row.width,icons,cols,qtyRight,longest,room};
}"""


class MiningIceBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not INDEX.is_file():
            raise AssertionError("Run build.py before browser tests: missing " + str(INDEX))
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.context = self.browser.new_context(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
        self.page = self.context.new_page()
        self.page.set_default_timeout(WAIT)
        self.errors = []
        self.market = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.route("https://images.evetech.net/**", lambda route: route.abort())
        self.page.route("https://esi.evetech.net/**", self.esi)

    def tearDown(self):
        self.context.close()
        self.assertEqual(self.errors, [])

    def esi(self, route):
        url = route.request.url
        found = re.search(r"/markets/10000002/orders/\?.*type_id=(\d+)", url)
        if found:
            self.market.append(int(found.group(1)))
            route.fulfill(json=[{"price": 1000, "location_id": 60003760, "volume_remain": 10, "is_buy_order": True},
                                {"price": 1200, "location_id": 60003760, "volume_remain": 10, "is_buy_order": False}],
                          headers={"X-Pages": "1"})
        elif "/universe/ids/" in url:
            route.fulfill(json={"systems": [{"id": 30001159, "name": "HY-RWO"}]})
        elif re.search(r"/universe/systems/\d+/", url):
            route.fulfill(json={"name": "Jita", "security_status": 0.95, "constellation_id": 20000020})
        else:
            route.fulfill(json=[])

    def boot(self, settings_system=""):
        self.page.goto(INDEX.as_uri(), wait_until="domcontentloaded")
        self.set_settings(settings_system)
        self.page.locator("#mmTabMining").click()
        self.page.locator('#mining [data-guide-view="scenario"]').click()
        expect(self.page.locator("#mnMiningSystem")).to_be_visible()

    def set_settings(self, value):
        self.page.evaluate("""v=>{const f=document.getElementById('cProductionSystem');f.value=v;
          f.dispatchEvent(new Event('input',{bubbles:true}));}""", value)

    def material(self, value):
        self.page.locator('#mnRoot select[data-scenario-key="mat"]').select_option(value)

    def note(self):
        return self.page.locator("#mnMiningSystemNote")

    def ice_state(self, miners="4", units="101"):
        self.material("ice")
        card = self.page.locator("#mnRoot .mn-ice-time")
        expect(card).to_be_visible()
        card.locator("#mnIceType").select_option("17978")
        card.locator("#mnIceMiners").fill(miners)
        card.locator('.mn-ice-units [data-unit="u"]').click()
        card.locator("#mnIceAmount").fill(units)
        card.locator("#mnIceAmount").blur()
        return card

    def test_system_inherits_settings_by_name_or_id_and_manual_choice_persists(self):
        self.boot("HY-RWO")
        field = self.page.locator("#mnMiningSystem")
        expect(field).to_have_value("HY-RWO")
        expect(self.note()).to_have_text("HY-RWO · Nullsec · " + REGION["HY-RWO"])
        self.set_settings("30000142")
        expect(field).to_have_value("Jita")
        expect(self.note()).to_have_text("Jita · Highsec · The Forge")
        self.set_settings("")
        expect(self.note()).to_have_text("Jita · Highsec · The Forge")
        field.fill("UALX")
        self.assertIn("UALX-3", self.page.eval_on_selector_all("#mnSystemList option", "o=>o.map(x=>x.value)"))
        field.fill("UALX-3")
        field.press("Enter")
        expect(self.note()).to_have_text("UALX-3 · Nullsec · " + REGION["UALX-3"])
        self.set_settings("HY-RWO")
        field.blur()
        expect(field).to_have_value("UALX-3")
        self.page.wait_for_function(
            "()=>JSON.parse(localStorage.getItem('marketMoves.miningPlan.v1')||'{}').values?.miningSystem==='UALX-3'")
        self.page.reload(wait_until="domcontentloaded")
        self.set_settings("HY-RWO")
        self.page.locator("#mmTabMining").click()
        self.page.locator('#mining [data-guide-view="scenario"]').click()
        expect(field).to_have_value("UALX-3")
        field.fill("XYZ-NOPE")
        field.press("Enter")
        expect(self.note()).to_have_text("No Encontrado")
        field.fill("")
        field.press("Enter")
        field.blur()
        expect(field).to_have_value("HY-RWO")
        expect(self.note()).to_contain_text("HY-RWO")
        self.page.wait_for_function(
            "()=>JSON.parse(localStorage.getItem('marketMoves.miningPlan.v1')||'{}').values?.miningSystem===null")

    def test_field_is_visible_with_every_material_and_card_only_with_ice(self):
        self.boot()
        first = self.page.evaluate("document.querySelector('#mnRoot .mn-editorial-basic').firstElementChild.className")
        self.assertIn("mn-system-field", first)
        for mat in ["moon", "gas", "ice"]:
            self.material(mat)
            self.assertTrue(self.page.evaluate("!!document.getElementById('mnMiningSystem').offsetParent"), mat)
            card = self.page.locator("#mnRoot .mn-ice-time")
            if mat == "ice":
                expect(card).to_be_visible()
            else:
                expect(card).to_be_hidden()
        card = self.page.locator("#mnRoot .mn-ice-time")
        self.assertEqual(card.locator("#mnIceType option").count(), 12)
        expect(card.locator(".mn-chip")).to_have_text("Confirmar En El Juego")

    def test_time_units_and_products_follow_the_formula(self):
        self.boot()
        card = self.ice_state()
        rate = self.page.evaluate("""()=>Number(document.querySelector('#mnRoot .mn-ice-result>div:nth-child(3) dd')
          .textContent.match(/^[\\d,]+/)[0].replaceAll(',',''))""")
        self.assertGreater(rate, 0)
        expect(card.locator(".mn-ice-result>div:nth-child(2) dd")).to_have_text("101,000 m³ · 101 u")
        expect(card.locator(".mn-ice-products li")).to_have_count(4)
        quantities = card.locator(".mn-ice-qty").all_inner_texts()
        self.assertEqual(sorted(q.replace(" ", " ") for q in quantities),
                         sorted(["10,504 u", "5,555 u", "48,783 u", "101 u"]))
        card.locator('.mn-ice-units [data-unit="m3"]').click()
        expect(card.locator("#mnIceAmount")).to_have_value("101000")
        card.locator('.mn-ice-units [data-unit="u"]').click()
        expect(card.locator("#mnIceAmount")).to_have_value("101")
        card.locator("#mnIceAmount").fill("1")
        expect(card.locator(".mn-ice-hours")).to_have_text(re.compile(r"^\d+ s$"))
        card.locator("#mnIceAmount").fill("1.5")
        expect(card.locator("#mnIceAmount")).to_have_attribute("aria-invalid", "true")
        expect(card.locator(".mn-ice-hours")).to_have_text("—")
        card.locator("#mnIceMiners").fill("2.5")
        expect(card.locator("#mnIceMiners")).to_have_attribute("aria-invalid", "true")

    def test_keyboard_order_accessible_names_and_focus(self):
        self.boot()
        self.material("ice")
        field = self.page.locator("#mnMiningSystem")
        field.focus()
        self.page.keyboard.press("Tab")
        self.assertEqual(self.page.evaluate("document.activeElement.dataset.scenarioKey"), "mat")
        card = self.page.locator("#mnRoot .mn-ice-time")
        card.locator("#mnIceType").focus()
        order = []
        for _ in range(5):
            self.page.keyboard.press("Tab")
            order.append(self.page.evaluate("document.activeElement.id||document.activeElement.dataset.unit"))
        self.assertEqual(order, ["mnIceShip", "mnIceMiners", "mnIceAmount", "m3", "u"])
        outline = self.page.evaluate("getComputedStyle(document.activeElement).outlineStyle")
        self.assertNotEqual(outline, "none")
        self.page.keyboard.press("Space")
        expect(card.locator('[data-unit="u"]')).to_have_attribute("aria-pressed", "true")
        self.page.keyboard.press("Shift+Tab")
        self.page.keyboard.press("Enter")
        expect(card.locator('[data-unit="m3"]')).to_have_attribute("aria-pressed", "true")
        names = self.page.evaluate("""()=>[...document.querySelectorAll('#mnMiningSystem,#mnRoot .mn-ice-time :is(select,input,button)')]
          .map(el=>el.labels?.[0]?.textContent.trim()||el.closest('[role=group]')?.getAttribute('aria-label')&&el.textContent)""")
        self.assertTrue(all(names), names)
        self.assertEqual(card.locator('[role="group"]').get_attribute("aria-label"), "Unidad")
        self.assertEqual(self.page.evaluate("document.querySelector('#mnRoot .mn-chip').tabIndex"), -1)
        self.assertFalse(self.page.evaluate("document.querySelector('#mnRoot .mn-chip').matches('a,button,[tabindex]')"))

    def test_refined_ice_quotes_products_without_page_errors(self):
        self.boot()
        self.page.evaluate("""()=>{const s=document.querySelector('#mnRoot .mn-ice-market');s.value='refine';
          s.dispatchEvent(new Event('change',{bubbles:true}));}""")
        self.material("ice")
        self.page.wait_for_function("document.querySelector('#mnRoot .mn-ice-time')&&!document.querySelector('#mnRoot .mn-ice-time').hidden")
        self.page.wait_for_timeout(500)
        valuation = self.page.evaluate("""()=>document.querySelector('#mnRoot .mn-item')?.value""")
        expected = {"Krystallos": {16272, 16273, 16275}}.get(valuation, {16272, 16273})
        for _ in range(60):
            if expected <= set(self.market):
                break
            self.page.wait_for_timeout(250)
        self.assertTrue(expected <= set(self.market), (valuation, sorted(set(self.market))))

    def valuation(self, name):
        self.page.evaluate("""n=>{const s=document.querySelector('#mnRoot .mn-item');s.value=n;
          s.dispatchEvent(new Event('change',{bubbles:true}));}""", name)

    def wait_quotes(self, expected):
        for _ in range(80):
            if expected <= set(self.market):
                break
            self.page.wait_for_timeout(250)
        self.assertTrue(expected <= set(self.market), sorted(set(self.market)))

    def test_valuation_change_requotes_refined_products_and_keeps_card_ice(self):
        """REVISION-1-1 P1: cambiar el hielo de valoración en refinado pide sus productos, y la
        tarjeta conserva su propio hielo aunque el usuario no haya tocado su selector."""
        self.boot()
        # Base de la tarifa de refinería (precios manuales de Ajustes); el ESI simulado da el resto.
        self.page.evaluate("""()=>{for(const n of ['Heavy Water','Liquid Ozone','Strontium Clathrates','Helium Isotopes',
          'Hydrogen Isotopes','Oxygen Isotopes','Nitrogen Isotopes'])S.minMan[n]=1000;}""")
        self.page.evaluate("""()=>{for(const [q,v] of [['select[data-scenario-key="met"]','isk'],['.mn-ice-market','refine']]){
          const s=document.querySelector('#mnRoot '+q);s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}));}}""")
        self.material("ice")
        self.valuation("Krystallos")
        self.wait_quotes({16272, 16273, 16275})
        self.assertNotIn(16274, self.market)
        expect(self.page.locator("#mnRoot .mn-pst")).to_contain_text("Refinado vendido en HY")
        card = self.page.locator("#mnRoot .mn-ice-time")
        expect(card).to_be_visible()
        expect(card.locator("#mnIceType")).to_have_value("16269")
        products = card.locator(".mn-ice-name").all_inner_texts()
        self.valuation("Clear Icicle")
        self.wait_quotes({16274})
        expect(self.page.locator("#mnRoot .mn-pst")).to_contain_text("Refinado vendido en HY")
        expect(self.page.locator("#mnRoot .mn-pst")).not_to_contain_text("Faltan")
        expect(card.locator("#mnIceType")).to_have_value("16269")
        self.assertEqual(card.locator(".mn-ice-name").all_inner_texts(), products)
        self.page.wait_for_function(
            "()=>JSON.parse(localStorage.getItem('marketMoves.miningPlan.v1')||'{}').values?.iceType===16269")

    def test_refined_ice_net_from_esi_in_clean_session(self):
        """REVISION-1-2 P1: sin inventario ni precios manuales, la tarifa de refinería usa el Jita Sell
        que Minería ya cotizó y el neto sale con la fórmula vigente (no «Faltan precios»)."""
        self.boot()
        clean = self.page.evaluate("""()=>['Heavy Water','Liquid Ozone','Strontium Clathrates','Helium Isotopes']
          .every(n=>minPrice(n)==null)""")
        self.assertTrue(clean, "La sesión debe empezar sin precio de referencia para los productos")
        self.page.evaluate("""()=>{const t=document.getElementById('rTax');t.value='5';
          for(const [q,v] of [['select[data-scenario-key="met"]','isk'],['.mn-ice-market','refine']]){
          const s=document.querySelector('#mnRoot '+q);s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}));}}""")
        self.material("ice")
        self.valuation("Clear Icicle")
        self.wait_quotes({16272, 16273, 16274, 16275})
        status = self.page.locator("#mnRoot .mn-pst")
        expect(status).to_contain_text("Refinado vendido en HY")
        expect(status).not_to_contain_text("Faltan")
        expected = self.page.evaluate("""()=>{const ore=resolveOre('Clear Icicle'),nets=reproNets(ore,1);let total=0,base=0;
          for(const [n,c] of Object.entries(nets)){total+=c*nullList(n,1200,1000,null,c);base+=c*1200;}
          return total*rateNull()-MaterialEconomy.feeISK(base,5);}""")
        shown = self.page.evaluate("""()=>{const m=document.querySelector('#mnRoot .mn-pst').textContent.match(/:\\s*([\\d.,]+) ISK/);
          return m?Number(m[1].replace(/,/g,'')):null;}""")
        self.assertIsNotNone(shown)
        self.assertAlmostEqual(shown, expected, delta=0.01)

    def test_unit_switch_changes_amount_and_unit_together(self):
        """REVISION-1-1 P1: una conversión fuera de rango o una entrada inválida no cambian la unidad."""
        self.boot()
        card = self.ice_state()
        amount = card.locator("#mnIceAmount")
        unit_m3, unit_u = card.locator('.mn-ice-units [data-unit="m3"]'), card.locator('.mn-ice-units [data-unit="u"]')
        amount.fill("1000001")
        expect(card.locator(".mn-ice-result>div:nth-child(2) dd")).to_have_text("1,000,001,000 m³ · 1,000,001 u")
        unit_m3.click()
        expect(unit_u).to_have_attribute("aria-pressed", "true")
        expect(unit_m3).to_have_attribute("aria-pressed", "false")
        expect(amount).to_have_value("1000001")
        expect(card.locator(".mn-ice-result>div:nth-child(2) dd")).to_have_text("1,000,001,000 m³ · 1,000,001 u")
        amount.fill("1.5")
        expect(amount).to_have_attribute("aria-invalid", "true")
        unit_m3.click()
        expect(unit_u).to_have_attribute("aria-pressed", "true")
        expect(amount).to_have_attribute("aria-invalid", "true")
        expect(amount).to_have_value("1.5")
        expect(card.locator(".mn-ice-hours")).to_have_text("—")
        amount.fill("7")
        expect(amount).to_have_attribute("aria-invalid", "false")
        unit_m3.click()
        expect(unit_m3).to_have_attribute("aria-pressed", "true")
        expect(amount).to_have_value("7000")

    def test_settings_reconcile_after_invalid_text_and_empty_enter_shows_inherited(self):
        """REVISION-1-1 P1: tras un texto inválido el campo vuelve a seguir a Ajustes, y vaciarlo con
        Enter escribe el sistema heredado sin perder el foco."""
        self.boot("HY-RWO")
        field = self.page.locator("#mnMiningSystem")
        field.fill("XYZ-NOPE")
        field.press("Enter")
        expect(self.note()).to_have_text("No Encontrado")
        field.blur()
        self.set_settings("30000142")
        expect(field).to_have_value("Jita")
        expect(self.note()).to_have_text("Jita · Highsec · The Forge")
        field.fill("")
        field.press("Enter")
        self.assertEqual(self.page.evaluate("document.activeElement.id"), "mnMiningSystem")
        expect(field).to_have_value("Jita")
        field.blur()
        self.set_settings("HY-RWO")
        expect(field).to_have_value("HY-RWO")
        self.page.wait_for_function(
            "()=>JSON.parse(localStorage.getItem('marketMoves.miningPlan.v1')||'{}').values?.miningSystem===null")

    def test_layout_matrix_and_light_dark_parity(self):
        self.boot("HY-RWO")
        self.ice_state()
        SHOTS.mkdir(parents=True, exist_ok=True)
        for width in [390, 630, 980, 1024, 1440]:
            self.page.set_viewport_size({"width": width, "height": 1000})
            for lang in ["es", "en"]:
                self.page.evaluate("l=>setLang(l)", lang)
                boxes = {}
                for theme in ["dark", "light"]:
                    self.page.evaluate("t=>document.documentElement.classList.toggle('light',t==='light')", theme)
                    self.page.locator("#mnRoot .mn-ice-time").scroll_into_view_if_needed()
                    data = self.page.evaluate(OVERFLOW)
                    where = f"{width}/{lang}/{theme}"
                    self.assertEqual(data["cut"], [], where)
                    self.assertLessEqual(data["page"], 0, where)
                    self.assertLess(data["chip"], data["row"], where)
                    self.assertTrue(all(i == [32, 32] for i in data["icons"]), (where, data["icons"]))
                    self.assertEqual(len({tuple(c) for c in data["cols"]}), 1, (where, data["cols"]))
                    self.assertEqual(len(set(data["qtyRight"])), 1, (where, data["qtyRight"]))
                    self.assertLessEqual(data["longest"], data["room"], where)
                    boxes[theme] = self.page.evaluate(LAYOUT)
                    if width == 1440:
                        self.page.locator("#mnIceMiners").focus()
                        self.assertNotEqual(self.page.evaluate("getComputedStyle(document.activeElement).outlineStyle"), "none")
                        self.page.locator("#mnRoot .mn-controls-unified").screenshot(
                            path=str(SHOTS / f"ice-time-1440-{lang}-{theme}.png"))
                        self.page.locator("#mnIceMiners").blur()
                self.assertEqual(len(boxes["dark"]), len(boxes["light"]))
                for dark, light in zip(boxes["dark"], boxes["light"]):
                    for a, b in zip(dark, light):
                        self.assertLessEqual(abs(a - b), 0.5, f"{width}/{lang}: {dark} != {light}")
        self.page.evaluate("setLang('en')")
        expect(self.page.locator("#mnRoot .mn-chip")).to_have_text("Confirm In Game")
        expect(self.page.locator("#mnRoot .mn-ice-hours").locator("xpath=..").locator("dt")).to_have_text("Estimated Time")


if __name__ == "__main__":
    unittest.main()
