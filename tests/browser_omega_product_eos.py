"""Canonical candidate UI from actual build, without live network or publishing."""
import json
import math
import os
from pathlib import Path
import unittest
from playwright.sync_api import sync_playwright, expect
from omega_build import chromium_options, omega_page, reference as omega_reference

ROOT = Path(__file__).resolve().parents[1]
# Build: --omega-local, see tests/omega_build.py. EOS/pyfa references: local .qa-previews data.
REFERENCE = "omega-pyfa-2701/reference-increment-rebuilt/reference.json"


class CanonicalOmega(unittest.TestCase):
    def test_t03_staged_upgrade_and_profile_recovery(self):
        """Gas starter rate uses archived EOS; cash delta tests a synthetic explicit quote."""
        archive=omega_reference('omega-legacy-reference/t1-02/reference.json')
        rows=json.loads(archive.read_text(encoding='utf8'))['results']
        starter=next(r for r in rows if r['variant']=='covetor-gas-t1' and r['profile']=='minimum')
        self.assertTrue(starter['usable'])
        with sync_playwright() as playwright:
            options=chromium_options()
            with playwright.chromium.launch(**options) as browser:
                page=browser.new_page(viewport={'width':1440,'height':980})
                errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
                page.route('https://**/*',lambda route:route.abort())
                # Capture what Copy writes without touching the host clipboard.
                page.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__copiedOmega=text;}}})")
                page.goto(omega_page().as_uri(),wait_until='domcontentloaded')
                page.locator('#mmTabMining').click()
                page.locator('[data-guide-view="omega"]').click()
                scope=page.locator('[data-omega-product="candidate"]')
                result=scope.locator('#omega-product-panel-results')
                def field(key):return scope.locator(f'[data-omega-candidate-field="{key}"]')
                def fill(key,value):field(key).fill(str(value));field(key).press('Tab')
                def library():return page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1'))")
                field('variant').select_option('gas-tech-ii')
                field('profile').select_option('custom')
                title=scope.get_by_text('Habilidades individuales del minero',exact=True)
                title.click()
                custom=title.locator('..')
                for requirement in starter['requirements']:
                    custom.locator('label').filter(has=page.get_by_text(requirement['name'],exact=True)).locator('select').select_option(str(requirement['level']))
                title.click()
                field('priceMode').select_option('manual')
                field('horizon').select_option('12')
                for key,value in {'accounts':2,'manualPrice':100,'plexPrice':1000,'investment':1000,'taxPct':0,'brokerPct':0}.items():fill(key,value)
                field('train').select_option('true')
                field('starter').select_option('true')
                expect(result).to_have_attribute('data-status','invalid-timeline')
                self.assertIsNone(result.get_attribute('data-balance'))
                self.assertAlmostEqual(float(result.get_attribute('data-received-per-hour')),starter['received_m3_h']*2,places=7)
                fill('upgradeInvestment',0)
                expect(result).to_have_attribute('data-status','ok')
                no_upgrade_cost=float(result.get_attribute('data-balance'))
                fill('upgradeInvestment',1234)
                expect(result).to_have_attribute('data-status','ok')
                self.assertEqual(float(result.get_attribute('data-balance')),no_upgrade_cost-2*1234)
                scope.locator('input[placeholder]').first.fill('T03 staged fixture')
                scope.get_by_role('button',name='Guardar nuevo').click()
                saved=library()['scenarios'][0]
                self.assertEqual(saved['settings']['starter'],True)
                self.assertEqual(saved['settings']['upgradeInvestment'],1234)
                self.assertEqual(saved['evidence']['summary']['metrics']['upgradeInvestmentISK'],2468)
                scope.locator('#omega-product-tab-action').click()
                action=scope.locator('#omega-product-panel-action')
                action.get_by_text('miner',exact=True).click()
                expect(action.get_by_text('Fitting inicial financiado',exact=False)).to_contain_text('Covetor')
                expect(action.get_by_text('Mejora al desbloquear fitting',exact=False)).to_contain_text('Hulk')
                plan=action.locator('pre.omega-product-plan').inner_text()
                self.assertIn('Exhumers I',plan)
                action.get_by_role('button',name='Copiar plan').click()
                page.wait_for_function('window.__copiedOmega !== undefined')
                self.assertEqual(page.evaluate('window.__copiedOmega'),plan)
                scope.locator('#omega-product-tab-scenario').click()
                # Restore a manually saved miner after choosing an incompatible skill profile.
                scope.get_by_text('Mis personajes',exact=True).click()
                scope.get_by_role('textbox',name='Nombre del personaje').fill('T03 starter skills')
                scope.get_by_role('button',name='Guardar perfil actual').click()
                saved_profile=next(p for p in library()['profiles'] if p['name']=='T03 starter skills')
                self.assertEqual({str(r['id']):r['level'] for r in starter['requirements']},
                                 {str(r['id']):saved_profile['skills'][str(r['id'])] for r in starter['requirements']})
                field('profile').select_option('All 5')
                target_reference=json.loads(omega_reference(REFERENCE).read_text(encoding='utf8'))['fits']
                trained=next(r for r in target_reference if r['variant']=='gas-tech-ii' and r['profile']=='All 5'
                             and not r['support'] and not r['implant'] and not r['skill_overrides'] and r['eligible_skills'])
                target_rate=sum(m['yield_m3_s'] for m in trained['modules'])*3600
                self.assertAlmostEqual(float(result.get_attribute('data-received-per-hour')),target_rate*2,places=7)
                trained_balance=float(result.get_attribute('data-balance'))
                fill('upgradeInvestment',0)
                self.assertEqual(float(result.get_attribute('data-balance')),trained_balance)
                fill('upgradeInvestment',1234)
                scope.get_by_role('combobox',name='Perfil guardado').select_option(saved_profile['id'])
                scope.get_by_role('button',name='Usar perfil seleccionado').click()
                self.assertAlmostEqual(float(result.get_attribute('data-received-per-hour')),starter['received_m3_h']*2,places=7)
                self.assertEqual(float(result.get_attribute('data-balance')),saved['evidence']['summary']['metrics']['horizonProfitISK'])
                page.reload(wait_until='domcontentloaded')
                page.locator('#mmTabMining').click();page.locator('[data-guide-view="omega"]').click()
                expect(field('starter')).to_have_value('true')
                expect(field('upgradeInvestment')).to_have_value('1234')
                self.assertEqual(float(result.get_attribute('data-balance')),saved['evidence']['summary']['metrics']['horizonProfitISK'])
                self.assertEqual(errors,[])

    def test_e03_explicit_refinery_profile_and_manual_override(self):
        """Refinery uses synthetic market quotes; yield/rate assertions use fixed arithmetic and EOS."""
        reference=json.loads(omega_reference(REFERENCE).read_text(encoding='utf8'))['fits']
        fit=next(r for r in reference if r['variant']=='ice-basic' and r['profile']=='All 5' and not r['support']
                 and not r['implant'] and not r['skill_overrides'] and not r['deploy'] and r['eligible_skills'])
        rate=sum(m['yield_m3_s'] for m in fit['modules'])*3600
        refine_source=(ROOT/'src/refine.js').read_text(encoding='utf8')
        recipes=json.JSONDecoder().raw_decode(refine_source[refine_source.index('const REFINE=')+len('const REFINE='):])[0]
        with sync_playwright() as playwright:
            options=chromium_options()
            with playwright.chromium.launch(**options) as browser:
                page=browser.new_page(viewport={'width':1440,'height':980})
                errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
                page.route('https://**/*',lambda route:route.abort())
                # D12 (step 03d): complete Jita book = positive order_id + Last-Modified.
                page.route('**/markets/10000002/orders/**',lambda route:route.fulfill(status=200,
                    content_type='application/json',headers={'X-Pages':'1','Last-Modified':'Wed, 25 Nov 2026 12:00:00 GMT'},body=json.dumps([
                         {'order_id':1,'location_id':60003760,'volume_remain':100000000,'is_buy_order':True,'price':120,'min_volume':1},
                         {'order_id':2,'location_id':60003760,'volume_remain':100000000,'is_buy_order':False,'price':130,'min_volume':1}])))
                page.goto(omega_page().as_uri(),wait_until='domcontentloaded')
                page.locator('#mmTabMining').click();page.locator('[data-guide-view="omega"]').click()
                scope=page.locator('[data-omega-product="candidate"]')
                result=scope.locator('#omega-product-panel-results')
                def field(key):return scope.locator(f'[data-omega-candidate-field="{key}"]')
                def fill(key,value):field(key).fill(str(value));field(key).press('Tab')
                field('variant').select_option('ice-basic')
                field('profile').select_option('All 5')
                field('format').select_option('raw')
                material=field('materialId').locator('option:checked').inner_text()
                recipe=recipes[material]
                self.assertEqual(recipe['cat'],'ice')
                for key,value in {'plexPrice':1000,'investment':1000,'taxPct':0,'brokerPct':0,'refineryFeePct':1}.items():fill(key,value)
                field('refineryProfileMode').select_option('manual-profile')
                scope.get_by_text('Perfil de reprocesamiento',exact=True).click()
                field('refineryRig').select_option('t2')
                field('refinerySec').select_option('null')
                field('refineryStruct').select_option('tatara')
                scope.get_by_role('button',name='Actualizar cotización').click()
                expect(result).to_have_attribute('data-status','ok')
                self.assertAlmostEqual(float(result.get_attribute('data-received-per-hour')),rate,places=7)
                quantity=math.floor(rate*28*3/1000)
                batches=quantity//recipe['batch']
                def verify(label,yield_percent):
                    expected_amount=sum(math.floor(batches*amount*yield_percent/100+1e-9) for amount in recipe['out'].values())
                    expected=expected_amount*(120-130*.01)-500*1000-1000
                    scope.locator('input[placeholder]').first.fill(label)
                    scope.get_by_role('button',name='Guardar nuevo').click()
                    saved=page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1')).scenarios.at(-1)")
                    self.assertAlmostEqual(saved['evidence']['costs']['refineryYieldPct'],yield_percent,places=9)
                    text=result.locator('.omega-product-metric').filter(has_text='Reproceso').locator('strong').inner_text()
                    expected_text=page.evaluate("n=>new Intl.NumberFormat(document.documentElement.lang || 'es',{maximumFractionDigits:2}).format(n)",expected)
                    self.assertEqual(text,expected_text)
                verify('E03 0',53*1.12*1.055)
                for key in ('refineryR','refineryRe','refineryOp'):field(key).select_option('4')
                verify('E03 IV',53*1.12*1.055*1.12*1.08*1.08)
                for key in ('refineryR','refineryRe','refineryOp'):field(key).select_option('5')
                field('refineryImplant').select_option('0.04')
                verify('E03 V + implant',53*1.12*1.055*1.15*1.10*1.10*1.04)
                fill('refineryYieldPct',75)
                verify('E03 manual override',75)
                page.reload(wait_until='domcontentloaded')
                page.locator('#mmTabMining').click();page.locator('[data-guide-view="omega"]').click()
                expect(field('refineryYieldPct')).to_have_value('75')
                expect(field('refineryProfileMode')).to_have_value('manual-profile')
                self.assertEqual(errors,[])

    def test_moon_reference_compression_and_refinery(self):
        """Requires catalogued Moon Hulk T1. No live pricing or mocked extraction."""
        archive=omega_reference('omega-legacy-reference/moon-t1-02/reference.json')
        rows=json.loads(archive.read_text(encoding='utf8'))['results']
        reference=next(r for r in rows if r['variant']=='hulk-moon-t1' and r['profile']=='All 5')
        self.assertTrue(reference['usable'])
        module_rate=sum(m['yield_m3_s'] for m in reference['modules'] if m['name']=='Strip Miner I')*3600
        drone_rate=sum(d['active']*d['yield_m3_s'] for d in reference['drones'])*3600
        self.assertAlmostEqual(module_rate+drone_rate,reference['received_m3_h'],places=7)
        source=(ROOT/'src/mining_data.js').read_text(encoding='utf8')
        materials=json.JSONDecoder().raw_decode(source[source.index('const MINE=')+len('const MINE='):])[0]['mats']
        rarity=lambda material:int(material['grp'].split('R')[-1].rstrip(')'))
        moon=sorted((m for m in materials if m['cat']=='moon'),key=lambda m:(-rarity(m),m['n']))
        monazite=next(m for m in moon if m['n']=='Monazite')
        self.assertEqual(monazite['vol'],10)
        refine_source=(ROOT/'src/refine.js').read_text(encoding='utf8')
        recipes=json.JSONDecoder().raw_decode(refine_source[refine_source.index('const REFINE=')+len('const REFINE='):])[0]
        recipe=recipes['Monazite']
        self.assertEqual(recipe['cat'],'moon')
        with sync_playwright() as playwright:
            options=chromium_options()
            with playwright.chromium.launch(**options) as browser:
                page=browser.new_page(viewport={'width':1440,'height':980})
                errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
                page.route('https://**/*',lambda route:route.abort())
                # D12 (step 03d): complete Jita book = positive order_id + Last-Modified.
                page.route('**/markets/10000002/orders/**',lambda route:route.fulfill(status=200,
                    content_type='application/json',headers={'X-Pages':'1','Last-Modified':'Wed, 25 Nov 2026 12:00:00 GMT'},body=json.dumps([
                         {'order_id':1,'location_id':60003760,'volume_remain':100000000,'is_buy_order':True,'price':120,'min_volume':1},
                         {'order_id':2,'location_id':60003760,'volume_remain':100000000,'is_buy_order':False,'price':130,'min_volume':1}])))
                page.goto(omega_page().as_uri(),wait_until='domcontentloaded')
                page.locator('#mmTabMining').click();page.locator('[data-guide-view="omega"]').click()
                scope=page.locator('[data-omega-product="candidate"]')
                result=scope.locator('#omega-product-panel-results')
                def field(key):return scope.locator(f'[data-omega-candidate-field="{key}"]')
                def fill(key,value):field(key).fill(str(value));field(key).press('Tab')
                def save(name):
                    scope.locator('input[placeholder]').first.fill(name)
                    scope.get_by_role('button',name='Guardar nuevo').click()
                    return page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1')).scenarios.at(-1)")
                def refined_metric(expected):
                    text=result.locator('.omega-product-metric').filter(has_text='Reproceso').locator('strong').inner_text()
                    formatted=page.evaluate("n=>new Intl.NumberFormat(document.documentElement.lang || 'es',{maximumFractionDigits:2}).format(n)",expected)
                    self.assertEqual(text,formatted)
                # Explicit failure if this test is mistakenly run against a pre-Moon build.
                expect(field('variant').locator('option[value="moon-legacy-hulk-t1"]')).to_have_count(1)
                field('variant').select_option('moon-legacy-hulk-t1')
                field('profile').select_option('All 5')
                expect(field('materialId').locator('option')).to_have_text([m['n'] for m in moon])
                field('materialId').select_option(str(monazite['id']))
                field('deploy').select_option('false')
                self.assertAlmostEqual(float(result.get_attribute('data-received-per-hour')),module_rate,places=7)
                field('deploy').select_option('true')
                self.assertAlmostEqual(float(result.get_attribute('data-received-per-hour')),reference['received_m3_h'],places=7)
                self.assertEqual(float(result.get_attribute('data-residue-per-hour')),0)
                for key,value in {'plexPrice':1000,'investment':1000,'taxPct':0,'brokerPct':0,'refineryFeePct':1}.items():fill(key,value)
                field('refineryProfileMode').select_option('manual-profile')
                scope.get_by_text('Perfil de reprocesamiento',exact=True).click()
                for key in ('refineryR','refineryRe','refineryOp'):field(key).select_option('4')
                field('refineryRig').select_option('t2');field('refinerySec').select_option('null')
                field('refineryStruct').select_option('tatara');field('refineryImplant').select_option('0.04')
                yield_percent=53*1.12*1.055*1.12*1.08*1.08*1.04
                quantity=math.floor(reference['received_m3_h']*28*3/10)
                batches=quantity//recipe['batch']
                recovered=sum(math.floor(batches*amount*yield_percent/100+1e-9) for amount in recipe['out'].values())
                gross=quantity*120
                expected_direct=gross-500*1000-1000
                expected_refined=recovered*(120-130*.01)-500*1000-1000
                saved_by_format={}
                for format_,price_id in (('raw',monazite['id']),('compressed',monazite['cid'])):
                    field('format').select_option(format_)
                    scope.get_by_role('button',name='Actualizar cotización').click()
                    expect(result).to_have_attribute('data-status','ok')
                    self.assertEqual(float(result.get_attribute('data-balance')),expected_direct)
                    refined_metric(expected_refined)
                    saved=save('Moon '+format_)
                    self.assertEqual(saved['evidence']['summary']['metrics']['proceedsISK'],gross)
                    self.assertAlmostEqual(saved['evidence']['costs']['refineryYieldPct'],yield_percent,places=9)
                    self.assertIn(str(price_id),saved['evidence']['snapshot']['quotes'])
                    saved_by_format[format_]=saved
                # Quantity remains 1:1; only freight cargo volume falls from 10 to 0.1 m³ per unit.
                # Independent one-material packing arithmetic, based on the documented per-contract rounding.
                field('courier').select_option('true')
                costs=saved_by_format['compressed']['evidence']['costs']
                def freight(unit_volume):
                    units_per_contract=math.floor(costs['maxVol']/unit_volume+1e-9)
                    left=quantity;total=0
                    while left:
                        units=min(left,units_per_contract)
                        volume=math.ceil(units*unit_volume)
                        collateral=math.ceil(units*130)
                        raw=costs['base']+volume*costs['perM3']+collateral*costs['collPct']
                        total+=math.ceil(raw/1000000)*1000000
                        left-=units
                    return total
                for format_,volume in (('raw',10),('compressed',.1)):
                    field('format').select_option(format_)
                    scope.get_by_role('button',name='Actualizar cotización').click()
                    expect(result).to_have_attribute('data-status','ok')
                    self.assertEqual(float(result.get_attribute('data-balance')),expected_direct-freight(volume))
                self.assertGreater(freight(10),freight(.1))
                field('courier').select_option('false')
                fill('accounts',2);field('support').select_option('rorqual-r2')
                field('security').select_option('highsec')
                expect(result).to_have_attribute('data-status','unavailable')
                expect(result).to_have_attribute('data-reason','support-security')
                expect(result.get_by_text('La Rorqual no puede operar en Highsec. Escoge otra nave de apoyo o zona.',exact=True)).to_be_attached()
                self.assertIsNone(result.get_attribute('data-received-per-hour'))
                self.assertIsNone(result.get_attribute('data-balance'))
                self.assertEqual(errors,[])

    def test_projection_and_saved_evidence(self):
        with sync_playwright() as playwright:
            options=chromium_options()
            with playwright.chromium.launch(**options) as browser:
                page=browser.new_page(viewport={"width":1440,"height":980})
                errors=[];page.on("pageerror",lambda error:errors.append(str(error)))
                page.route("https://**/*",lambda route:route.abort())
                page.goto(omega_page().as_uri(),wait_until="domcontentloaded")
                page.locator("#mmTabMining").click()
                page.locator('[data-guide-view="omega"]').click()
                scope=page.locator('[data-omega-product="candidate"]')
                result=scope.locator('#omega-product-panel-results')
                def field(key):return scope.locator(f'[data-omega-candidate-field="{key}"]')
                field("priceMode").select_option("manual")
                for key,value in {"accounts":"5","manualPrice":"100","plexPrice":"1000","investment":"1000","taxPct":"0","brokerPct":"0"}.items():
                    field(key).fill(value);field(key).press("Tab")
                expect(result).to_have_attribute("data-status","ok")
                base=float(result.get_attribute("data-balance"))
                rate=float(result.get_attribute("data-received-per-hour"))/5
                scope.locator('input[placeholder]').first.fill("Base five")
                scope.get_by_role("button",name="Guardar nuevo").click()
                scope.locator('#omega-product-tab-results').click()
                def projection(key):return scope.locator(f'[data-omega-projection="{key}"]')
                projection("cost").fill("200");projection("cost").press("Tab")
                for value in ("25","100"):
                    projection("count").fill(value);projection("count").press("Tab")
                    expect(result).to_have_attribute("data-projected-accounts",value)
                    accounts=int(value)
                    expected=math.floor(rate*accounts*28*3/10)*100-accounts*500*1000-(1000+(accounts-5)*200)
                    self.assertEqual(float(result.get_attribute("data-projected-balance")),expected)
                projection("count").fill("101");projection("count").press("Tab")
                expect(scope.get_by_text("La proyección requiere cuentas enteras entre el total actual y 100.")).to_be_visible()
                expect(result).to_have_attribute("data-projected-accounts","100")
                projection("count").fill("5");projection("count").press("Tab")
                self.assertIsNone(result.get_attribute("data-projected-balance"))
                self.assertEqual(float(result.get_attribute("data-balance")),base)
                projection("count").fill("25");projection("count").press("Tab")
                scope.get_by_role("button",name="Guardar proyección como escenario").click()
                stored=page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1'))")
                self.assertEqual([x["settings"]["accounts"] for x in stored["scenarios"]],[5,25])
                self.assertEqual(stored["scenarios"][0]["evidence"]["summary"]["metrics"]["horizonProfitISK"],base)
                delta=stored["scenarios"][1]["evidence"]["summary"]["metrics"]["horizonProfitISK"]-base
                scope.locator('#omega-product-tab-compare').click()
                comparison=scope.locator('#omega-product-panel-compare')
                comparison.locator("select").nth(0).select_option(stored["scenarios"][0]["id"])
                comparison.locator("select").nth(1).select_option(stored["scenarios"][1]["id"])
                self.assertEqual(float(comparison.get_attribute("data-delta-balance")),delta)
                comparison.locator("select").nth(2).select_option("common")
                self.assertEqual(float(comparison.get_attribute("data-delta-balance")),delta)
                expect(comparison).to_have_attribute("data-snapshot-relation","same")
                scope.locator('#omega-product-tab-scenario').click()
                scope.get_by_text("Mis personajes",exact=True).click()
                scope.get_by_role("textbox",name="Nombre del personaje").fill("Manual profile")
                scope.get_by_role("button",name="Guardar perfil actual").click()
                self.assertTrue(page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1')).profiles.some(p=>p.name==='Manual profile')"))
                scope.get_by_text("Mis fittings",exact=True).click()
                scope.get_by_role("textbox",name="Nombre del fitting").fill("Original reference")
                original="[Hulk, Example]\nGas Cloud Harvester II\nGas Cloud Harvester II"
                scope.get_by_role("textbox",name="EFT").fill(original)
                scope.get_by_role("button",name="Guardar EFT como referencia").click()
                page.wait_for_function("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1')).fittings.some(f=>f.name==='Original reference')")
                self.assertEqual(page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1')).fittings.find(f=>f.name==='Original reference').eft"),original)
                self.assertEqual(errors,[])

    def test_candidate_route(self):
        rows = json.loads(omega_reference(REFERENCE).read_text(encoding="utf8"))["fits"]
        selected = next(row for row in rows if row["variant"] == "gas-tech-ii" and
                        row["profile"] == "All 5" and not row["support"] and not row["implant"] and
                        not row["skill_overrides"] and row["eligible_skills"])
        expected = sum(module["yield_m3_s"] for module in selected["modules"]) * 3600
        with sync_playwright() as playwright:
            options = chromium_options()
            with playwright.chromium.launch(**options) as browser:
                page = browser.new_page(viewport={"width": 1440, "height": 980})
                errors=[];page.on("pageerror",lambda error:errors.append(str(error)))
                page.route("https://**/*", lambda route: route.abort())
                page.goto(omega_page().as_uri(), wait_until="domcontentloaded")
                page.locator("#mmTabMining").click()
                page.locator('[data-guide-view="omega"]').click()
                scope = page.locator('[data-omega-product="candidate"]')
                expect(scope).to_be_visible()
                expect(page.locator('.omega-candidate-heading')).to_have_text("PLAN OMEGA")
                result = scope.locator('#omega-product-panel-results')
                expect(result).to_have_attribute("data-status", "valuation-unavailable")
                self.assertTrue(math.isclose(float(result.get_attribute("data-received-per-hour")), expected, abs_tol=1e-8, rel_tol=0))
                def field(key):
                    return scope.locator(f'[data-omega-candidate-field="{key}"]')
                field("priceMode").select_option("manual")
                for key, value in {"manualPrice":"100", "plexPrice":"1000", "investment":"1000", "taxPct":"0", "brokerPct":"0"}.items():
                    field(key).fill(value)
                    field(key).press("Tab")
                expect(result).to_have_attribute("data-status", "ok")
                expected_balance=math.floor(expected*28*3/10)*100-500*1000-1000
                self.assertEqual(float(result.get_attribute("data-balance")),expected_balance)
                field("accounts").fill("2")
                field("accounts").press("Tab")
                scope.get_by_text("Grupos mineros adicionales",exact=True).click()
                scope.get_by_role("button",name="Añadir grupo").click()
                expect(result).to_have_attribute("data-status","ok")
                self.assertTrue(math.isclose(float(result.get_attribute("data-received-per-hour")),expected*2,abs_tol=1e-8,rel_tol=0))
                scope.get_by_role("button",name="Quitar grupo").click()
                field("accounts").fill("1")
                field("accounts").press("Tab")
                scope.get_by_text("Grupos mineros adicionales",exact=True).click()
                scope.locator('input[placeholder]').first.fill("OQS Test scenario")
                scope.get_by_role("button",name="Guardar nuevo").click()
                self.assertEqual(page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1')).scenarios.length"),1)
                self.assertEqual(page.evaluate("JSON.parse(localStorage.getItem('marketMoves.omegaLibrary.v1')).scenarios[0].evidence.summary.metrics.horizonProfitISK"),expected_balance)
                scope.locator('#omega-product-tab-results').click()
                expect(result).to_be_visible()
                page.reload(wait_until="domcontentloaded")
                page.locator("#mmTabMining").click()
                page.locator('[data-guide-view="omega"]').click()
                expect(field("manualPrice")).to_have_value("100")
                expect(result).to_have_attribute("data-status", "ok")
                field("support").select_option("orca")
                field("accounts").fill("2")
                field("accounts").press("Tab")
                field("boosterProfile").select_option("All 0")
                expect(result).to_have_attribute("data-status", "unavailable")
                self.assertIsNone(result.get_attribute("data-received-per-hour"))
                field("boosterProfile").select_option("All 5")
                expect(result).to_have_attribute("data-status", "ok")
                # Existing EOS matrix, not a new reference run: restore empty commercial fields.
                field("priceMode").select_option("buy")
                for row in rows:
                    if not row["variant"].startswith(("gas-", "ice-")):
                        continue
                    choices={"variant":row["variant"],"profile":"minimum" if len(row["skill_overrides"])==20 else
                             "mixed" if row["skill_overrides"] else row["profile"],"support":row["support"] or "",
                             "core":"true" if row["core_active"] else "false","mindlink":row["mindlink"] or "",
                             "implant":row["implant"] or "","deploy":"true" if row["deploy"] else "false",
                             "charges":"preservation" if "Mining Equipment Preservation Charge" in (row["charges"] or []) else "range"}
                    for key,value in choices.items():
                        if field(key).is_visible():
                            field(key).select_option(value)
                    field("accounts").fill("2" if row["support"] else "1")
                    field("accounts").press("Tab")
                    if not row["eligible_skills"]:
                        expect(result).to_have_attribute("data-status","unavailable")
                        self.assertIsNone(result.get_attribute("data-received-per-hour"))
                    else:
                        expect(result).to_have_attribute("data-status","valuation-unavailable")
                        yield_ = sum(m["yield_m3_s"] for m in row["modules"]) + sum(d["active"]*d["yield_m3_s"] for d in row["drones"])
                        self.assertTrue(math.isclose(float(result.get_attribute("data-received-per-hour")),yield_*3600,rel_tol=0,abs_tol=1e-8),str(choices))
                        residue = sum(m["drain_m3_s"]-m["yield_m3_s"]/(1+m["critical_chance"]*m["critical_bonus"])
                                      for m in row["modules"] if m["yield_m3_s"]>0)
                        residue += sum(d["active"]*(d["drain_m3_s"]-d["yield_m3_s"]) for d in row["drones"])
                        self.assertTrue(math.isclose(float(result.get_attribute("data-residue-per-hour")),residue*3600,rel_tol=0,abs_tol=1e-8),str(choices))
                scope.locator('#omega-product-tab-scenario').click()
                field("variant").select_option("gas-tech-ii")
                field("support").select_option("")
                field("implant").select_option("")
                field("accounts").fill("1")
                field("accounts").press("Tab")
                field("profile").select_option("All 4")
                field("train").select_option("true")
                expect(result).to_have_attribute("data-status","valuation-unavailable")
                scope.locator('#omega-product-tab-action').click()
                expect(scope.locator('#omega-product-panel-action')).to_be_visible()
                expect(scope.locator('#omega-product-panel-action details')).to_have_count(1)
                scope.locator('#omega-product-panel-action summary').click()
                expect(scope.locator('#omega-product-panel-action details p').first).to_be_visible()
                # Theme/viewport geometry and evidence for the candidate (not LIVE).
                out=ROOT / ".qa-previews" / ("oqs-candidate-visual-" + omega_page().stem)
                out.mkdir(exist_ok=True)
                for theme in ("dark","light"):
                    page.evaluate("(light)=>document.documentElement.classList.toggle('light',light)",theme=="light")
                    for width in (390,630,768,980,1440):
                        page.set_viewport_size({"width":width,"height":980})
                        for tab in ("scenario","results","action","compare"):
                            scope.locator(f'#omega-product-tab-{tab}').click()
                            panel=scope.locator(f'#omega-product-panel-{tab}')
                            expect(panel).to_be_visible()
                            self.assertTrue(panel.evaluate("(el)=>el.scrollWidth<=el.clientWidth+2"),str((theme,width,tab)))
                            if width==1440:
                                scope.screenshot(path=str(out/f"{theme}-{tab}.png"),animations="disabled")
                scope.locator('#omega-product-tab-scenario').click()
                field("train").select_option("false")
                field("profile").select_option("All 5")
                field("priceMode").select_option("buy")
                # Recorded-shaped market fixture, not live ESI.
                # D12 (step 03d): complete Jita book = positive order_id + Last-Modified.
                page.route("**/markets/10000002/orders/**",lambda route:route.fulfill(
                    status=200,content_type="application/json",headers={"X-Pages":"1","Last-Modified":"Wed, 25 Nov 2026 12:00:00 GMT"},
                    body=json.dumps([{"order_id":1,"location_id":60003760,"volume_remain":100000000,"is_buy_order":True,"price":120,"min_volume":1},
                                     {"order_id":2,"location_id":60003760,"volume_remain":100000000,"is_buy_order":False,"price":130,"min_volume":1}])))
                scope.get_by_role("button",name="Actualizar cotización").click()
                expect(result).to_have_attribute("data-status","ok")
                self.assertEqual(float(result.get_attribute("data-balance")),math.floor(expected*28*3/10)*120-500*1000-1000)
                field("market").select_option("Amarr")
                expect(result).to_have_attribute("data-status","valuation-unavailable")
                field("market").select_option("Jita")
                expect(result).to_have_attribute("data-status","ok")
                field("priceMode").select_option("buyback")
                field("buybackPct").fill("80")
                field("buybackPct").press("Tab")
                expect(result).to_have_attribute("data-status","ok")
                self.assertEqual(float(result.get_attribute("data-balance")),math.floor(expected*28*3/10)*96-500*1000-1000)
                field("priceMode").select_option("buy")
                for theme in ("dark","light"):
                    page.evaluate("(light)=>document.documentElement.classList.toggle('light',light)",theme=="light")
                    for tab in ("scenario","results","action","compare"):
                        scope.locator(f'#omega-product-tab-{tab}').click()
                        # The guide heading must keep only its accent word coloured;
                        # disclosures must be readable in both themes, not just geometrically valid.
                        colors=page.locator('.omega-candidate-heading').evaluate("el=>[...el.querySelectorAll('span')].map(s=>getComputedStyle(s).color)")
                        self.assertNotEqual(colors[0],colors[1],(theme,tab))
                        summary_colors=scope.locator(f'#omega-product-panel-{tab} details').evaluate_all("""els=>els.filter(e=>e.getClientRects().length).map(e=>{
                            const avg=c=>{const p=c.match(/[\\d.]+/g).slice(0,3).map(Number);return p.reduce((a,b)=>a+b,0)/3};
                            return [avg(getComputedStyle(e).backgroundColor),avg(getComputedStyle(e.querySelector('summary')).color)]})""")
                        for bg,fg in summary_colors:
                            self.assertTrue(bg>160 and fg<130 if theme=='light' else bg<160 and fg>130,(theme,tab,bg,fg))
                        scope.screenshot(path=str(out/f"es-{theme}-{tab}.png"),animations="disabled")
                        if tab in ("scenario","results"):
                            page.screenshot(path=str(out/f"full-es-{theme}-{tab}.png"),full_page=True,animations="disabled")
                scope.locator('#omega-product-tab-results').click()
                for title in ("Desglose por grupo y costes","Ranking de materiales compatibles","Distribución avanzada"):
                    scope.get_by_text(title,exact=True).click()
                for theme in ("dark","light"):
                    page.evaluate("(light)=>document.documentElement.classList.toggle('light',light)",theme=="light")
                    for width in (390,630,768,980,1440):
                        page.set_viewport_size({"width":width,"height":980})
                        self.assertTrue(result.evaluate("(el)=>el.scrollWidth<=el.clientWidth+2"),str(("open",theme,width)))
                    scope.screenshot(path=str(out/f"es-{theme}-results-open.png"),animations="disabled")
                page.evaluate("setLang('en')")
                expect(scope.locator('#omega-product-tab-results')).to_have_text("Results")
                draft_notice=scope.locator('#omega-product-panel-scenario p[role="status"][data-i18n="omega.product.draft.saved"]')
                expect(draft_notice).to_have_text("Draft saved")
                expect(page.locator('.omega-candidate-heading')).to_have_text("OMEGA PLAN")
                expect(scope.locator('p').first).to_have_text("Local candidate · validation pending. Configure an operation without changing your previous plan.")
                for theme in ("dark","light"):
                    page.evaluate("(light)=>document.documentElement.classList.toggle('light',light)",theme=="light")
                    for width in (390,630,768,980,1440):
                        page.set_viewport_size({"width":width,"height":980})
                        for tab in ("scenario","results","action","compare"):
                            scope.locator(f'#omega-product-tab-{tab}').click()
                            panel=scope.locator(f'#omega-product-panel-{tab}')
                            self.assertTrue(panel.evaluate("(el)=>el.scrollWidth<=el.clientWidth+2"),str(("en",theme,width,tab)))
                            if width==1440:scope.screenshot(path=str(out/f"en-{theme}-{tab}.png"),animations="disabled")
                page.evaluate("setLang('es')")
                expect(scope.locator('#omega-product-tab-results')).to_have_text("Resultados")
                expect(draft_notice).to_have_text("Borrador guardado")
                expect(page.locator('.omega-candidate-heading')).to_have_text("PLAN OMEGA")
                first=scope.locator('#omega-product-tab-scenario')
                first.click();first.press("ArrowRight")
                expect(first).to_have_attribute("aria-selected","true")
                second=scope.locator('#omega-product-tab-results')
                expect(second).to_be_focused();second.press("Enter")
                expect(second).to_have_attribute("aria-selected","true")
                first.click()
                field("profile").select_option("custom")
                field("accounts").fill("2");field("accounts").press("Tab")
                field("support").select_option("orca");field("boosterProfile").select_option("custom")
                field("sellerMode").select_option("auto")
                for title in ("Habilidades individuales del minero","Habilidades individuales del booster",
                              "Grupos mineros adicionales","Mis personajes","Mis fittings","Tasas por vendedor"):
                    disclosure=scope.get_by_text(title,exact=True)
                    if not disclosure.evaluate("(el)=>el.parentElement.open"):disclosure.click()
                scenario_panel=scope.locator('#omega-product-panel-scenario')
                for theme in ("dark","light"):
                    page.evaluate("(light)=>document.documentElement.classList.toggle('light',light)",theme=="light")
                    for width in (390,630,768,980,1440):
                        page.set_viewport_size({"width":width,"height":980})
                        self.assertTrue(scenario_panel.evaluate("(el)=>el.scrollWidth<=el.clientWidth+2"),str(("scenario-open",theme,width)))
                    scope.screenshot(path=str(out/f"es-{theme}-scenario-open.png"),animations="disabled")
                self.assertEqual(errors,[])


if __name__ == "__main__":
    unittest.main()
