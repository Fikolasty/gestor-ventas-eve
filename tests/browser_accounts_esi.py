"""ESI-ACC-001 «Permisos Y Respaldo»: several characters, per-character optional scopes, cross-tab lock,
character switch without carried data, backup and responsive geometry. Synthetic SSO/ESI only: every request
that is not simulated is aborted; callbacks carry an RSA-signed JWT made with an ephemeral key in the page."""
import base64,json,re,time,unittest
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
from omega_build import omega_page

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'.qa-audit/accounts-esi'
CLIENT='114bbd2659384151ac3b0096f183dd3b'
KEY='mm.eve.accounts.v1'
SKILL='esi-skills.read_skills.v1';STANDINGS='esi-characters.read_standings.v1';ASSETS='esi-assets.read_assets.v1'
STRUCTURES='esi-universe.read_structures.v1';IMPLANTS='esi-clones.read_implants.v1';BLUEPRINTS='esi-characters.read_blueprints.v1'
BASE=[SKILL,STANDINGS,ASSETS,STRUCTURES]
A,B=90000001,90000002
NAMES={A:'Synthetic pilot',B:'Second Pilot With A Very Long Name For Layout'}
SKILL_NAMES=['Accounting','Broker Relations','Advanced Broker Relations','Reprocessing','Reprocessing Efficiency',
'Simple Ore Processing','Coherent Ore Processing','Variegated Ore Processing','Complex Ore Processing',
'Abyssal Ore Processing','Mercoxit Ore Processing','Ubiquitous Moon Ore Processing','Common Moon Ore Processing',
'Uncommon Moon Ore Processing','Rare Moon Ore Processing','Exceptional Moon Ore Processing','Ice Processing']
IDS={name:99000+i for i,name in enumerate(SKILL_NAMES)}
WAIT=20000

def unsigned(character,scopes):
 enc=lambda v:base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
 return enc({'alg':'RS256','kid':'test'})+'.'+enc({'scp':scopes,'sub':f'CHARACTER:EVE:{character}','aud':[CLIENT,'EVE Online'],
  'iss':'https://login.eveonline.com','exp':int(time.time())+86400,'name':NAMES[character]})+'.sig'

def record(character,refresh,scopes,gen=1):
 return {'id':character,'name':NAMES[character],'refresh':refresh,'scopes':scopes,'gen':gen,'verified':True,'addedAt':0}

class AccountsTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch();OUT.mkdir(parents=True,exist_ok=True)
 @classmethod
 def tearDownClass(cls):
  cls.browser.close();cls.pw.stop()
 def setUp(self):
  self.context=self.browser.new_context(viewport={'width':1440,'height':1000},reduced_motion='reduce',accept_downloads=True)
  self.errors=[];self.requests=[];self.authorize=[];self.held=[]
  # refresh token -> (character, scopes, next refresh); code grant -> self.code
  self.refreshes={'ra':(A,BASE+[IMPLANTS],None),'rb':(B,BASE,None)}
  self.hold_refresh=set();self.code=None;self.jwk=None
  # (character, kind) of ESI reads held by the simulated route until answer_esi releases them.
  self.hold_esi=set();self.held_esi=[]
  self.failing={B:{'standings'}}
  self.implants={A:[27169],B:[]}
  # character -> alliance name (none = no alliance); refresh tokens POSTed, in order.
  self.alliance={};self.posted=[]
  self.context.route('**/*',self.route)
  self.page=self.open()
 def tearDown(self):
  self.assertEqual(self.errors,[]);self.context.close()
 def open(self):
  page=self.context.new_page()
  page.on('pageerror',lambda e:self.errors.append(str(e)))
  page.on('dialog',lambda d:d.accept())
  page.set_default_timeout(WAIT)
  return page
 def route(self,r):
  u=r.request.url;self.requests.append(u)
  if u.startswith('https://mm.test/omega.html'):
   r.fulfill(body=omega_page().read_text(encoding='utf8'),content_type='text/html');return
  if u.startswith('https://mm.test/'):
   r.fulfill(body=(ROOT/'index.html').read_text(encoding='utf8'),content_type='text/html');return
  if 'login.eveonline.com/v2/oauth/authorize' in u:self.authorize.append(u);r.fulfill(status=204);return
  if 'oauth/token' in u:
   form=parse_qs(r.request.post_data or '')
   if form.get('grant_type')==['authorization_code']:
    token,refresh=self.code;r.fulfill(json={'access_token':token,'expires_in':1200,'refresh_token':refresh});return
   refresh=form.get('refresh_token',[''])[0];self.posted.append(refresh)
   if refresh in self.hold_refresh:self.held.append((r,refresh));return
   self.answer_refresh(r,refresh);return
  if '.well-known/oauth-authorization-server' in u:r.fulfill(json={'jwks_uri':'https://login.eveonline.com/test/jwks'});return
  if '/test/jwks' in u:r.fulfill(json={'keys':[self.jwk]});return
  if 'images.evetech.net' in u:r.fulfill(status=404);return
  if 'esi.evetech.net' not in u:r.abort();return
  m=re.search(r'/characters/(\d+)/(skills|standings|implants)/',u)
  if m:
   character,kind=int(m.group(1)),m.group(2)
   if (character,kind) in self.hold_esi:self.held_esi.append((r,character,kind));return
   self.answer_esi(r,character,kind);return
  m=re.search(r'/characters/(\d+)/\?',u)
  if m:
   character=int(m.group(1))
   if 'character' in self.failing.get(character,set()):r.fulfill(status=500,json={'error':'synthetic'});return
   r.fulfill(json={'name':'x','corporation_id':1,**({'alliance_id':character} if character in self.alliance else {})});return
  m=re.search(r'/alliances/(\d+)/',u)
  if m:r.fulfill(json={'name':self.alliance[int(m.group(1))]});return
  if '/universe/ids/' in u:
   names=json.loads(r.request.post_data or '[]')
   r.fulfill(json={'inventory_types':[{'name':n,'id':IDS.get(n,34)} for n in names]});return
  r.abort()
 def answer_esi(self,r,character,kind):
  if kind in self.failing.get(character,set()):r.fulfill(status=500,json={'error':'synthetic'});return
  # Industry (3380) and Advanced Industry (3388) feed Production's time; A has 5/4, B 1/1.
  industry=[{'skill_id':3380,'active_skill_level':5 if character==A else 1},{'skill_id':3388,'active_skill_level':4 if character==A else 1}]
  if kind=='skills':r.fulfill(json={'skills':[{'skill_id':IDS[n],'active_skill_level':4 if character==A else 1,'trained_skill_level':5,'skillpoints_in_skill':1} for n in SKILL_NAMES]+
   [{**x,'trained_skill_level':5,'skillpoints_in_skill':1} for x in industry]})
  elif kind=='standings':r.fulfill(json=[{'from_type':'faction','from_id':500001,'standing':5},{'from_type':'npc_corp','from_id':1000035,'standing':2}])
  else:r.fulfill(json=self.implants[character])
 def answer_refresh(self,r,refresh):
  if refresh not in self.refreshes:r.fulfill(status=400,json={'error':'invalid_grant'});return
  character,scopes,nxt=self.refreshes[refresh]
  body={'access_token':unsigned(character,scopes),'expires_in':1200}
  if nxt:body['refresh_token']=nxt;self.refreshes[nxt]=(character,scopes,None);del self.refreshes[refresh]
  r.fulfill(json=body)
 # ---------- helpers ----------
 def seed(self,chars,active=A,page=None,settings=None):
  page=page or self.page
  page.goto('https://mm.test/index.html',wait_until='domcontentloaded')
  page.evaluate("([k,d,s])=>{localStorage.clear();localStorage.setItem(k,JSON.stringify(d));if(s)localStorage.setItem('gestorVentas.ajustes.v1',JSON.stringify(s))}",
   [KEY,{'version':1,'client':CLIENT,'active':active,'chars':{str(c['id']):c for c in chars}},settings])
  page.reload(wait_until='domcontentloaded')
 def wait_session(self,character,page=None):
  page=page or self.page
  page.wait_for_function("n=>document.querySelector('#evePilotName').textContent===n",arg=NAMES[character])
  # The name shows before the sync starts (alliance first) while the status may still be hidden from the previous
  # sync: settled = no new simulated request for 400 ms and a final (or hidden) status.
  done="()=>/sincronizad|incompleta|Completa/.test(document.querySelector('#eveLoginStatus').textContent)||document.querySelector('#eveLoginStatus').hidden"
  deadline=time.time()+WAIT/1000;last=-1
  while time.time()<deadline:
   count=len(self.requests)
   if count==last and page.evaluate(done):return
   last=count;page.wait_for_timeout(400)
  self.fail('the ESI session did not settle')
 def doc(self,page=None):return (page or self.page).evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))")
 def open_profile(self,page=None):
  page=page or self.page
  page.evaluate("()=>{togglePanel('settings',true);document.getElementById('mm-settings-tab-1').click()}")
  page.locator('#eveAccessPanel').scroll_into_view_if_needed()
 def switch(self,character,perm,page=None):
  return (page or self.page).locator(f'#eveAccountsTable [data-char="{character}"][data-perm="{perm}"]')
 def last_scopes(self):return set(parse_qs(urlparse(self.authorize[-1]).query)['scope'][0].split())
 def sign(self,character,scopes):
  """Ephemeral RSA key: the callback verifies a real signature (as in browser_esi_settings)."""
  out=self.page.evaluate("""async ([payload])=>{
   const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
   const enc=o=>btoa(JSON.stringify(o)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
   const body=enc({alg:'RS256',kid:'test'})+'.'+enc(payload);
   const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(body));
   const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);jwk.kid='test';
   return {jwk,token:body+'.'+btoa(String.fromCharCode(...new Uint8Array(sig))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')};
  }""",[{'iss':'https://login.eveonline.com','aud':[CLIENT,'EVE Online'],'exp':int(time.time())+1200,'scp':scopes,
         'sub':f'CHARACTER:EVE:{character}','name':NAMES[character]}])
  self.jwk=out['jwk'];return out['token']
 def callback(self,character,scopes,refresh,page=None):
  page=page or self.page
  state=page.evaluate("JSON.parse(sessionStorage.getItem('mm.eve.pkce')).state")
  self.code=(self.sign(character,scopes),refresh);self.refreshes[refresh]=(character,scopes,None)
  page.goto('https://mm.test/index.html?code=synthetic&state='+state,wait_until='domcontentloaded')
 def values(self,page=None):
  return (page or self.page).evaluate("['refImp','cStdFac','cStdCorp','skAcc'].map(id=>[$(id).value,$(id).dataset.mmSettingSource||$(id).dataset.mmSkillSource||'manual'])")

 # ---------- flows ----------
 def test_incremental_permission_remove_permission_and_other_character_callback(self):
  self.seed([record(A,'ra',BASE+[IMPLANTS]),record(B,'rb',BASE)]);self.wait_session(A);self.open_profile();p=self.page
  self.assertEqual(self.switch(A,'implants').get_attribute('aria-checked'),'true')
  self.assertEqual(self.switch(B,'implants').get_attribute('aria-checked'),'false')
  self.assertEqual(self.switch(B,'blueprints').get_attribute('aria-label'),'Planos · '+NAMES[B])
  # Activar Planos on A: base ∪ granted (Implants) ∪ Planos.
  self.switch(A,'blueprints').click();p.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  self.assertEqual(self.last_scopes(),set(BASE+[IMPLANTS,BLUEPRINTS]))
  self.assertEqual(p.evaluate("JSON.parse(sessionStorage.getItem('mm.eve.pkce')).intent.char"),A)
  self.callback(A,BASE+[IMPLANTS,BLUEPRINTS],'ra2');self.wait_session(A);self.open_profile()
  self.assertEqual(self.switch(A,'blueprints').get_attribute('aria-checked'),'true')
  self.assertEqual(self.doc()['chars'][str(A)]['refresh'],'ra2')
  # Quitar Planos: the local refresh is forgotten at once and EVE is asked again without that scope.
  self.switch(A,'blueprints').click();p.wait_for_function(f"()=>JSON.parse(localStorage.getItem('{KEY}')).chars['{A}'].refresh===null")
  p.wait_for_function("n=>document.querySelector('#evePilotName').textContent!==n",arg=NAMES[A])
  self.assertEqual(self.last_scopes(),set(BASE+[IMPLANTS]))
  self.assertEqual(self.doc()['chars'][str(B)]['refresh'],'rb','the other record is untouched')
  self.assertEqual(p.locator(f'#eveAccountsTable [data-row="{A}"] [data-act="reconnect"]').count(),1)
  # The consent for A comes back with B: the token is discarded, no record changes.
  before=p.evaluate(f"localStorage.getItem('{KEY}')")
  self.callback(B,BASE+[BLUEPRINTS],'rb-new')
  p.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent==='Otro Personaje'")
  self.assertEqual(p.evaluate(f"localStorage.getItem('{KEY}')"),before)
  self.assertFalse(any('rb-new' in json.dumps(v) for v in [self.doc()]))

 def test_switching_character_restores_manual_values_and_settings_never_save_esi_values(self):
  self.seed([record(A,'ra',BASE+[IMPLANTS]),record(B,'rb',BASE)]);self.wait_session(A);p=self.page
  self.assertEqual(self.values(),[['0.02','esi'],['5','esi'],['2','esi'],['4','esi']])
  p.evaluate('stSaveNow()')
  saved=json.loads(p.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')"))['f']
  self.assertEqual((saved['refImp'],saved['cStdFac'],saved['cStdCorp'],saved['skAcc']),('0.04','0','0','0'),'Settings keep the manual values')
  self.open_profile();p.locator(f'#eveAccountsTable [data-row="{B}"] [data-act="use"]').click()
  self.wait_session(B)
  # B has no Implants scope and its standings fail (500): the manual values come back, never A's.
  self.assertEqual(self.values()[:3],[['0.04','manual'],['0','manual'],['0','manual']])
  self.assertEqual(self.values()[3],['1','esi'])
  self.assertIn('Manual',p.locator('#refImp').locator('xpath=ancestor::*[contains(@class,"st-f")][1]').locator('.mm-setting-source').inner_text())
  self.assertAlmostEqual(p.evaluate('C.ref.imp'),.04)
  self.assertEqual(self.doc()['active'],B)
  p.evaluate('stSaveNow()');p.reload(wait_until='domcontentloaded');self.wait_session(B)
  saved=json.loads(p.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')"))['f']
  self.assertEqual((saved['refImp'],saved['cStdFac'],saved['cStdCorp']),('0.04','0','0'))

 def test_forget_in_another_page_during_a_held_refresh_drops_the_session_and_keeps_no_token(self):
  self.seed([record(A,'ra',BASE+[IMPLANTS])]);self.wait_session(A);p1=self.page
  p2=self.open();p2.goto('https://mm.test/index.html',wait_until='domcontentloaded');self.wait_session(A,p2)
  self.refreshes['ra']=(A,BASE+[IMPLANTS],'ra-rotated');self.hold_refresh={'ra'}
  p1.evaluate("window.__realNow??=Date.now;Date.now=()=>window.__realNow()+3600000;$('eveSync').click()")
  deadline=time.time()+15
  while not self.held and time.time()<deadline:p1.wait_for_timeout(50)
  self.assertTrue(self.held,'page 1 holds the refresh POST inside the lock')
  self.open_profile(p2)
  p2.locator(f'#eveAccountsTable [data-row="{A}"] [data-act="forget"]').click()
  p2.wait_for_timeout(300)
  self.assertIsNotNone(self.doc(p2)['chars'].get(str(A)),'Forget waits for the lock')
  route,refresh=self.held.pop();self.hold_refresh=set();self.answer_refresh(route,refresh)
  p2.wait_for_function(f"()=>!JSON.parse(localStorage.getItem('{KEY}')).chars['{A}']")
  p1.wait_for_function("()=>document.querySelector('#evePilotName').dataset.i18n==='sso.connect'")
  self.assertNotIn('ra-rotated',p1.evaluate(f"localStorage.getItem('{KEY}')"))
  p1.wait_for_timeout(300)
  self.assertIsNone(self.doc(p1)['chars'].get(str(A)),'page 1 never writes the record back')
  self.assertEqual(p1.evaluate("window.mmProductionInventoryAuth.identity()"),None)

 def wait_held(self,page):
  deadline=time.time()+15
  while not self.held and time.time()<deadline:page.wait_for_timeout(50)
  self.assertTrue(self.held,'the refresh POST is held inside the lock')

 def test_a_restore_in_flight_follows_the_character_another_page_activates(self):
  # REVISION-1-1 P0: page 1 is restoring A (POST held, no session yet) when page 2 makes B the active record.
  self.seed([record(A,'ra',BASE+[IMPLANTS]),record(B,'rb',BASE)]);self.wait_session(A);p1=self.page
  p2=self.open();p2.goto('https://mm.test/index.html',wait_until='domcontentloaded');self.wait_session(A,p2)
  self.hold_refresh={'ra'};p1.reload(wait_until='domcontentloaded');self.wait_held(p1)
  self.assertIsNone(p1.evaluate("window.mmProductionInventoryAuth.identity()"))
  p2.evaluate(f"()=>{{const d=JSON.parse(localStorage.getItem('{KEY}'));d.active={B};localStorage.setItem('{KEY}',JSON.stringify(d));}}")
  p1.wait_for_timeout(300)
  route,refresh=self.held.pop();self.hold_refresh=set();self.answer_refresh(route,refresh)
  self.wait_session(B,p1);p1.wait_for_timeout(500)
  self.assertEqual(p1.evaluate("window.mmProductionInventoryAuth.identity().id"),B,'the ESI session is the active record')
  self.assertEqual(p1.evaluate("document.querySelector('#evePilotName').textContent"),NAMES[B])
  self.assertEqual(self.doc(p1)['active'],B)

 def test_failed_skills_after_a_switch_restore_ore_level_and_custom_accounting(self):
  # REVISION-1-1 P0: manual ore level 2 and a custom 4 % sales tax (Accounting «Personalizado») before A syncs.
  self.failing={B:{'standings','skills'}}
  self.seed([record(A,'ra',BASE),record(B,'rb',BASE)],settings={'v':1,'f':{'skOre':'2','cTax':'4'},'ui':{'light':False}})
  self.wait_session(A);p=self.page
  fields="['skOre','skAcc','cTax'].map(id=>[$(id).value,$(id).dataset.mmSkillSource||'manual'])"
  self.assertEqual(p.evaluate(fields),[['4','esi'],['4','esi'],['4.2','manual']],'A synced its levels')
  p.evaluate('stSaveNow()')
  saved=json.loads(p.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')"))['f']
  self.assertEqual((saved['skOre'],saved['skAcc'],saved['cTax']),('2','x','4'),'Settings keep the manual values, linked tax included')
  # B's skills fail: nothing of A stays, and the custom Accounting option comes back with its tax.
  self.open_profile();p.locator(f'#eveAccountsTable [data-row="{B}"] [data-act="use"]').click();self.wait_session(B)
  self.assertEqual(p.evaluate(fields),[['2','manual'],['x','manual'],['4','manual']])
  self.assertAlmostEqual(p.evaluate('C.tax'),.04)
  p.evaluate('stSaveNow()');p.reload(wait_until='domcontentloaded');self.wait_session(B)
  self.assertEqual(p.evaluate(fields),[['2','manual'],['x','manual'],['4','manual']],'after reload')

 def use(self,character,page=None):
  page=page or self.page;self.open_profile(page)
  page.locator(f'#eveAccountsTable [data-row="{character}"] [data-act="use"]').click();self.wait_session(character,page)

 def test_switching_character_never_changes_the_manual_production_skills(self):
  # IND-04: Industry and Advanced Industry of the profile are manual entries; «Sincronizar Habilidades» is gone, so
  # no character (A or B) ever writes them: switching the active character leaves the levels and the time as typed.
  self.seed([record(A,'ra',BASE),record(B,'rb',BASE)]);self.wait_session(A);p=self.page
  levels="[ProductionUI.state.industry,ProductionUI.state.advanced]";time_="ProductionUI.calculate().seconds"
  show="""()=>{togglePanel('settings',false);selectAppModule('production');ProductionUI.setTab('plan');
   document.querySelector('#fp-industry-profile').open=true;ProductionUI.render()}"""
  p.evaluate("()=>{ProductionUI.state.industry=2;ProductionUI.state.advanced=1}");p.evaluate(show)
  manual=p.evaluate(time_);self.assertGreater(manual,0)
  self.assertEqual(p.locator('[data-production-skills]').count(),0,'the button was retired')
  self.use(B)
  self.assertEqual(p.evaluate(levels),[2,1],'the manual levels stay, never those of A or B')
  self.assertEqual(p.evaluate(time_),manual)
  # A level typed by the user stays when the character changes again.
  p.evaluate(show)
  p.evaluate("""()=>{const e=document.querySelector('#fp-industry-profile input[data-state="industry"]');e.value='3';
   e.dispatchEvent(new Event('change',{bubbles:true}))}""")
  self.use(A)
  self.assertEqual(p.evaluate(levels),[3,1])

 def test_consent_round_trip_keeps_the_manual_production_skills_and_ignores_an_old_draft_field(self):
  # IND-04: the consent draft no longer carries levels. REVISION-1-1 P1: a draft of the previous version carries in its
  # state the levels copied from the active character and, in skillManual, the manual ones: the manual ones come back.
  self.refreshes['ra']=(A,[SKILL,STANDINGS],None)
  self.seed([record(A,'ra',[SKILL,STANDINGS]),record(B,'rb',BASE)]);self.wait_session(A);p=self.page
  levels="[ProductionUI.state.industry,ProductionUI.state.advanced]";time_="ProductionUI.calculate().seconds"
  p.evaluate("""()=>{ProductionUI.state.industry=2;ProductionUI.state.advanced=1;togglePanel('settings',false);
   selectAppModule('production');ProductionUI.setTab('plan');document.querySelector('#fp-industry-profile').open=true;ProductionUI.render()}""")
  manual=p.evaluate(time_)
  p.evaluate("ProductionUI.setTab('materials')");p.locator('#fp-materials [data-import-fetch]').click()
  p.wait_for_function("()=>sessionStorage.getItem('mm.production.authDraft')")
  self.assertNotIn('skillManual',p.evaluate("JSON.parse(sessionStorage.getItem('mm.production.authDraft'))"))
  p.evaluate("()=>{const d=JSON.parse(sessionStorage.getItem('mm.production.authDraft'));d.state.industry=5;d.state.advanced=4;d.skillManual={industry:2,advanced:1};sessionStorage.setItem('mm.production.authDraft',JSON.stringify(d))}")
  self.callback(A,[SKILL,STANDINGS]+[ASSETS,STRUCTURES],'ra2');self.wait_session(A)
  self.assertEqual(p.evaluate(levels),[2,1],'the manual levels of the old map come back; the copied ESI ones are dropped')
  self.assertEqual(p.evaluate(time_),manual)
  self.use(B)
  self.assertEqual(p.evaluate(levels),[2,1],'the manual levels stay, never those of A')
  self.assertEqual(p.evaluate(time_),manual)

 def test_consent_back_after_another_page_made_b_active_keeps_the_manual_production_skills(self):
  # IND-04: A asked for consent; meanwhile another page made B the active record: B is timed with the manual levels.
  self.refreshes['ra']=(A,[SKILL,STANDINGS],None)
  self.seed([record(A,'ra',[SKILL,STANDINGS]),record(B,'rb',BASE)]);self.wait_session(A);p=self.page
  levels="[ProductionUI.state.industry,ProductionUI.state.advanced]";time_="ProductionUI.calculate().seconds"
  p.evaluate("""()=>{ProductionUI.state.industry=2;ProductionUI.state.advanced=1;togglePanel('settings',false);
   selectAppModule('production');ProductionUI.setTab('plan');document.querySelector('#fp-industry-profile').open=true;ProductionUI.render()}""")
  manual=p.evaluate(time_)
  p.evaluate("ProductionUI.setTab('materials')");p.locator('#fp-materials [data-import-fetch]').click()
  p.wait_for_function("()=>sessionStorage.getItem('mm.production.authDraft')")
  # REVISION-1-1 P1: a draft of the previous version (A's levels copied into its state, the manual ones in skillManual).
  p.evaluate("()=>{const d=JSON.parse(sessionStorage.getItem('mm.production.authDraft'));d.state.industry=5;d.state.advanced=4;d.skillManual={industry:2,advanced:1};sessionStorage.setItem('mm.production.authDraft',JSON.stringify(d))}")
  p.evaluate(f"()=>{{const d=JSON.parse(localStorage.getItem('{KEY}'));d.active={B};localStorage.setItem('{KEY}',JSON.stringify(d));}}")
  self.callback(A,[SKILL,STANDINGS,ASSETS,STRUCTURES],'ra2');self.wait_session(B)
  self.assertEqual(p.evaluate("window.mmProductionInventoryAuth.identity().id"),B)
  self.assertEqual(p.evaluate(levels),[2,1],'B is timed with the manual levels, never those of A')
  self.assertEqual(p.evaluate(time_),manual)

 def test_inventory_consent_for_a_sin_acceso_record_never_imports_the_stock_of_b(self):
  # REVISION-3-2 P0: A is active «Sin Acceso»; Production fixes A once for the draft and the consent. Another page
  # makes B (with assets) active before the return: A's token never imports B's inventory into the saved system.
  self.seed([record(A,None,BASE),record(B,'rb',BASE)]);p=self.page
  p.evaluate("()=>{togglePanel('settings',false);selectAppModule('production');ProductionUI.setTab('materials');ProductionUI.render()}")
  p.locator('#fp-materials [data-import-fetch]').click()
  p.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  self.assertEqual(p.evaluate("JSON.parse(sessionStorage.getItem('mm.production.authDraft')).char"),A,'the draft names A')
  self.assertEqual(p.evaluate("JSON.parse(sessionStorage.getItem('mm.eve.pkce')).intent.char"),A,'the consent is for A')
  p.evaluate(f"()=>{{const d=JSON.parse(localStorage.getItem('{KEY}'));d.active={B};localStorage.setItem('{KEY}',JSON.stringify(d));}}")
  self.callback(A,BASE,'ra2');self.wait_session(B);p.wait_for_timeout(800)
  self.assertEqual(p.evaluate("window.mmProductionInventoryAuth.identity().id"),B)
  self.assertFalse([u for u in self.requests if f'/characters/{B}/assets/' in u],'B\'s inventory is never imported')

 def test_a_record_forgotten_and_connected_again_in_another_page_replaces_the_old_token(self):
  # REVISION-2-2 P1: page 1 handles the storage events only after page 2 forgot A and connected it again.
  # Every storage listener of page 1 is wrapped so the test can hold its events and deliver them later.
  self.page.add_init_script("""(()=>{window.__held=null;const add=window.addEventListener;
   window.addEventListener=function(type,fn,opt){
    if(type==='storage'){const inner=fn;fn=function(e){if(window.__held){if(!window.__held.includes(e))window.__held.push(e);return;}
     return typeof inner==='function'?inner.call(this,e):inner.handleEvent(e);};}
    return add.call(this,type,fn,opt);};})()""")
  self.seed([record(A,'ra',BASE+[IMPLANTS])]);self.wait_session(A);p1=self.page
  p2=self.open();p2.goto('https://mm.test/index.html',wait_until='domcontentloaded');self.wait_session(A,p2)
  self.assertTrue(p1.evaluate("window.mmProductionInventoryAuth.identity().assets"))
  p1.evaluate("window.__held=[]")
  self.open_profile(p2);p2.locator(f'#eveAccountsTable [data-row="{A}"] [data-act="forget"]').click()
  p2.wait_for_function(f"()=>!JSON.parse(localStorage.getItem('{KEY}')).chars['{A}']")
  p2.evaluate("$('eveProfileConnect').click()");p2.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  # The new consent has no inventory access: nothing of the old token may survive in page 1.
  self.callback(A,[SKILL,STANDINGS],'ra-new',page=p2);self.wait_session(A,p2)
  self.assertGreater(p1.evaluate("window.__held.length"),1)
  p1.evaluate("""()=>{const held=window.__held;window.__held=null;
   for(const e of held)window.dispatchEvent(new StorageEvent('storage',{key:e.key,oldValue:e.oldValue,newValue:e.newValue,url:e.url}));}""")
  p1.wait_for_function("()=>window.mmProductionInventoryAuth.identity()?.assets===false")
  self.wait_session(A,p1)
  # An ordinary rotation in page 2 keeps page 1's access token: page 1 never renews.
  self.refreshes['ra-new']=(A,[SKILL,STANDINGS],'ra-rot');start=len(self.posted)
  p2.evaluate("window.__realNow??=Date.now;Date.now=()=>window.__realNow()+3600000;$('eveSync').click()")
  p2.wait_for_function(f"()=>JSON.parse(localStorage.getItem('{KEY}')).chars['{A}'].refresh==='ra-rot'")
  p1.wait_for_timeout(800)
  self.assertEqual(self.posted[start:],['ra-new'],'only page 2 renewed')
  self.assertEqual(p1.evaluate("window.mmProductionInventoryAuth.identity()?.id"),A,'page 1 keeps its session')

 def test_the_automatic_market_follows_the_character_and_drops_the_previous_market_prices(self):
  # REVISION-2-2 P1: a manual price typed for UALX-3 (BRAVE) never prices HY-RWO.
  self.alliance={A:'Brave Collective'}
  self.seed([record(A,'ra',BASE),record(B,'rb',BASE)]);self.wait_session(A);p=self.page
  hub="activeNullMarket()";prices="Object.keys(S.refinedMan.null)"
  self.assertEqual(p.evaluate(hub),'UALX-3')
  p.evaluate("S.refinedMan.null.tritanium=123")
  self.use(B)
  self.assertEqual(p.evaluate(hub),'HY-RWO','B has no alliance');self.assertEqual(p.evaluate(prices),[])
  # Same with a failed alliance lookup.
  self.use(A);self.assertEqual(p.evaluate(hub),'UALX-3');p.evaluate("S.refinedMan.null.tritanium=123")
  self.failing[B]={'standings','character'};self.use(B)
  self.assertEqual(p.evaluate(hub),'HY-RWO');self.assertEqual(p.evaluate(prices),[])

 def test_a_refused_clear_all_or_import_keeps_the_pending_settings_edit(self):
  # REVISION-2-2 P1: storage full refuses the operation; the edit made just before it is still saved.
  self.seed([record(A,'ra',BASE)]);self.wait_session(A);self.open_profile();p=self.page
  p.evaluate("""()=>{const real=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
   if(k==='mm.backup.restoring')throw new DOMException('full','QuotaExceededError');return real.call(this,k,v);};}""")
  full="()=>document.querySelector('#eveLoginStatus').textContent==='Almacenamiento Lleno'"
  saved=lambda:json.loads(p.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')") or '{"f":{}}')['f'].get('cMargin')
  p.evaluate("()=>{const e=$('cMargin');e.value='61';e.dispatchEvent(new Event('input',{bubbles:true}));$('eveClearAll').click();}")
  p.wait_for_function(full);p.wait_for_timeout(600)
  self.assertEqual(saved(),'61','after a refused Clear All')
  p.evaluate("$('eveLoginStatus').textContent=''")
  # The edit lands right before the import handler reads the file.
  p.evaluate("""()=>document.querySelector('[data-backup-file]').addEventListener('change',()=>{const e=$('cMargin');e.value='62';
   e.dispatchEvent(new Event('input',{bubbles:true}));},{capture:true,once:true})""")
  self.import_file(json.dumps({'version':1,'app':'market-moves','exportedAt':'2026-12-10T10:00:00.000Z','plans':{},'settings':{'mm.nullMarket.v1':'UALX-3'}}))
  p.wait_for_function(full);p.wait_for_timeout(600)
  self.assertEqual(saved(),'62','after a refused import')
  p.reload(wait_until='domcontentloaded');self.wait_session(A)
  self.assertEqual(p.evaluate("$('cMargin').value"),'62','after reload')

 def test_a_consent_older_than_clear_all_in_another_page_never_recreates_the_record(self):
  # OQ-032 (revision accepted by the owner): page 1 asks EVE for Planos; page 2 runs «Borrar Todo» meanwhile.
  self.seed([record(A,'ra',BASE)]);self.wait_session(A);self.open_profile();p1=self.page
  p2=self.open();p2.goto('https://mm.test/index.html',wait_until='domcontentloaded');self.wait_session(A,p2)
  self.switch(A,'blueprints').click();p1.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  self.open_profile(p2)
  with p1.expect_navigation(timeout=WAIT):
   with p2.expect_navigation(timeout=WAIT):p2.locator('#eveClearAll').click()
  p1.wait_for_load_state('domcontentloaded')
  self.assertIsNone(p1.evaluate(f"localStorage.getItem('{KEY}')"))
  self.callback(A,BASE+[BLUEPRINTS],'ra2')
  p1.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent==='Permiso Desactualizado'")
  p1.wait_for_timeout(500)
  self.assertIsNone(p1.evaluate(f"localStorage.getItem('{KEY}')"),'the old consent never recreates the record')

 def test_custom_jita_broker_survives_sync_switch_and_reload(self):
  # REVISION-1-2 P1: a typed 4 % Jita broker (Broker Relations and standings at zero) is the manual value.
  self.failing={B:{'standings','skills'}}
  self.seed([record(A,'ra',BASE),record(B,'rb',BASE)],settings={'v':1,'f':{'cBroker':'4'},'ui':{'light':False}})
  self.wait_session(A);p=self.page
  self.assertNotEqual(p.evaluate("$('cBroker').value"),'4','A synced Broker Relations and standings')
  p.evaluate('stSaveNow()')
  self.assertEqual(json.loads(p.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')"))['f']['cBroker'],'4','saved while synced')
  self.use(B)
  self.assertEqual(p.evaluate("$('cBroker').value"),'4','after the switch');self.assertAlmostEqual(p.evaluate('C.broker'),.04)
  p.evaluate('stSaveNow()');p.reload(wait_until='domcontentloaded');self.wait_session(B)
  self.assertEqual(p.evaluate("$('cBroker').value"),'4','after reload');self.assertAlmostEqual(p.evaluate('C.broker'),.04)

 def test_switching_while_a_profile_update_is_in_flight_syncs_the_new_character(self):
  # REVISION-1-2 P1: «Actualizar Perfil» of A is held when B becomes active; B still syncs by itself.
  self.seed([record(A,'ra',BASE),record(B,'rb',BASE)]);self.wait_session(A);p=self.page
  self.hold_esi={(A,'skills')};p.evaluate("$('eveSync').click()")
  deadline=time.time()+15
  while not self.held_esi and time.time()<deadline:p.wait_for_timeout(50)
  self.assertTrue(self.held_esi,'A\'s update is in flight');self.assertTrue(p.evaluate("$('eveSync').disabled"))
  self.use(B)
  self.assertEqual(self.values()[3],['1','esi'],'B synced its own skills')
  self.assertFalse(p.evaluate("$('eveSync').disabled"))
  route,character,kind=self.held_esi.pop();self.hold_esi=set();self.answer_esi(route,character,kind)
  p.wait_for_timeout(800)
  self.assertEqual(self.values()[3],['1','esi'],'A\'s late answer changes nothing')
  self.assertFalse(p.evaluate("$('eveSync').disabled"))

 def test_clear_all_is_refused_when_other_pages_cannot_be_told(self):
  # REVISION-1-2 P1: the quota rejects the cross-page signal, so nothing is cleared and saves keep working.
  self.seed([record(A,'ra',BASE)]);self.wait_session(A);p1=self.page
  p2=self.open();p2.goto('https://mm.test/index.html',wait_until='domcontentloaded');self.wait_session(A,p2)
  p1.evaluate("""()=>{const real=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
   if(k==='mm.backup.restoring')throw new DOMException('full','QuotaExceededError');return real.call(this,k,v);};}""")
  edit="v=>{const e=$('cMargin');e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}"
  self.open_profile(p1);p1.locator('#eveClearAll').click()
  p1.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent==='Almacenamiento Lleno'")
  p1.wait_for_timeout(600)
  self.assertEqual(self.doc(p1)['chars'][str(A)]['refresh'],'ra','nothing was cleared')
  self.assertEqual(p1.evaluate("document.querySelector('#evePilotName').textContent"),NAMES[A],'no reload')
  # The other page was never told to freeze (REVISION-2-2: a save pending in this page is written once it thaws).
  p2.evaluate(edit,'66');p2.wait_for_timeout(600)
  self.assertIn('66',p1.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')"),'the other page saved normally')
  p1.evaluate(edit,'55');p1.wait_for_timeout(600)
  self.assertIn('55',p1.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')"),'this page thawed its saves')

 def test_import_is_refused_as_storage_full_when_other_pages_cannot_be_told(self):
  # REVISION-2-1 P1: a valid backup is not called invalid; once space is freed the same file imports.
  self.seed([record(A,'ra',BASE)]);self.wait_session(A);self.open_profile();p=self.page
  backup=json.dumps({'version':1,'app':'market-moves','exportedAt':'2026-12-10T10:00:00.000Z','plans':{},
   'settings':{'mm.nullMarket.v1':'UALX-3'}})
  p.evaluate("""()=>{const real=Storage.prototype.setItem;window.mmRealSetItem=real;Storage.prototype.setItem=function(k,v){
   if(k==='mm.backup.restoring')throw new DOMException('full','QuotaExceededError');return real.call(this,k,v);};}""")
  before=p.evaluate("JSON.stringify(Object.entries(localStorage).sort())")
  self.import_file(backup)
  p.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent==='Almacenamiento Lleno'")
  p.wait_for_timeout(600)
  self.assertEqual(p.evaluate("JSON.stringify(Object.entries(localStorage).sort())"),before,'nothing imported')
  self.assertEqual(p.evaluate("document.querySelector('#evePilotName').textContent"),NAMES[A],'no reload')
  p.evaluate("()=>{Storage.prototype.setItem=window.mmRealSetItem;}")
  with p.expect_navigation():self.import_file(backup)
  p.wait_for_load_state('domcontentloaded')
  self.assertEqual(p.evaluate("localStorage.getItem('mm.nullMarket.v1')"),'UALX-3')

 def test_clear_all_discards_pending_mining_and_other_page_saves(self):
  # REVISION-1-1 P1: page 1 has a pending Mining save; page 2 has a session whose invalidation restores fields.
  self.seed([record(A,'ra',BASE+[IMPLANTS])]);self.wait_session(A);p1=self.page
  p2=self.open();p2.goto('https://mm.test/index.html',wait_until='domcontentloaded');self.wait_session(A,p2)
  p2.evaluate("()=>{const e=$('cMargin');e.value='66';e.dispatchEvent(new Event('input',{bubbles:true}));stSaveNow();}")
  p1.evaluate("selectAppModule('mining')");p1.wait_for_function("()=>document.querySelector('#mining .mn-cmp')")
  with p2.expect_navigation(timeout=WAIT):
   with p1.expect_navigation(timeout=WAIT):
    # The reload must not reopen Mining (opening it saves its plan, as usual): leave its route first.
    p1.evaluate("""()=>{const s=document.querySelector('#mining .mn-cmp');s.value=s.value==='1'?'0':'1';
     s.dispatchEvent(new Event('change',{bubbles:true}));history.replaceState(null,'',location.pathname);$('eveClearAll').click();}""")
  for p in (p1,p2):p.wait_for_load_state('domcontentloaded')
  p1.wait_for_timeout(800)
  for p in (p1,p2):
   self.assertIsNone(p.evaluate("localStorage.getItem('marketMoves.miningPlan.v1')"),'no pending Mining save after Borrar Todo')
   self.assertNotIn('66',p.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')") or '','the other page never recreates Settings')
   self.assertIsNone(p.evaluate(f"localStorage.getItem('{KEY}')"))
   self.assertIsNone(p.evaluate("localStorage.getItem('mm.backup.restoring')"))

 def test_include_access_is_never_saved_and_resets_after_export(self):
  self.seed([record(A,'ra',BASE+[IMPLANTS]),record(B,None,BASE)]);self.wait_session(A);self.open_profile();p=self.page
  box=p.locator('[data-backup-access]');warning=p.locator('[data-backup-warning]')
  box.check();self.assertTrue(warning.is_visible());self.assertEqual(warning.inner_text(),'Contiene Acceso A Tus Personajes')
  p.evaluate('stSaveNow()');self.assertNotIn('backup',p.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')"))
  p.reload(wait_until='domcontentloaded');self.wait_session(A);self.open_profile()
  self.assertFalse(box.is_checked());self.assertTrue(warning.is_hidden())
  p.evaluate('stRestore()');self.assertFalse(box.is_checked())
  box.check()
  with p.expect_download() as info:p.locator('#eveBackupExport').click()
  data=json.loads(Path(info.value.path()).read_text(encoding='utf8'))
  self.assertFalse(box.is_checked());self.assertTrue(warning.is_hidden())
  self.assertEqual(sorted(data),['accounts','app','exportedAt','plans','settings','version'])
  self.assertEqual({c['id']:c['refresh'] for c in data['accounts']['chars']},{A:'ra',B:None})
  with p.expect_download() as info:p.locator('#eveBackupExport').click()
  text=Path(info.value.path()).read_text(encoding='utf8')
  self.assertNotIn('refresh',text);self.assertNotIn('"ra"',text)

 def import_file(self,payload):
  self.page.locator('[data-backup-file]').set_input_files(files=[{'name':'backup.json','mimeType':'application/json','buffer':payload.encode()}])

 def test_import_and_clear_all_discard_a_pending_settings_save(self):
  self.seed([record(A,'ra',BASE)]);self.wait_session(A);self.open_profile();p=self.page
  p.evaluate("localStorage.setItem('foreign.key','kept')")
  backup={'version':1,'app':'market-moves','exportedAt':'2026-12-10T10:00:00.000Z','plans':{},
   'settings':{'gestorVentas.ajustes.v1':json.dumps({'v':1,'f':{'cMargin':'7'},'ui':{'light':False}}),'mm.nullMarket.v1':'UALX-3'}}
  # Invalid backup: rejected, nothing written.
  before=p.evaluate("JSON.stringify(Object.entries(localStorage).sort())")
  self.import_file('{"version":2}')
  p.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent==='Respaldo No Válido'")
  self.assertEqual(p.evaluate("JSON.stringify(Object.entries(localStorage).sort())"),before)
  # Valid backup imported less than 250 ms after an edit: the edit never comes back.
  p.evaluate("()=>{const e=$('cMargin');e.value='33';e.dispatchEvent(new Event('input',{bubbles:true}));}")
  with p.expect_navigation():self.import_file(json.dumps(backup))
  p.wait_for_load_state('domcontentloaded');p.wait_for_timeout(600)
  saved=json.loads(p.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')"))
  self.assertEqual(saved['f'].get('cMargin'),'7')
  self.assertEqual(p.evaluate("localStorage.getItem('mm.nullMarket.v1')"),'UALX-3')
  self.assertEqual(self.doc()['chars'][str(A)]['refresh'],'ra','a backup without access keeps the records')
  # Clear All with a pending edit: only the whitelist goes; the foreign key survives.
  self.open_profile()
  p.evaluate("()=>{const e=$('cMargin');e.value='44';e.dispatchEvent(new Event('input',{bubbles:true}));}")
  with p.expect_navigation():p.locator('#eveClearAll').click()
  p.wait_for_load_state('domcontentloaded');p.wait_for_timeout(600)
  self.assertNotIn('44',p.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')") or '')
  self.assertIsNone(p.evaluate(f"localStorage.getItem('{KEY}')"))
  self.assertEqual(p.evaluate("localStorage.getItem('foreign.key')"),'kept')

 def test_omega_library_round_trips_and_clears_in_the_local_build(self):
  # REVISION-1-1 P1: only the --omega-local build carries the Plan Omega library (D5); there it joins the backup.
  p=self.page;lib_key='marketMoves.omegaLibrary.v1'
  p.goto('https://mm.test/omega.html',wait_until='domcontentloaded')
  p.evaluate("""()=>{localStorage.clear();OmegaPersistence.save(localStorage,{version:1,
   profiles:[{id:'pilot',name:'Pilot',source:'manual',skills:{3386:4}}],fittings:[],scenarios:[],draft:null});}""")
  lib=p.evaluate(f"localStorage.getItem('{lib_key}')");self.assertIn('Pilot',lib)
  self.open_profile()
  with p.expect_download() as info:p.locator('#eveBackupExport').click()
  text=Path(info.value.path()).read_text(encoding='utf8')
  self.assertEqual(json.loads(text)['plans'][lib_key],lib)
  with p.expect_navigation():p.locator('#eveClearAll').click()
  p.wait_for_load_state('domcontentloaded')
  self.assertIsNone(p.evaluate(f"localStorage.getItem('{lib_key}')"),'Borrar Todo removes the library')
  self.open_profile()
  with p.expect_navigation():self.import_file(text)
  p.wait_for_load_state('domcontentloaded')
  self.assertEqual(p.evaluate(f"localStorage.getItem('{lib_key}')"),lib,'round trip')
  # The published build never sees it: not exported, and a backup carrying it is rejected.
  p.goto('https://mm.test/index.html',wait_until='domcontentloaded');self.open_profile()
  with p.expect_download() as info:p.locator('#eveBackupExport').click()
  self.assertNotIn(lib_key,Path(info.value.path()).read_text(encoding='utf8'))
  self.import_file(text)
  p.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent==='Respaldo No Válido'")
  self.assertEqual(p.evaluate(f"localStorage.getItem('{lib_key}')"),lib)

 def test_forget_during_the_first_refresh_without_web_locks_activates_the_promoted_record(self):
  # REVISION-3-1 P0: no navigator.locks; A's first refresh is held when the same page forgets A.
  self.page.add_init_script("Object.defineProperty(Navigator.prototype,'locks',{get:()=>undefined,configurable:true})")
  self.seed([record(A,'ra',BASE+[IMPLANTS]),record(B,'rb',BASE)]);p=self.page
  self.assertIsNone(p.evaluate("navigator.locks"))
  self.wait_session(A)
  self.hold_refresh={'ra'};p.reload(wait_until='domcontentloaded');self.wait_held(p)
  self.assertIsNone(p.evaluate("window.mmProductionInventoryAuth.identity()"))
  self.open_profile();p.locator(f'#eveAccountsTable [data-row="{A}"] [data-act="forget"]').click()
  p.wait_for_timeout(300)
  route,refresh=self.held.pop();self.hold_refresh=set();self.answer_refresh(route,refresh)
  p.wait_for_function(f"()=>!JSON.parse(localStorage.getItem('{KEY}')).chars['{A}']")
  self.wait_session(B);p.wait_for_timeout(500)
  self.assertEqual(self.doc()['active'],B)
  self.assertEqual(p.evaluate("window.mmProductionInventoryAuth.identity()?.id"),B,'Production uses the promoted record')
  self.assertEqual(p.evaluate("document.querySelector('#evePilotName').textContent"),NAMES[B])

 def test_a_rolled_back_import_thaws_the_other_page_instead_of_reloading_it(self):
  # REVISION-3-1 P1: page 1's import fails after the signal (cache write over quota) and is rolled back.
  self.seed([record(A,'ra',BASE)]);self.wait_session(A);p1=self.page
  p2=self.open();p2.goto('https://mm.test/index.html',wait_until='domcontentloaded');self.wait_session(A,p2)
  # Page 2's Settings save stays pending long enough to cross the whole import.
  p2.evaluate("""()=>{window.__alive=1;const later=window.setTimeout;window.setTimeout=(f,ms,...a)=>later(f,ms===250?3000:ms,...a);
   const e=$('cMargin');e.value='77';e.dispatchEvent(new Event('input',{bubbles:true}));}""")
  p1.evaluate("""()=>{const real=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
   if(k==='mm.esi.cache.v1')throw new DOMException('full','QuotaExceededError');return real.call(this,k,v);};}""")
  self.open_profile(p1)
  self.import_file(json.dumps({'version':1,'app':'market-moves','exportedAt':'2026-12-10T10:00:00.000Z','plans':{},
   'settings':{'mm.nullMarket.v1':'UALX-3'}}))
  p1.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent==='Respaldo No Válido'")
  self.assertIsNone(p1.evaluate("localStorage.getItem('mm.backup.restoring')"))
  p2.wait_for_function("()=>(localStorage.getItem('gestorVentas.ajustes.v1')||'').includes('\"cMargin\":\"77\"')",timeout=WAIT)
  self.assertEqual(p2.evaluate("window.__alive"),1,'page 2 was not reloaded')
  self.assertEqual(p2.evaluate("$('cMargin').value"),'77')

 def test_a_rolled_back_import_never_rewrites_a_settings_save_already_done_in_the_other_page(self):
  # REVISION-4-1 P1: page 2 saved its edit long ago; page 1 saves a newer one, then its import is rolled back.
  # Page 2 thaws with nothing pending: the newer Settings of page 1 stay.
  self.seed([record(A,'ra',BASE)]);self.wait_session(A);p1=self.page
  p2=self.open();p2.goto('https://mm.test/index.html',wait_until='domcontentloaded');self.wait_session(A,p2)
  saved=lambda:json.loads(p1.evaluate("localStorage.getItem('gestorVentas.ajustes.v1')") or '{"f":{}}')['f'].get('cMargin')
  p2.evaluate("()=>{const e=$('cMargin');e.value='70';e.dispatchEvent(new Event('input',{bubbles:true}));}")
  p2.wait_for_timeout(600);self.assertEqual(saved(),'70','page 2 saved its edit')
  p1.evaluate("()=>{const e=$('cMargin');e.value='71';e.dispatchEvent(new Event('input',{bubbles:true}));}")
  p1.wait_for_timeout(600);self.assertEqual(saved(),'71','page 1 saved the newer edit')
  p1.evaluate("""()=>{const real=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
   if(k==='mm.esi.cache.v1')throw new DOMException('full','QuotaExceededError');return real.call(this,k,v);};}""")
  self.open_profile(p1)
  self.import_file(json.dumps({'version':1,'app':'market-moves','exportedAt':'2026-12-10T10:00:00.000Z','plans':{},
   'settings':{'mm.nullMarket.v1':'UALX-3'}}))
  p1.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent==='Respaldo No Válido'")
  p2.wait_for_timeout(1000)
  self.assertEqual(saved(),'71','the page with nothing pending never writes its older Settings again')

 def test_add_character_with_the_active_record_sin_acceso_asks_only_for_the_base(self):
  # REVISION-3-1 P1: A is active without access and has optional permissions; B is a new character.
  wallet='esi-wallet.read_character_wallet.v1'
  self.seed([record(A,None,BASE+[IMPLANTS,wallet])]);p=self.page;self.open_profile()
  p.wait_for_function(f"()=>document.querySelector('#eveAccountsTable [data-row=\"{A}\"]')")
  self.assertTrue(p.locator('#eveAddCharacter').is_visible(),'«Añadir Personaje» stays available')
  # «Conectar» is aimed at A and keeps A's permissions.
  p.locator('#eveProfileConnect').click();p.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  self.assertEqual(p.evaluate("JSON.parse(sessionStorage.getItem('mm.eve.pkce')).intent.char"),A)
  self.assertEqual(self.last_scopes(),set(BASE+[IMPLANTS,wallet]))
  p.evaluate("sessionStorage.removeItem('mm.eve.pkce')")
  p.locator('#eveAddCharacter').click();p.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  self.assertIsNone(p.evaluate("JSON.parse(sessionStorage.getItem('mm.eve.pkce')).intent.char"))
  self.assertEqual(self.last_scopes(),set(BASE),'an open consent asks only for the base')
  self.callback(B,BASE,'rb2')
  p.wait_for_function(f"()=>!!JSON.parse(localStorage.getItem('{KEY}')).chars['{B}']")
  d=self.doc()
  self.assertEqual(d['chars'][str(B)]['scopes'],BASE)
  self.assertEqual((d['chars'][str(A)]['refresh'],d['chars'][str(A)]['scopes']),(None,BASE+[IMPLANTS,wallet]),'A untouched')

 def test_clear_cache_sends_the_next_lookup_back_to_esi(self):
  self.seed([record(A,'ra',BASE)]);self.wait_session(A);self.open_profile();p=self.page
  count=lambda:sum('/universe/ids/' in u and 'compatibility_date' not in u for u in self.requests)
  p.evaluate("resolveIds(['Tritanium'])");p.wait_for_function("()=>idCache.tritanium!==undefined")
  first=count();p.evaluate("resolveIds(['Tritanium'])");p.wait_for_timeout(200)
  self.assertEqual(count(),first,'cached')
  p.evaluate("localStorage.setItem('mm.esi.cache.v1',JSON.stringify({version:1,chars:{'90000001':{x:1}}}))")
  p.locator('#eveClearCache').click();p.wait_for_function("()=>document.querySelector('#eveLoginStatus').textContent==='Caché Borrada'")
  p.evaluate("resolveIds(['Tritanium'])");p.wait_for_timeout(300)
  self.assertEqual(count(),first+1,'the next lookup goes back to the simulated route')
  self.assertEqual(json.loads(p.evaluate("localStorage.getItem('mm.esi.cache.v1')")),{'version':1,'chars':{}})
  self.assertEqual(self.doc()['chars'][str(A)]['refresh'],'ra','tokens untouched')

 def test_geometry_accessibility_and_keyboard(self):
  NAMES[90000003]='Third pilot'
  self.seed([record(A,'ra',BASE+[IMPLANTS]),record(B,'rb',BASE),record(90000003,None,BASE)])
  self.wait_session(A);self.open_profile();p=self.page
  switches=p.locator('#eveAccountsTable [role=switch]')
  self.assertEqual(switches.count(),18)
  labels=switches.evaluate_all("s=>s.map(e=>e.getAttribute('aria-label'))")
  self.assertTrue(all(' · ' in l and l.split(' · ')[1] for l in labels))
  for lang in ['es','en']:
   p.evaluate('setLang',lang)
   for width in [1440,1024,980,630,390]:
    p.set_viewport_size({'width':width,'height':1100});shapes=[]
    for light in [False,True]:
     p.evaluate('x=>document.documentElement.classList.toggle("light",x)',light)
     self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(lang,width,light))
     clipped=p.locator('#eveAccessPanel').evaluate("""panel=>[...panel.querySelectorAll('button,a,h3,h4,label,.eve-chip,.eve-acc-lbl,.eve-acc-head [role],.eve-backup-warning')]
      .filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')
      .filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>panel.getBoundingClientRect().right+1)
      .map(e=>e.textContent.trim()||e.outerHTML.slice(0,60))""")
     self.assertEqual(clipped,[],(lang,width,light))
     name=p.locator(f'#eveAccountsTable [data-row="{B}"] .eve-acc-who b')
     self.assertTrue(name.evaluate("b=>getComputedStyle(b).textOverflow==='ellipsis'&&b.title.length>0"))
     # Shared columns: every row puts the same switch at the same x; «Sin Acceso» rows included.
     xs=p.locator('#eveAccountsTable').evaluate("""t=>['implants','mining'].map(k=>[...t.querySelectorAll(`[data-perm="${k}"]`)].map(e=>Math.round(e.getBoundingClientRect().x)))""")
     self.assertTrue(all(len(set(col))==1 for col in xs),(lang,width,light,xs))
     # Desktop: actions share the right edge. Mobile cards: actions start at the same left edge.
     table=p.locator('#eveAccountsTable .eve-acc-head').is_visible()
     self.assertEqual(table,width==1440,(lang,width,'the nine-column table only where it fits; cards below'))
     edge='right' if table else 'left'
     forget=p.locator('#eveAccountsTable .eve-acc-acts>:'+('last-child' if table else 'first-child')).evaluate_all(f"b=>b.map(e=>Math.round(e.getBoundingClientRect().{edge}))")
     self.assertEqual(len(set(forget)),1,(lang,width,light,forget))
     shapes.append(p.locator('#eveAccessPanel').evaluate("e=>{const o=e.getBoundingClientRect();return [...e.querySelectorAll('button,.eve-chip')].filter(x=>x.getClientRects().length).map(x=>{const r=x.getBoundingClientRect();return [Math.round(r.x-o.x),Math.round(r.y-o.y),Math.round(r.width),Math.round(r.height)]})}"))
     if lang=='es' or width==1440:p.locator('#eveAccessPanel').screenshot(path=str(OUT/f'accounts-{lang}-{width}-{"light" if light else "dark"}.png'))
    self.assertEqual(shapes[0],shapes[1],(lang,width,'Light/Dark share geometry'))
  # Keyboard: Tab moves between switches; Space toggles; a repaint keeps focus on the same control.
  p.evaluate('setLang','es');p.set_viewport_size({'width':1440,'height':1100})
  self.switch(B,'implants').focus();p.keyboard.press('Tab')
  self.assertEqual(p.evaluate("[document.activeElement.dataset.char,document.activeElement.dataset.perm]"),[str(B),'blueprints'])
  p.keyboard.press('Space');p.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  self.assertEqual(self.last_scopes(),set(BASE+[BLUEPRINTS]))
  p.evaluate('mmEveRefreshUI()')
  self.assertEqual(p.evaluate("[document.activeElement.dataset.char,document.activeElement.dataset.perm]"),[str(B),'blueprints'])
  self.assertTrue(p.locator(f'#eveAccountsTable [data-row="90000003"] [role=switch]').first.is_disabled())

if __name__=='__main__':unittest.main()
