"""Production inventory and market integration with mocked SSO/ESI."""
import base64
import json
from urllib.parse import parse_qs, urlparse

import browser_production205 as base
PROFILE='#fp-industry-profile'
# FB-PLAN-03: «Sistema · Instalación · Producir aquí» left the profile for «Tu lote».
SITE='#fp-plan .fp-site'

ROOT=base.ROOT
OUT=ROOT/'.qa-audit/production-materials-header-r6'
ASSETS='esi-assets.read_assets.v1'
STRUCTURES='esi-universe.read_structures.v1'
SKILLS='esi-skills.read_skills.v1'

# ESI-ACC-001: refreshed tokens must carry the record's identity, this app's audience, EVE's issuer and a future expiry.
def token(scopes):
 enc=lambda v:base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
 return enc({'alg':'RS256','kid':'fixture'})+'.'+enc({'scp':scopes,'sub':'CHARACTER:EVE:90000001','aud':['114bbd2659384151ac3b0096f183dd3b','EVE Online'],
  'iss':'https://login.eveonline.com','exp':int(__import__('time').time())+86400,'name':'Fixture pilot'})+'.signature'

def asset(id,type,qty,loc=60003760,flag='Hangar',kind='station'):
 return dict(item_id=id,type_id=type,quantity=qty,location_id=loc,location_type=kind,location_flag=flag,is_singleton=False)

