"""IND-01..IND-09 in Chromium: the Industria tab, «Slots Libres» chips, implant states, the amber slot limit, the 84×30 column of
«Producción prevista», focus, expiry and a character change in the middle of a load. ESI and SSO are synthetic: every request that
is not simulated is aborted; times are generous and no Windows font is needed (Arial is used where a font matters)."""
import base64,json,re,time,unittest
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'.qa-audit/industry-characters'
CLIENT='114bbd2659384151ac3b0096f183dd3b'
KEY='mm.eve.accounts.v1';PLAN='mm.production.plan.v1';JOBS_KEY='mm.production.jobs.v1'
SKILL='esi-skills.read_skills.v1';STANDINGS='esi-characters.read_standings.v1';ASSETS='esi-assets.read_assets.v1'
STRUCTURES='esi-universe.read_structures.v1';IMPLANTS='esi-clones.read_implants.v1';JOBS='esi-industry.read_character_jobs.v1'
BASE=[SKILL,STANDINGS,ASSETS,STRUCTURES];FULL=BASE+[IMPLANTS,JOBS]
A,B=90000001,90000002
NAMES={A:'Fiko Test',B:'Second Pilot With A Long Name'}
WAIT=20000
# A: 11 manufacturing slots, 10 research, Industry 5, Advanced 4. B: 4 manufacturing slots, Industry 3, Advanced 1.
SKILLS={A:{3387:5,24625:5,3406:5,24624:4,3380:5,3388:4},B:{3387:2,24625:1,3406:1,24624:0,3380:3,3388:1}}
IMPLANT_IDS={A:[27171],B:[27167]}
PRODUCT=4247

def unsigned(character,scopes):
 enc=lambda v:base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
 return enc({'alg':'RS256','kid':'test'})+'.'+enc({'scp':scopes,'sub':f'CHARACTER:EVE:{character}','aud':[CLIENT,'EVE Online'],
  'iss':'https://login.eveonline.com','exp':int(time.time())+86400,'name':NAMES[character]})+'.sig'
def record(character,refresh,scopes,gen=1):
 return {'id':character,'name':NAMES[character],'refresh':refresh,'scopes':scopes,'gen':gen,'verified':True,'addedAt':0}
def job(activity,status='active',runs=100,hours=5):
 end=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(time.time()+hours*3600))
 return {'activity_id':activity,'blueprint_id':1,'blueprint_type_id':1000+activity,'product_type_id':PRODUCT if activity==1 else None,
  'runs':runs,'status':status,'end_date':end,'job_id':int(time.time()*1000)%100000+activity,'installer_id':1,'facility_id':1,'start_date':end}
def plan(*chars):
 return json.dumps({'v':2,'repeat':1,'chars':[{'jobs':10,'runs':200,'me':10,'te':20,**c} for c in chars]})

# Every text of a character card; returns the first element whose text overflows its box (the failure then names it). .fp-sr is hidden on purpose.
CUT_JS=("(()=>{const bad=[...document.querySelectorAll('#production .fp-ind-gtext,#production .fp-slots,#production .fp-slots-grant,#production .fp-char-name,#production .fp-cf>span:first-child,#production .fp-implant,#production .fp-same')]"
  ".filter(e=>e.getClientRects().length&&!e.closest('.fp-sr')&&!e.matches('[data-slots-gap],[data-same-gap]')).find(e=>{const r=document.createRange();r.selectNodeContents(e);const c=getComputedStyle(e);return e.scrollWidth>e.clientWidth+1||r.getBoundingClientRect().width>e.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)+1});"
  "return bad?bad.className+' | '+bad.textContent.trim().slice(0,40)+' | '+bad.scrollWidth+'>'+bad.clientWidth+' (box '+Math.round(bad.getBoundingClientRect().width)+')':''})()")

class IndustryTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch();OUT.mkdir(parents=True,exist_ok=True)
 @classmethod
 def tearDownClass(cls):
  cls.browser.close();cls.pw.stop()
 def setUp(self):
  self.context=self.browser.new_context(viewport={'width':1440,'height':1000},reduced_motion='reduce')
  self.errors=[];self.requests=[];self.authorize=[]
  self.refreshes={'ra':(A,FULL),'rb':(B,FULL)}
  self.jobs={A:[job(1) for _ in range(9)]+[job(4,hours=2)],B:[]}
  self.failing=set();self.held=[];self.hold=set();self.expires=None;self.code=None;self.jwk=None
  self.context.route('**/*',self.route)
  self.page=self.context.new_page()
  self.page.on('pageerror',lambda e:self.errors.append(str(e)))
  self.page.on('dialog',lambda d:d.accept())
  self.page.set_default_timeout(WAIT)
 def tearDown(self):
  self.assertEqual(self.errors,[]);self.context.close()
 # ---------- the synthetic world ----------
 def route(self,r):
  u=r.request.url;self.requests.append(u)
  if u.startswith('https://mm.test/'):r.fulfill(body=(ROOT/'index.html').read_text(encoding='utf8'),content_type='text/html');return
  if 'login.eveonline.com/v2/oauth/authorize' in u:self.authorize.append(u);r.fulfill(status=204);return
  if 'oauth/token' in u:
   form=parse_qs(r.request.post_data or '');refresh=form.get('refresh_token',[''])[0]
   if form.get('grant_type')==['authorization_code']:
    token,nxt=self.code;r.fulfill(json={'access_token':token,'expires_in':1200,'refresh_token':nxt});return
   if refresh not in self.refreshes:r.fulfill(status=400,json={'error':'invalid_grant'});return
   character,scopes=self.refreshes[refresh];r.fulfill(json={'access_token':unsigned(character,scopes),'expires_in':1200});return
  if '.well-known/oauth-authorization-server' in u:r.fulfill(json={'jwks_uri':'https://login.eveonline.com/test/jwks'});return
  if '/test/jwks' in u:r.fulfill(json={'keys':[self.jwk]});return
  if 'images.evetech.net' in u:r.fulfill(status=404);return
  if 'esi.evetech.net' not in u:r.abort();return
  m=re.search(r'/characters/(\d+)/(skills|implants|industry/jobs|standings)/',u)
  if m:
   character,kind=int(m.group(1)),{'industry/jobs':'jobs'}.get(m.group(2),m.group(2))
   if (character,kind) in self.hold:self.held.append((r,character,kind));return
   self.answer(r,character,kind);return
  if re.search(r'/characters/\d+/\?',u):r.fulfill(json={'name':'x','corporation_id':1});return
  if '/universe/names/' in u:
   ids=json.loads(r.request.post_data or '[]');r.fulfill(json=[{'id':i,'name':f'Fuel Block {i}','category':'inventory_type'} for i in ids]);return
  if '/universe/ids/' in u:r.fulfill(json={'inventory_types':[]});return
  r.abort()
 def answer(self,r,character,kind):
  if (character,kind) in self.failing:r.fulfill(status=500,json={'error':'synthetic'});return
  headers={'Access-Control-Expose-Headers':'Expires'}
  if self.expires:headers['Expires']=time.strftime('%a, %d %b %Y %H:%M:%S GMT',time.gmtime(time.time()+self.expires))
  if kind=='skills':body={'skills':[{'skill_id':i,'active_skill_level':l,'trained_skill_level':5,'skillpoints_in_skill':1} for i,l in SKILLS[character].items()]}
  elif kind=='implants':body=IMPLANT_IDS[character]
  elif kind=='jobs':body=self.jobs[character]
  else:body=[]
  r.fulfill(json=body,headers=headers)
 def release(self):
  held,self.held=self.held,[]
  for r,character,kind in held:self.answer(r,character,kind)
 def count(self,character,kind):
  tail={'jobs':'industry/jobs'}.get(kind,kind)
  return len([u for u in self.requests if f'/characters/{character}/{tail}/' in u])
 # ---------- helpers ----------
 def seed(self,chars,plan_text=None,route='',active=A,wait=True):
  p=self.page
  p.goto('https://mm.test/index.html',wait_until='domcontentloaded')
  p.evaluate("([k,d,pk,pt])=>{localStorage.clear();localStorage.setItem(k,JSON.stringify(d));if(pt)localStorage.setItem(pk,pt)}",
   [KEY,{'version':1,'client':CLIENT,'active':active,'chars':{str(c['id']):c for c in chars}},PLAN,plan_text])
  p.goto('https://mm.test/index.html'+route,wait_until='domcontentloaded');p.reload(wait_until='domcontentloaded')
  if wait:p.wait_for_function("n=>document.querySelector('#evePilotName').textContent===n",arg=NAMES[active])
 def tab(self,name):self.page.evaluate(f"()=>{{selectAppModule('production');ProductionUI.setTab('{name}')}}")
 def text(self,selector):return self.page.locator(selector).first.inner_text().replace('\xa0',' ').strip()
 def wait_text(self,selector,expected):
  self.page.wait_for_function("([s,t])=>{const e=document.querySelector(s);return !!e&&e.textContent.replace(/\\u00a0/g,' ').trim()===t}",arg=[selector,expected])
 def set_view(self,lang='es',light=False,width=1440,height=1000):
  self.page.set_viewport_size({'width':width,'height':height})
  self.page.evaluate('x=>{setLang(x.lang);document.documentElement.classList.toggle("light",x.light)}',{'lang':lang,'light':light})
 def box(self,selector,index=0):
  return self.page.evaluate("([s,i])=>{const r=document.querySelectorAll(s)[i].getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}}",[selector,index])
 def plan_text(self):return self.page.evaluate(f"localStorage.getItem('{PLAN}')")
 def callback(self,character,scopes,refresh):
  """Back from the consent: an RSA-signed JWT made with an ephemeral key in the page (as in browser_accounts_esi)."""
  p=self.page;state=p.evaluate("JSON.parse(sessionStorage.getItem('mm.eve.pkce')).state")
  out=p.evaluate("""async ([payload])=>{
   const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
   const enc=o=>btoa(JSON.stringify(o)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
   const body=enc({alg:'RS256',kid:'test'})+'.'+enc(payload);
   const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(body));
   const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);jwk.kid='test';
   return {jwk,token:body+'.'+btoa(String.fromCharCode(...new Uint8Array(sig))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')};
  }""",[{'iss':'https://login.eveonline.com','aud':[CLIENT,'EVE Online'],'exp':int(time.time())+1200,'scp':scopes,
         'sub':f'CHARACTER:EVE:{character}','name':NAMES[character]}])
  self.jwk=out['jwk'];self.code=(out['token'],refresh);self.refreshes[refresh]=(character,scopes)
  p.goto('https://mm.test/index.html?code=synthetic&state='+state,wait_until='domcontentloaded')

 # ---------- IND-01 / IND-03 / IND-05: cards ----------
 def test_cards_with_permission_without_it_and_without_slots(self):
  self.refreshes['rb']=(B,BASE)
  self.seed([record(A,'ra',FULL),record(B,'rb',BASE)],route='#produccion/industria')
  p=self.page;self.assertEqual(p.evaluate("ProductionUI.state.tab"),'industry')
  self.wait_text(f'[data-ind-card="{A}"] .fp-ind-gtext','Slots Libres 2 / 11')
  card=f'[data-ind-card="{A}"]'
  self.assertEqual(self.text(f'{card} .fp-ind-research'),'Investigación 9 / 10')
  self.assertEqual(self.text(f'{card} .fp-ind-implant'),'BX-804 −4%')
  self.assertNotIn('esi',self.text(f'{card} .fp-ind-implant').lower())
  gauge=self.box(f'{card} .fp-ind-gauge');self.assertAlmostEqual(gauge['height'],30,delta=.6)
  line=p.evaluate(f"()=>{{const t=document.querySelector('{card} .fp-ind-gtext');const r=document.createRange();r.selectNodeContents(t);return r.getClientRects().length}}")
  self.assertEqual(line,1,'the indicator text is a single line')
  fill=self.box(f'{card} .fp-ind-fill');self.assertAlmostEqual(fill['width']/(gauge['width']-2),2/11,delta=.01)
  p.wait_for_function(f"()=>document.querySelectorAll('{card} .fp-ind-job').length===10")
  p.wait_for_function(f"()=>/Fuel Block/.test(document.querySelector('{card} .fp-ind-jname').textContent)")
  self.assertEqual(self.text(f'{card} .fp-ind-job[data-activity="4"] .fp-ind-jkind'),'Investigación ME')
  # B has no Implantes/Trabajos permission: «Dar Permiso», and not one request for what it may not read.
  other=f'[data-ind-card="{B}"]'
  p.wait_for_function(f"()=>document.querySelectorAll('{other} [data-ind-grant]').length>=1")
  self.assertEqual(self.text(f'{other} [data-ind-grant]'),'Dar Permiso')
  self.assertEqual(p.locator(f'{other} .fp-ind-gauge').count(),0)
  self.assertEqual(self.count(B,'implants'),0);self.assertEqual(self.count(B,'jobs'),0)
  self.assertEqual(self.count(B,'skills'),1)
  # REVISION-1-1 P1: each button asks the granted scopes + its own one only, for B only; the active character does not change.
  p.locator(f'{other} [data-ind-grant][data-ind-kind="implants"]').click();p.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  scopes=set(parse_qs(urlparse(self.authorize[-1]).query)['scope'][0].split())
  self.assertEqual(scopes,set(BASE+[IMPLANTS]),'Implantes asks Implantes only')
  self.assertEqual(p.evaluate("JSON.parse(sessionStorage.getItem('mm.eve.pkce')).intent.char"),B)
  self.assertEqual(p.evaluate(f"JSON.parse(localStorage.getItem('{KEY}')).active"),A)
  self.seed([record(A,'ra',FULL),record(B,'rb',BASE)],route='#produccion/industria')
  p=self.page;p.wait_for_function(f"()=>document.querySelector('{other} [data-ind-grant][data-ind-kind=\"jobs\"]')")
  p.locator(f'{other} [data-ind-grant][data-ind-kind="jobs"]').click();p.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  scopes=set(parse_qs(urlparse(self.authorize[-1]).query)['scope'][0].split())
  self.assertEqual(scopes,set(BASE+[JOBS]),'Trabajos asks Trabajos only')
 def test_zero_free_slots(self):
  self.jobs[A]=[job(1) for _ in range(11)]
  self.seed([record(A,'ra',FULL)],route='#produccion/industria')
  self.wait_text(f'[data-ind-card="{A}"] .fp-ind-gtext','Slots Libres 0 / 11')
  self.assertAlmostEqual(self.box(f'[data-ind-card="{A}"] .fp-ind-fill')['width'],0,delta=.6)
 def test_no_records_and_sin_acceso(self):
  self.seed([record(A,None,FULL)],route='#produccion/industria',wait=False)
  card=f'[data-ind-card="{A}"]'
  self.page.wait_for_selector(f'{card}[data-access="none"] [data-ind-grant]')
  self.assertEqual(self.count(A,'skills'),0,'a record without access asks nothing')
  self.page.evaluate(f"()=>{{localStorage.setItem('{KEY}',JSON.stringify({{version:1,client:'{CLIENT}',active:null,chars:{{}}}}))}}")
  self.page.reload(wait_until='domcontentloaded');self.tab('industry')
  self.page.wait_for_selector('[data-ind-add]');self.assertEqual(self.text('.fp-ind-empty p'),'Sin Personajes')
 def test_error_shows_sin_datos_and_the_focus_stays_on_retry_across_repaints(self):
  self.failing.add((B,'jobs'))
  self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],route='#produccion/industria')
  p=self.page;other=f'[data-ind-card="{B}"]'
  p.wait_for_selector(f'{other} [data-ind-retry]')
  self.assertEqual(self.text(f'{other} .fp-ind-nodata'),'Sin Datos')
  self.assertEqual(p.locator(f'[data-ind-card="{A}"] .fp-ind-gtext').count(),1,'the other card is intact')
  p.locator(f'{other} [data-ind-retry]').first.focus()
  # A load of A finishes while the focus is on B's retry: the paint keeps the focus on the same action and id.
  self.hold.add((A,'jobs'))
  # (no value is returned: evaluate would wait for the held answer)
  p.evaluate(f"()=>{{window.mmIndustry.ensure([{A}],{{force:true,kinds:['jobs']}});}}")
  p.wait_for_timeout(300);self.release();p.wait_for_timeout(600)
  self.assertEqual(p.evaluate("document.activeElement.dataset.indRetry"),str(B))
  # Keyboard focus on a tab also survives the repaint.
  p.locator('#fp-tab-industry').focus();p.evaluate(f"()=>{{window.mmIndustry.ensure([{A}],{{force:true,kinds:['skills']}});}}");p.wait_for_timeout(600)
  self.assertEqual(p.evaluate("document.activeElement.id"),'fp-tab-industry')
  # Retry once the failure is gone.
  p.locator(f'{other} [data-ind-retry]').first.focus();self.failing.clear();p.keyboard.press('Enter')
  p.wait_for_selector(f'{other} .fp-ind-none')

 # ---------- IND-09 / IND-02 / IND-04: Planeación ----------
 def linked_plan(self):return plan({'name':NAMES[A],'implante':True},{'name':NAMES[B],'implante':True,'jobs':4})
 def test_direct_route_loads_chips_and_implants_and_never_writes_the_plan(self):
  text=self.linked_plan()
  self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],plan_text=text,route='#produccion/plan')
  p=self.page;self.assertEqual(p.evaluate("ProductionUI.state.tab"),'plan')
  self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
  self.wait_text('[data-char-row="1"] .fp-slots','Slots Libres 4 / 4')
  self.assertEqual(self.text('[data-char-row="0"] .fp-implant span'),'BX-804 −4%')
  self.assertEqual(self.text('[data-char-row="1"] .fp-implant span'),'BX-802 −2%')
  self.assertEqual(self.plan_text(),text,'opening Planeación never writes the plan')
  # Each row's time uses its own character's levels; another active character changes nothing.
  groups=p.evaluate("ProductionUI.calculate().groups.map(g=>g.seconds)")
  p.evaluate("()=>{togglePanel('settings',true);document.getElementById('mm-settings-tab-1').click()}")
  p.locator(f'#eveAccountsTable [data-row="{B}"] [data-act="use"]').click()
  p.wait_for_function("n=>document.querySelector('#evePilotName').textContent===n",arg=NAMES[B])
  p.wait_for_timeout(500);self.tab('plan')
  self.assertEqual(p.evaluate("ProductionUI.calculate().groups.map(g=>g.seconds)"),groups)
  self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
  self.assertEqual(self.plan_text(),text,'a character switch and the storage events never write the plan')
  # A is Industry 5 / Advanced 4 and B is 3 / 1: each linked row is timed with its own character.
  self.assertNotEqual(groups[0],groups[1])
 def test_approved_planeacion_route_is_plan_and_loads_the_linked_row(self):
  # REVISION-1-1 P1: the approved link #produccion/planeacion enters Planeación (and #produccion/plan still does).
  text=plan({'name':NAMES[A],'implante':True})
  self.seed([record(A,'ra',FULL)],plan_text=text,route='#produccion/planeacion')
  p=self.page;p.wait_for_function("()=>ProductionUI.state.tab==='plan'")
  self.assertEqual(p.evaluate("document.body.dataset.mmView"),'production')
  self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
  self.assertEqual(self.text('[data-char-row="0"] .fp-implant span'),'BX-804 −4%')
  self.assertEqual(self.plan_text(),text)
 def test_industry_after_planning_asks_the_names_of_jobs_already_cached(self):
  # REVISION-1-1 P1: Planeación read the jobs; Industria (before Expires) reuses them and still asks their names.
  self.seed([record(A,'ra',FULL)],plan_text=plan({'name':NAMES[A]}),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
  jobs=self.count(A,'jobs')
  self.tab('industry')
  p.wait_for_function(f"()=>/Fuel Block/.test(document.querySelector('[data-ind-card=\"{A}\"] .fp-ind-jname')?.textContent||'')")
  self.assertEqual(self.count(A,'jobs'),jobs,'the cached jobs were not asked again')
 def test_pending_character_keeps_costs_and_steps_and_holds_only_the_time(self):
  # REVISION-1-1 P1: with Implantes of one row pending, Resultado keeps its cost detail and Pasos its list; only the
  # time, the hourly figures and the start of the batch wait.
  self.hold.add((A,'implants'))
  self.seed([record(A,'ra',FULL)],plan_text=plan({'name':NAMES[A],'implante':True}),route='#produccion/plan')
  p=self.page;p.wait_for_function("()=>ProductionUI.calculate().pending==='chars'")
  self.tab('result')
  p.wait_for_function("()=>document.querySelectorAll('#fp-result .fp-paid-card').length>0")
  self.assertEqual(self.text('#fp-result [data-result="time"] dd'),'—')
  self.assertEqual(self.text('#fp-result [data-result="perHour"] dd'),'—')
  self.assertTrue(p.locator('[data-jobs-head]').is_disabled(),'no batch starts without a confirmed time')
  self.tab('steps')
  p.wait_for_function("()=>document.querySelectorAll('#fp-steps .fp-steps-list li').length>0")
  self.assertEqual(self.text('#fp-steps [data-check-sum="time"] strong'),'—')
  self.release();self.wait_text('[data-char-row="0"] .fp-implant span','BX-804 −4%')
  p.wait_for_function("()=>ProductionUI.calculate().pending==null")
 def test_result_route_asks_for_the_linked_rows_too_and_the_time_comes_back(self):
  # The time of Resultado depends on the linked characters as much as Planeación's: opening it directly loads them.
  self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],plan_text=self.linked_plan(),route='#produccion/resultado')
  p=self.page;self.assertEqual(p.evaluate("ProductionUI.state.tab"),'result')
  p.wait_for_function("()=>ProductionUI.calculate().pending==null&&ProductionUI.calculate().seconds>0")
  self.assertGreater(self.count(A,'skills'),0);self.assertGreater(self.count(B,'jobs'),0)
  self.assertFalse(p.locator('[data-jobs-head]').is_disabled())
 def test_implant_states_none_pending_and_denied(self):
  # No BX worn: «Sin Implante», the box is off and the time is ×1 even though the saved preference is true.
  IMPLANT_IDS[A]=[]
  try:
   self.seed([record(A,'ra',FULL)],plan_text=plan({'name':NAMES[A],'implante':True}),route='#produccion/plan')
   p=self.page;self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
   self.assertEqual(self.text('[data-char-row="0"] .fp-implant span'),'Sin Implante')
   self.assertTrue(p.locator('[data-char-implant="0"]').is_disabled());self.assertFalse(p.locator('[data-char-implant="0"]').is_checked())
   with_pref=p.evaluate("ProductionUI.calculate().groups[0].seconds")
   p.evaluate("()=>{const s=ProductionUI.state;s.chars[0]={...s.chars[0],implante:false};ProductionUI.render()}")
   self.assertEqual(p.evaluate("ProductionUI.calculate().groups[0].seconds"),with_pref)
   self.assertEqual(self.plan_text(),plan({'name':NAMES[A],'implante':True}),'the saved preference stays as it was')
  finally:IMPLANT_IDS[A]=[27171]
  # Pending: the dash, disabled, the time held as a dash and ×1.
  self.hold.add((A,'implants'))
  self.seed([record(A,'ra',FULL)],plan_text=plan({'name':NAMES[A],'implante':True}),route='#produccion/plan')
  p=self.page;p.wait_for_function("()=>document.querySelector('[data-char-row=\"0\"] .fp-implant span')?.textContent==='—'")
  self.assertEqual(p.evaluate("ProductionUI.calculate().pending"),'chars');self.assertIsNone(p.evaluate("ProductionUI.calculate().seconds"))
  self.assertTrue(p.locator('[data-char-implant="0"]').is_disabled())
  self.release();self.wait_text('[data-char-row="0"] .fp-implant span','BX-804 −4%')
  self.assertIsNone(p.evaluate("ProductionUI.calculate().pending"),'once read, the time is back')
  # Denied (no Implantes scope): the manual box and its manual −4 %.
  self.hold.clear();self.requests.clear();self.refreshes['ra']=(A,BASE)
  self.seed([record(A,'ra',BASE)],plan_text=plan({'name':NAMES[A],'implante':True}),route='#produccion/plan')
  self.assertEqual(self.text('[data-char-row="0"] .fp-implant span'),'Implante −4%')
  self.assertEqual(self.count(A,'implants'),0)
 def test_geometry_of_the_batch_panel_and_the_site_column(self):
  self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],
   plan_text=plan({'name':NAMES[A],'implante':True},{'name':NAMES[B],'jobs':4},{'jobs':3}),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11');self.wait_text('[data-char-row="1"] .fp-slots','Slots Libres 4 / 4')
  rights=[self.box('.fp-cf[data-cf="jobs"] .fp-cf-box',i)['right'] for i in range(3)]
  self.assertLessEqual(max(rights)-min(rights),1,rights)
  lefts=[self.box('.fp-cf[data-cf="jobs"]',i)['left'] for i in range(3)]
  self.assertLessEqual(max(lefts)-min(lefts),1,('Trabajos shares its column in Main and every open Alt',lefts))
  heights=p.evaluate("()=>[...document.querySelectorAll('#fp-plan .fp-cf-box')].map(e=>e.getBoundingClientRect().height)")
  self.assertTrue(all(abs(h-36)<=.6 for h in heights),heights)
  # The unlinked row keeps the hidden gap of the chip, so Trabajos stays in its column.
  self.assertEqual(p.locator('[data-char-row="2"] .fp-slots[data-slots-gap]').count(),1)
  chip=self.box('[data-char-row="0"] .fp-slots');self.assertAlmostEqual(chip['height'],30,delta=.6)
  # «Producción prevista»: one column of 84×30 boxes shared by the three rows.
  boxes=p.evaluate("()=>[...document.querySelectorAll('.fp-site-row>.fp-site-box')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.width,r.height]})")
  self.assertEqual(len(boxes),3)
  for b in boxes:self.assertAlmostEqual(b[1],84,delta=.6);self.assertAlmostEqual(b[2],30,delta=.6)
  self.assertLessEqual(max(b[0] for b in boxes)-min(b[0] for b in boxes),1)
  # With no installation detected the same box holds the type selector.
  self.assertEqual(p.locator('.fp-site-row[data-site-row="production"] .fp-site-box [data-state="facility"]').count(),1)
 def test_cards_share_columns_at_every_width_and_theme(self):
  # tarjetas-personaje (TP-01/02/03): Main and Alts share one card. Head: Nombre · (fold area) · [«Igual» · ×] anchored right (Main carries
  # invisible gaps). Fields: Runs · ME · TE · Trabajos in four equal columns, label above, then the implant and «Slots Libres» in fixed
  # columns. A folded Alt («Igual» checked) is only its head: no fields row, no Trabajos, no chip. Edges are compared between cards, never text widths.
  self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],
   plan_text=plan({'name':NAMES[A],'implante':True},{'name':NAMES[B],'implante':True,'jobs':4},{'same':True,'jobs':3}),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="1"] .fp-slots','Slots Libres 4 / 4')
  measure="""()=>{const m=e=>{if(!e)return null;const b=e.getBoundingClientRect();return {top:b.top,bottom:b.bottom,left:b.left,right:b.right,width:b.width,height:b.height,mid:(b.top+b.bottom)/2}};
   const list=document.querySelector('.fp-chars-list'),rows=[0,1,2].map(i=>{const row=document.querySelector(`[data-char-row="${i}"]`),cs=getComputedStyle(row),h=row.querySelector('.fp-char-head'),end=h.querySelector('.fp-char-end')||h,z=row.querySelector('.fp-char-fields');
    const field=k=>{const f=z&&z.querySelector(`.fp-cf[data-cf="${k}"]`);return f?{cf:m(f),label:m(f.firstElementChild),box:m(f.querySelector('.fp-cf-box')),align:getComputedStyle(f.querySelector('input')).textAlign}:null};
    return {row:m(row),pad:parseFloat(cs.paddingRight)+parseFloat(cs.borderRightWidth),folded:row.hasAttribute('data-folded'),zone:!!z,
     parts:[...row.querySelectorAll('.fp-char-name,.fp-char-fold,.fp-char-end,.fp-char-end>*,.fp-char-fields>*')].map(e=>m(e)),
     name:m(h.querySelector('.fp-char-name')),endBox:m(end),inHead:{chip:!!h.querySelector('.fp-slots,[data-ind-grant]'),fields:h.querySelectorAll('[data-char-field]').length},
     chip:m(z&&z.querySelector('.fp-slots,[data-ind-grant]')),same:m(end.querySelector('.fp-same')),x:m(end.querySelector('.fp-char-remove,.fp-char-x')),
     hidden:{same:!!end.querySelector('[data-same-gap]'),x:!!end.querySelector('.fp-char-x'),fold:!!h.querySelector('[data-fold-gap]')},
     fields:{runs:field('runs'),me:field('me'),te:field('te'),jobs:field('jobs')},implant:m(z&&z.querySelector('.fp-implant')),
     count:row.querySelectorAll('[data-char-field]').length}});
   return {list:list.clientWidth,scroll:document.documentElement.scrollWidth,inner:innerWidth,rows}}"""
  def same(values,tol,msg):self.assertLessEqual(max(values)-min(values),tol,(msg,values))
  def check(where):
   g=p.evaluate(measure);main,alt,fold=g['rows']
   self.assertLessEqual(g['scroll'],g['inner']+1,(where,'no horizontal scroll'))
   self.assertEqual((main['folded'],alt['folded'],fold['folded']),(False,False,True),where)
   self.assertEqual((main['hidden'],alt['hidden']),({'same':True,'x':True,'fold':True},{'same':False,'x':False,'fold':False}),(where,'Main carries invisible gaps'))
   for row in g['rows']:
    for part in row['parts']:self.assertTrue(part['left']>=row['row']['left']-1 and part['right']<=row['row']['right']+1,(where,'inside its row',part,row['row']))
    self.assertEqual(row['inHead'],{'chip':False,'fields':0},(where,'neither the chip nor Trabajos belong to the head'))
    self.assertLessEqual(abs(row['x']['right']-(row['row']['right']-row['pad'])),1,(where,'× at the right edge'))
    self.assertLessEqual(row['same']['right'],row['x']['left']+.5,(where,'«Igual» left of ×'))
    self.assertLessEqual(abs(row['same']['mid']-row['x']['mid']),1,(where,'«Igual» and × on one line'))
    for k,f in row['fields'].items():
     if f is None:continue
     self.assertLessEqual(f['label']['bottom'],f['box']['top']+.5,(where,k,'label above its box'))
     self.assertLessEqual(abs(f['label']['left']-f['box']['left']),1,(where,k,'label and box share the left edge'))
     self.assertAlmostEqual(f['box']['height'],36,delta=.6,msg=(where,k,'36 px high'))
     self.assertEqual(f['align'],'right',(where,k))
   for part in ('same','x'):same([r[part]['right'] for r in g['rows']],1,(where,part,'right edges line up in the three cards'))
   for r in (main,alt):
    same([r['fields'][k]['box']['width'] for k in ('runs','me','te','jobs')],1,(where,'four equal boxes'))
    self.assertIsNotNone(r['implant'],(where,'implant shown when unfolded'));self.assertIsNotNone(r['chip'],(where,'chip in the fields row'))
    self.assertEqual(r['count'],4,(where,'four fields'))
   same([main['fields']['runs']['box']['width'],alt['fields']['runs']['box']['width']],1,(where,'equal boxes between cards'))
   for k in ('runs','me','te','jobs'):same([main['fields'][k]['cf']['left'],alt['fields'][k]['cf']['left']],1,(where,k,'same column in Main and Alt'))
   same([main['implant']['left'],alt['implant']['left']],1,(where,'implant column'))
   same([main['chip']['left'],alt['chip']['left']],1,(where,'«Slots Libres» column'))
   self.assertEqual((fold['zone'],fold['count'],fold['implant'],fold['chip']),(False,0,None,None),(where,'folded Alt: only the head'))
   self.assertTrue(all(v is None for v in fold['fields'].values()),(where,'folded Alt shows no field'))
   if g['list']>=560:
    for r in g['rows']:
     for part in ('same','x'):self.assertLessEqual(abs(r[part]['mid']-r['name']['mid']),1,(where,part,'one line with the name',g['list']))
   for r in (main,alt):
    boxes=[r['fields'][k]['box'] for k in ('runs','me','te','jobs')]
    self.assertLessEqual(abs(r['chip']['mid']-r['implant']['mid']),1.5,(where,'implant and chip on one line'))
    self.assertLessEqual(r['implant']['right'],r['chip']['left']+.5,(where,'chip right of the implant'))
    if g['list']>=560:
     self.assertLessEqual(abs(r['implant']['top']-boxes[0]['top']),1,(where,'implant on the boxes line',g['list']))
     self.assertGreaterEqual(r['implant']['left'],boxes[3]['right']-.5,(where,'implant after Trabajos'))
    else:self.assertGreaterEqual(r['implant']['top'],max(b['bottom'] for b in boxes)-.5,(where,'implant and chip on their own line',g['list']))
   return g
  for lang in ('es','en'):
   for light in (False,True):
    for width in (390,630,980,1024,1440):
     self.set_view(lang,light,width);self.tab('plan');p.wait_for_timeout(300)
     g=check((lang,light,width))
     # MANUF-SIDE-01: the side menu takes 200 px, so at 1440 the card keeps the wrapping rule; the one-line rule is checked below without the column.
     if width>=1100:self.assertLess(g['list'],560,(lang,light,width,'with the side menu the card keeps the wrapping rule'))
     if width<=1024:self.assertLess(g['list'],560,(lang,light,width,'a narrow card keeps the wrapping rule'))
  # A wider text (as a fallback font would give) leaves the columns where they are: edges are compared, never text widths.
  self.set_view('es',False,1440);self.tab('plan')
  p.add_style_tag(content='#production .fp-char-row{letter-spacing:.12em}');p.wait_for_timeout(300)
  g=check(('es',False,1440,'letter-spacing'));self.assertLess(g['list'],560)
  # Without the column the wide card takes the one-line rule (same checks).
  p.add_style_tag(content='.mm-mfg{grid-template-columns:minmax(0,1fr)!important}.mm-mfg-nav{display:none!important}');p.wait_for_timeout(300)
  g=check(('es',False,1440,'no column'));self.assertGreaterEqual(g['list'],560)
 def test_manual_levels_warn_only_when_a_row_uses_them(self):
  # REVISION-1-2 P1: with every row linked to its own levels, a manual Industry 0 neither invalidates the batch nor warns.
  self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],plan_text=self.linked_plan(),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="1"] .fp-slots','Slots Libres 4 / 4')
  p.evaluate("()=>{ProductionUI.state.industry=0;ProductionUI.render()}")
  self.assertTrue(p.evaluate("ProductionUI.calculate().valid"))
  self.assertNotIn('Industry I',p.locator('#fp-plan').inner_text())
  # An unlinked row uses the manual profile: the same value is invalid again and the warning comes back.
  p.evaluate("()=>{ProductionUI.state.chars.push({jobs:1,runs:1,me:0,te:0});ProductionUI.render()}")
  self.assertFalse(p.evaluate("ProductionUI.calculate().valid"))
  self.assertIn('Industry I',p.locator('#fp-plan').inner_text())
 def test_pending_linked_levels_never_ask_the_manual_ones(self):
  # REVISION-2-1 P1: every row linked, manual Industry 0 and the skills of a row loading or failed: quantities and costs stand,
  # only the time waits (pending 'chars'), and the manual levels are neither required nor warned about.
  for mode in ('loading','error'):
   self.hold.clear();self.failing.clear();self.held=[]
   (self.hold if mode=='loading' else self.failing).add((B,'skills'))
   self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],plan_text=self.linked_plan(),route='#produccion/plan')
   p=self.page;self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
   if mode=='error':p.wait_for_function(f"()=>window.mmIndustry.get({B},'skills').status==='error'")
   p.evaluate("()=>{ProductionUI.state.industry=0;ProductionUI.render()}")
   m=p.evaluate("()=>{const m=ProductionUI.calculate();return {valid:m.valid,pending:m.pending??null,blocks:m.blocks,seconds:m.seconds??null,quantities:m.rows.filter(r=>r.required>0).length}}")
   self.assertTrue(m['valid'],(mode,m));self.assertEqual(m['pending'],'chars',mode)
   self.assertGreater(m['blocks'],0,mode);self.assertGreater(m['quantities'],0,(mode,'quantities stand'));self.assertIsNone(m['seconds'],mode)
   self.assertNotIn('Industry I',p.locator('#fp-plan').inner_text(),mode)
   self.release()
 def test_jobs_permission_removed_in_another_tab_shows_dar_permiso_on_the_linked_row(self):
  # REVISION-2-1 P1 (IND-03, manual step 6): Trabajos withdrawn from B in another tab while Planeación is visible: the linked row
  # offers «Dar Permiso» for Trabajos of B where its chip was, and Trabajos stays in its column.
  self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],plan_text=self.linked_plan(),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="1"] .fp-slots','Slots Libres 4 / 4')
  other=self.context.new_page();other.goto('https://mm.test/index.html',wait_until='domcontentloaded')
  other.evaluate("([k,b,s])=>{const d=JSON.parse(localStorage.getItem(k));d.chars[b].scopes=d.chars[b].scopes.filter(x=>x!==s);localStorage.setItem(k,JSON.stringify(d))}",[KEY,str(B),JOBS])
  grant=f'[data-char-row="1"] .fp-char-fields [data-ind-grant="{B}"][data-ind-kind="jobs"]'
  p.wait_for_selector(grant)
  self.assertEqual(self.text(grant),'Dar Permiso')
  self.assertEqual(p.locator('[data-char-row="1"] .fp-slots').count(),0,'the button takes the place of the chip')
  self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
  rights=[self.box('.fp-cf[data-cf="jobs"] .fp-cf-box',i)['right'] for i in range(2)]
  self.assertLessEqual(max(rights)-min(rights),1,rights)
  g=p.evaluate(f"""()=>{{const m=e=>{{const b=e.getBoundingClientRect();return {{mid:(b.top+b.bottom)/2,right:b.right,left:b.left,height:b.height}}}};
   return {{head:!!document.querySelector('[data-char-row="1"] .fp-char-head [data-ind-grant]'),grant:m(document.querySelector('[data-char-row="1"] .fp-char-fields [data-ind-grant]')),implant:m(document.querySelector('[data-char-row="1"] .fp-char-fields .fp-implant')),chip:m(document.querySelector('[data-char-row="0"] .fp-char-fields .fp-slots'))}}}}""")
  # «Dar Permiso» takes the chip's place: in the fields row, right of the implant, on its line, in the chip's column of Main's card.
  self.assertFalse(g['head'],g);self.assertLessEqual(abs(g['grant']['mid']-g['implant']['mid']),1.5,g);self.assertLessEqual(g['implant']['right'],g['grant']['left'],g)
  self.assertLessEqual(abs(g['grant']['left']-g['chip']['left']),1,g)
  self.assertAlmostEqual(g['grant']['height'],30,delta=.6)
  p.locator(grant).click();p.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  self.assertEqual(set(parse_qs(urlparse(self.authorize[-1]).query)['scope'][0].split()),set(BASE+[IMPLANTS]+[JOBS]),'B gets back Trabajos')
  self.assertEqual(p.evaluate("JSON.parse(sessionStorage.getItem('mm.eve.pkce')).intent.char"),B)
  other.close()
 def test_dar_permiso_from_planeacion_keeps_the_manual_entries_and_the_tab_on_return(self):
  # REVISION-2-2 P1: «Dar Permiso» leaves the page for the consent. On return Planeación keeps the entries that live in memory
  # (fuel, manual levels, installation cost) and its own tab; only the Inventario consent resumes an import.
  self.refreshes['rb']=(B,BASE)
  self.seed([record(A,'ra',FULL),record(B,'rb',BASE)],plan_text=self.linked_plan(),route='#produccion/plan')
  p=self.page;grant=f'[data-char-row="1"] .fp-char-fields [data-ind-grant="{B}"][data-ind-kind="jobs"]'
  p.wait_for_selector(grant);self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
  entries="(s=>[s.fuel,s.industry,s.advanced,s.install])(ProductionUI.state)"
  p.evaluate("()=>{const s=ProductionUI.state;s.fuel=4051;s.industry=3;s.advanced=2;s.install=12345678;ProductionUI.render()}")
  self.assertEqual(p.evaluate(entries),[4051,3,2,12345678])
  p.locator(grant).click();p.wait_for_function("()=>sessionStorage.getItem('mm.eve.pkce')")
  self.assertEqual(p.evaluate("JSON.parse(sessionStorage.getItem('mm.eve.pkce')).intent.char"),B)
  self.callback(B,BASE+[JOBS],'rb2')
  p.wait_for_function("()=>document.body.dataset.mmView==='production'&&ProductionUI.state.tab==='plan'")
  self.wait_text('[data-char-row="1"] .fp-slots','Slots Libres 4 / 4')
  self.assertEqual(p.evaluate(entries),[4051,3,2,12345678],'the manual entries survive the consent')
  self.assertEqual(p.evaluate("ProductionUI.state.tab"),'plan','back on the tab it left from')
  self.assertIsNone(p.evaluate("sessionStorage.getItem('mm.production.authDraft')"),'the draft is used once')
  p.wait_for_timeout(500)
  self.assertEqual(p.evaluate("[ProductionUI.state.tab,location.hash]"),['plan','#produccion/plan'],
   'no inventory import resumes after an Industria consent (that one opens Materiales)')
  self.assertEqual(p.evaluate(f"JSON.parse(localStorage.getItem('{KEY}')).active"),A,'the active character does not change')
 def test_active_character_reauthorized_in_another_tab_reloads_without_navigating(self):
  # REVISION-2-1 P1: another tab gives the active character a new consent (new gen). The rows come back by themselves once
  # this tab has installed the session of the new generation: no navigation, no reload.
  self.refreshes['ra2']=(A,FULL)
  self.seed([record(A,'ra',FULL)],plan_text=plan({'name':NAMES[A]}),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11');first=self.count(A,'jobs')
  other=self.context.new_page();other.goto('https://mm.test/index.html',wait_until='domcontentloaded')
  other.evaluate("([k,a])=>{const d=JSON.parse(localStorage.getItem(k));d.chars[a].gen+=1;d.chars[a].refresh='ra2';localStorage.setItem(k,JSON.stringify(d))}",[KEY,str(A)])
  other.close()
  p.wait_for_function(f"n=>window.mmIndustry.get({A},'jobs').status==='ok'&&document.querySelector('[data-char-row=\"0\"] .fp-slots:not([data-slots-gap])')",arg=None)
  self.assertGreater(self.count(A,'jobs'),first,'asked again for the new generation')
  self.assertEqual(self.text('[data-char-row="0"] .fp-slots'),'Slots Libres 2 / 11')
  self.assertEqual(p.evaluate("ProductionUI.state.tab"),'plan')
 def test_cambiar_puts_the_focus_on_an_enabled_control_of_materials(self):
  for permission,scopes in (('with',FULL),('without',[SKILL,STANDINGS])):
   self.refreshes['ra']=(A,scopes)
   self.seed([record(A,'ra',scopes)],plan_text=plan({}),route='#produccion/plan')
   p=self.page;p.locator('[data-site-change]').click()
   self.assertEqual(p.evaluate("ProductionUI.state.tab"),'materials',permission)
   info=p.evaluate("()=>{const e=document.activeElement;return {inside:!!e.closest('#fp-materials'),disabled:!!e.disabled,tag:e.tagName}}")
   self.assertTrue(info['inside'] and not info['disabled'],(permission,info))

 # ---------- IND-06: the slot limit ----------
 def test_over_limit_is_marked_kept_and_blocks_the_batch(self):
  self.seed([record(A,'ra',FULL)],plan_text=plan({'name':NAMES[A],'jobs':2}),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
  self.assertEqual(p.locator('.fp-cf-box[data-over]').count(),0,'the exact limit is not over')
  def start():
   self.tab('result');p.locator('[data-jobs-head]').click();p.wait_for_timeout(300)
  start();self.assertIsNotNone(p.evaluate(f"localStorage.getItem('{JOBS_KEY}')"),'the exact limit starts')
  p.evaluate(f"localStorage.removeItem('{JOBS_KEY}')");p.reload(wait_until='domcontentloaded');self.tab('plan')
  self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
  field=p.locator('[data-char-field="jobs"][data-char="0"]');field.fill('3');p.wait_for_selector('.fp-cf-box[data-over]')
  self.assertEqual(field.input_value(),'3','the typed value is never cut')
  self.assertEqual(field.get_attribute('aria-invalid'),'true')
  described=field.get_attribute('aria-describedby');self.assertEqual(self.text('#'+described).replace('\xa0',' '),'Slots Libres 2')
  border=p.evaluate("()=>getComputedStyle(document.querySelector('.fp-cf-box[data-over]')).borderTopColor")
  self.assertEqual(border,p.evaluate("()=>{const e=document.createElement('i');e.style.color='var(--thrust)';document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c}"))
  start();self.assertIsNone(p.evaluate(f"localStorage.getItem('{JOBS_KEY}')"),'above the free slots nothing starts')
  self.assertEqual(p.evaluate("ProductionUI.state.tab"),'plan')
  self.assertTrue(p.evaluate("()=>document.activeElement.matches('[data-over] input')"),'the first marked box has the focus')
 def test_two_rows_of_one_character_add_up_and_zero_free_blocks(self):
  self.seed([record(A,'ra',FULL)],plan_text=plan({'name':NAMES[A],'jobs':1},{'name':NAMES[A],'jobs':2}),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11')
  self.assertEqual(p.locator('.fp-cf-box[data-over]').count(),2,'both rows of the character carry the mark')
  self.jobs[A]=[job(1) for _ in range(11)]
  self.seed([record(A,'ra',FULL)],plan_text=plan({'name':NAMES[A],'jobs':1}),route='#produccion/plan')
  self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 0 / 11');self.assertEqual(p.locator('.fp-cf-box[data-over]').count(),1)
  self.tab('result');p.locator('[data-jobs-head]').click();p.wait_for_timeout(300)
  self.assertIsNone(p.evaluate(f"localStorage.getItem('{JOBS_KEY}')"))
 def test_unknown_slots_neither_warn_nor_block(self):
  self.refreshes['ra']=(A,BASE)
  self.seed([record(A,'ra',BASE)],plan_text=plan({'name':NAMES[A],'jobs':11}),route='#produccion/plan')
  self.assertEqual(self.page.locator('.fp-cf-box[data-over]').count(),0)
  self.tab('result');self.page.locator('[data-jobs-head]').click();self.page.wait_for_timeout(300)
  self.assertIsNotNone(self.page.evaluate(f"localStorage.getItem('{JOBS_KEY}')"))

 # ---------- IND-04 / IND-09: expiry and changes in the middle of a load ----------
 def test_expiry_reloads_and_repaints_the_visible_chip(self):
  self.expires=3
  self.seed([record(A,'ra',FULL)],plan_text=plan({'name':NAMES[A]}),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11');first=self.count(A,'jobs')
  self.jobs[A]=self.jobs[A]+[job(1)]
  self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 1 / 11')
  self.assertGreater(self.count(A,'jobs'),first)
 def test_active_character_changes_during_a_load_without_crossed_data(self):
  self.hold.add((A,'skills'))
  self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],plan_text=self.linked_plan(),route='#produccion/plan')
  p=self.page;p.wait_for_timeout(500)
  p.evaluate("()=>{togglePanel('settings',true);document.getElementById('mm-settings-tab-1').click()}")
  p.locator(f'#eveAccountsTable [data-row="{B}"] [data-act="use"]').click()
  p.wait_for_function("n=>document.querySelector('#evePilotName').textContent===n",arg=NAMES[B])
  self.hold.clear();self.release();p.wait_for_timeout(500)
  self.tab('plan')
  self.wait_text('[data-char-row="0"] .fp-slots','Slots Libres 2 / 11');self.wait_text('[data-char-row="1"] .fp-slots','Slots Libres 4 / 4')
  levels=p.evaluate(f"()=>[{A},{B}].map(id=>window.mmIndustry.view(id).levels)")
  self.assertEqual(levels,[{'industry':5,'advanced':4},{'industry':3,'advanced':1}])

 # ---------- responsive, themes, languages ----------
 def test_no_horizontal_scroll_in_any_size_theme_or_language_and_final_captures(self):
  self.seed([record(A,'ra',FULL),record(B,'rb',FULL)],plan_text=self.linked_plan(),route='#produccion/plan')
  p=self.page;self.wait_text('[data-char-row="1"] .fp-slots','Slots Libres 4 / 4')
  # An Arial stress font replaces the page font, as the other browser tests do, so the result does not depend on the machine.
  p.add_style_tag(content='body,button,input,select,output{font-family:Arial,sans-serif!important}')
  for tab in ('plan','industry'):
   for lang in ('es','en'):
    for light in (False,True):
     for width in (390,630,980,1024,1440):
      self.set_view(lang,light,width);self.tab(tab);p.wait_for_timeout(120)
      info=p.evaluate("()=>({page:document.documentElement.scrollWidth<=innerWidth+1,"
       "cards:[...document.querySelectorAll('#production .fp-ind-card,#production .fp-char-row,#production .fp-site-row')].filter(e=>e.getClientRects().length).every(e=>{const b=e.getBoundingClientRect();return b.left>=-1&&b.right<=innerWidth+1}),"
       "cut:"+CUT_JS+"})")
      self.assertTrue(info['page'],(tab,lang,light,width,'page scroll'))
      self.assertTrue(info['cards'],(tab,lang,light,width,'card outside the screen'))
      self.assertEqual(info['cut'],'',(tab,lang,light,width,'text cut'))
  # 15 % stress: wider letters on the whole card, so the result does not depend on the machine's fallback font. First prove the stress is real.
  self.set_view('es',False,1440);self.tab('plan');p.wait_for_timeout(200)
  grow=p.evaluate("()=>{const e=document.querySelector('#production [data-char-row=\"1\"] .fp-slots');const a=e.scrollWidth;"
   "const s=document.createElement('style');s.id='stress-probe';s.textContent='#production .fp-char-row *{letter-spacing:.09em!important}';document.head.append(s);"
   "const b=e.scrollWidth;s.remove();return b/a}")
  self.assertGreaterEqual(grow,1.15,('stress is not a real 15 % growth',grow))
  p.add_style_tag(content='#production .fp-char-row *{letter-spacing:.09em!important}')
  for lang in ('es','en'):
   for width in (390,630,980,1024,1440):
    self.set_view(lang,False,width);self.tab('plan');p.wait_for_timeout(120)
    info=p.evaluate("()=>({page:document.documentElement.scrollWidth<=innerWidth+1,"
     "cards:[...document.querySelectorAll('#production .fp-char-row')].filter(e=>e.getClientRects().length).every(e=>{const b=e.getBoundingClientRect();return b.left>=-1&&b.right<=innerWidth+1}),"
     "cut:"+CUT_JS+"})")
    self.assertTrue(info['page'],('stress',lang,width,'page scroll'))
    self.assertTrue(info['cards'],('stress',lang,width,'card outside the screen'))
    self.assertEqual(info['cut'],'',('stress',lang,width,'text cut'))
  # The same state at 1440, Dark and Light, es.
  for tab in ('plan','industry'):
   for light in (False,True):
    self.set_view('es',light,1440);self.tab(tab);p.wait_for_timeout(250)
    p.screenshot(path=str(OUT/f'ind-{tab}-{"light" if light else "dark"}-1440.png'),full_page=True)

if __name__=='__main__':unittest.main()
