"""Settings ESI contracts: synthetic OAuth/ESI, no real character or market data."""
import base64,json,re,time,unittest
from pathlib import Path
from playwright.sync_api import sync_playwright
from omega_build import omega_page

ROOT=Path(__file__).resolve().parents[1]
SKILL='esi-skills.read_skills.v1'
STANDINGS='esi-characters.read_standings.v1'
IMPLANTS='esi-clones.read_implants.v1'
NAMES=['Accounting','Broker Relations','Advanced Broker Relations','Reprocessing','Reprocessing Efficiency',
'Simple Ore Processing','Coherent Ore Processing','Variegated Ore Processing','Complex Ore Processing',
'Abyssal Ore Processing','Mercoxit Ore Processing','Ubiquitous Moon Ore Processing','Common Moon Ore Processing',
'Uncommon Moon Ore Processing','Rare Moon Ore Processing','Exceptional Moon Ore Processing','Ice Processing']
IDS={name:99000+i for i,name in enumerate(NAMES)}

CLIENT='114bbd2659384151ac3b0096f183dd3b'
ACCOUNTS='mm.eve.accounts.v1'
# ESI-ACC-001: every refreshed access token must belong to the record (sub), this app (aud), EVE (iss) and be current.
def jwt(scopes,character=90000001,name='Synthetic pilot'):
 enc=lambda v:base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
 return enc({'alg':'RS256','kid':'test'})+'.'+enc({'scp':scopes,'sub':f'CHARACTER:EVE:{character}','aud':[CLIENT,'EVE Online'],
  # Valid for a day: several tests move Date.now() one hour ahead to force a renewal.
  'iss':'https://login.eveonline.com','exp':int(time.time())+86400,'name':name})+'.test'

class ESISettingsTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch()
 @classmethod
 def tearDownClass(cls):
  cls.browser.close();cls.pw.stop()
 def setUp(self):
  self.page=self.browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
  self.errors=[];self.page.on('pageerror',lambda e:self.errors.append(str(e)))
  self.levels={n:5 for n in NAMES};self.levels.update({'Accounting':4,'Broker Relations':3,'Simple Ore Processing':2,'Ice Processing':0})
  self.scopes=[SKILL,STANDINGS,IMPLANTS];self.failing=set();self.fail_status=503;self.oauth_status=200;self.pending=[];self.delay=False;self.catalog_missing=False;self.requests=[]
  self.standings=[{'from_type':'faction','from_id':500001,'standing':5},{'from_type':'npc_corp','from_id':1000035,'standing':2}]
  self.implants=[27169];self.skills_override=None;self.login_token=None;self.jwk=None
  self.hold=set();self.other_levels=None # character IDs whose private responses are held; second pilot levels
  self.page.route('**/*',self.route)
 def tearDown(self):
  self.assertEqual(self.errors,[]);self.page.close()
 def route(self,r):
  u=r.request.url;self.requests.append(u)
  # D5 (step 05): https://mm.test serves the normal build; http://localhost (where the
  # candidate may mount) serves the --omega-local build used by the Omega session tests.
  if u.startswith('https://mm.test/') or u.startswith('http://localhost/'):
   page=omega_page() if u.startswith('http://localhost/') else ROOT/'index.html'
   r.fulfill(body=page.read_text(encoding='utf8'),content_type='text/html');return
  if 'oauth/token' in u:
   if self.oauth_status!=200:r.fulfill(status=self.oauth_status,json={'error':'synthetic oauth denial'});return
   form=r.request.post_data or ''
   second='synthetic-refresh-b' in form
   token=self.login_token if 'authorization_code' in form and self.login_token else jwt(self.scopes,90000002 if second else 90000001,'Second pilot' if second else 'Synthetic pilot')
   r.fulfill(json={'access_token':token,'expires_in':1200,'refresh_token':'synthetic-refresh-b' if second else 'synthetic-refresh'});return
  if '.well-known/oauth-authorization-server' in u:r.fulfill(json={'jwks_uri':'https://login.eveonline.com/test/jwks'});return
  if '/test/jwks' in u:r.fulfill(json={'keys':[self.jwk]});return
  # Consent redirect: 204 No Content keeps the current document (in-tab character switch).
  if 'login.eveonline.com/v2/oauth/authorize' in u:r.fulfill(status=204);return
  if 'esi.evetech.net' not in u:r.abort();return
  if re.search(r'/characters/9000000[12]/\?',u):r.fulfill(json={'name':'Synthetic pilot','corporation_id':1});return
  kind=next((k for k in ['skills','standings','implants'] if '/'+k+'/' in u),None)
  if kind:
   if self.delay or any(f'/characters/{c}/' in u for c in self.hold):self.pending.append((r,kind));return
   self.fulfill_kind(r,kind);return
  if '/universe/ids/' in u:
   names=json.loads(r.request.post_data);types=[{'name':n,'id':IDS[n]} for n in names if not(self.catalog_missing and n=='Ice Processing')]
   r.fulfill(json={'inventory_types':types});return
  r.abort()
 def fulfill_kind(self,r,kind):
  if kind in self.failing:r.fulfill(status=self.fail_status,json={'error':'synthetic unavailable'});return
  levels=self.other_levels if self.other_levels is not None and '/characters/90000002/' in r.request.url else self.levels
  if kind=='skills':r.fulfill(json={'skills':self.skills_override if self.skills_override is not None else [{'skill_id':IDS[n],'active_skill_level':lv,'trained_skill_level':5,'skillpoints_in_skill':100} for n,lv in levels.items()]})
  elif kind=='standings':r.fulfill(json=self.standings)
  else:r.fulfill(json=self.implants)
 def boot(self,host='https://mm.test',wait=True):
  self.page.add_init_script("localStorage.setItem('mm.eve.session.v1',JSON.stringify({client:'114bbd2659384151ac3b0096f183dd3b',id:90000001,name:'Synthetic pilot',refresh:'synthetic-refresh'}))")
  self.page.goto(host+'/index.html',wait_until='domcontentloaded')
  if self.delay or not wait:self.page.wait_for_function("document.querySelector('#evePilotName').textContent==='Synthetic pilot'");return
  self.wait_sync()
 def wait_sync(self):
  self.page.wait_for_function("()=>{const t=document.querySelector('#eveLoginStatus').textContent;return /sincronizados|sincronizadas|incompleta|Skills synced|synced|incomplete/.test(t)}")
  self.page.evaluate('refreshNow()')
 def state(self):return self.page.evaluate("({tax:C.tax,broker:C.broker,abr:C.abr,rep:S.sk.Reprocessing,eff:S.sk['Reprocessing Efficiency'],simple:S.sk['Simple Ore Processing'],ice:S.sk['Ice Processing'],imp:C.ref.imp,fac:C.stdFac,corp:C.stdCorp})")
 def test_signed_login_populates_actual_active_levels_and_derived_rates(self):
  self.scopes.extend(['esi-assets.read_assets.v1','esi-universe.read_structures.v1'])
  # Real browser RSA verification with an ephemeral synthetic key, not a bypass.
  self.page.unroute('**/*',self.route)
  self.page.route('https://mm.test/**',lambda r:r.fulfill(body='<html></html>',content_type='text/html'))
  self.page.goto('https://mm.test/index.html')
  signed=self.page.evaluate("""async scopes=>{
   const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
   const enc=o=>btoa(JSON.stringify(o)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
   const body=enc({alg:'RS256',kid:'test'})+'.'+enc({iss:'https://login.eveonline.com',aud:['114bbd2659384151ac3b0096f183dd3b','EVE Online'],exp:Math.floor(Date.now()/1000)+1200,scp:scopes,sub:'CHARACTER:EVE:90000001',name:'Synthetic pilot'});
   const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(body));
   const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);jwk.kid='test';
   sessionStorage.setItem('mm.eve.pkce',JSON.stringify({verifier:'synthetic-verifier',state:'test-state',client:'114bbd2659384151ac3b0096f183dd3b',redirect:location.origin+location.pathname,route:'#produccion/materiales',at:Date.now()}));
   return {jwk,token:body+'.'+btoa(String.fromCharCode(...new Uint8Array(sig))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')};
  }""",self.scopes)
  self.jwk=signed['jwk'];self.login_token=signed['token'];self.page.unroute('**/*');self.page.route('**/*',self.route)
  self.page.goto('https://mm.test/index.html?code=synthetic-code&state=test-state');self.wait_sync()
  s=self.state();self.assertAlmostEqual(s['tax'],.042);self.assertAlmostEqual(s['broker'],.0191);self.assertEqual(s['abr'],5)
  self.assertEqual((s['simple'],s['ice'],s['rep'],s['imp']),(2,0,5,.02))
  self.assertAlmostEqual(self.page.evaluate('relistPot(.02)'),.004)
  self.assertNotIn('code=',self.page.url)
  self.assertTrue(self.page.url.endswith('#produccion/materiales'))
  self.assertTrue(self.page.locator('#fp-materials').is_visible())
  self.assertEqual(self.page.locator('#skAcc').input_value(),'4')
  self.assertEqual(self.page.locator('#cTax').input_value(),'4.2')
  row=self.page.locator('#eveAccountsTable [data-row="90000001"]')
  self.assertEqual(row.locator('[data-base-state]').get_attribute('data-base-state'),'baseOk')
  self.assertEqual(row.locator('[data-perm="implants"]').get_attribute('aria-checked'),'true')
  self.assertEqual(row.locator('[role=switch][aria-checked="true"]').count(),1,'only the optional scope actually granted')
 def test_per_material_levels_survive_refresh_and_switch_then_manual_override(self):
  self.boot();self.page.evaluate("$('rOre').value='Veldspar';refreshNow();refreshNow()")
  self.assertEqual(self.page.locator('#skOre').input_value(),'2')
  self.page.evaluate("$('rOre').value='Blue Ice';refreshNow()")
  self.assertEqual(self.page.locator('#skOre').input_value(),'0')
  self.assertIn('Ice Processing',self.page.locator('[data-skill-note=skOre]').inner_text())
  self.page.evaluate("$('skAcc').value='2';$('skAcc').dispatchEvent(new Event('change',{bubbles:true}));refreshNow()")
  self.assertEqual(self.state()['simple'],2);self.assertEqual(self.state()['ice'],0)
  self.page.evaluate("$('skOre').dataset.mmSkillSource='manual';$('skOre').value='3';$('skOre').dispatchEvent(new Event('change',{bubbles:true}));refreshNow()")
  self.assertEqual(self.state()['simple'],3);self.assertEqual(self.state()['ice'],3)
 def test_zero_untrained_skills_and_no_implant_are_not_default_fives(self):
  self.skills_override=[];self.implants=[];self.standings=[];self.boot();s=self.state()
  self.assertEqual((s['rep'],s['eff'],s['abr'],s['simple'],s['ice'],s['imp']),(0,0,0,0,0,0))
  self.assertAlmostEqual(s['tax'],.075);self.assertAlmostEqual(s['broker'],.03)
 def test_invalid_skill_response_preserves_manual_values_and_reports_partial_sync(self):
  self.skills_override=[{'skill_id':IDS['Accounting'],'active_skill_level':9}];self.boot()
  self.assertEqual(self.page.locator('#skAcc').input_value(),'0')
  self.assertIsNone(self.page.locator('#skAcc').get_attribute('data-mm-skill-source'))
  self.assertIn('incompleta',self.page.locator('#eveLoginStatus').inner_text())
 def test_incomplete_catalog_applies_none_of_the_skills(self):
  self.catalog_missing=True;self.boot();self.assertEqual(self.page.locator('#skAcc').input_value(),'0');self.assertEqual(self.state()['abr'],0)
 def test_missing_permissions_preserves_optional_values_and_offers_authorization(self):
  self.scopes=[SKILL];self.boot()
  self.assertFalse(any('/standings/' in u or '/implants/' in u for u in self.requests))
  self.assertEqual(self.state()['imp'],.04)
  self.assertIn('Autorizar',self.page.locator('#eveAuthorizeSettings').text_content())
  self.assertIn('Actualizar',self.page.locator('#eveSync').text_content())
  self.assertIsNone(self.page.locator('#eveLoginStatus').get_attribute('hidden'))
 def test_endpoint_failure_preserves_its_setting_but_other_endpoints_work(self):
  self.failing={'standings','implants'};self.boot();s=self.state()
  self.assertEqual((s['fac'],s['corp'],s['imp']),(0,0,.04));self.assertEqual(s['abr'],5)
 def test_manual_profile_refresh_reports_progress_success_and_failure(self):
  self.scopes.extend(['esi-assets.read_assets.v1','esi-universe.read_structures.v1'])
  self.boot();p=self.page
  p.locator('#eveIdentityButton').click();p.locator('#eveProfile').click()
  button=p.locator('#eveSync');status=p.locator('#eveLoginStatus')
  self.assertEqual(p.locator('#eveAccountsTable [data-base-state]').get_attribute('data-base-state'),'baseOk')
  self.assertFalse(status.is_visible())
  self.assertTrue(button.evaluate('e=>{e.click();return e.disabled&&document.querySelector("#eveLoginStatus").textContent.includes("Consultando")}'))
  p.wait_for_function('()=>!document.querySelector("#eveSync").disabled')
  self.assertTrue(status.is_visible());self.assertIn('sincronizados',status.inner_text())
  self.failing={'standings'};button.click()
  p.wait_for_function('()=>!document.querySelector("#eveSync").disabled')
  self.assertTrue(status.is_visible());self.assertIn('incompleta',status.inner_text())
 def test_logout_discards_pending_private_responses(self):
  self.delay=True;self.boot();self.page.wait_for_function("document.querySelector('#eveLoginStatus').textContent.includes('Consultando')")
  self.page.wait_for_timeout(50);self.page.evaluate("$('eveLogout').click()")
  before=self.state()
  for route,kind in self.pending:self.fulfill_kind(route,kind)
  self.page.wait_for_timeout(100);self.assertEqual(self.state(),before)
  self.assertIsNone(self.page.evaluate("localStorage.getItem('mm.eve.session.v1')"))
 # Omega session contracts: the four hook tests of step 02b (7e8aab1) merged with the four
 # Omega tests of 329b2db. The real omega-product-view.js hook only runs on file:/localhost;
 # a pass-through recorder keeps the raw record handed over by EVE SSO observable.
 def record_omega(self):
  self.page.add_init_script("(()=>{let real;window.__omegaEvents=[];Object.defineProperty(window,'mmOmegaSkills',{configurable:true,"
   "get(){return real&&(r=>{window.__omegaEvents.push(r);return real(r);});},set(fn){real=fn;}});})()")
 def omega_boot(self):
  self.record_omega();self.boot('http://localhost')
 def expire_and_sync(self):
  self.page.evaluate("window.__realNow??=Date.now;Date.now=()=>window.__realNow()+3600000;$('eveSync').click()")
 def wait_sync_button(self):
  self.page.wait_for_function("()=>!document.querySelector('#eveSync').disabled")
 def test_omega_receives_only_validated_active_skill_snapshot_and_clears_on_logout(self):
  self.omega_boot();p=self.page
  record=p.evaluate('window.__omegaEvents.at(-1)')
  self.assertEqual(sorted(record),['id','name','skills'])
  self.assertEqual(record['id'],90000001)
  self.assertEqual({x['skill_id']:x['active_skill_level'] for x in record['skills']}[IDS['Accounting']],4)
  self.assertEqual(p.evaluate('omegaPilotSkills.id'),90000001)
  self.assertEqual(p.evaluate(f'omegaPilotSkills.levels[{IDS["Accounting"]}]'),4)
  self.assertFalse(p.evaluate('omegaPilotSkills.completeSP'))
  p.evaluate("$('eveLogout').click()")
  self.assertIsNone(p.evaluate('window.__omegaEvents.at(-1)'))
  self.assertIsNone(p.evaluate('omegaPilotSkills'))
  self.assertIsNone(p.evaluate("localStorage.getItem('mm.eve.session.v1')"))
 def test_omega_permission_denial_clears_snapshot_and_manual_profile_still_mines(self):
  self.omega_boot();p=self.page
  for code in (401,403):
   with self.subTest(code=code):
    self.failing=set();p.evaluate("$('eveSync').click()");self.wait_sync_button()
    self.assertIsNotNone(p.evaluate('omegaPilotSkills'))
    self.failing={'skills'};self.fail_status=code
    p.evaluate("$('eveSync').click()");self.wait_sync_button()
    self.assertIsNone(p.evaluate('omegaPilotSkills'))
    self.assertIsNone(p.evaluate('window.__omegaEvents.at(-1)'))
  p.locator('#mmTabMining').click();p.locator('[data-guide-view="omega"]').click()
  scope=p.locator('[data-omega-product="candidate"]')
  profile=scope.locator('[data-omega-candidate-field="profile"]')
  result=scope.locator('#omega-product-panel-results')
  profile.select_option('esi')
  self.assertEqual(result.get_attribute('data-status'),'unavailable')
  self.assertIsNone(result.get_attribute('data-received-per-hour'))
  profile.select_option('All 5')
  self.assertGreater(float(result.get_attribute('data-received-per-hour')),0)
 def test_omega_missing_skill_scope_after_renewal_does_not_query_private_skills(self):
  self.omega_boot();p=self.page
  self.assertIsNotNone(p.evaluate('omegaPilotSkills'))
  prior=sum('/skills/' in u for u in self.requests)
  self.scopes=[STANDINGS,IMPLANTS];self.expire_and_sync();self.wait_sync_button()
  self.assertEqual(sum('/skills/' in u for u in self.requests),prior)
  self.assertIsNone(p.evaluate('omegaPilotSkills'))
  self.assertIsNone(p.evaluate('window.__omegaEvents.at(-1)'))
  self.assertEqual(self.state()['abr'],5)
 def test_omega_expired_session_refresh_denial_clears_snapshot(self):
  self.omega_boot();p=self.page
  for code in (403,400,401):
   with self.subTest(code=code):
    # A 400/401 leaves the record «Sin Acceso»: start the next round from the old single session again.
    if code!=403:self.oauth_status=200;p.evaluate(f"localStorage.removeItem('{ACCOUNTS}')");p.reload();self.wait_sync()
    self.assertIsNotNone(p.evaluate('omegaPilotSkills'))
    self.oauth_status=code;self.expire_and_sync();self.wait_sync_button()
    self.assertIsNone(p.evaluate('omegaPilotSkills'))
    self.assertIsNone(p.evaluate('window.__omegaEvents.at(-1)'))
    record=p.evaluate(f"JSON.parse(localStorage.getItem('{ACCOUNTS}')).chars['90000001']")
    self.assertIsNotNone(record,'losing access never deletes the record')
    if code==403:self.assertEqual(record['refresh'],'synthetic-refresh')
    else:self.assertIsNone(record['refresh'])
  self.oauth_status=200
 # Step 03 adversarial cases (pending from the independent review of step 02).
 def test_late_private_responses_from_previous_character_are_discarded_after_switch(self):
  # Pilot A's private reads stay in flight while the user disconnects and connects pilot B
  # in the same tab. A's late answers must not reach Sales, Omega or the visible levels.
  self.hold={90000001};self.other_levels={n:1 for n in NAMES}
  self.record_omega();self.boot('http://localhost',wait=False);p=self.page
  deadline=time.time()+10
  while len(self.pending)<3 and time.time()<deadline:p.wait_for_timeout(25)
  self.assertEqual(sorted(k for _,k in self.pending),['implants','skills','standings'])
  p.evaluate("$('eveLogout').click()")
  # «Desconectar» forgets A; B is then the only record and becomes active.
  p.wait_for_function("()=>!JSON.parse(localStorage.getItem('mm.eve.accounts.v1')||'{\"chars\":{}}').chars['90000001']")
  p.evaluate("localStorage.setItem('mm.eve.accounts.v1',JSON.stringify({version:1,client:'114bbd2659384151ac3b0096f183dd3b',active:90000002,chars:{90000002:{id:90000002,name:'Second pilot',refresh:'synthetic-refresh-b',scopes:[],gen:1,verified:true,addedAt:0}}}))")
  p.evaluate('mmProductionInventoryAuth.authorize()') # renews pilot B; the consent redirect answers 204
  p.wait_for_function("document.querySelector('#evePilotName').textContent==='Second pilot'")
  p.evaluate("$('eveSync').click()");self.wait_sync_button()
  b_state=self.state();b_acc=p.locator('#skAcc').input_value()
  self.assertEqual(b_acc,'1');self.assertEqual(b_state['abr'],1)
  self.assertEqual(p.evaluate('omegaPilotSkills.id'),90000002)
  events=p.evaluate('window.__omegaEvents.length')
  for route,kind in self.pending:self.fulfill_kind(route,kind)
  p.wait_for_timeout(200);p.evaluate('refreshNow()')
  self.assertEqual(self.state(),b_state)
  self.assertEqual(p.locator('#skAcc').input_value(),b_acc)
  self.assertEqual(p.evaluate('omegaPilotSkills.id'),90000002)
  self.assertEqual(p.evaluate(f'omegaPilotSkills.levels[{IDS["Accounting"]}]'),1)
  self.assertEqual(p.evaluate('window.__omegaEvents.length'),events,'no late hook call for pilot A')
  self.assertEqual(p.locator('#evePilotName').text_content(),'Second pilot')
 def test_sales_keeps_manual_and_synced_values_when_skill_permission_is_lost(self):
  # Beyond abr==5: every Sales skill input and every derived rate survives a renewal
  # that no longer grants the skills scope, whether the value was typed or synced.
  # Sales contract on the normal build (review of step 05); the Omega snapshot side of the
  # same renewal is test_omega_missing_skill_scope_after_renewal_does_not_query_private_skills.
  self.boot();p=self.page
  p.evaluate("""m=>{for(const [id,v] of Object.entries(m)){const e=$(id);e.dataset.mmSkillSource='manual';e.value=v;
   e.dispatchEvent(new Event('change',{bubbles:true}));}refreshNow();}""",{'skAcc':'2','cAbr':'3','skRep':'4'})
  ids=['skAcc','skBR','cAbr','skRep','skRepE','skOre','cTax','cBroker','refImp']
  read=lambda:p.evaluate("ids=>Object.fromEntries(ids.map(id=>[id,$(id).value]))",ids)
  inputs=read();before=self.state()
  self.assertEqual((inputs['skAcc'],inputs['cAbr'],inputs['skRep'],inputs['skBR']),('2','3','4','3'))
  self.assertEqual((before['abr'],before['rep'],before['eff']),(3,4,5))
  prior=sum('/skills/' in u for u in self.requests)
  self.scopes=[STANDINGS,IMPLANTS];self.expire_and_sync();self.wait_sync_button();p.evaluate('refreshNow()')
  self.assertEqual(sum('/skills/' in u for u in self.requests),prior)
  self.assertEqual(read(),inputs)
  self.assertEqual(self.state(),before)
  self.assertEqual(p.locator('#skAcc').get_attribute('data-mm-skill-source'),'manual')
  self.assertEqual(p.locator('#skBR').get_attribute('data-mm-skill-source'),'esi')
 def test_manual_edits_during_fetch_are_not_overwritten(self):
  self.delay=True;self.boot();self.page.wait_for_timeout(50)
  self.page.evaluate("$('skAcc').dataset.mmSkillSource='manual';$('skAcc').value='1';$('skAcc').dispatchEvent(new Event('change',{bubbles:true}));$('refImp').value='0';$('refImp').dispatchEvent(new Event('change',{bubbles:true}))")
  for route,kind in self.pending:self.fulfill_kind(route,kind)
  self.wait_sync();self.assertEqual(self.page.locator('#skAcc').input_value(),'1');self.assertEqual(self.state()['imp'],0)
 def test_negative_raw_standings_increase_broker_without_social_skill_bonus(self):
  self.standings=[{'from_type':'faction','from_id':500001,'standing':-5},{'from_type':'npc_corp','from_id':1000035,'standing':-2}]
  self.boot();self.assertAlmostEqual(self.state()['broker'],.03-.003*3+.0003*5+.0002*2)
 def test_all_six_levels_match_tax_broker_relist_and_yield_formulas(self):
  self.boot()
  for lv in range(6):
   actual=self.page.evaluate("""lv=>{
    esiProcessingSkills=null;['skAcc','skBR','cAbr','skRep','skRepE','skOre'].forEach(id=>{const e=$(id);e.dataset.mmSkillSource='manual';e.value=String(lv);e.dispatchEvent(new Event('change',{bubbles:true}))});
    C.stdFac=C.stdCorp=0;brokerFromBR();C.ref.imp=0;refreshNow();
    return {tax:C.tax,broker:C.broker,rel:relistPot(.02),yield:yieldOf(resolveOre('Veldspar')).y};
   }""",lv)
   self.assertAlmostEqual(actual['tax'],.075*(1-.11*lv));self.assertAlmostEqual(actual['broker'],.03-.003*lv)
   self.assertAlmostEqual(actual['rel'],.02*(.5-.06*lv))
   self.assertAlmostEqual(actual['yield'],53*1.12*1.055*(1+.03*lv)*(1+.02*lv)**2)
 def test_custom_tax_is_not_shown_as_accounting_zero(self):
  self.boot();self.page.evaluate("$('cTax').value='4';$('cTax').dispatchEvent(new Event('input',{bubbles:true}))")
  self.assertEqual(self.page.locator('#skAcc').input_value(),'x')
  self.assertIn('personalizada',self.page.locator('[data-skill-note=skAcc]').inner_text())
  self.assertEqual(self.page.locator('[data-skill=skAcc] .eve-sk-rank').inner_text(),'—')
 # Final D10 review, P2-02: the "no skills permission" branch of eve-sso.js sync() is only
 # reachable from a session whose access token no longer carries the skills scope, either
 # RESTORED from the saved refresh token on page load or RENEWED after expiry. A first login
 # (callback) without that scope is rejected before any session exists. Synthetic, no network.
 def sales_settings(self):
  ids=['skAcc','skBR','cAbr','skRep','skRepE','skOre','cTax','cBroker','refImp','cStdFac','cStdCorp']
  return self.page.evaluate("ids=>Object.fromEntries(ids.map(id=>[id,$(id).value]))",ids)
 def edit_sales_manually(self):
  self.page.evaluate("""m=>{for(const [id,v] of Object.entries(m)){const e=$(id);e.dataset.mmSkillSource='manual';e.value=v;
   e.dispatchEvent(new Event('change',{bubbles:true}));}refreshNow();stSaveNow();}""",{'skAcc':'2','cAbr':'3','skRep':'4'})
 def assert_skill_scope_missing_sync(self,since,before_inputs,before_state,
                                     keys=('tax','broker','abr','rep','eff','simple','ice','imp','fac','corp')):
  p=self.page;later=self.requests[since:]
  self.assertFalse([u for u in later if '/skills/' in u],'no private skills request without the scope')
  self.assertFalse([u for u in later if '/universe/ids/' in u],'no skill catalog POST without the scope')
  self.assertTrue(any('/standings/' in u for u in later) and any('/implants/' in u for u in later),
                  'granted optional scopes still sync')
  self.assertEqual(self.sales_settings(),before_inputs)
  for key in keys:
   self.assertEqual(self.state()[key],before_state[key],key)
  self.assertIn('Completa el acceso',p.locator('#eveLoginStatus').inner_text())
  self.assertIsNone(p.locator('#eveAuthorizeSettings').get_attribute('hidden'),'authorization is offered')
  self.assertEqual(p.locator('#eveAccountsTable [data-base-state]').get_attribute('data-base-state'),'basePartial')
  self.assertEqual(p.locator('#evePilotName').text_content(),'Synthetic pilot')
 def test_restored_session_without_skill_scope_skips_skills_and_keeps_sales_settings(self):
  self.boot();p=self.page
  self.edit_sales_manually()
  # C3: Settings never saves a character's ESI value as manual. Make the remaining ESI skill fields manual
  # (same values) so this test keeps checking the saved manual settings; browser_accounts_esi covers the ESI case.
  # REVISION-1-1 P0: the Ore Processing level synced from ESI is not saved either.
  p.evaluate("['skBR','skRepE','skOre'].forEach(id=>{const e=$(id);e.dataset.mmSkillSource='manual';e.dispatchEvent(new Event('change',{bubbles:true}));})")
  p.wait_for_timeout(300);p.evaluate('stSaveNow()')
  before_inputs=self.sales_settings();before_state=self.state()
  self.assertEqual((before_inputs['skAcc'],before_inputs['skBR'],before_inputs['cAbr']),('2','3','3'))
  # Reload: settings come back from localStorage and the saved session is RESTORED through the
  # refresh token, whose new access token no longer grants the skills scope.
  self.scopes=[STANDINGS,IMPLANTS];since=len(self.requests)
  p.reload(wait_until='domcontentloaded');self.wait_sync()
  self.assertTrue(any('oauth/token' in u for u in self.requests[since:]),'session restored through the refresh token')
  # Every saved Sales setting and every rate derived from it survives. Per-material ESI processing
  # levels live only in memory (esiProcessingSkills, as in main 47204b5) and are not saved: without
  # the skills scope they fall back to the saved Ore Processing control, exactly as in main, where
  # the restored sync would ask /skills/ and fail.
  self.assert_skill_scope_missing_sync(since,before_inputs,before_state,
                                       keys=('tax','broker','abr','rep','eff','imp','fac','corp'))
  ore=int(before_inputs['skOre'])
  self.assertEqual((self.state()['simple'],self.state()['ice']),(ore,ore))
  self.assertIsNone(p.evaluate('esiProcessingSkills'))
 def test_renewed_session_without_skill_scope_skips_skills_and_keeps_sales_settings(self):
  self.boot();p=self.page
  self.edit_sales_manually()
  before_inputs=self.sales_settings();before_state=self.state()
  self.scopes=[STANDINGS,IMPLANTS];since=len(self.requests)
  self.expire_and_sync();self.wait_sync_button();p.evaluate('refreshNow()')
  self.assertTrue(any('oauth/token' in u for u in self.requests[since:]),'expired session RENEWED before syncing')
  self.assert_skill_scope_missing_sync(since,before_inputs,before_state)
  self.assertEqual(p.locator('#skAcc').get_attribute('data-mm-skill-source'),'manual')
  self.assertEqual(p.locator('#skBR').get_attribute('data-mm-skill-source'),'esi')
 def test_initial_callback_without_skill_scope_is_rejected_before_any_session(self):
  # Same real RSA verification as test_signed_login...; only the granted scopes differ.
  self.scopes=[STANDINGS,IMPLANTS,'esi-assets.read_assets.v1','esi-universe.read_structures.v1']
  self.page.unroute('**/*',self.route)
  self.page.route('https://mm.test/**',lambda r:r.fulfill(body='<html></html>',content_type='text/html'))
  self.page.goto('https://mm.test/index.html')
  signed=self.page.evaluate("""async scopes=>{
   const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
   const enc=o=>btoa(JSON.stringify(o)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
   const body=enc({alg:'RS256',kid:'test'})+'.'+enc({iss:'https://login.eveonline.com',aud:['114bbd2659384151ac3b0096f183dd3b','EVE Online'],exp:Math.floor(Date.now()/1000)+1200,scp:scopes,sub:'CHARACTER:EVE:90000001',name:'Synthetic pilot'});
   const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(body));
   const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);jwk.kid='test';
   sessionStorage.setItem('mm.eve.pkce',JSON.stringify({verifier:'synthetic-verifier',state:'test-state',client:'114bbd2659384151ac3b0096f183dd3b',redirect:location.origin+location.pathname,route:'',at:Date.now()}));
   return {jwk,token:body+'.'+btoa(String.fromCharCode(...new Uint8Array(sig))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')};
  }""",self.scopes)
  self.jwk=signed['jwk'];self.login_token=signed['token'];self.page.unroute('**/*');self.page.route('**/*',self.route)
  p=self.page
  p.goto('https://mm.test/index.html?code=synthetic-code&state=test-state')
  p.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent.includes('No se pudo conectar')")
  self.assertIn('permiso de lectura de skills',p.locator('#eveLoginStatus').inner_text())
  self.assertTrue(any('oauth/token' in u for u in self.requests),'the code was exchanged and the token verified')
  self.assertIsNone(p.evaluate("localStorage.getItem('mm.eve.session.v1')"),'no session is saved')
  self.assertEqual(p.locator('#evePilotName').get_attribute('data-i18n'),'sso.connect')
  self.assertFalse([u for u in self.requests if re.search(r'/(skills|standings|implants)/',u)],'no private read')
  self.assertNotIn('code=',p.url)

if __name__=='__main__':unittest.main()