class InventoryTests(base.unittest.TestCase):
 setUpClass=classmethod(base.ProductionTests.setUpClass.__func__)
 tearDownClass=classmethod(base.ProductionTests.tearDownClass.__func__)
 tearDown=base.ProductionTests.tearDown
 route=base.ProductionTests.route
 show=base.ProductionTests.show
 release=base.ProductionTests.release
 set_pref=base.ProductionTests.set_pref
 wait_system=base.ProductionTests.wait_system
 output_text=base.ProductionTests.output_text
 open_profile=base.ProductionTests.open_profile
 set_theme_lang=base.ProductionTests.set_theme_lang
 force_profile_width=base.ProductionTests.force_profile_width
 check_profile=base.ProductionTests.check_profile
 check_state=base.ProductionTests.check_state
 run_state=base.ProductionTests.run_state
 check_rig_icons=base.ProductionTests.check_rig_icons
 icon_route=base.ProductionTests.icon_route
 contrast=base.ProductionTests.contrast

 def setUp(self):
  base.ProductionTests.setUp(self)
  self.index_calls=0
  OUT.mkdir(parents=True,exist_ok=True)
  self.asset_fail=False
  self.asset_calls=0
  self.records=[asset(100,44,3000),asset(101,9848,2500),asset(102,44,2000,60003761),asset(103,44,99000,60003762)]
  self.p.route('https://login.eveonline.com/v2/oauth/token',lambda r:r.fulfill(json={'access_token':self.token,'refresh_token':'fixture-refresh','expires_in':1200}))
  self.p.route('https://esi.evetech.net/**/characters/90000001/**',self.character)
  self.p.route('**/universe/ids/**',self.system_ids)
  self.p.route('**/universe/systems/30001234/**',lambda r:r.fulfill(json={'name':'HY-RWO','security_status':0}))
  for station,system in [(60003760,30000142),(60003761,30000142),(60003762,30001234)]:
   self.p.route(f'**/universe/stations/{station}/**',self.station_response(station,system))
  self.p.evaluate('''()=>localStorage.setItem('mm.eve.session.v1',JSON.stringify({id:90000001,name:'Fixture pilot',refresh:'fixture-refresh',client:'114bbd2659384151ac3b0096f183dd3b'}))''')
  self.login([SKILLS,ASSETS])

 def login(self,scopes):
  self.token=token(scopes)
  self.p.reload(wait_until='domcontentloaded')
  self.p.wait_for_function('hasAssets=>window.mmProductionInventoryAuth?.identity()?.assets===hasAssets',arg=ASSETS in scopes)
  self.show()
  self.p.evaluate('()=>{ProductionUI.state.install=100;ProductionUI.setTab("materials")}')

 def character(self,r):
  if '/assets/names/' in r.request.url:
   return r.fulfill(json=[{'item_id':id,'name':'Fixture materials crate'} for id in r.request.post_data_json])
  if '/assets/' in r.request.url:
   self.asset_calls+=1
   if self.asset_fail:return r.fulfill(status=403,json={'error':'fixture failure'})
   return r.fulfill(json=self.records,headers={'X-Pages':'1','Last-Modified':'Fri, 06 Nov 2026 10:00:00 GMT'})
  if '/skills/' in r.request.url:return r.fulfill(json={'skills':[]})
  return r.fulfill(json={})

 def system_ids(self,r):
  systems={'Jita':30000142,'HY-RWO':30001234}
  return r.fulfill(json={'systems':[{'name':name,'id':id} for name,id in systems.items() if name in r.request.post_data_json]})

 def station_response(self,station,system):
  return lambda route:route.fulfill(json={'name':'Fixture station '+str(station)+(' · Extremely long private structure name for layout verification' if station==60003761 else ''),'system_id':system})

 def wait_inventory(self):
  self.p.wait_for_function('()=>document.querySelector(".fp-source-panel").getAttribute("aria-busy")==="false"')
  self.p.wait_for_function('()=>!document.querySelector("[data-production-refresh]").disabled')

 def load(self,system='Jita'):
  self.wait_inventory()
  ids={'Jita':'30000142','HY-RWO':'30001234'}
  self.p.locator('#fp-materials [data-import-system]').select_option(ids[system])
  self.wait_inventory()

 # Materials purchase total for a buy order and for an immediate purchase (pending = None), as the removed Result table showed.
 def purchase_modes(self):return self.p.evaluate('()=>["buy","sell"].map(a=>{const m=ProductionUI.calculate({...ProductionUI.state,acquire:a,outbound:0});return m.priceComplete?m.purchases:null})')
 def row(self,id):
  return self.p.evaluate('id=>ProductionUI.calculate().rows.find(row=>row.id===id)',id)

 def test_selected_system_applies_all_materials_and_refreshes_quotes(self):
  self.assertTrue(self.p.locator('#fp-materials [data-import-system]').is_visible())
  self.wait_inventory()
  systems=self.p.locator('#fp-materials [data-import-system] option').all_text_contents()
  self.assertIn('Jita',systems)
  self.assertIn('HY-RWO',systems)
  before=self.asset_calls
  picker=self.p.locator('#fp-materials [data-import-system]')
  picker.click()
  option=picker.locator('option[value="30000142"]')
  self.assertTrue(option.evaluate('el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el}'))
  option.click()
  self.wait_inventory()
  self.assertEqual(self.asset_calls,before)
  self.assertEqual(self.row(44)['owned'],5000)
  station=self.p.locator('#fp-materials [data-import-station]')
  self.assertEqual(station.locator('option').evaluate_all('options=>options.map(option=>option.value)'),['','60003760','60003761'])
  station.select_option('60003761')
  self.wait_inventory()
  self.assertEqual(self.row(44)['owned'],2000)
  self.assertEqual(self.row(44)['cost'],104000)
  self.assertEqual(self.row(9848)['owned'],0)
  station.select_option('')
  self.wait_inventory()
  self.assertEqual(self.row(44)['owned'],5000)
  self.assertEqual(self.row(9848)['owned'],2500)
  self.assertEqual(self.row(3689)['owned'],0)
  self.assertEqual(self.row(44)['missing'],2200)
  self.assertEqual(self.row(44)['price'],20)
  self.assertEqual(self.row(44)['cost'],44000)
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().purchases'),36944000)
  self.assertEqual(self.p.locator('.fp-budget .fp-money').count(),1,'Materials shows the Buy Order total')
  # FB-CHECKLIST-01 removed the Result comparison table: the same two purchase estimates (order, immediate) are checked directly.
  self.assertTrue(all(v is not None for v in self.purchase_modes()),'Immediate is compared with the order')
  self.assertTrue(self.p.locator('.fp-budget-order .fp-copy').evaluate('e=>getComputedStyle(e).color!==getComputedStyle(e.closest(".fp-budget")).color'))
  self.assertTrue(self.p.locator('.fp-section-head [data-production-refresh]').is_visible())
  self.assertEqual(self.p.locator('#fp-materials [data-import-apply]').count(),0)
  self.assertEqual(self.p.locator('#fp-materials [data-import-fetch]').count(),0)
  self.p.locator('[data-material-toggle="44"]').click()
  sources=self.p.locator('#fp-detail-44 .fp-stock-sources')
  self.assertFalse(sources.evaluate('el=>el.open'))
  sources.locator('summary').click()
  self.assertIn('60003760',sources.inner_text())
  self.assertIn('60003761',sources.inner_text())
  self.assertNotIn('60003762',sources.inner_text())
  field=self.p.locator('[data-material="owned"][data-id="44"]')
  field.focus()
  field.press('Tab')
  self.assertEqual(field.input_value(),'5,000')
  field.fill('2 500')
  self.assertEqual(self.row(44)['owned'],2500)
  self.load('HY-RWO')
  self.assertEqual(self.p.locator('#fp-materials [data-import-station]').input_value(),'')
  self.assertEqual(self.row(44)['owned'],99000)
  self.assertEqual(self.row(9848)['owned'],0)

 def test_failure_and_logout_preserve_manual_stock(self):
  self.asset_fail=True
  self.login([SKILLS,ASSETS])
  self.p.evaluate('()=>{ProductionUI.state.owned[44]=123;ProductionUI.render()}')
  self.wait_inventory()
  self.assertEqual(self.p.locator('.fp-section-head [data-import-fetch]').inner_text(),self.p.evaluate('tx("production.inventoryRetry")'),'retry shares the header button')
  self.p.locator('#fp-materials [data-import-fetch]').click();self.wait_inventory()
  self.assertEqual(self.row(44)['owned'],123)
  self.asset_fail=False
  self.p.locator('#fp-materials [data-import-fetch]').click();self.wait_inventory()
  self.load()
  self.assertEqual(self.row(44)['owned'],5000)
  self.p.locator('#eveIdentityButton').click()
  self.p.locator('#eveLogout').click()
  self.assertEqual(self.row(44)['owned'],123)

 def test_system_picker_and_sources_theme_language_responsive(self):
  self.load()
  self.p.locator('#fp-materials [data-import-station]').select_option('60003761')
  self.wait_inventory()
  self.p.locator('[data-material-toggle="44"]').click()
  self.p.evaluate('''()=>{for(const row of ProductionUI.calculate().rows)ProductionUI.state.manual[row.id]=5_000_000;ProductionUI.render()}''')
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [1440,980,630,390]:
    self.p.set_viewport_size({'width':width,'height':1200})
    geometry=[]
    for light in [False,True]:
     self.p.evaluate('(light)=>document.documentElement.classList.toggle("light",light)',light)
     self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(lang,width,light))
     geometry.append(self.p.locator('#fp-materials [data-import-form]').evaluate('''form=>{
      const origin=form.getBoundingClientRect();
      return [...form.querySelectorAll("select,:scope>button")].map(el=>{
       const r=el.getBoundingClientRect();return [r.x-origin.x,r.y-origin.y,r.width,r.height];
      });
     }'''))
     if width>630:
      self.assertTrue(self.p.locator('.fp-source-panels').evaluate("""panel=>{
       const labels=[...panel.querySelectorAll('label>span,h4')].map(el=>el.getBoundingClientRect().top);
       return Math.max(...labels)-Math.min(...labels)<=1;
      }"""),(lang,width,light))
     self.assertTrue(self.p.locator('.fp-material[data-id="44"]').evaluate("""card=>{
      const box=card.getBoundingClientRect(),fields=[...card.querySelectorAll('.fp-detail-field')].map(el=>el.getBoundingClientRect());
      const columns=new Set(fields.map(r=>Math.round(r.left)));
      return fields.length>=8&&fields.every(r=>r.left>=box.left&&r.right<=box.right+.5)&&columns.size===(box.width<360?1:2);
     }"""),(lang,width,light))
     budgets=self.p.locator('.fp-budget .fp-copy')
     self.assertEqual(budgets.count(),1)
     self.assertTrue(budgets.first.evaluate('''e=>{
      const probe=document.createElement('span');
      probe.style.color='var(--prod-blue-text)';
      e.parentElement.append(probe);
      const matches=getComputedStyle(e).color===getComputedStyle(probe).color;
      probe.remove();
      return matches;
     }'''))
     self.assertTrue(budgets.evaluate_all("""buttons=>buttons.every(button=>{
      const r=button.getBoundingClientRect(), box=button.closest('.fp-budget').getBoundingClientRect();
      return r.left>=box.left&&r.right<=box.right+1;
     })"""),(lang,width,light))
     selected=self.p.locator('#fp-materials [data-import-station] selectedcontent')
     self.assertTrue(selected.evaluate('el=>el.scrollWidth>el.clientWidth&&getComputedStyle(el).textOverflow==="ellipsis"'))
     self.assertEqual(self.p.locator('#fp-view-result').count(),0)
     if width==1440 and lang=='es':self.p.screenshot(path=str(OUT/f'compact-stock-es-1440-{"light" if light else "dark"}.png'),full_page=True)
    self.assertEqual(geometry[0],geometry[1],(lang,width))

 def consent_round_trip(self,preference,name,security,owned=None,implants=True):
  """Leave for the ESI consent with a manual 12 % index and a stale security, and come back."""
  granted=[SKILLS,'esi-characters.read_standings.v1']+(['esi-clones.read_implants.v1'] if implants else [])
  self.login(granted)
  self.p.route('https://login.eveonline.com/v2/oauth/authorize**',lambda r:r.fulfill(body='Mock consent page'))
  self.p.evaluate('p=>{document.querySelector("#cProductionSystem").value=p;stSaveNow();ProductionUI.setTab("materials")}',preference)
  self.p.wait_for_function('n=>document.querySelector(".fp-system-notice")?.textContent.includes(n+" · ")',arg=name)
  self.p.evaluate('()=>{ProductionUI.state.index=12;ProductionUI.state.security="low"}')
  self.p.locator('#fp-materials [data-import-fetch]').click()
  self.p.wait_for_url('https://login.eveonline.com/v2/oauth/authorize**')
  scopes=set(parse_qs(urlparse(self.p.url).query)['scope'][0].split())
  # ESI-ACC-001 (C8): base ∪ what this character already granted. Implants (optional) is kept, never added.
  self.assertEqual(scopes,{SKILLS,'esi-characters.read_standings.v1',ASSETS,STRUCTURES}|({'esi-clones.read_implants.v1'} if implants else set()))
  self.token=token([SKILLS,ASSETS,STRUCTURES])
  self.p.goto((ROOT/'index.html').as_uri(),wait_until='domcontentloaded')
  if owned is not None:self.p.wait_for_function('n=>ProductionUI.calculate().rows.some(r=>r.id===44&&r.owned===n)',arg=owned)
  self.assertIsNone(self.p.evaluate('sessionStorage.getItem("mm.production.authDraft")'))
  # The system is queried again: security comes back from ESI, the manual index of the same system is kept.
  self.p.wait_for_function('n=>document.querySelector(".fp-system-notice")?.textContent.includes(n+" · ")',arg=name)
  self.assertEqual(self.p.evaluate('()=>[ProductionUI.state.systemId,ProductionUI.state.security,ProductionUI.state.index]'),[{'Jita':30000142,'HY-RWO':30001234}[name],security,12])
 def test_consent_keeps_system_and_resumes_automatic_import(self):
  self.consent_round_trip('HY-RWO','HY-RWO','null',owned=99000)
 def test_consent_keeps_manual_index_in_jita(self):
  self.consent_round_trip('','Jita','high')
 def test_consent_without_implants_asks_only_for_the_base(self):
  self.consent_round_trip('HY-RWO','HY-RWO','null',owned=99000,implants=False)
 def test_draft_of_another_character_restores_the_plan_without_querying_its_stock(self):
  # REVISION-1-1 P0: the draft was saved for another character; the fixture pilot is active and there is no catalog yet.
  self.p.evaluate('''()=>{ProductionUI.state.owned[44]=7;sessionStorage.setItem('mm.production.authDraft',
   JSON.stringify({at:Date.now(),state:ProductionUI.state,system:'HY-RWO',char:90000077}))}''')
  self.asset_calls=0
  self.p.reload(wait_until='domcontentloaded')
  self.p.wait_for_function('()=>window.mmProductionInventoryAuth?.identity()?.id===90000001')
  self.p.wait_for_function('()=>document.querySelector("#eveLoginStatus").hidden||/sincronizad|incompleta/.test(document.querySelector("#eveLoginStatus").textContent)')
  self.p.wait_for_timeout(1500)
  self.assertEqual(self.asset_calls,0,'no automatic inventory query for another character')
  self.assertEqual(self.p.evaluate('[ProductionUI.state.tab,ProductionUI.state.owned[44]]'),['materials',7],'the rest of the draft is restored')
  self.assertIsNone(self.p.evaluate('sessionStorage.getItem("mm.production.authDraft")'))
  # Navigating to Materials again is a normal visit: this pilot's stock is read, never the draft's system.
  self.p.evaluate('()=>{ProductionUI.setTab("result");ProductionUI.setTab("materials")}')
  self.wait_inventory()
  self.assertGreater(self.asset_calls,0)
  self.assertNotEqual(self.row(44)['owned'],99000,'the HY-RWO stock the draft asked for is never applied')

 def test_saved_production_system_applies_on_entry_and_override_is_session_only(self):
  self.p.locator('.top-header-action').first.click()
  self.p.locator('#settings .modern-tab').first.click()
  self.p.locator('#cProductionSystem').fill('HY-RWO')
  self.p.wait_for_function('()=>JSON.parse(localStorage.getItem("gestorVentas.ajustes.v1"))?.f?.cProductionSystem==="HY-RWO"')
  for theme in ('dark','light'):
   self.p.evaluate('(light)=>document.documentElement.classList.toggle("light",light)',theme=='light')
   self.p.locator('#mm-settings-panel-0').screenshot(path=str(OUT/f'production-setting-es-1440-{theme}.png'))
  self.login([SKILLS,ASSETS])
  self.wait_inventory()
  self.assertEqual(self.p.locator('#fp-materials [data-import-system]').input_value(),'30001234')
  self.assertEqual(self.row(44)['owned'],99000)
  self.assertEqual(self.p.evaluate('ProductionUI.state.systemId'),30001234)
  self.load('Jita')
  self.assertEqual(self.row(44)['owned'],5000)
  self.assertEqual(self.p.locator('#cProductionSystem').input_value(),'HY-RWO')
  self.assertIn('Fixture station 60003761',self.p.locator('#fp-materials [data-import-station]').inner_text())

 def test_nullsec_container_locked_and_unresolved_stock(self):
  self.records.extend([
   asset(1000000000001,23,1,1030000000001,'Hangar','item'),
   asset(200,44,3000,1000000000001,'Cargo','item'),
   asset(201,44,9000,1000000000001,'Locked','item'),
   asset(202,9848,4000,1040000000001,'Hangar','item')])
  self.p.route('**/universe/types/23/**',lambda r:r.fulfill(json={'group_id':12}))
  self.p.route('**/universe/structures/1030000000001/**',lambda r:r.fulfill(json={'name':'Fixture refinery','solar_system_id':30001234}))
  self.p.route('**/universe/structures/1040000000001/**',lambda r:r.fulfill(status=403,json={'error':'Fixture ACL'}))
  self.login([SKILLS,ASSETS,STRUCTURES])
  self.load('HY-RWO')
  self.assertEqual(self.row(44)['owned'],102000)
  self.assertEqual(self.p.locator('[data-material="owned"][data-id="9848"]').input_value(),'')
  self.assertEqual(self.p.locator('.fp-budget .fp-pending').count(),1)
  self.assertEqual(self.purchase_modes(),[None,None])
  card=self.p.locator('.fp-material[data-id="9848"]')
  self.assertEqual(card.get_attribute('data-status'),'unknown')
  self.assertEqual(card.locator('.fp-mat-status').inner_text(),self.p.evaluate('tx("production.inventoryPartial")'))
  self.assertEqual(card.locator('[data-cell="missing"] .fp-v').inner_text(),'—')
  self.assertEqual(card.locator('[data-cell="cost"]').inner_text(),self.p.evaluate('tx("production.lackIsk",{amount:"—"})'))
  self.assertEqual(card.locator('.fp-mat-bar>span').evaluate('e=>e.getBoundingClientRect().width'),0)
  self.assertEqual(card.locator('.fp-mat-bar').get_attribute('aria-label'),self.p.evaluate('tx("production.inventoryPartial")'))
  self.p.locator('[data-material-toggle="44"]').click()
  self.p.locator('#fp-detail-44 .fp-stock-sources summary').click()
  self.assertIn('Fixture materials crate',self.p.locator('#fp-detail-44 .fp-stock-sources').inner_text())
  # FB-CHECKLIST-01 (REVISION-1-1 P1): «Paso a paso» keeps the unresolved Robotics pending, never as a definitive shortage.
  self.p.evaluate('()=>ProductionUI.setTab("steps")')
  self.p.wait_for_function('()=>!!document.querySelector("#fp-steps [data-step=pi][data-state=current]")')
  pi=self.p.locator('#fp-steps [data-step="pi"]')
  self.assertEqual(pi.locator('[data-check-pending]').inner_text(),self.p.evaluate('tx("production.checkStockPending")'))
  self.assertEqual(pi.locator('[data-chip],.fp-opt').count(),0)
  self.assertTrue(pi.locator('[data-check-done="pi"]').is_disabled())
  self.assertEqual(self.p.locator('#fp-steps [data-check-sum="profit"] .fp-steps-fig').inner_text(),'—')
  self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.p.locator('[data-material="owned"][data-id="9848"]').fill('0')
  self.p.evaluate('()=>ProductionUI.setTab("steps")')
  self.p.wait_for_function('()=>!document.querySelector("#fp-steps [data-check-pending]")&&!document.querySelector("#fp-steps [data-check-done=pi]").disabled')
  self.assertIn('Robotics',self.p.locator('#fp-steps [data-step="pi"] [data-chip="9848"]').inner_text())
  self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.assertEqual(self.p.locator('.fp-budget .fp-pending').count(),0)
  self.assertEqual(self.p.locator('.fp-budget .fp-money').count(),1)
  self.assertTrue(all(v is not None for v in self.purchase_modes()))
  self.assertEqual(card.get_attribute('data-status'),'none')
  self.assertEqual(card.locator('[data-cell="missing"] .fp-v').inner_text(),'2,000')
  self.assertEqual(card.locator('[data-cell="cost"] .fp-money').count(),1)

 # ---------- FB-NAV-MAT-01: names instead of IDs and the Materials composition with ESI data ----------
 def test_materials_never_show_ids_for_unresolved_names(self):
  for station in [60003760,60003761]:
   self.p.route(f'**/universe/stations/{station}/**',lambda r:r.fulfill(json={'system_id':30000142}))
  self.p.route('**/universe/systems/30001234/**',lambda r:r.fulfill(status=404,json={'error':'fixture'}))
  requests=[]
  self.p.on('request',lambda r:requests.append(r.url) if '/universe/' in r.url else None)
  system=self.p.locator('#fp-materials [data-import-system]');station=self.p.locator('#fp-materials [data-import-station]')
  texts=lambda select:[x.strip() for x in select.locator('option').all_text_contents()]
  pending=lambda:self.p.evaluate('tx("production.namePending")')
  self.login([SKILLS,ASSETS]);self.load('Jita')
  self.assertEqual(texts(system)[1:],['Jita',pending()],'an unresolved system goes last, without its ID')
  self.assertEqual(texts(station)[1:],[pending()+' · 1',pending()+' · 2'])
  self.assertEqual(station.locator('option').evaluate_all('o=>o.map(x=>x.value)'),['','60003760','60003761'],'values keep the IDs')
  station.select_option('60003761');self.wait_inventory()
  self.assertEqual(station.get_attribute('title'),pending()+' · 2')
  self.p.locator('[data-material-toggle="44"]').click()
  self.p.locator('#fp-detail-44 .fp-stock-sources summary').click()
  sources=self.p.locator('#fp-detail-44 .fp-stock-sources').inner_text()
  self.assertIn(pending(),sources);self.assertNotIn('60003761',sources)
  calls=len(requests)
  self.p.evaluate('()=>{setLang("en");ProductionUI.render()}')
  self.assertEqual(texts(system)[1:],['Jita',pending()],'the English label after switching language')
  self.p.wait_for_timeout(200)
  self.assertEqual(len(requests),calls,'labels never add lookups')
  for text in texts(system)+texts(station):self.assertNotRegex(text,'3000|6000')
  # The name Settings > Production System resolved is used when the catalog has none.
  self.p.evaluate('()=>setLang("es")')
  self.set_pref('HY-RWO');self.wait_saved('HY-RWO')
  self.login([SKILLS,ASSETS]);self.wait_inventory()
  self.assertEqual(system.input_value(),'30001234')
  self.assertEqual(system.evaluate('s=>s.selectedOptions[0].textContent.trim()'),'HY-RWO')
  self.assertTrue(self.p.locator('.fp-source-status').nth(1).text_content().startswith('HY-RWO · '))

 def test_materials_composition_with_esi_data(self):
  self.p.route('https://images.evetech.net/types/*/icon*',self.icon_route)
  self.load('Jita')
  self.p.locator('#fp-materials [data-import-station]').select_option('60003761');self.wait_inventory()
  base.check_materials(self,self.p,'long-names',base.NAV_OUT)
  self.p.locator('#fp-materials [data-import-station]').select_option('');self.wait_inventory()
  ids=self.p.evaluate('ProductionUI.calculate().rows.map(r=>r.id)')
  self.p.evaluate('ids=>{ProductionUI.setExpanded(ids);document.querySelector("#fp-purchase-options").open=true;ProductionUI.render()}',ids)
  self.p.evaluate('()=>{document.querySelectorAll(".fp-stock-sources").forEach(d=>d.open=true);ProductionUI.render()}')
  self.assertEqual(self.p.locator('.fp-stock-sources[open]').count(),2)
  base.check_materials(self,self.p,'all-open-stock',base.NAV_OUT)
  # Incomplete inventory, with the conditional structures authorization.
  # Mechanical Parts (3689) has no known stock, so the unresolved structure leaves its shortage uncertain.
  self.records.append(asset(202,3689,4000,1040000000001,'Hangar','item'))
  self.login([SKILLS,ASSETS]);self.load('Jita')
  self.assertTrue(self.p.locator('#fp-materials [data-import-structures]').is_visible())
  self.assertEqual(self.p.locator('.fp-material[data-status="unknown"]').count(),1)
  base.check_materials(self,self.p,'incomplete-inventory',base.NAV_OUT)

 # ---------- FB-PERFIL-01: perfil industrial con sistema y estación por nombre ----------
 def settings_value(self):
  return self.p.evaluate('()=>JSON.parse(localStorage.getItem("gestorVentas.ajustes.v1")||"{}")?.f?.cProductionSystem??null')
 def wait_saved(self,value):
  self.p.wait_for_function('v=>JSON.parse(localStorage.getItem("gestorVentas.ajustes.v1")||"{}")?.f?.cProductionSystem===v',arg=value)
 def open_site(self):
  # The site selectors are in «Tu lote»; the profile is opened too because the security text lives there.
  self.p.evaluate('()=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true;ProductionUI.render()}')
  self.p.wait_for_function('()=>!document.querySelector("#fp-plan .fp-site [data-site-system]").disabled')
 def draft(self):return self.p.locator(SITE+' [data-site-system]').input_value()
 def produce_here(self):return self.p.locator(SITE+' [data-produce-here]').is_checked()
 def snapshot(self):
  return self.p.evaluate('()=>{const m=ProductionUI.calculate();return {purchases:m.purchases,owned:m.rows.map(r=>[r.id,r.owned,r.missing,r.cost])}}')
 def test_produce_here_persists_production_system(self):
  self.wait_inventory();self.open_site()
  self.assertEqual(self.draft(),'30000142','the draft starts at the effective production system (Jita)')
  self.assertFalse(self.produce_here())
  before=self.snapshot()
  self.p.locator(SITE+' [data-site-system]').select_option('30001234')
  self.assertEqual(self.draft(),'30001234');self.assertFalse(self.produce_here(),'a draft that is not the saved system is unchecked')
  self.assertEqual(self.snapshot(),before,'exploring never changes the budget or the quantities')
  self.assertEqual(self.p.evaluate('ProductionUI.state.systemId'),30000142)
  self.p.locator(SITE+' [data-produce-here]').check()
  self.wait_saved('HY-RWO');self.wait_system(30001234,'null')
  self.p.wait_for_function('()=>ProductionUI.state.index===10')
  self.assertTrue(self.produce_here());self.assertEqual(self.p.locator('#cProductionSystem').input_value(),'HY-RWO')
  self.assertEqual(self.output_text(),self.p.evaluate('()=>tx("production.securityValue",{system:"HY-RWO",security:tx("production.null"),mult:2.1})'))
  self.login([SKILLS,ASSETS])
  self.p.evaluate('()=>ProductionUI.setTab("plan")');self.p.wait_for_function('()=>ProductionUI.state.systemId===30001234')
  self.open_site()
  self.assertTrue(self.produce_here(),'the preference survives a reload');self.assertEqual(self.draft(),'30001234')
  self.assertEqual(self.p.evaluate('ProductionUI.state.systemId'),30001234)
 def test_stock_filter_does_not_change_production_system(self):
  self.set_pref('HY-RWO');self.wait_saved('HY-RWO')
  self.login([SKILLS,ASSETS]);self.wait_inventory()
  self.wait_system(30001234,'null')
  self.load('Jita')
  self.assertEqual(self.row(44)['owned'],5000)
  self.open_site()
  self.assertEqual(self.draft(),'30001234');self.assertTrue(self.produce_here())
  self.assertEqual(self.settings_value(),'HY-RWO');self.assertEqual(self.p.evaluate('ProductionUI.state.systemId'),30001234)
  self.assertIn('HY-RWO',self.output_text())
 def test_unmark_clears_preference(self):
  self.set_pref('HY-RWO');self.wait_saved('HY-RWO')
  self.login([SKILLS,ASSETS]);self.wait_inventory();self.wait_system(30001234,'null')
  self.open_site()
  self.p.locator(SITE+' [data-site-system]').select_option('30000142')
  self.assertFalse(self.produce_here());self.assertEqual(self.settings_value(),'HY-RWO','Settings untouched while exploring')
  self.p.locator(SITE+' [data-site-system]').select_option('30001234')
  self.assertTrue(self.produce_here())
  self.p.locator(SITE+' [data-produce-here]').uncheck()
  self.wait_saved('');self.wait_system(30000142,'high')
  self.assertFalse(self.produce_here());self.assertEqual(self.p.locator('#cProductionSystem').input_value(),'')
  self.assertEqual(self.draft(),'30000142')
  self.p.wait_for_function('()=>ProductionUI.state.index===5')
 def test_open_profile_loads_catalog_without_applying_stock(self):
  self.set_pref('HY-RWO');self.wait_saved('HY-RWO')
  self.p.goto((ROOT/'index.html').as_uri(),wait_until='domcontentloaded')
  self.p.wait_for_function('()=>window.mmProductionInventoryAuth?.identity()?.assets===true')
  calls=self.asset_calls
  self.show()
  self.assertEqual(self.p.evaluate('ProductionUI.state.tab'),'plan')
  self.p.evaluate('()=>{ProductionUI.state.owned[44]=123;ProductionUI.render()}')
  self.open_site()
  self.assertGreater(self.asset_calls,calls,'Plan (Sistema · Instalación) loads the catalog')
  self.assertEqual(self.row(44)['owned'],123,'stock is not applied by the profile')
  names=self.p.locator(SITE+' [data-site-system] option:not([disabled])').all_text_contents()
  self.assertEqual(sorted(names),['HY-RWO','Jita'])
  self.assertEqual(self.p.locator(SITE+' [data-site-station] option').evaluate_all('o=>o.map(x=>x.value)'),['','60003762'],'the draft starts at the saved system, HY-RWO')
  self.p.locator(SITE+' [data-site-system]').select_option('30000142')
  self.assertEqual(self.p.locator(SITE+' [data-site-station] option').evaluate_all('o=>o.map(x=>x.value)'),['','60003760','60003761'])
  self.p.locator(SITE+' [data-site-station]').select_option('60003761')
  self.assertEqual(self.row(44)['owned'],123)
  self.p.evaluate('()=>ProductionUI.setTab("materials")');self.wait_inventory()
  self.assertEqual(self.row(44)['owned'],99000,'the first visit to Materials applies the saved production system as before')
 def test_catalog_loaded_by_profile_applies_stock_when_materials_becomes_active(self):
  # The profile starts the catalog load; the user moves to Materials before the assets answer arrives.
  self.set_pref('HY-RWO');self.wait_saved('HY-RWO')
  held=[]
  self.p.unroute('https://esi.evetech.net/**/characters/90000001/**')
  self.p.route('https://esi.evetech.net/**/characters/90000001/**',lambda r:held.append(r) if ('/assets/' in r.request.url and '/names/' not in r.request.url) else self.character(r))
  self.p.goto((ROOT/'index.html').as_uri(),wait_until='domcontentloaded')
  self.p.wait_for_function('()=>window.mmProductionInventoryAuth?.identity()?.assets===true')
  # FB-PLAN-03: Plan itself starts the catalog load, so the quantity is set before it (one typed during the load is kept as manual).
  self.p.evaluate('()=>{ProductionUI.state.owned[44]=123}')
  self.show()
  self.assertEqual(self.p.evaluate('ProductionUI.state.tab'),'plan')
  for _ in range(100):
   if held:break
   self.p.wait_for_timeout(50)
  self.assertTrue(held,'the profile requested the assets')
  self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.assertEqual(self.row(44)['owned'],123,'nothing applied while the answer is held')
  for r in held:r.fulfill(json=self.records,headers={'X-Pages':'1','Last-Modified':'Fri, 06 Nov 2026 10:00:00 GMT'})
  self.wait_inventory()
  self.assertEqual(self.row(44)['owned'],99000,'Materials is active when the catalog lands: the saved system stock applies at once')
  self.assertEqual(self.p.locator('#fp-materials [data-import-system]').input_value(),'30001234')
 def test_open_profile_keeps_manual_quantities(self):
  self.wait_inventory();self.load('Jita')
  field=self.p.locator('[data-material="owned"][data-id="44"]');field.fill('2 500');field.press('Tab')
  self.assertEqual(self.row(44)['owned'],2500)
  before=self.snapshot()
  self.open_site()
  self.p.locator(SITE+' [data-site-system]').select_option('30001234')
  self.p.locator(SITE+' [data-site-station]').select_option('')
  self.assertEqual(self.snapshot(),before)
  self.p.locator(SITE+' [data-site-system]').select_option('30000142')
  self.p.locator(SITE+' [data-site-station]').select_option('60003761')
  self.assertEqual(self.snapshot(),before)
  self.p.locator(SITE+' [data-produce-here]').check()
  self.wait_saved('Jita');self.wait_inventory()
  self.assertEqual(self.row(44)['owned'],2500,'a manual quantity survives "Produce here"')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().rows.find(r=>r.id===9848).owned'),0,'the other materials follow the chosen station (60003761 holds no Robotics)')
  self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.assertEqual(self.p.locator('#fp-materials [data-import-station]').input_value(),'60003761')
 # REVISION-2-1 P1: a bonused structure in another system is only a draft until «Producir aquí»: exploring it or
 # going back never changes the facility, its tax, the rigs or any figure; confirming applies its type with its system.
 def test_draft_installation_applies_only_with_its_system(self):
  self.records.append(asset(300,44,10,1035000000001,'Hangar','item'))
  self.p.route('**/universe/structures/1035000000001/**',lambda r:r.fulfill(json={'name':'Fixture Sotiyo','solar_system_id':30001234,'type_id':35827}))
  self.login([SKILLS,ASSETS,STRUCTURES]);self.wait_inventory()
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"raitaru",rigM:1,rigT:1,facilityTax:3});ProductionUI.render()}')
  self.open_site()
  look='()=>{const s=ProductionUI.state,m=ProductionUI.calculate();return JSON.stringify([s.facility,s.rigM,s.rigT,s.facilityTax,s.systemId,m.perJobSeconds,m.install,m.rows.map(r=>[r.id,r.required])])}'
  before=self.p.evaluate(look)
  self.p.locator(SITE+' [data-site-system]').select_option('30001234')
  self.p.locator(SITE+' [data-site-station]').select_option('1035000000001')
  self.assertIn('Sotiyo',self.p.locator(SITE).inner_text(),'the draft still shows the detected type')
  self.assertEqual(self.p.evaluate(look),before,'exploring a structure in another system changes nothing')
  self.p.locator(SITE+' [data-site-system]').select_option('30000142')
  self.assertEqual(self.p.evaluate(look),before,'discarding the draft changes nothing')
  self.p.locator(SITE+' [data-site-system]').select_option('30001234')
  self.p.locator(SITE+' [data-site-station]').select_option('1035000000001')
  self.p.locator(SITE+' [data-produce-here]').check()
  self.wait_saved('HY-RWO');self.wait_system(30001234,'null')
  self.assertEqual(self.p.evaluate('()=>{const s=ProductionUI.state;return [s.facility,s.rigM,s.rigT,s.facilityTax]}'),['sotiyo',1,1,1])
 def test_profile_without_assets(self):
  self.set_pref('HY-RWO');self.wait_saved('HY-RWO')
  self.login([SKILLS])
  self.p.evaluate('()=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true;ProductionUI.render()}')
  self.wait_system(30001234,'null')
  system=self.p.locator(SITE+' [data-site-system]');station=self.p.locator(SITE+' [data-site-station]')
  self.assertTrue(system.is_disabled());self.assertTrue(station.is_disabled())
  self.assertEqual(system.evaluate('s=>s.selectedOptions[0]?.textContent.trim()||s.options[0].textContent.trim()'),'HY-RWO')
  box=self.p.locator(SITE+' [data-produce-here]')
  self.assertTrue(box.is_disabled());self.assertTrue(box.is_checked())
  self.assertEqual(self.p.locator(PROFILE+' [data-import-fetch]').count(),0,'no authorize button in the profile')
  self.assertIn('HY-RWO',self.output_text())
 def test_profile_focus(self):
  for light in [False,True]:
   self.login([SKILLS,ASSETS]);self.wait_inventory()
   self.p.evaluate('x=>document.documentElement.classList.toggle("light",x)',light)
   self.p.evaluate('()=>{ProductionUI.setTab("plan");ProductionUI.render()}')
   summary=self.p.locator(PROFILE+'>summary');summary.focus();self.p.keyboard.press('Enter')
   self.p.wait_for_function('()=>!document.querySelector("#fp-plan .fp-site [data-site-system]").disabled')
   self.assertTrue(self.p.evaluate('()=>document.activeElement.matches("#fp-industry-profile>summary")'),(light,'summary keeps focus after the async catalog load'))
   # IND-07: Sistema → Cambiar (Estación Hangar) → Estación Producción → (Tipo, only when none was detected) → Impuesto % → Producir aquí.
   self.p.locator(SITE+' [data-site-system]').focus()
   order=[]
   for _ in range(8):
    self.p.keyboard.press('Tab')
    kind=self.p.evaluate('''()=>{const e=document.activeElement;return e.matches("[data-site-change]")?"change":e.matches("[data-site-station]")?"station":
     e.matches("[data-state=facility]")?"type":e.matches("[data-state=facilityTax]")?"tax":e.matches("[data-produce-here]")?"produce":"other"}''')
    order.append(kind)
    if kind=='produce':break
   self.assertEqual([k for k in order if k!='type'],['change','station','tax','produce'],(light,order))
   self.assertTrue(self.p.evaluate('()=>document.activeElement.matches("[data-produce-here]")'),light)
   self.p.keyboard.press('Space')
   self.p.wait_for_function('()=>ProductionUI.state.index!==null')
   self.assertTrue(self.p.evaluate('()=>document.activeElement.matches("[data-produce-here]")'),(light,'checkbox keeps focus after saving and after updateSystem'))
   # PLAN-2SEG-01: the head, the figures (copy buttons) and the batch strip now sit between «Tu lote» and the profile:
   # the focus crosses only those before reaching the summary, and the next Tab still lands on the index field.
   before=[]
   for _ in range(16):
    self.p.keyboard.press('Tab')
    # CAMBIO-3: «Repetir Lote» follows «Producir aquí» in the installation row.
    where=self.p.evaluate('()=>{const a=document.activeElement;return a.matches("#fp-industry-profile>summary")?"summary":a.closest(".fp-out-top,.fp-jobs")||a.matches("[data-plan-repeat]")?"out":"other"}')
    before.append(where)
    if where!='out':break
   self.assertEqual(before[-1],'summary',(light,'focus reaches the profile summary after the output segment',before))
   self.p.keyboard.press('Tab')
   self.assertTrue(self.p.evaluate('()=>document.activeElement.matches("[data-state=index]")'),(light,'next Tab goes through the summary to the index field'))
   self.assertNotEqual(self.p.evaluate('()=>document.querySelector("#fp-industry-profile>summary")&&getComputedStyle(document.querySelector("#fp-industry-profile>summary")).outlineStyle'),None)
   self.p.locator('[data-produce-here]').focus()
   if self.p.locator(SITE+' [data-produce-here]').is_checked():self.p.keyboard.press('Space');self.wait_saved('')
 def test_profile_composition_states_with_sso(self):
  self.p.route('https://images.evetech.net/types/*/icon*',self.icon_route)
  self.wait_inventory();self.open_site()
  self.run_state('catalog-loaded',shots='profile-sso')
  self.p.locator(SITE+' [data-site-system]').select_option('30001234')
  self.p.locator(SITE+' [data-site-station]').select_option('')
  self.run_state('draft-other-system')
  self.p.locator(SITE+' [data-site-system]').select_option('30000142')
  self.p.locator(SITE+' [data-site-station]').select_option('60003761')
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"sotiyo",rigM:2,rigT:2});ProductionUI.render()}')
  self.run_state('long-names',shots='profile-long-names',rig_icons=1)
  self.p.locator(SITE+' [data-produce-here]').check();self.wait_saved('Jita');self.wait_inventory()
  self.run_state('marked-sotiyo',shots='profile-sotiyo-marked',rig_icons=1)
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"raitaru",rigM:2,rigT:1});ProductionUI.render()}')
  self.run_state('marked-raitaru',shots='profile-raitaru-marked',rig_icons=2)
  # error: the catalog cannot be retrieved
  self.asset_fail=True;self.login([SKILLS,ASSETS])
  self.p.evaluate('()=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true;ProductionUI.render()}')
  self.p.wait_for_function('()=>document.querySelector("#fp-plan .fp-site .fp-site-status")')
  self.assertEqual(self.p.locator(SITE+' .fp-site-status').inner_text(),self.p.evaluate('()=>tx("production.inventoryFailed")'))
  self.assertTrue(self.p.locator(SITE+' [data-site-system]').is_disabled())
  self.run_state('catalog-error')
  # loading: the asset answer is held
  self.asset_fail=False;self.p.unroute('https://esi.evetech.net/**/characters/90000001/**')
  held=[]
  self.p.route('https://esi.evetech.net/**/characters/90000001/**',lambda r:held.append(r) if ('/assets/' in r.request.url and '/names/' not in r.request.url) else self.character(r))
  self.p.evaluate('()=>{window.dispatchEvent(new Event("mm-eve-identity"))}')
  self.p.reload(wait_until='domcontentloaded');self.p.wait_for_function('()=>window.mmProductionInventoryAuth?.identity()?.assets===true');self.show()
  self.p.evaluate('()=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true;ProductionUI.render()}')
  self.p.wait_for_function('()=>document.querySelector("#fp-plan .fp-site [data-site-system]")?.disabled&&document.querySelector("#fp-plan .fp-site [data-site-system]").getAttribute("aria-busy")==="true"')
  self.assertEqual(self.p.locator(SITE+' .fp-site-status').inner_text(),self.p.evaluate('()=>tx("production.loading")'))
  self.run_state('catalog-loading')
