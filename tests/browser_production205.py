"""Production native UI and shared ESI integration; synthetic prices only."""
import json,pathlib,struct,unittest,zlib
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'.qa-audit/production-stock-picker-result-r1'
GRID_OUT=ROOT/'.qa-audit/production-profile-grid-icons'
def _png64():
 # Valid 64x64 RGBA PNG (solid warm grey) built in code so the fixture needs no binary constant.
 def chunk(tag,data):return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data)&0xffffffff)
 raw=b''.join(b'\x00'+b'\x7a\x6e\x62\xff'*64 for _ in range(64))
 return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',64,64,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b'')
PNG64=_png64()
def open_production(page):
 # MANUF-SIDE-01: «Manufactura» is a plain tab; one click opens Fuel Blocks.
 page.locator('#mmTabProduction').click()
# Materials composition (FB-NAV-MAT-01): grid shape, shared axis and no text cut or leaving its card.
FIT_JS='''()=>{
 const card=document.querySelector('.fp-material-card'),visible=e=>e.getClientRects().length;
 const cut=[...card.querySelectorAll('*')].filter(e=>visible(e)&&!e.closest('select,.fp-stock-status-quiet')&&(e.matches('input:not([type=checkbox])')||[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))&&e.clientWidth&&e.scrollWidth>e.clientWidth+1)
  .map(e=>e.tagName+'.'+e.className+' '+(e.value||e.textContent).trim().slice(0,40));
 const outside=[...card.querySelectorAll('.fp-material,.fp-root-card,.fp-budget')].flatMap(box=>{const o=box.getBoundingClientRect();
  return [...box.querySelectorAll('*')].filter(e=>visible(e)&&!e.closest('option')).filter(e=>{const r=e.getBoundingClientRect();return r.left<o.left-.5||r.right>o.right+.5;}).map(e=>e.tagName+'.'+e.className);});
 const cards=[...card.querySelectorAll('.fp-material')].map(e=>e.getBoundingClientRect());
 const root=card.querySelector('.fp-root-card').getBoundingClientRect(),grid=card.querySelector('.fp-material-grid').getBoundingClientRect();
 // Painted layout of the three figures of every card, read from their boxes rather than from the grid attribute.
 const layouts=[...new Set([...card.querySelectorAll('.fp-mat-stats')].map(s=>{
  const r=[...s.querySelectorAll(':scope>[data-cell]')].map(e=>e.getBoundingClientRect());
  if(r.every((x,i)=>!i||x.top>=r[i-1].bottom-.5&&Math.abs(x.left-r[0].left)<=.5))return 'stack';
  return r.every((x,i)=>!i||x.left>=r[i-1].right-.5&&Math.abs(x.bottom-r[0].bottom)<=.5)?'row':'mixed';}))];
 return {cut,outside,count:cards.length,tops:cards.slice(0,3).map(r=>Math.round(r.top)),lefts:[...new Set(cards.map(r=>Math.round(r.left)))].length,
  axis:Math.abs((root.left+root.right)/2-(grid.left+grid.right)/2),page:document.documentElement.scrollWidth<=innerWidth+1,
  stats:card.querySelector('.fp-material-grid').dataset.stats,layouts};
}'''
# document.fonts.check() is true in Chromium even for a family that does not exist, so availability is measured:
# a missing family renders exactly like the generic fallback it is paired with.
FONT_INSTALLED_JS='''family=>{const ctx=document.createElement('canvas').getContext('2d');
 const width=stack=>{ctx.font='700 15px '+stack;return ctx.measureText('mmmmmlliWW 999,999,999,999').width;};
 return ['monospace','serif'].some(generic=>width(family+','+generic)!==width(generic));}'''
MATERIALS_GEOM_JS='''()=>{const o=document.querySelector('.fp-material-card').getBoundingClientRect();
 return [...document.querySelectorAll('.fp-material-card,.fp-material-card *')].filter(e=>e.getClientRects().length&&!e.closest('option')).map(e=>{const r=e.getBoundingClientRect();
  return [e.tagName,Math.round(r.left-o.left),Math.round(r.top-o.top),Math.round(r.width),Math.round(r.height)];});}'''
def check_materials(test,page,state,out):
 """Whole composition of one Materials state at 390/630/980/1024/1440, ES/EN, Dark/Light; every case is kept for pixel review."""
 out.mkdir(parents=True,exist_ok=True)
 for lang in ['es','en']:
  page.evaluate('setLang',lang)
  for width in [1440,1024,980,630,390]:
   page.set_viewport_size({'width':width,'height':1100})
   geometry=[]
   for light in [False,True]:
    label=(state,lang,width,'light' if light else 'dark')
    page.evaluate('x=>{document.documentElement.classList.toggle("light",x);ProductionUI.setTab("materials")}',light)
    info=page.evaluate(FIT_JS)
    test.assertTrue(info['page'],(label,'horizontal scroll'))
    test.assertEqual((info['cut'],info['outside']),([],[]),label)
    test.assertEqual(info['count'],9,label)
    test.assertEqual(info['layouts'],[info['stats']],(label,'every card switches together'))
    if width>=980:test.assertEqual((len(set(info['tops'])),info['lefts']),(1,3),(label,'three columns'))
    else:test.assertEqual((len(set(info['tops'])),info['lefts']),(3,1),(label,'one column'))
    test.assertLessEqual(info['axis'],1,(label,'root and grid share the centre'))
    geometry.append(page.evaluate(MATERIALS_GEOM_JS))
    page.locator('#production').screenshot(path=str(out/f'fbnav-{state}-{lang}-{width}-{label[3]}.png'))
   test.assertEqual(geometry[0],geometry[1],(state,lang,width,'theme geometry'))
 page.evaluate('()=>{setLang("es");document.documentElement.classList.remove("light")}')
 page.set_viewport_size({'width':1440,'height':1100})
# Materials header buttons and the two source selectors, relative to the panel.
HEAD_JS='''()=>{
 const card=document.querySelector('.fp-material-card'),head=card.querySelector('.fp-section-head'),panel=card.querySelector('.fp-source-panel');
 const fetch=card.querySelector('[data-import-fetch]'),refresh=card.querySelector('[data-production-refresh]');
 const o=card.getBoundingClientRect(),box=e=>{const r=e.getBoundingClientRect();return {left:r.left-o.left,right:r.right-o.left,top:r.top-o.top,bottom:r.bottom-o.top,width:r.width,height:r.height};};
 const style=e=>{const s=getComputedStyle(e);return ['borderTopLeftRadius','borderTopWidth','borderTopStyle','borderTopColor','backgroundColor','color','fontFamily','fontSize','fontWeight','paddingLeft','paddingTop','boxShadow'].map(k=>s[k]);};
 return {fetch:box(fetch),refresh:box(refresh),head:box(head),panel:box(panel),selects:[...panel.querySelectorAll('select')].map(box),
  fetchStyle:style(fetch),refreshStyle:style(refresh),
  below:[...panel.querySelectorAll('button')].filter(e=>!e.closest('select')&&e.getClientRects().length).length,
  cut:[...head.querySelectorAll('*')].filter(e=>e.getClientRects().length&&e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.tagName+'.'+e.className)};
}'''
NAV_OUT=ROOT/'.qa-audit/production-nav-materials-r1'
SIDE_OUT=ROOT/'tests'/'artifacts'/'manuf-side'
# Side menu / compact select: what is shown, where it sits relative to the screen and its inner tabs, and whether anything is cut.
SIDE_JS='''()=>{const nav=document.querySelector('#mmProductionMenu'),sel=document.querySelector('#mmProductionSelect'),prod=document.querySelector('#production'),tabs=document.querySelector('#production .fp-tabs');
 const shown=e=>e.getClientRects().length>0,box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
 return {navShown:shown(nav),selShown:shown(sel),nav:box(nav),sel:box(sel),prod:box(prod),tabs:tabs?box(tabs):box(prod),
  cut:[...nav.querySelectorAll('button')].filter(b=>b.getClientRects().length&&b.scrollWidth>b.clientWidth+1).length,page:document.documentElement.scrollWidth<=innerWidth+1};}'''
SIDE_BOXES_JS='''()=>{const r=e=>{const x=e.getBoundingClientRect();return [Math.round(x.left),Math.round(x.top),Math.round(x.width),Math.round(x.height)];};
 return [document.querySelector('#mmProductionSelect'),...document.querySelectorAll('#mmProductionMenu button'),document.querySelector('#production')].map(r);}'''
PANEL_JS='''()=>{const e=document.querySelector('.fp-material-card'),c=getComputedStyle(e);return e.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight);}'''
PROFILE_JS='''()=>{
 const profile=document.querySelector('#fp-industry-profile'),grid=profile.querySelector('.mm-form-grid'),g=grid.getBoundingClientRect();
 const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
 const cells=[...grid.children].filter(e=>e.tagName!=='P').map(e=>{
  // The visible control box: ISK wrapper, rig select, output or select/input; the checkbox row is its own label.
  const produce=e.classList.contains('fp-produce-here'),c=produce?e:e.matches('input,select,button')?e:e.querySelector('.fp-isk-input,.fp-rig-pick>select,output,select,input'),r=e.getBoundingClientRect(),cr=c.getBoundingClientRect();
  const inner=c.matches('.fp-isk-input')?c.querySelector('input'):c;
  const key=e.dataset.productionSystem!==undefined?'system':produce?'produce':c.tagName==='OUTPUT'?'security':
   inner.dataset.siteSystem!==undefined?'site-system':inner.dataset.siteStation!==undefined?'site-station':inner.dataset.state;
  return {el:e,ctl:produce?e:inner,cell:r,control:cr,isButton:e.tagName==='BUTTON',key};
 });
 const rows=[];
 cells.forEach(c=>{const row=rows.find(x=>Math.abs(x.bottom-c.control.bottom)<1);row?row.cells.push(c):rows.push({bottom:c.control.bottom,cells:[c]});});
 return {cols,gridW:g.width,containerW:profile.getBoundingClientRect().width,scrollOk:document.documentElement.scrollWidth<=innerWidth+1,
  rows:rows.map(row=>{
   const sorted=row.cells.slice().sort((a,b)=>a.cell.left-b.cell.left);
   return {keys:sorted.map(c=>c.key),
    first:sorted[0].cell.left-g.left,last:g.right-sorted.at(-1).cell.right,
    gaps:sorted.slice(1).map((c,i)=>c.cell.left-sorted[i].cell.right),
    bottoms:sorted.map(c=>c.control.bottom)};
  }),
  controls:cells.map(c=>({key:c.key,h:c.control.height,fs:getComputedStyle(c.ctl).fontSize,isButton:c.isButton,bottom:c.control.bottom,top:c.control.top,
   left:c.cell.left-g.left,width:c.cell.width,
   fit:c.isButton?(()=>{const b=c.el,range=document.createRange();range.selectNodeContents(b);const t=range.getBoundingClientRect(),r=b.getBoundingClientRect();
    return {scroll:b.scrollWidth<=b.clientWidth,text:b.textContent.trim(),inside:t.left>=r.left-.5&&t.right<=r.right+.5,ellipsis:getComputedStyle(b).textOverflow,title:b.getAttribute('title')};})():null}))};
}'''
# Box model of the open profile and everything inside it, relative to the profile's top-left corner. Colours are not
# compared: Light and Dark must differ only in colour, never in geometry (AGENTS.md, Light/Dark parity gate).
GEOM_JS='''()=>{
 const profile=document.querySelector('#fp-industry-profile'),o=profile.getBoundingClientRect(),r1=n=>Math.round(n*2)/2;
 return [profile,...profile.querySelectorAll('*')].filter(e=>e.getClientRects().length).map((e,i)=>{
  const r=e.getBoundingClientRect(),c=getComputedStyle(e),side=p=>['Top','Right','Bottom','Left'].map(k=>c[p+k]);
  return {i,tag:e.tagName,cls:e.className&&e.className.baseVal===undefined?e.className:'',x:r1(r.left-o.left),y:r1(r.top-o.top),w:r1(r.width),h:r1(r.height),
   border:['Top','Right','Bottom','Left'].map(k=>c['border'+k+'Width']).concat(['Top','Right','Bottom','Left'].map(k=>c['border'+k+'Style'])),radius:c.borderRadius,padding:side('padding'),margin:side('margin'),display:c.display,fs:c.fontSize,fw:c.fontWeight,lh:c.lineHeight};
 });
}'''
RESULT_KEY='mm.production.result.v1'
class ProductionTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch();OUT.mkdir(parents=True,exist_ok=True);GRID_OUT.mkdir(parents=True,exist_ok=True)
 @classmethod
 def tearDownClass(cls):cls.browser.close();cls.pw.stop()
 def setUp(self):
  self.p=self.browser.new_page(viewport={'width':1440,'height':1100},reduced_motion='reduce');self.errors=[]
  # Fixture switches: industry index failure, and systems whose answer is held until the test releases it.
  self.industry_fail=False;self.hold=set();self.held={}
  self.p.on('pageerror',lambda e:self.errors.append(str(e)))
  self.p.route('https://**/*',self.route)
  self.p.goto((ROOT/'index.html').as_uri(),wait_until='domcontentloaded')
 def tearDown(self):
  self.assertEqual(self.errors,[]);self.p.close()
 def route(self,r):
  url=r.request.url
  if '/markets/10000002/orders/' in url:
   return r.fulfill(json=[{'is_buy_order':True,'price':10,'volume_remain':100000000,'min_volume':1,'location_id':60003760},{'is_buy_order':False,'price':20,'volume_remain':100000000,'min_volume':1,'location_id':60003760}],headers={'X-Pages':'1'})
  if '/markets/prices/' in url:
   return r.fulfill(json=[{'type_id':x,'average_price':30,'adjusted_price':10} for x in [44,3689,9848,9832,16275,3683,16272,16273,16274,17889,17888,17887]])
  if '/industry/systems/' in url:
   if self.industry_fail:return r.fulfill(status=503,json={'error':'fixture'})
   return r.fulfill(json=[{'solar_system_id':30000142,'cost_indices':[{'activity':'manufacturing','cost_index':.05}]},{'solar_system_id':30001234,'cost_indices':[{'activity':'manufacturing','cost_index':.1}]}])
  if '/universe/ids/' in url:
   ids={'Jita':30000142,'HY-RWO':30001234}
   return r.fulfill(json={'systems':[{'name':n,'id':i} for n,i in ids.items() if n in (r.request.post_data_json or [])]})
  if '/universe/systems/30000142/' in url:return r.fulfill(json={'name':'Jita','security_status':.9})
  if '/universe/systems/30001234/' in url:
   if 30001234 in self.hold:self.held.setdefault(30001234,[]).append(r);return
   return r.fulfill(json={'name':'HY-RWO','security_status':0})
  return r.abort()
 def release(self,system,security_status=0,name='HY-RWO'):
  self.hold.discard(system)
  for held in self.held.pop(system,[]):held.fulfill(json={'name':name,'security_status':security_status})
 def show(self):open_production(self.p)
 def fixture(self):
  self.p.evaluate('''()=>{const s=ProductionUI.state;s.install=100;s.industry=1;
   FUEL_RECIPES.flatMap(f=>[f,...f.materials]).forEach(t=>{S.api[t.name.toLowerCase()]={id:t.id,topBuy:10,topSell:20,queriedAt:1700000000000};});ProductionUI.render();}''')
 def test_native_market_system_and_navigation(self):
  # FB-CHECKLIST-01 (CAMBIA): Planeación · Materiales · Pasos · Resultado; the ids keep their stored names.
  self.show()
  self.assertEqual(self.p.locator('.fp-tabs [role=tab]').evaluate_all('l=>l.map(e=>[e.id,e.textContent.trim()])'),[['fp-tab-plan','Planeación'],['fp-tab-materials','Materiales'],['fp-tab-steps','Pasos'],['fp-tab-result','Resultado'],['fp-tab-industry','Industria']])
  # IND-01: «Industria» is the fifth and last tab: End reaches it, ArrowLeft goes back to Resultado, and Home / wrap-around still work.
  self.p.locator('#fp-tab-plan').press('End');self.assertTrue(self.p.locator('#fp-industry').is_visible())
  self.p.locator('#fp-tab-industry').press('ArrowLeft');self.assertTrue(self.p.locator('#fp-result').is_visible())
  self.p.locator('#fp-tab-result').press('ArrowLeft');self.assertTrue(self.p.locator('#fp-steps').is_visible())
  self.p.locator('#fp-tab-steps').press('Home');self.assertTrue(self.p.locator('#fp-plan').is_visible())
  self.p.locator('#fp-tab-plan').press('ArrowLeft');self.assertTrue(self.p.locator('#fp-industry').is_visible())
  self.p.locator('#fp-tab-materials').click();self.p.locator('[data-production-refresh]').click();self.p.wait_for_function('()=>!document.querySelector("[data-production-refresh]").disabled')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().purchases>0'),True)
  self.p.locator('#fp-tab-plan').click()
  self.p.locator('#fp-industry-profile').evaluate('(e)=>e.open=true')
  self.p.locator('[data-production-system]').click();self.p.wait_for_function('()=>ProductionUI.state.index===5')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().install'),1905500)
  self.assertEqual(self.p.evaluate('ccp[44]'),30);self.assertEqual(self.p.evaluate('ccpAdjusted[44]'),10)
  self.p.locator('[data-mm-module="ventas"]').click();self.assertTrue(self.p.locator('.hero').is_visible())
  self.show();self.p.locator('.top-header-action').first.click();self.assertFalse(self.p.locator('#production').is_visible())
 def test_tab_urls_and_browser_history(self):
  base_url=(ROOT/'index.html').as_uri()
  self.p.goto(base_url+'#produccion/materiales')
  self.assertTrue(self.p.locator('#fp-materials').is_visible())
  self.p.evaluate('ProductionUI.state.owned[44]=123')
  self.p.locator('#fp-tab-result').click()
  self.p.wait_for_url('**#produccion/resultado')
  self.p.locator('#mmTabJita').click()
  self.p.wait_for_url('**#jita')
  self.p.go_back()
  self.p.locator('#fp-result').wait_for()
  self.p.go_back()
  self.p.locator('#fp-materials').wait_for()
  self.assertEqual(self.p.evaluate('ProductionUI.state.owned[44]'),123)
  self.p.go_forward()
  self.p.locator('#fp-result').wait_for()
  self.p.reload()
  self.assertTrue(self.p.locator('#fp-result').is_visible())
  self.p.goto(base_url+'#mineria')
  self.p.locator('#mining').wait_for()
  self.p.goto(base_url+'#habilidades')
  self.p.locator('#skills').wait_for()
  self.p.goto(base_url+'#ventas')
  self.p.wait_for_function('document.body.dataset.mmView==="ventas"')
 def test_result_loads_installation_data_on_entry(self):
  self.show()
  self.fixture()
  self.p.evaluate('()=>{ProductionUI.state.install=null;ProductionUI.state.index=null;ProductionUI.render()}')
  self.p.locator('#fp-tab-result').click()
  self.p.wait_for_function('()=>ProductionUI.calculate().install===1905500')
  # FB-CHECKLIST-01 removed «Resultado de producción»/«Rentabilidad en Jita»: Result's installation total shows it instead.
  self.p.wait_for_function('()=>document.querySelector("[data-paid-total=install] .fp-fig")?.textContent.trim()!=="—"')
  self.assertEqual(self.p.locator('[data-install-retry]').count(),0)
 # FB-RESULT-01: what the user types in Result survives a reload; a corrupt value falls back to the defaults.
 def result_reload(self):
  self.p.reload(wait_until='domcontentloaded');self.show();self.fixture()
  # The outbound shipping is session-only (Plan), so it is set again; Result's own choices come from storage.
  self.p.evaluate('()=>{ProductionUI.state.outbound=500;ProductionUI.setTab("result")}')
  self.p.wait_for_function('()=>ProductionUI.state.systemId===30001234')
 def test_result_summary_persists(self):
  console=[]
  self.p.on('console',lambda m:console.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
  self.show();self.fixture();self.set_pref('HY-RWO')
  self.p.evaluate('()=>{ProductionUI.state.outbound=500;ProductionUI.setTab("result")}')
  self.p.wait_for_function('()=>ProductionUI.state.systemId===30001234')
  self.p.wait_for_function('()=>document.querySelectorAll("[data-result-where]").length===2')
  self.assertEqual(self.p.locator('[data-result-where]').all_inner_texts(),['HY-RWO','Jita'])
  self.assertEqual(self.p.locator('[data-result-price]').all_inner_texts(),['Jita','HY-RWO',self.p.evaluate('tx("production.resultMyPrice")')])
  transport='[data-paid-total="transport"] [data-value]';profit='[data-result="profit"] [data-value]'
  # FB-INV-01 (A3): outside Jita the bought materials travel (m³ × courier rate); selling in Jita adds exactly the 500 of blocks.
  self.p.wait_for_function('s=>document.querySelector(s)?.dataset.value!=null',arg=transport)
  inbound=int(self.p.locator(transport).get_attribute('data-value'))
  self.assertGreater(inbound,0,'bought materials pay their courier outside Jita')
  before=self.p.locator(profit).get_attribute('data-value')
  self.p.locator('[data-result-where="jita"]').click()
  self.p.wait_for_function('x=>document.querySelector(x[0])?.dataset.value===x[1]',arg=[transport,str(inbound+500)])
  self.p.wait_for_function('x=>document.querySelector(x[0])?.dataset.value!==x[1]',arg=[profit,before])
  self.p.locator('[data-result-price="mine"]').click()
  self.p.locator('[data-result-mine]').press_sequentially('1234567')
  self.p.wait_for_function('()=>document.querySelector("[data-result-mine]")?.value==="1,234,567"')
  card='[data-paid-id="9848"]'
  self.p.locator(card+' [data-paid-origin="player"]').click()
  self.p.wait_for_function('s=>document.querySelector(s)?.dataset.origin==="player"',arg=card)
  self.assertEqual(self.p.locator(card+' .fp-paid-field>span').first.inner_text(),self.p.evaluate('tx("production.resultPaidLot")'))
  self.p.locator(card+' [data-paid-amount]').fill('5,400,000');self.p.locator(card+' [data-paid-amount]').press('Tab')
  self.p.wait_for_function('k=>JSON.parse(localStorage.getItem(k)||"{}").materials?.["9848"]?.paid===5400000',arg=RESULT_KEY)
  self.assertEqual(json.loads(self.p.evaluate('k=>localStorage.getItem(k)',RESULT_KEY)),
   {'v':1,'where':'jita','price':'mine','mine':1234567,'materials':{'9848':{'origin':'player','paid':5400000}}})
  self.p.wait_for_function('s=>document.querySelector(s+\' [data-paid="total"] [data-value]\')?.dataset.value==="5400000"',arg=card)
  self.result_reload()
  self.p.wait_for_function('()=>document.querySelector("[data-result-mine]")?.value==="1,234,567"')
  self.assertEqual(self.p.locator('[data-result-where="jita"]').get_attribute('aria-pressed'),'true')
  self.assertEqual(self.p.locator('[data-result-price="mine"]').get_attribute('aria-pressed'),'true')
  self.assertEqual(self.p.locator(card).get_attribute('data-origin'),'player')
  self.assertEqual(self.p.locator(card+' [data-paid-amount]').input_value(),'5,400,000')
  # FB-INV-01 (A3): the 500 of blocks plus m³ × rate of what is still bought from Jita; another player's lot does not travel.
  expected=self.p.evaluate('''()=>{const m=ProductionUI.calculate(),v=parseFloat(document.getElementById('prodCourierM3').value),rate=Number.isFinite(v)&&v>=0?v:150;
   return String(Math.round(m.rows.filter(r=>r.id!==9848&&r.required>0).reduce((s,r)=>s+r.missing*m.fuel.materials.find(x=>x.id===r.id).volume*rate,0)+500));}''')
  self.p.wait_for_function('x=>document.querySelector(x[0])?.dataset.value===x[1]',arg=[transport,expected])
  self.p.evaluate('x=>localStorage.setItem(x[0],x[1])',[RESULT_KEY,'{"v":1,"where":"x","materials":{"9848":{"origin":"zz"}}}'])
  self.result_reload()
  self.p.wait_for_function('()=>document.querySelector(\'[data-result-where="system"]\')?.getAttribute("aria-pressed")==="true"')
  self.assertEqual(self.p.locator('[data-result-price="jita"]').get_attribute('aria-pressed'),'true')
  self.assertEqual(self.p.locator('[data-result-mine]').count(),0)
  self.assertEqual(self.p.locator(card).get_attribute('data-origin'),'order')
  # Defaults again (system, every material on an order): only the courier of the bought materials, as at the start.
  self.p.wait_for_function('x=>document.querySelector(x[0])?.dataset.value===x[1]',arg=[transport,str(inbound)])
  self.assertEqual(console,[])
 def test_result_verdict_loss_banner(self):
  self.show();self.fixture();self.p.evaluate('()=>ProductionUI.setTab("result")')
  self.p.locator('[data-result-price="mine"]').click()
  self.p.locator('[data-result-mine]').press_sequentially('1')
  banner=self.p.locator('.fp-verdict-banner[data-tone="loss"]');banner.wait_for(timeout=10000)
  colour=banner.locator('strong').evaluate('''e=>{const probe=document.createElement('span');probe.style.color='var(--loss)';e.append(probe);
   const expected=getComputedStyle(probe).color;probe.remove();return [getComputedStyle(e).color,expected];}''')
  self.assertEqual(colour[0],colour[1])
  self.assertEqual(self.p.locator('[data-option][data-best]').get_attribute('data-option'),'materials')
  self.assertIn('★',self.p.locator('[data-option="materials"] .fp-verdict-tag').inner_text())
  # A winning manufacturing figure is blue, and the banner leaves red.
  self.p.locator('[data-result-mine]').fill('99999999')
  self.p.wait_for_function('()=>document.querySelector(".fp-verdict-banner")?.dataset.tone==="win"')
  self.assertEqual(self.p.locator('[data-option][data-best]').get_attribute('data-option'),'make')
  self.assertIn('fp-blue',self.p.locator('[data-result="profit"] .fp-fig').get_attribute('class'))
 # «Otro jugador» with the whole stock already in the hangar (Compraste 0): the lot price must still be writable,
 # saved and used; Jita order/direct keep their disabled field with the automatic price. «¿Valió la pena?» sits second.
 def test_result_player_lot_with_full_stock(self):
  self.show();self.fixture()
  self.p.evaluate('()=>{const s=ProductionUI.state;s.owned[9848]=99999999;s.owned[9832]=1;ProductionUI.setTab("result")}')
  self.p.wait_for_function('()=>!!document.querySelector("[data-paid-id=\'9848\']")',timeout=15000)
  full,part='[data-paid-id="9848"]','[data-paid-id="9832"]'
  unit=lambda card:self.p.locator(card+' [data-paid="unit"] [data-value]').get_attribute('data-value')
  paid=lambda card:self.p.locator(card+' [data-paid-amount]')
  # Regression: Jita order and direct stay disabled and show the automatic price as placeholder.
  before={}
  for origin in ['order','direct']:
   self.p.locator(full+f' [data-paid-origin="{origin}"]').click()
   self.p.wait_for_function('x=>document.querySelector(x[0])?.dataset.origin===x[1]',arg=[full,origin],timeout=15000)
   self.assertFalse(paid(full).is_enabled(),origin)
   before[origin]=(paid(full).get_attribute('placeholder'),unit(full))
   self.assertNotEqual(before[origin][0],'—',origin)
  self.assertEqual([before['order'][0],before['direct'][0]],['10.3','20'])
  # The bug: with «Otro jugador» the field is enabled, the lot is saved and Costo real c/u follows it.
  self.p.locator(full+' [data-paid-origin="player"]').click()
  self.p.wait_for_function('x=>document.querySelector(x)?.dataset.origin==="player"',arg=full,timeout=15000)
  self.assertTrue(paid(full).is_enabled())
  paid(full).press_sequentially('5400000');paid(full).press('Tab')
  self.p.wait_for_function('k=>JSON.parse(localStorage.getItem(k)||"{}").materials?.["9848"]?.paid===5400000',arg=RESULT_KEY,timeout=15000)
  self.assertEqual(json.loads(self.p.evaluate('k=>localStorage.getItem(k)',RESULT_KEY))['materials']['9848'],{'origin':'player','paid':5400000})
  self.p.wait_for_function('x=>document.querySelector(x+\' [data-paid="unit"] [data-value]\')?.dataset.value==="2700"',arg=full,timeout=15000)
  self.assertEqual(self.p.locator(full+' [data-paid="total"] [data-value]').get_attribute('data-value'),'5400000')
  # Partial stock with Jita order: unchanged behaviour (price per unit, saved as order).
  unit_before=unit(part)
  paid(part).press_sequentially('12');paid(part).press('Tab')
  self.p.wait_for_function('k=>JSON.parse(localStorage.getItem(k)||"{}").materials?.["9832"]?.paid===12',arg=RESULT_KEY,timeout=15000)
  self.assertEqual(json.loads(self.p.evaluate('k=>localStorage.getItem(k)',RESULT_KEY))['materials']['9832'],{'origin':'order','paid':12})
  self.p.wait_for_function('x=>document.querySelector(x[0]+\' [data-paid="unit"] [data-value]\')?.dataset.value!==x[1]',arg=[part,unit_before],timeout=15000)
  # Order of Result: GANASTE · ¿Valió la pena? · ¿Dónde y a qué precio vendes? · Lo que pagaste; a single verdict.
  self.assertEqual(self.p.evaluate('()=>[...document.querySelectorAll(".fp-summary>section")].map(s=>s.classList[1])'),['fp-earn','fp-verdict','fp-sell','fp-paid'])
  self.assertEqual(self.p.locator('#fp-result .fp-verdict').count(),1)
 # FB-RESULT-01 P1: confirming an amount or emptying «Mi precio» never swallows the first click nor drops the focus.
 def test_result_first_click_after_commit(self):
  self.show();self.fixture();self.set_pref('HY-RWO')
  self.p.evaluate('()=>ProductionUI.setTab("result")')
  self.p.wait_for_function('()=>ProductionUI.state.systemId===30001234&&document.querySelectorAll("[data-result-where]").length===2')
  focused='s=>document.activeElement?.matches(s)'
  amount='[data-paid-id="9848"] [data-paid-amount]'
  self.p.locator(amount).fill('37.77')
  self.p.locator('[data-result-where="jita"]').click()
  self.p.wait_for_function('k=>JSON.parse(localStorage.getItem(k)||"{}").materials?.["9848"]?.paid===37.77',arg=RESULT_KEY,timeout=5000)
  self.p.wait_for_function('()=>document.querySelector(\'[data-result-where="jita"]\')?.getAttribute("aria-pressed")==="true"',timeout=5000)
  self.p.wait_for_function(focused,arg='[data-result-where="jita"]',timeout=5000)
  # Emptying «Mi precio» and pressing the system price: one click selects it.
  self.p.locator('[data-result-price="mine"]').click()
  self.p.locator('[data-result-mine]').press_sequentially('5')
  self.p.locator('[data-result-mine]').fill('')
  self.p.locator('[data-result-price="system"]').click()
  self.p.wait_for_function('()=>document.querySelector(\'[data-result-price="system"]\')?.getAttribute("aria-pressed")==="true"',timeout=5000)
  self.p.wait_for_function(focused,arg='[data-result-price="system"]',timeout=5000)
  # Keyboard: confirming with Tab leaves the focus on the next control, not on the page body.
  self.p.locator(amount).fill('12')
  self.p.locator(amount).press('Tab')
  self.p.wait_for_function('k=>JSON.parse(localStorage.getItem(k)||"{}").materials?.["9848"]?.paid===12',arg=RESULT_KEY,timeout=5000)
  self.p.wait_for_function('()=>document.activeElement!==document.body&&document.querySelector("#fp-result").contains(document.activeElement)',timeout=5000)
  # REVISION-1-1 P1: thousands regroup live only from digits; an ambiguous 70,50 (pasted or typed) is refused, never 7,050.
  self.p.evaluate('k=>localStorage.removeItem(k)',RESULT_KEY)
  for how in ('paste','type'):
   self.p.locator(amount).fill('');self.p.locator(amount).press('Tab')
   if how=='paste':self.p.locator(amount).focus();self.p.keyboard.insert_text('70,50')
   else:self.p.locator(amount).press_sequentially('70,50')
   self.assertEqual(self.p.locator(amount).input_value(),'70,50',how)
   self.p.locator(amount).press('Tab')
   self.assertFalse(self.p.locator(amount).evaluate('e=>e.checkValidity()'),how)
   self.assertNotIn('paid',json.loads(self.p.evaluate('k=>localStorage.getItem(k)||"{}"',RESULT_KEY)).get('materials',{}).get('9848',{}),how)
  # REVISION-2-1 P1: a pasted «12 34.50» keeps its inner space and is refused; the amount saved before stays, never 1234.50.
  self.p.locator(amount).fill('37.77');self.p.locator(amount).press('Tab')
  self.p.wait_for_function('k=>JSON.parse(localStorage.getItem(k)||"{}").materials?.["9848"]?.paid===37.77',arg=RESULT_KEY,timeout=5000)
  self.p.locator(amount).focus();self.p.locator(amount).evaluate('e=>e.select()');self.p.keyboard.insert_text('12 34.50')
  self.assertEqual(self.p.locator(amount).input_value(),'12 34.50')
  self.p.locator(amount).press('Tab')
  self.assertFalse(self.p.locator(amount).evaluate('e=>e.checkValidity()'))
  self.assertEqual(json.loads(self.p.evaluate('k=>localStorage.getItem(k)||"{}"',RESULT_KEY))['materials']['9848'].get('paid'),37.77)
  # REVISION-3-1 P1: Backspace right after the comma of an ambiguous 70,50 deletes only that comma, never the 0 before it.
  self.p.locator(amount).fill('');self.p.locator(amount).press_sequentially('70,50')
  self.p.locator(amount).press('ArrowLeft');self.p.locator(amount).press('ArrowLeft');self.p.locator(amount).press('Backspace')
  self.assertEqual(self.p.locator(amount).input_value(),'7050')
  self.p.locator(amount).press('Tab')
  self.p.wait_for_function('k=>JSON.parse(localStorage.getItem(k)||"{}").materials?.["9848"]?.paid===7050',arg=RESULT_KEY,timeout=5000)
  # A well-placed thousands comma keeps its special Backspace: it goes with the digit before it, as in the other fields.
  self.p.locator(amount).fill('');self.p.locator(amount).press_sequentially('1234567')
  self.assertEqual(self.p.locator(amount).input_value(),'1,234,567')
  for _ in range(3):self.p.locator(amount).press('ArrowLeft')
  self.p.locator(amount).press('Backspace')
  self.assertEqual(self.p.locator(amount).input_value(),'123,567')
  self.p.locator(amount).press('Tab')
  self.p.wait_for_function('k=>JSON.parse(localStorage.getItem(k)||"{}").materials?.["9848"]?.paid===123567',arg=RESULT_KEY,timeout=5000)
  for how in ('paste','type'):
   self.p.locator(amount).fill('');self.p.locator(amount).press('Tab')
   if how=='paste':self.p.locator(amount).focus();self.p.keyboard.insert_text('1234567.5')
   else:self.p.locator(amount).press_sequentially('1234567.5')
   self.assertEqual(self.p.locator(amount).input_value(),'1,234,567.5',how)
   self.p.locator(amount).press('Tab')
   self.p.wait_for_function('k=>JSON.parse(localStorage.getItem(k)||"{}").materials?.["9848"]?.paid===1234567.5',arg=RESULT_KEY,timeout=5000)
   self.p.evaluate('k=>localStorage.removeItem(k)',RESULT_KEY)
 # FB-SPLIT-01 P2 / FB-PLAN-03: an old consent draft never overwrites the saved plan; a v:1 split migrates (jobs cut to 11)
 # with the draft's global runs/ME/TE, and a character field never holds anything but digits within its limits.
 def test_p2_draft_and_saved_plan(self):
  self.p.evaluate('''()=>{localStorage.setItem('mm.production.plan.v1',JSON.stringify({v:1,split:[12,9,11]}));
   const state={...ProductionUI.state,chars:[{jobs:1,runs:1,me:0,te:0}],jobs:1,runs:150,me:8,te:16};
   sessionStorage.setItem('mm.production.authDraft',JSON.stringify({at:Date.now(),state,system:''}));}''')
  self.p.reload(wait_until='domcontentloaded')
  self.p.locator('#fp-materials').wait_for(timeout=10000)
  self.p.wait_for_function('()=>[...document.querySelectorAll("[data-char-field=jobs]")].map(e=>e.value).join()==="11,9,11"',timeout=10000)
  self.assertEqual(self.p.evaluate('ProductionUI.state.jobs'),31)
  self.assertEqual(self.p.evaluate('ProductionUI.state.chars.map(c=>[c.runs,c.me,c.te])'),[[150,8,16]]*3)
  self.p.locator('#fp-tab-plan').click()
  field=self.p.locator('[data-char-field="jobs"][data-char="0"]');field.fill('1.5')
  self.p.wait_for_function('()=>ProductionUI.state.chars[0].jobs===11',timeout=5000)
  self.assertEqual(field.input_value(),'11')
  self.assertEqual(self.p.locator('[data-root="jobs"] .fp-v').text_content(),'31')
 def test_composition_and_editing(self):
  self.show();self.fixture()
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [1440,980,630,390]:
    self.p.set_viewport_size({'width':width,'height':1100})
    for tab in ['plan','materials','result','steps']:
     geometry=[]
     for light in [False,True]:
      # FB-RESULT-01: Result is now taller than the viewport and an element screenshot scrolls it; both themes are measured from the top.
      self.p.evaluate('x=>{document.documentElement.classList.toggle("light",x.light);ProductionUI.setTab(x.tab);scrollTo(0,0)}',{'tab':tab,'light':light})
      self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(lang,width,tab,light))
      if tab=='materials':
       info=self.p.evaluate(FIT_JS)
       self.assertEqual((info['cut'],info['outside'],info['count']),([],[],9),(lang,width,light))
       if width>=980:self.assertEqual((len(set(info['tops'])),info['lefts']),(1,3),(lang,width,light))
       if width==980:
        root=self.p.locator('#production')
        for font in ['Arial','Verdana']:
         root.evaluate('(el,font)=>{el.style.setProperty("--f-ui",font+", sans-serif");ProductionUI.render()}',font)
         info=self.p.evaluate(FIT_JS)
         self.assertEqual((info['page'],info['cut'],info['outside']),(True,[],[]),(lang,width,light,font))
        root.evaluate('el=>{el.style.removeProperty("--f-ui");ProductionUI.render()}')
      geometry.append(self.p.locator('#production').evaluate('e=>[...e.querySelectorAll("input,select,button,.panel")].filter(x=>x.getBoundingClientRect().width).map(x=>{const r=x.getBoundingClientRect();return[r.x,r.y,r.width,r.height]})'))
      if width==1440 and lang=='es':self.p.screenshot(path=str(OUT/f'{tab}-es-1440-{"light" if light else "dark"}.png'),full_page=True)
      if tab=='result':
       sale=self.p.locator('#fp-sale-analysis')
       sale.evaluate('e=>e.open=true')
       if width==1440 and lang=='es':
        self.p.locator('#fp-result').screenshot(path=str(OUT/f'sale-analysis-es-1440-{"light" if light else "dark"}.png'))
       self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(lang,width,light))
       sale.evaluate('e=>e.open=false')
     self.assertEqual(geometry[0],geometry[1],(lang,width,tab,'theme geometry'))
    for ids in [[44],[44,3689,9848,9832,16275,3683,16272,16273,16274]]:
     for light in [False,True]:
      self.p.evaluate('x=>{document.documentElement.classList.toggle("light",x.light);ProductionUI.setTab("materials");ProductionUI.setExpanded(x.ids)}',{'ids':ids,'light':light})
      self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
      if width==1440 and lang=='es' and len(ids)==1:self.p.locator('#fp-materials').screenshot(path=str(OUT/f'materials-open-es-1440-{"light" if light else "dark"}.png'))
  self.p.evaluate('()=>{ProductionUI.setTab("materials");ProductionUI.setExpanded([44])}')
  self.p.locator('[data-material="owned"][data-id="44"]').fill('7000')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().rows.find(x=>x.id===44).missing'),200)
  self.p.locator('[data-material="manual"][data-id="44"]').fill('123.45');self.p.locator('[data-material="manual"][data-id="44"]').press('Tab')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().rows.find(x=>x.id===44).price'),123.45)
  self.p.evaluate('()=>pruneCaches()');self.assertEqual(self.p.evaluate('S.api["enriched uranium"].topSell'),20)

 def test_quantities_popup_copy_and_industry_profile(self):
  self.show();self.fixture();self.p.evaluate('()=>{ProductionUI.setTab("materials");ProductionUI.setExpanded([44])}')
  # CAMBIO-2: a new plan starts with Main's implant; the per-job figures below are those of a plan without it.
  self.p.evaluate('()=>{delete ProductionUI.state.chars[0].implante;ProductionUI.render()}')
  field=self.p.locator('[data-material="owned"][data-id="44"]');field.fill('1.5')
  self.assertEqual(field.count(),1);self.assertFalse(field.evaluate('(e)=>e.checkValidity()'))
  field.fill('8,100')
  field.press('End')
  field.press_sequentially('00')
  self.assertEqual(field.input_value(),'810,000')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().rows.find(x=>x.id===44).missing'),0)
  field.fill('7000')
  self.assertEqual(field.input_value(),'7,000')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().rows.find(x=>x.id===44).missing'),200)
  # FB-CHECKLIST-01: the purchase mode selector and «Volver a Materiales» left Result; the way to buy is chosen per step now.
  self.p.locator('#fp-tab-result').click()
  self.assertEqual(self.p.locator('#fp-result [data-state="acquire"],#fp-back-materials').count(),0)
  self.assertEqual(self.p.evaluate('ProductionUI.state.acquire'),'sell')
  self.p.locator('#fp-tab-materials').click()
  self.p.evaluate('()=>{window.__copied="";Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async v=>{window.__copied=v}}});}')
  self.p.locator('[data-id="44"].fp-material [data-cell="missing"] button.copy').click()
  self.assertEqual(self.p.evaluate('window.__copied'),'200')
  # The label reads like the game; the clipboard keeps the plain number of hours (FB-PLAN-03: Materials' card).
  per_job=self.p.locator('#fp-materials [data-root="perJobShort"] .fp-value[data-copy="38.4"] button.copy')
  self.assertEqual(per_job.inner_text(),'1d 14h 24m')
  per_job.click()
  self.assertEqual(self.p.evaluate('window.__copied'),'38.4')
  self.p.evaluate('()=>ProductionUI.setTab("plan")')
  self.p.locator('[data-state="facility"]').select_option('azbel')
  self.p.locator('#fp-industry-profile').evaluate('(e)=>e.open=true')
  self.p.locator('[data-state="rigM"]').select_option('2')
  self.assertEqual(self.p.evaluate('[ProductionUI.state.rigM,ProductionUI.state.rigT]'),[2,2])
  self.assertEqual(self.p.locator('[data-state="rigT"]').count(),0)

 def test_profit_uses_the_two_fuel_quotes_and_the_selected_material_cost(self):
  self.show();self.fixture()
  self.p.evaluate('''()=>{const s=ProductionUI.state;
   const recipe=FUEL_RECIPES.find(f=>f.id===s.fuel);
   const quote=S.api[recipe.name.toLowerCase()];
   Object.assign(quote,{topSell:500,topBuy:200});
   Object.assign(C,{tax:.075,broker:.03,relistOn:false});
   Object.assign(s,{chars:[{jobs:1,runs:1,me:0,te:20}],outbound:50,fuelPrice:1000});
   s.owned=Object.fromEntries(recipe.materials.map(r=>[r.id,r.quantity]));
   s.owned[44]=2;
   ProductionUI.setTab('result');}''')
  # FB-CHECKLIST-01 removed «Rentabilidad en Jita» (its figures are Result's verdict now). The same estimate per sale mode
  # stays checked here, and the kept «Análisis de venta» shows it through its own sale selector.
  profit=lambda sale,acquire='sell':self.p.evaluate('x=>ProductionUI.calculate({...ProductionUI.state,sale:x.sale,acquire:x.acquire,fuelPrice:null}).profit',{'sale':sale,'acquire':acquire})
  self.assertAlmostEqual(profit('order'),8201)
  self.assertAlmostEqual(profit('instant'),-2299)
  self.p.evaluate('()=>{ProductionUI.state.fuelPrice=null;ProductionUI.render();document.querySelector("#fp-sale-analysis").open=true}')
  economic=lambda:float(self.p.locator('#fp-sale-analysis .fp-kpis dd').first.locator('[data-v]').get_attribute('data-v'))
  self.p.locator('#fp-sale-analysis [data-state="sale"]').select_option('order');self.assertAlmostEqual(economic(),8201)
  self.p.locator('#fp-sale-analysis [data-state="sale"]').select_option('instant');self.assertAlmostEqual(economic(),-2299)
  for light in [False,True]:
   self.p.evaluate('(light)=>document.documentElement.classList.toggle("light",light)',light)
   self.p.locator('#fp-result').screenshot(path=str(OUT/f'profit-es-1440-{"light" if light else "dark"}.png'))
  self.assertAlmostEqual(profit('order','buy'),8220.4)
  self.p.evaluate('()=>{S.api["helium fuel block"].topBuy=null;ProductionUI.render()}')
  self.assertIsNone(profit('instant','buy'))
  self.assertAlmostEqual(profit('order','buy'),8220.4)

 def test_purchase_modes_reconcile_and_missing_buy_stays_independent(self):
  self.show();self.fixture()
  self.p.evaluate('''()=>{const s=ProductionUI.state;
   Object.assign(s,{chars:[{jobs:1,runs:1,me:0,te:20}],shipping:12,outbound:50,included:{44:true},acquire:'discount'});
   C.broker=.03;
   s.owned=Object.fromEntries(FUEL_RECIPES.find(f=>f.id===s.fuel).materials.map(r=>[r.id,r.quantity]));
   s.owned[44]=2;
   ProductionUI.setTab('materials');}''')
  amounts=lambda locator: [float(v) for v in self.p.locator(locator).evaluate_all('items=>items.map(x=>x.dataset.value)')]
  self.assertEqual(amounts('.fp-budget .fp-money'),[20.6])
  # FB-CHECKLIST-01 removed the Result comparison table («Resultado de producción»). The same two estimates it showed
  # (buy order, immediate purchase: materials, cash total and cost per block) are checked directly from calculate().
  modes=lambda:self.p.evaluate('''()=>["buy","sell"].map(a=>{const m=ProductionUI.calculate({...ProductionUI.state,acquire:a,outbound:0});
   const cash=m.allocation?.complete?m.expenses:null;return {materials:m.priceComplete?m.purchases:null,cash,block:cash==null?null:cash/m.blocks};})''')
  self.assertEqual([x['materials'] for x in modes()],[20.6,40])
  card=self.p.locator('.fp-material[data-id="44"]')
  self.assertEqual(amounts('.fp-material[data-id="44"] [data-cell="cost"] .fp-money'),[20.6])
  self.assertEqual(amounts('.fp-material[data-id="44"] .fp-unit .fp-money'),[10])
  self.assertEqual(self.p.locator('.fp-material').count(),9)
  self.p.locator('#fp-tab-result').click()
  self.assertTrue(self.p.locator('#fp-tab-result').evaluate('e=>e===document.activeElement'))
  self.assertEqual([x['cash'] for x in modes()],[132.6,152])
  self.assertEqual([x['block'] for x in modes()],[132.6/40,152/40])
  self.p.evaluate('()=>{S.api["enriched uranium"].topBuy=null;ProductionUI.render()}')
  self.assertEqual([x['cash'] for x in modes()],[None,152],'Immediate stays complete')
  self.p.locator('#fp-tab-materials').click()
  self.assertTrue(self.p.locator('#fp-tab-materials').evaluate('e=>e===document.activeElement'))
  self.assertEqual(self.p.locator('.fp-budget .fp-pending').count(),1)
  self.assertEqual(amounts('.fp-budget .fp-money'),[],'an unquoted material never leaves a subtotal in the header')
  self.assertEqual([x['materials'] for x in modes()],[None,40],'Immediate stays complete')
  self.assertEqual(card.locator('[data-cell="cost"]').inner_text(),self.p.evaluate('tx("production.lackIsk",{amount:"—"})'))
  self.assertEqual(card.locator('.fp-unit').inner_text(),self.p.evaluate('tx("production.quoteMissing")'))
  self.p.evaluate('()=>{Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async v=>{window.__copied=v}}});}')
  self.p.evaluate('()=>{ProductionUI.state.manual[44]=15;ProductionUI.render()}')
  order,=amounts('.fp-budget .fp-money');instant=modes()[1]['materials']
  self.assertAlmostEqual(order,30.9);self.assertEqual(instant,30)
  self.p.locator('.fp-budget .fp-money button').click()
  self.assertEqual(self.p.evaluate('window.__copied'),'30.9')
  self.p.evaluate('()=>{ProductionUI.state.outbound=-1;ProductionUI.render()}')
  self.assertEqual(self.p.locator('.fp-material').count(),9)
  self.assertFalse(self.p.evaluate('ProductionUI.calculate().valid'))
  self.p.evaluate('()=>{ProductionUI.state.included={};ProductionUI.setTab("result")}')
  self.assertEqual([x['cash'] for x in modes()],[None,None])

 def test_missing_long_and_industry_profile_composition(self):
  self.show();self.fixture()
  self.p.evaluate('()=>{ProductionUI.state.manual[44]=123456789.12;ProductionUI.state.install=null;ProductionUI.state.index=null;delete S.api["mechanical parts"];ProductionUI.render()}')
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [1440,980,630,390]:
    self.p.set_viewport_size({'width':width,'height':1100})
    for light in [False,True]:
     self.p.evaluate('(light)=>{document.documentElement.classList.toggle("light",light);ProductionUI.setTab("materials");ProductionUI.setExpanded([44,3689])}',light)
     self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
     self.p.evaluate('()=>ProductionUI.setTab("result")');self.assertIsNone(self.p.evaluate('ProductionUI.calculate().profit'))
     self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
     self.p.evaluate('()=>ProductionUI.setTab("plan")');self.p.locator('#fp-industry-profile').evaluate('(e)=>e.open=true')
     self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
     if width==1440 and lang=='es':self.p.screenshot(path=str(OUT/f'profile-open-es-1440-{"light" if light else "dark"}.png'),full_page=True)

 def test_five_navigation_tabs_fit_mobile_with_font_stress(self):
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [390,630,980,1440]:
    self.p.set_viewport_size({'width':width,'height':1100})
    for font in ['Arial','Verdana','monospace']:
     for light in [False,True]:
      self.p.evaluate('(x)=>{document.documentElement.classList.toggle("light",x.light);document.querySelectorAll("#mmTabs [data-mm-module]").forEach(e=>e.style.setProperty("font-family",x.font,"important"))}',{'light':light,'font':font})
      self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(lang,width,font,light))
      cells=self.p.locator('#mmTabs [data-mm-module]').evaluate_all('es=>es.filter(e=>e.getBoundingClientRect().width).map(e=>{const label=e.querySelector(".mm-mod-label")||e,r=document.createRange();r.selectNodeContents(label);const b=r.getBoundingClientRect(),a=e.getBoundingClientRect();return {label:e.textContent.trim(),textWidth:b.width,cellWidth:a.width,left:b.left-a.left,right:a.right-b.right,fit:b.left>=a.left-1&&b.right<=a.right+1}})')
      self.assertTrue(all(x['fit'] for x in cells),(lang,width,font,light,cells))

 def test_industry_profile_preserves_user_open_state_during_rerenders(self):
  self.show()
  self.assertFalse(self.p.locator('#fp-industry-profile').evaluate('(e)=>e.open'))
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [1440,980,630,390]:
    self.p.set_viewport_size({'width':width,'height':1100})
    for light in [False,True]:
     self.p.evaluate('(light)=>{document.documentElement.classList.toggle("light",light);ProductionUI.setTab("plan")}',light)
     profile=self.p.locator('#fp-industry-profile');profile.locator('summary').click()
     self.assertTrue(profile.evaluate('(e)=>e.open'))
     for key,value in [('industry','2'),('advanced','1'),('index','4.5'),('facilityTax','1'),('sccTax','4'),('alphaTax','.25'),('regionTax','0'),('install','100'),('outbound','700')]:
      field=self.p.locator(f'[data-state="{key}"]');field.fill(value);field.press('Tab')
      self.assertTrue(profile.evaluate('(e)=>e.open'),(lang,width,light,key))
     self.assertEqual(self.p.locator('[data-state="security"],[data-state="systemId"]').count(),0)
     self.p.locator('[data-production-system]').click()
     self.p.wait_for_function('()=>ProductionUI.state.index===5')
     self.assertTrue(profile.evaluate('(e)=>e.open'))
     self.p.evaluate('setLang','en' if lang=='es' else 'es')
     self.assertTrue(profile.evaluate('(e)=>e.open'))
     self.p.evaluate('setLang',lang)
     self.assertTrue(profile.evaluate('(e)=>e.open'))
     self.p.evaluate('()=>{ProductionUI.setTab("materials");ProductionUI.setTab("plan")}')
     self.assertTrue(profile.evaluate('(e)=>e.open'))
     if width==1440 and lang=='es':self.p.screenshot(path=str(OUT/f'profile206-open-es-1440-{"light" if light else "dark"}.png'),full_page=True)
     profile.locator('summary').click();self.p.evaluate('()=>ProductionUI.render()')
     self.assertFalse(profile.evaluate('(e)=>e.open'))

 # ---------- FB-SEC-01: rejilla simétrica del perfil, iconos de material e índice limpio ----------
 def force_profile_width(self,w):
  # A stylesheet rule, not an inline style: render() replaces the profile node, which would drop an inline width.
  self.p.evaluate('''w=>{let st=document.querySelector('#mm-test-profile-width');
   if(!st){st=document.createElement('style');st.id='mm-test-profile-width';document.head.appendChild(st);}
   st.textContent=w?'#fp-industry-profile{width:'+w+'px !important}':'';}''',w)
 def open_profile(self,facility='station',rig=0):
  self.p.evaluate('x=>{Object.assign(ProductionUI.state,{facility:x.f,rigM:x.rig,rigT:x.rig});ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true}',{'f':facility,'rig':rig})
 def set_theme_lang(self,lang,light):
  self.p.evaluate('x=>{setLang(x.lang);document.documentElement.classList.toggle("light",x.light)}',{'lang':lang,'light':light})
 def check_profile(self,label,cols_expected=None):
  info=self.p.evaluate(PROFILE_JS)
  self.assertTrue(info['scrollOk'],(label,'horizontal scroll'))
  if cols_expected is None:cols_expected=3 if info['containerW']>580 else 2
  self.assertEqual(info['cols'],cols_expected,(label,info['containerW']))
  for row in info['rows']:
   self.assertLessEqual(abs(row['first']),1,(label,'row start',row))
   self.assertLessEqual(abs(row['last']),1,(label,'row end: incomplete row',row))
   for gap in row['gaps']:self.assertLessEqual(abs(gap-16),1,(label,'row gap',row))
  for c in info['controls']:
   self.assertLessEqual(abs(c['h']-40),.5,(label,'control height',c['key'],c['h']))
  self.assertEqual({c['fs'] for c in info['controls']},{'14px'},(label,'font size'))
  # IND-04: «Sincronizar Habilidades» is gone; the profile has one button (the system's).
  names={'system':self.p.evaluate('()=>tx("production.systemLoad")')}
  for c in info['controls']:
   if not c['isButton']:continue
   fit=c['fit']
   self.assertTrue(fit['scroll'],(label,'button text clipped',c['key'],fit))
   self.assertTrue(fit['inside'],(label,'button text outside its box',c['key'],fit))
   # The legacy DOM translator capitalizes 'Skills' in EN (base behaviour, not part of this change): compare case-insensitively.
   self.assertEqual(fit['text'].lower(),names[c['key']].lower(),(label,c['key']))
   self.assertNotEqual(fit['ellipsis'],'ellipsis',(label,c['key']))
   self.assertIsNone(fit['title'],(label,c['key']))
  if info['cols']==3:
   self.assertEqual([r['keys'] for r in info['rows'] if r['keys'][0] not in ('rigM','rigT')],
    [['index','security','system'],['industry','advanced','install'],['sccTax','alphaTax','regionTax'],['outbound']],(label,'rows'))
   for row in info['rows']:
    self.assertLessEqual(max(row['bottoms'])-min(row['bottoms']),.5,(label,'row bottoms',row))
  else:
   byk={c['key']:c for c in info['controls']}
   for c in info['controls']:
    if c['isButton']:self.assertLessEqual(abs(c['width']-info['gridW']),1,(label,'button full width',c['key']))
   order=[c['key'] for c in info['controls']]
   # FB-PLAN-03: «Sistema · Instalación · Producir aquí» moved to «Tu lote»; the profile starts with the index.
   self.assertEqual(order[:2],['index','security'],(label,'first row'))
   self.assertLessEqual(abs(byk['outbound']['width']-info['gridW']),1,(label,'outbound spans the last row'))
   for button,pair in (('system',['index','security']),):
    i=order.index(button);self.assertEqual(order[i-2:i],pair,(label,'pair before button'))
    self.assertGreater(byk[button]['top'],max(byk[k]['bottom'] for k in pair),(label,'button below its pair'))
  return info
 def profile_geometry_case(self,facility,lang,width,forced=None,rig=0):
  # Same install/language/width in Dark then Light: each theme must pass the grid checks and have identical geometry.
  self.p.set_viewport_size({'width':width,'height':1100});geoms={}
  for light in [False,True]:
   self.set_theme_lang(lang,light);self.open_profile(facility,rig);self.force_profile_width(forced)
   label=(facility,lang,light,width) if forced is None else (facility,lang,light,'forced',forced)
   # The cut is decided by the container (the details), so its real inner width is what must sit on each side of 580.
   if forced is not None:self.assertEqual(self.p.evaluate('()=>document.querySelector("#fp-industry-profile").clientWidth'),forced,(label,'container clientWidth'))
   self.check_profile(label,None if forced is None else (3 if forced>580 else 2))
   if width==1440 and forced is None and lang=='es' and facility in('raitaru','azbel'):
    self.p.screenshot(path=str(GRID_OUT/f'profile-{facility}-es-1440-{"light" if light else "dark"}.png'),full_page=True)
   geoms[light]=self.p.evaluate(GEOM_JS)
  self.force_profile_width(None)
  dark,light=geoms[False],geoms[True];case=(facility,lang,width,forced)
  self.assertGreater(len(dark),20,case)
  self.assertEqual(len(dark),len(light),(case,'different number of visible boxes in Light and Dark'))
  for d,l in zip(dark,light):
   for k in d:
    if k in('x','y','w','h'):self.assertLessEqual(abs(d[k]-l[k]),.5,(case,k,d,l))
    else:self.assertEqual(d[k],l[k],(case,k,d,l))
 def test_profile_grid_alignment_and_copy(self):
  self.show();self.fixture()
  # Sotiyo carries its XL rig, the longest rig name, through the whole matrix and both forced cuts.
  for facility,rig in [('station',0),('raitaru',0),('azbel',0),('sotiyo',2)]:
   for lang in ['es','en']:
    for width in [1440,980,630,390]:self.profile_geometry_case(facility,lang,width,rig=rig)
    for forced in [581,579]:self.profile_geometry_case(facility,lang,1440,forced,rig=rig)
 def test_profile_buttons_keyboard_and_activation(self):
  base=(ROOT/'index.html').as_uri()
  for lang in ['es','en']:
   for light in [False,True]:
    for forced in [581,579]:
     self.p.goto(base);self.show();self.fixture()
     requests=[];self.p.on('request',lambda r,acc=requests:acc.append(r.url))
     self.set_theme_lang(lang,light);self.open_profile('station')
     self.force_profile_width(forced)
     label=(lang,light,forced)
     cols=lambda:self.p.evaluate('()=>getComputedStyle(document.querySelector("#fp-industry-profile .mm-form-grid")).gridTemplateColumns.split(" ").length')
     self.assertEqual(cols(),3 if forced>580 else 2,(label,'columns before tabbing to system'))
     self.assertEqual(self.p.locator('[data-production-skills]').count(),0,(label,'«Sincronizar Habilidades» was retired'))
     self.p.locator('[data-state="index"]').focus();self.p.keyboard.press('Tab')
     self.assertTrue(self.p.evaluate('()=>document.activeElement.matches(".fp-security-output")'),label)
     self.assertNotEqual(self.p.evaluate('()=>getComputedStyle(document.activeElement).outlineStyle'),'none',label)
     self.p.keyboard.press('Tab')
     self.assertTrue(self.p.evaluate('()=>document.activeElement.matches("[data-production-system]")'),label)
     self.assertNotEqual(self.p.evaluate('()=>getComputedStyle(document.activeElement).outlineStyle'),'none',label)
     before=len([u for u in requests if '/industry/systems/' in u])
     self.p.keyboard.press('Enter')
     self.p.wait_for_function('()=>ProductionUI.state.index===5')
     self.assertEqual(len([u for u in requests if '/industry/systems/' in u])-before,1,label)
 def icon_route(self,route):
  route.fulfill(status=200,content_type='image/png',body=PNG64)
 def test_material_icons_visible_and_index_format(self):
  value={'v':.1687}
  def systems(route):
   route.fulfill(json=[{'solar_system_id':30000142,'cost_indices':[{'activity':'manufacturing','cost_index':value['v']}]}])
  self.p.route('https://images.evetech.net/types/*/icon*',self.icon_route)
  self.p.route('**/industry/systems/**',systems)
  self.show();self.fixture();self.open_profile('station')
  self.p.locator('[data-production-system]').click()
  self.p.wait_for_function('()=>ProductionUI.state.index!==null')
  field=self.p.locator('[data-state="index"]')
  self.assertEqual(field.input_value(),'16.87');self.assertTrue(field.evaluate('e=>e.checkValidity()'))
  self.assertTrue(self.p.evaluate('()=>Math.abs(ProductionUI.state.index-.1687*100)<1e-12'))
  self.assertTrue(self.p.evaluate('()=>ProductionUI.state.index!==16.87'),'state keeps the original ESI value')
  field.fill('7.125');field.press('Tab');self.p.evaluate('()=>ProductionUI.render()')
  self.assertEqual(self.p.locator('[data-state="index"]').input_value(),'7.125')
  install=self.p.locator('[data-state="install"]');install.fill('12345678901.23');install.press('Tab');self.p.evaluate('()=>ProductionUI.render()')
  self.assertEqual(self.p.locator('[data-state="install"]').input_value(),'12,345,678,901.23')
  value['v']=.012345
  self.p.goto((ROOT/'index.html').as_uri());self.show();self.fixture();self.open_profile('station')
  self.p.locator('[data-production-system]').click();self.p.wait_for_function('()=>ProductionUI.state.index!==null')
  self.assertEqual(self.p.locator('[data-state="index"]').input_value(),'1.2345')
  self.assertTrue(self.p.locator('[data-state="index"]').evaluate('e=>e.checkValidity()'))
  self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.p.wait_for_function('()=>[...document.querySelectorAll("#fp-materials .mm-type-label>img.ti")].every(i=>i.complete&&i.naturalWidth>0)')
  info=self.p.evaluate('''()=>[...document.querySelectorAll('#fp-materials .fp-material')].map(row=>{
   const img=row.querySelector('.mm-type-label>img.ti'),r=img.getBoundingClientRect();
   return {id:row.dataset.id,tid:img.dataset.tid,w:r.width,h:r.height,ok:img.complete&&img.naturalWidth>0,vis:getComputedStyle(img).visibility,insideButton:!!img.closest('button')};})''')
  self.assertEqual(len(info),9)
  for item in info:
   self.assertEqual(item['tid'],item['id']);self.assertEqual((item['w'],item['h']),(24,24));self.assertTrue(item['ok']);self.assertEqual(item['vis'],'visible');self.assertFalse(item['insideButton'])
  stable=self.p.evaluate('''()=>{
   const x0=document.querySelector('.fp-material-toggle').getBoundingClientRect().x;
   const f=document.querySelector('[data-material=owned][data-id="44"]');f.focus();f.value='7000';f.dispatchEvent(new Event('input',{bubbles:true}));
   const imgs=[...document.querySelectorAll('#fp-materials .mm-type-label>img.ti')];
   return {n:imgs.length,ok:imgs.every(i=>i.complete&&i.naturalWidth>0),dx:Math.abs(document.querySelector('.fp-material-toggle').getBoundingClientRect().x-x0)};}''')
  self.assertEqual(stable['n'],9);self.assertTrue(stable['ok'],'icons must be painted in the same frame after a re-render');self.assertLess(stable['dx'],.5)
  row=self.p.locator('.fp-material[data-id="44"]')
  state=lambda:(row.get_attribute('data-open'),row.locator('.fp-material-toggle').get_attribute('aria-expanded'))
  before=state();row.locator('img.ti').click();self.assertEqual(state(),before)
  row.locator('.fp-material-toggle').click();self.assertNotEqual(state(),before)
  row.locator('.fp-material-toggle').click();self.assertEqual(state(),before)
  row.locator('.fp-material-toggle').focus();self.p.keyboard.press('Enter');self.assertNotEqual(state(),before)
  # Same state in both themes: capture Materiales (same facility, quantities and drawers) for Dark and Light first,
  # and only then switch to Plan/Azbel. Unique names (-r1) so no stale image is reviewed.
  self.p.evaluate('()=>{ProductionUI.state.facility="station";ProductionUI.setExpanded([]);ProductionUI.setTab("materials")}')
  seen={}
  for light in [False,True]:
   self.set_theme_lang('es',light)
   self.p.evaluate('()=>ProductionUI.setTab("materials")')
   seen[light]=self.p.evaluate('()=>({facility:ProductionUI.state.facility,text:document.querySelector("#fp-materials").innerText,open:[...document.querySelectorAll("#fp-materials .fp-material")].map(r=>r.dataset.open)})')
   self.p.locator('#fp-materials').screenshot(path=str(GRID_OUT/f'materials-icons-es-1440-{"light" if light else "dark"}-r1.png'))
  self.assertEqual(seen[False],seen[True],'Materiales: same facility, quantities and drawers in Dark and Light')
  for light in [False,True]:
   self.set_theme_lang('es',light)
   self.open_profile('azbel')
   self.p.locator('#fp-plan').screenshot(path=str(GRID_OUT/f'plan-azbel-es-1440-{"light" if light else "dark"}-r1.png'))
 def test_material_icons_load_error_keeps_layout(self):
  self.p.route('https://images.evetech.net/types/*/icon*',self.icon_route)
  self.p.goto((ROOT/'index.html').as_uri());self.show();self.fixture();self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.p.wait_for_function('()=>[...document.querySelectorAll("#fp-materials .mm-type-label>img.ti")].every(i=>i.complete&&i.naturalWidth>0)')
  loaded=self.p.evaluate('()=>[...document.querySelectorAll(".fp-material-toggle")].map(b=>b.getBoundingClientRect().x)')
  self.p.unroute('https://images.evetech.net/types/*/icon*')
  self.p.route('https://images.evetech.net/types/*/icon*',lambda r:r.abort())
  self.p.goto((ROOT/'index.html').as_uri());self.show();self.fixture();self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.p.wait_for_function('()=>[...document.querySelectorAll("#fp-materials .mm-type-label>img.ti")].every(i=>i.style.visibility==="hidden")')
  info=self.p.evaluate('''()=>[...document.querySelectorAll('#fp-materials .mm-type-label')].map(l=>{const i=l.querySelector('img.ti').getBoundingClientRect();return {w:i.width,h:i.height,x:l.querySelector('.fp-material-toggle').getBoundingClientRect().x}})''')
  self.assertEqual(len(info),9)
  for item,x in zip(info,loaded):
   self.assertEqual((item['w'],item['h']),(24,24));self.assertLessEqual(abs(item['x']-x),.5)
 # ---------- FB-PERFIL-01: sistema por nombre, seguridad derivada, rigs con nombre y formato legible ----------
 def set_pref(self,value):
  # Same event the Settings field emits, so the existing listener persists it.
  self.p.evaluate('v=>{const f=document.getElementById("cProductionSystem");f.value=v;f.dispatchEvent(new Event("input",{bubbles:true}));}',value)
 def wait_system(self,system_id,security):
  self.p.wait_for_function('x=>ProductionUI.state.systemId===x[0]&&ProductionUI.state.security===x[1]',arg=[system_id,security])
 def output_text(self):return self.p.locator('.fp-security-output').inner_text()
 def test_settings_system_applies_without_sso(self):
  base=(ROOT/'index.html').as_uri()
  for target in ['#produccion/plan','#produccion/resultado']:
   self.p.goto(base);self.p.evaluate("""()=>localStorage.setItem('gestorVentas.ajustes.v1',JSON.stringify({v:1,f:{cProductionSystem:'HY-RWO'},ui:{light:false}}))""")
   self.p.goto(base+target);self.p.reload()
   self.wait_system(30001234,'null')
   self.p.wait_for_function('()=>ProductionUI.state.index===10')
   self.assertEqual(self.p.evaluate('ProductionUI.state.index'),10,target)
  # A hand-written installation does not depend on, or block, the saved system.
  self.p.goto(base);self.show();self.fixture();self.p.evaluate('()=>{ProductionUI.state.install=123}')
  self.set_pref('HY-RWO');self.p.evaluate('()=>ProductionUI.setTab("plan")')
  self.wait_system(30001234,'null')
  self.assertEqual(self.p.evaluate('ProductionUI.state.install'),123)
 def test_system_preference_sequence_ends_in_jita_when_cleared(self):
  self.show();self.wait_system(30000142,'high')
  for pref,system,security in [('HY-RWO',30001234,'null'),('Jita',30000142,'high'),('HY-RWO',30001234,'null'),('',30000142,'high')]:
   self.set_pref(pref);self.p.evaluate('()=>ProductionUI.setTab("materials")')
   self.wait_system(system,security)
  self.p.wait_for_function('()=>ProductionUI.state.index===5')
  self.p.evaluate('()=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true;ProductionUI.render()}')
  self.assertEqual(self.output_text(),self.p.evaluate('()=>tx("production.securityValue",{system:"Jita",security:tx("production.high"),mult:1})'))
 def test_unresolved_name_stays_pending_and_never_uses_x1(self):
  self.show();self.fixture()
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"raitaru",rigM:2,rigT:2});ProductionUI.render()}')
  self.set_pref('NOEXISTE');self.p.evaluate('()=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true;ProductionUI.render()}')
  self.p.wait_for_function('()=>/NOEXISTE/.test(document.querySelector("#fp-industry-profile .fp-system-notice").textContent)')
  self.assertEqual(self.p.evaluate('ProductionUI.state.security'),None)
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().pending'),'system')
  self.assertIn('NOEXISTE',self.output_text());self.assertIn(self.p.evaluate('()=>tx("production.securityPending",{system:"NOEXISTE"})'),self.output_text())
  self.assertEqual(self.p.locator('#fp-plan .fp-validation').inner_text(),self.p.evaluate('()=>tx("production.systemPending",{system:"NOEXISTE"})'))
  self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.assertEqual(self.p.locator('.fp-material[data-id="44"] [data-cell="required"] .fp-v').inner_text(),'—')
  self.assertEqual(self.p.locator('.fp-material[data-id="44"] [data-cell="missing"] .fp-v').inner_text(),'—')
  # A station has no rig bonus: the security never matters there and the estimate still computes.
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"station",rigM:0,rigT:0});ProductionUI.render()}')
  self.assertIsNone(self.p.evaluate('ProductionUI.calculate().pending'))
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().rows.find(x=>x.id===44).required'),7200)
 def test_pending_skeleton_drops_security_dependent_shipping(self):
  # 6,800 Enriched Uranium with a T2 material rig: short in highsec (shipping charged), enough in nullsec (nothing to ship).
  self.show();self.fixture();self.wait_system(30000142,'high')
  self.p.evaluate('()=>{const s=ProductionUI.state;Object.assign(s,{facility:"raitaru",rigM:2,rigT:0,shipping:500});s.owned[44]=6800;s.included[44]=true;ProductionUI.setExpanded([44]);ProductionUI.setTab("materials")}')
  detail=lambda:self.p.evaluate('()=>[...document.querySelectorAll("#fp-detail-44 .fp-detail-field")].map(f=>f.textContent.replace(/\\s+/g," ").trim())')
  row=lambda:self.p.evaluate('()=>{const r=ProductionUI.calculate().rows.find(x=>x.id===44);return [r.missing,r.shipping,r.shippingUnit]}')
  unit=lambda:next(f for f in detail() if ' / ' in f)
  self.assertEqual(row(),[160,500,3.125],'highsec: 160 short, the whole 500 ISK shipping lands on Enriched Uranium')
  self.assertIn('500.00 ISK',' '.join(detail()));self.assertIn('3.13 ISK',unit())
  self.hold.add(30001234);self.set_pref('HY-RWO');self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.p.wait_for_function('()=>ProductionUI.state.systemId===30001234')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().pending'),'system')
  self.assertEqual(row(),[None,None,None],'pending: no provisional shipping charge from the highsec estimate')
  self.assertNotIn('500',' '.join(detail()));self.assertTrue(unit().endswith('—'),unit())
  self.release(30001234,0);self.wait_system(30001234,'null')
  self.assertEqual(row(),[0,0,None],'nullsec: enough stock, nothing to ship')
  self.assertNotIn('500',' '.join(detail()));self.assertTrue(unit().endswith('—'),unit())
 def test_isk_draft_survives_async_repaint(self):
  self.show();self.fixture();self.wait_system(30000142,'high')
  self.p.evaluate('()=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true;ProductionUI.render()}')
  field=lambda:self.p.locator('[data-state="install"]')
  draft=lambda:self.p.evaluate('()=>{const e=document.activeElement;return [e.dataset.state,e.value,e.selectionStart,e.selectionEnd,e.validationMessage]}')
  field().fill('7000');self.p.evaluate('()=>document.activeElement.setSelectionRange(1,3)')
  self.p.evaluate('()=>ProductionUI.render()')
  self.assertEqual(draft(),['install','7000',1,3,''],'a repaint keeps the draft, its selection and the focus')
  # A real asynchronous repaint: an ESI answer lands while the amount is being typed.
  self.p.evaluate('()=>ProductionUI.updateSystem(true)')
  self.assertEqual(draft(),['install','7000',1,3,''])
  self.assertEqual(self.p.evaluate('ProductionUI.state.install'),100,'the draft is not committed by a repaint')
  # Leaving the field confirms the draft kept through the repaint, with the grouped format.
  field().press('Tab')
  self.assertEqual(field().input_value(),'7,000');self.assertEqual(self.p.evaluate('ProductionUI.state.install'),7000)
  # A rejected amount keeps its text and its invalid state across a repaint; the last valid amount stays in use.
  field().fill('70,50');self.p.evaluate('()=>document.activeElement.dispatchEvent(new Event("change",{bubbles:true}))')
  self.p.evaluate('()=>ProductionUI.render()')
  bad=draft();self.assertEqual(bad[:2],['install','70,50']);self.assertEqual(bad[4],self.p.evaluate('()=>tx("production.iskFormat")'))
  self.assertEqual(self.p.evaluate('ProductionUI.state.install'),7000)
  # Confirming a valid amount applies the grouped format.
  field().fill('8000');field().press('Tab')
  self.assertEqual(field().input_value(),'8,000');self.assertEqual(self.p.evaluate('ProductionUI.state.install'),8000)
  self.assertTrue(field().evaluate('e=>e.checkValidity()'))
 def test_system_name_is_text_in_pending_notices(self):
  # Settings is free text: while it cannot be resolved, the pending notices must show it literally, never as markup.
  self.show();self.fixture();self.wait_system(30000142,'high')
  name='<i>N&amp;O</i>'
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"raitaru",rigM:2,rigT:0});ProductionUI.render()}')
  self.set_pref(name);self.p.evaluate('()=>ProductionUI.setTab("plan")')
  self.p.wait_for_function('n=>document.querySelector("#fp-industry-profile .fp-system-notice").textContent.includes(n)',arg=name)
  expected=self.p.evaluate('n=>tx("production.systemPending",{system:n})',name)
  self.assertEqual(self.p.locator('#fp-plan .fp-validation').inner_text(),expected)
  self.p.evaluate('()=>{ProductionUI.setTab("result");document.querySelector("#fp-sale-analysis").open=true}')
  self.assertEqual(self.p.locator('#fp-sale-analysis .fp-validation').inner_text(),expected)
  # FB-CHECKLIST-01: the removed «Resultado de producción» repeated it twice; Result's own summary and «Paso a paso» say it now.
  self.assertEqual(self.p.locator('#fp-result .fp-paid .fp-validation').inner_text(),expected)
  self.assertEqual(self.p.locator('#fp-steps .fp-validation').inner_text(),expected)
  self.assertEqual(self.p.locator('#production i').count(),0,'no element created from the system name')
 def test_security_independent_of_index(self):
  self.industry_fail=True
  self.show();self.fixture()
  self.set_pref('HY-RWO');self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"raitaru",rigM:2,rigT:0});ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true;ProductionUI.render()}')
  self.wait_system(30001234,'null')
  self.p.wait_for_function('()=>document.querySelector("#fp-industry-profile .fp-system-notice").textContent.includes(tx("production.partialData"))')
  self.assertIsNone(self.p.evaluate('ProductionUI.state.index'))
  self.assertEqual(self.p.locator('[data-state="index"]').input_value(),'')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().rows.find(x=>x.id===44).perJob'),self.p.evaluate('Math.ceil(Math.round(4*200*.9*.99*(1-.024*2.1)*100)/100)'))
  self.assertIn('×2.1',self.output_text())
  self.p.evaluate('()=>{ProductionUI.state.install=null;ProductionUI.setTab("result")}')
  self.assertIsNone(self.p.evaluate('ProductionUI.calculate().install'),'no index and no manual amount: installation stays missing')
  # FB-CHECKLIST-01: Result's installation total stays a dash (the removed block showed two pending per-block costs).
  self.assertEqual(self.p.locator('#fp-result [data-paid-total="install"] .fp-fig').inner_text(),'—')
 def test_out_of_order_system_responses(self):
  self.show();self.fixture();self.wait_system(30000142,'high')
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"raitaru",rigM:2,rigT:0});ProductionUI.render()}')
  self.hold.add(30001234)
  self.set_pref('HY-RWO');self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.p.wait_for_function('()=>ProductionUI.state.systemId===30001234')
  self.assertIsNone(self.p.evaluate('ProductionUI.state.security'))
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().pending'),'system')
  self.assertEqual(self.p.locator('.fp-material[data-id="44"] [data-cell="required"] .fp-v').inner_text(),'—','pending: dash, never a x1 value')
  # B answers first; the late answer of A must be discarded.
  self.set_pref('');self.p.evaluate('()=>ProductionUI.setTab("plan")')
  self.wait_system(30000142,'high');self.p.wait_for_function('()=>ProductionUI.state.index===5')
  self.release(30001234,0)
  self.p.wait_for_timeout(300)
  self.assertEqual(self.p.evaluate('[ProductionUI.state.systemId,ProductionUI.state.security,ProductionUI.state.index]'),[30000142,'high',5])
  # Same race inside one system: a held answer for HY-RWO arrives after Jita is chosen again.
  self.hold.add(30001234);self.set_pref('HY-RWO');self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.p.wait_for_function('()=>ProductionUI.state.systemId===30001234')
  self.release(30001234,0)
  self.wait_system(30001234,'null')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().rows.find(x=>x.id===44).required'),self.p.evaluate('Math.ceil(Math.round(4*200*10*.99*(1-.024*2.1))*1)/10*0+Math.ceil(Math.round(4*200*.9*.99*(1-.024*2.1)*100)/100)*10'))
 def test_rig_names_and_effective_bonus(self):
  names={'raitaru':{'rigM':['Standup M-Set Structure Manufacturing Material Efficiency I','Standup M-Set Structure Manufacturing Material Efficiency II'],
                    'rigT':['Standup M-Set Structure Manufacturing Time Efficiency I','Standup M-Set Structure Manufacturing Time Efficiency II']},
   'azbel':{'rigM':['Standup L-Set Structure Manufacturing Efficiency I','Standup L-Set Structure Manufacturing Efficiency II']},
   'sotiyo':{'rigM':['Standup XL-Set Structure and Component Manufacturing Efficiency I','Standup XL-Set Structure and Component Manufacturing Efficiency II']}}
  self.show();self.fixture();self.wait_system(30000142,'high')
  self.p.evaluate('()=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true}')
  for facility,rigs in names.items():
   self.p.locator('[data-state="facility"]').select_option(facility);self.p.evaluate('()=>{document.querySelector("#fp-industry-profile").open=true}')
   self.assertEqual(self.p.locator('#fp-industry-profile [data-state^="rig"]').count(),len(rigs))
   for key,expected in rigs.items():
    options=self.p.locator(f'[data-state="{key}"] option').all_text_contents()
    self.assertEqual(options,[self.p.evaluate('()=>tx("production.noRig")')]+expected,(facility,key))
  station=self.p.locator('[data-state="facility"]');station.select_option('station');self.p.evaluate('()=>{document.querySelector("#fp-industry-profile").open=true}')
  self.assertEqual(self.p.locator('#fp-industry-profile [data-state^="rig"]').count(),1)
  self.assertTrue(self.p.locator('[data-state="rigM"]').is_disabled())
  # Bonus label: security-adjusted, absent without a rig or while the security is pending.
  self.p.locator('[data-state="facility"]').select_option('raitaru');self.p.evaluate('()=>{document.querySelector("#fp-industry-profile").open=true}')
  label=lambda key:self.p.locator(f'[data-state="{key}"]').locator('xpath=ancestor::label[1]/span[1]').inner_text()
  self.assertEqual(label('rigM'),self.p.evaluate('()=>tx("production.rigM")'))
  self.p.locator('[data-state="rigM"]').select_option('2');self.p.evaluate('()=>{document.querySelector("#fp-industry-profile").open=true}')
  self.assertEqual(label('rigM'),self.p.evaluate('()=>tx("production.rigBonus",{label:tx("production.rigM"),pct:"2.4"})'))
  self.assertEqual(self.p.locator('#fp-industry-profile .fp-rig-pick img.ti').get_attribute('data-tid'),'43874')
  self.p.locator('[data-state="rigT"]').select_option('1');self.p.evaluate('()=>{document.querySelector("#fp-industry-profile").open=true}')
  self.assertEqual(label('rigT'),self.p.evaluate('()=>tx("production.rigBonus",{label:tx("production.rigT"),pct:"20"})'))
  self.set_pref('HY-RWO');self.p.evaluate('()=>ProductionUI.setTab("plan")');self.wait_system(30001234,'null')
  self.p.evaluate('()=>{document.querySelector("#fp-industry-profile").open=true}')
  self.assertEqual(label('rigM'),self.p.evaluate('()=>tx("production.rigBonus",{label:tx("production.rigM"),pct:"5.04"})'))
  self.assertEqual(label('rigT'),self.p.evaluate('()=>tx("production.rigBonus",{label:tx("production.rigT"),pct:"42"})'))
  self.p.locator('[data-state="facility"]').select_option('sotiyo');self.p.evaluate('()=>{document.querySelector("#fp-industry-profile").open=true}')
  self.p.locator('[data-state="rigM"]').select_option('2');self.p.evaluate('()=>{document.querySelector("#fp-industry-profile").open=true}')
  self.assertEqual(label('rigM'),self.p.evaluate('()=>tx("production.rigBonusCombined",{label:tx("production.rigCombined"),material:"5.04",time:"50.4"})'))
  self.assertEqual(self.p.evaluate('[ProductionUI.state.rigM,ProductionUI.state.rigT]'),[2,2])
  self.assertEqual(self.p.locator('#fp-industry-profile .fp-rig-pick img.ti').get_attribute('data-tid'),'43705')
  self.p.locator('[data-state="rigM"]').select_option('0');self.p.evaluate('()=>{document.querySelector("#fp-industry-profile").open=true}')
  self.assertEqual(label('rigM'),self.p.evaluate('()=>tx("production.rigCombined")'))
  self.assertEqual(self.p.locator('#fp-industry-profile .fp-rig-pick img.ti').count(),0)
  self.assertEqual(self.p.locator('#fp-industry-profile .fp-rig-blank').count(),1)
 def test_isk_and_percent_formatting(self):
  self.show();self.fixture();self.wait_system(30000142,'high')
  self.p.evaluate('()=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=true}')
  install=self.p.locator('[data-state="install"]')
  self.assertEqual(install.get_attribute('type'),'text');self.assertEqual(install.get_attribute('inputmode'),'decimal')
  self.assertEqual(self.p.locator('#fp-industry-profile .fp-isk-input').count(),2)
  install.fill('70000000');install.press('Tab')
  self.assertEqual(self.p.locator('[data-state="install"]').input_value(),'70,000,000');self.assertEqual(self.p.evaluate('ProductionUI.state.install'),70000000)
  cost=self.p.evaluate('ProductionUI.calculate().install')
  for bad in ['70,50','70.000.000','70,000.505']:
   field=self.p.locator('[data-state="install"]');field.fill(bad);field.press('Tab')
   self.assertFalse(self.p.locator('[data-state="install"]').evaluate('e=>e.checkValidity()'),bad)
   self.assertEqual(self.p.locator('[data-state="install"]').evaluate('e=>e.validationMessage'),self.p.evaluate('()=>tx("production.iskFormat")'),bad)
   self.assertEqual(self.p.evaluate('ProductionUI.state.install'),70000000,bad);self.assertEqual(self.p.evaluate('ProductionUI.calculate().install'),cost,bad)
  field=self.p.locator('[data-state="install"]');field.fill('0');field.press('Tab')
  self.assertEqual(self.p.evaluate('ProductionUI.state.install'),0);self.assertEqual(self.p.locator('[data-state="install"]').input_value(),'0')
  field=self.p.locator('[data-state="install"]');field.fill('');field.press('Tab')
  self.assertIsNone(self.p.evaluate('ProductionUI.state.install'),'empty install means estimate')
  out=self.p.locator('[data-state="outbound"]');out.fill('1250000.5');out.press('Tab')
  self.assertEqual(self.p.locator('[data-state="outbound"]').input_value(),'1,250,000.5');self.assertEqual(self.p.evaluate('ProductionUI.state.outbound'),1250000.5)
  out=self.p.locator('[data-state="outbound"]');out.fill('');out.press('Tab')
  self.assertEqual(self.p.evaluate('ProductionUI.state.outbound'),0)
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{index:.1+.2,alphaTax:.1+.2,regionTax:.7+.1,sccTax:4,facilityTax:1.1+2.2});ProductionUI.render()}')
  for key,value in [('index','0.3'),('alphaTax','0.3'),('regionTax','0.8'),('facilityTax','3.3'),('sccTax','4')]:
   self.assertEqual(self.p.locator(f'[data-state="{key}"]').input_value(),value,key)
   self.assertEqual(self.p.locator(f'[data-state="{key}"]').get_attribute('step'),'any',key)
 # ----- composition states of the open (or closed) profile: geometry, focus, contrast, Light/Dark parity, Lote -----
 def contrast(self,selector):
  return self.p.evaluate('''selector=>{
   const el=document.querySelector(selector);if(!el)return null;
   const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
   const rgba=c=>{ctx.clearRect(0,0,1,1);ctx.fillStyle='#000';ctx.fillStyle=c;ctx.fillRect(0,0,1,1);const d=ctx.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255];};
   const layers=[];for(let e=el;e;e=e.parentElement){const c=rgba(getComputedStyle(e).backgroundColor);if(c[3]>0)layers.push(c);if(c[3]>=1)break;}
   let bg=[0,0,0];for(const c of layers.reverse())bg=bg.map((v,i)=>c[i]*c[3]+v*(1-c[3]));
   const t=rgba(getComputedStyle(el).color),fg=t.slice(0,3).map((v,i)=>v*t[3]+bg[i]*(1-t[3]));
   const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*r+.7152*g+.0722*b;};
   const a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);}''',selector)
 def check_state(self,label,is_open=True):
  p=self.p
  self.assertTrue(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(label,'horizontal scroll'))
  p.keyboard.press('Shift')
  targets=['#fp-industry-profile>summary']+(['[data-produce-here]:not([disabled])','.fp-security-output','[data-production-system]'] if is_open else [])
  for selector in targets:
   loc=p.locator(selector)
   if loc.count()==0:continue
   loc.first.focus()
   style=p.evaluate('()=>{const s=getComputedStyle(document.activeElement);return [s.outlineStyle,parseFloat(s.outlineWidth)]}')
   self.assertNotEqual(style[0],'none',(label,selector,'focus outline'));self.assertGreaterEqual(style[1],2,(label,selector))
  p.evaluate('()=>document.activeElement.blur()')
  if is_open:
   self.check_profile(label)
   for selector in ['.fp-security-output','.fp-produce-here:not(:has(input:disabled)) span']:
    ratio=self.contrast(selector)
    if ratio is not None:self.assertGreaterEqual(ratio,4.5,(label,selector,'contrast',ratio))
 def check_rig_icons(self,label,count):
  """Rig icons are served by the fixture: each one is loaded, visible and painted in a 24 x 24 box."""
  self.p.wait_for_function('n=>{const i=[...document.querySelectorAll("#fp-industry-profile .fp-rig-pick>img.ti")];return i.length===n&&i.every(x=>x.complete&&x.naturalWidth>0)}',arg=count)
  info=self.p.evaluate('''()=>[...document.querySelectorAll('#fp-industry-profile .fp-rig-pick>img.ti')].map(i=>{const r=i.getBoundingClientRect();return {w:r.width,h:r.height,ok:i.complete&&i.naturalWidth>0,vis:getComputedStyle(i).visibility}})''')
  self.assertEqual(len(info),count,(label,'rig icons'))
  for item in info:self.assertEqual(item,{'w':24,'h':24,'ok':True,'vis':'visible'},(label,'rig icon'))
 def run_state(self,name,is_open=True,widths=(1440,390),shots=None,rig_icons=None):
  """Same state in ES/EN x Dark/Light at 1440 and 390: grid, focus, contrast and identical Light/Dark geometry."""
  for lang in ['es','en']:
   for width in widths:
    self.p.set_viewport_size({'width':width,'height':1100});geoms={}
    for light in [False,True]:
     self.set_theme_lang(lang,light)
     self.p.evaluate('o=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=o;ProductionUI.render()}',is_open)
     label=(name,lang,width,light)
     self.check_state(label,is_open)
     if rig_icons is not None:self.check_rig_icons(label,rig_icons)
     geoms[light]=self.p.evaluate(GEOM_JS)
     if width==1440 and lang=='es' and shots:self.p.screenshot(path=str(GRID_OUT/f'{shots}-es-1440-{"light" if light else "dark"}-r2.png'),full_page=True)
    dark,light_g=geoms[False],geoms[True]
    self.assertEqual(len(dark),len(light_g),(name,lang,width,'boxes'))
    for d,l in zip(dark,light_g):
     for k in d:
      if k in('x','y','w','h'):self.assertLessEqual(abs(d[k]-l[k]),.5,(name,lang,width,k,d,l))
      else:self.assertEqual(d[k],l[k],(name,lang,width,k,d,l))
 def test_profile_composition_states_without_sso(self):
  self.p.route('https://images.evetech.net/types/*/icon*',self.icon_route)
  self.show();self.fixture();self.wait_system(30000142,'high')
  self.run_state('closed',is_open=False)
  self.run_state('open-no-assets',shots='profile-no-assets')
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"raitaru",rigM:2,rigT:1});ProductionUI.render()}')
  self.run_state('raitaru-two-rigs',shots='profile-raitaru',rig_icons=2)
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"sotiyo",rigM:2,rigT:2});ProductionUI.render()}')
  self.run_state('sotiyo',shots='profile-sotiyo',rig_icons=1)
  self.set_pref('NOEXISTE');self.p.evaluate('()=>ProductionUI.setTab("plan")')
  self.p.wait_for_function('()=>document.querySelector(".fp-security-output")?.textContent.includes("NOEXISTE")')
  self.run_state('unresolved')
  self.hold.add(30001234);self.set_pref('HY-RWO');self.p.evaluate('()=>ProductionUI.setTab("plan")')
  self.p.wait_for_function('()=>ProductionUI.state.systemId===30001234')
  self.run_state('pending-security')
  self.release(30001234,0);self.wait_system(30001234,'null')
  self.run_state('settled-nullsec')
  # The industrial index request fails on a forced reload: the security stays valid, the index goes empty.
  self.industry_fail=True;self.p.locator('[data-production-system]').click()
  self.p.wait_for_function('()=>ProductionUI.state.index===null&&ProductionUI.state.security==="null"')
  self.run_state('index-absent')

 # ---------- PLAN-2SEG-01: «Producción prevista» in two segments with the batch strip between them ----------
 def test_plan_right_panel_two_segments(self):
  self.p.route('https://images.evetech.net/types/**',self.icon_route)
  self.show();self.fixture();self.wait_system(30000142,'high')
  # A large station tax and long ISK amounts: the amount must wrap or shrink, never leave its cell.
  self.p.evaluate('async()=>{await loadCcp();Object.assign(ProductionUI.state,{facility:"station",facilityTax:99,index:99,sccTax:9,alphaTax:9,regionTax:9,chars:[{jobs:11,runs:200,me:10,te:20},{jobs:11,runs:200,me:10,te:20,same:true}]});ProductionUI.setTab("plan")}')
  # Both head icons (blueprint, product) load and survive a repaint; the product icon is not lost to the Materials card.
  self.p.wait_for_function('()=>[...document.querySelectorAll("#fp-plan .fp-out-head img.ti")].length===2&&[...document.querySelectorAll("#fp-plan .fp-out-head img.ti")].every(i=>i.complete&&i.naturalWidth>0)',timeout=10000)
  self.p.evaluate('()=>ProductionUI.render()')
  self.assertEqual(self.p.locator('#fp-plan .fp-out-head img.ti').count(),2)
  self.assertTrue(self.p.locator('#fp-plan .fp-out-head img.ti').evaluate_all('l=>l.every(i=>i.complete&&i.naturalWidth>0)'))
  self.assertTrue(self.p.locator('#fp-materials .fp-root-icon img.ti').evaluate('i=>i.complete&&i.naturalWidth>0'))
  self.assertNotIn('—',self.p.locator('[data-out=taxBatch] dd').inner_text(),'the large tax must be shown')
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [630,1024,1440]:
    self.p.set_viewport_size({'width':width,'height':1100})
    for light in [False,True]:
     label=(lang,width,light)
     self.p.evaluate('x=>{document.documentElement.classList.toggle("light",x);ProductionUI.setTab("plan")}',light)
     info=self.p.evaluate('''()=>{
      const q=s=>document.querySelector(s),box=e=>e.getBoundingClientRect(),out=q('#fp-plan .fp-out'),head=out.querySelector('.fp-out-head');
      const probe=(prop,v)=>{const d=document.createElement('i');d.style[prop]=v;document.body.append(d);const r=getComputedStyle(d)[prop];d.remove();return r;};
      const o=getComputedStyle(out),inner=out.clientWidth-parseFloat(o.paddingLeft)-parseFloat(o.paddingRight);
      const fs=e=>parseFloat(getComputedStyle(e).fontSize),visible=[...out.querySelectorAll('*')].filter(e=>e.getClientRects().length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));
      const cells=[...out.querySelectorAll('.fp-overview>div')].map(e=>({l:Math.round(box(e).left),t:Math.round(box(e).top)}));
      const lote=q('#fp-plan .fp-lote'),top=out.querySelector('.fp-out-top'),bottom=out.querySelector('.fp-out-bottom'),profile=q('#fp-industry-profile'),next=q('#fp-plan [data-tab=materials].fp-next'),produce=q('[data-produce-here]');
      const site=q('#fp-plan .fp-site'),outHead=out.querySelector('.fp-card-head'),title=outHead.querySelector('.fp-panel-title'),nameRow=head.querySelector('.fp-out-title');
      // FB-JOBS-02 (B7): the batch strip moved to Result; Plan keeps top → bottom.
      // CAMBIO-2: product + figures → statistics → installation → profile, all in «Producción prevista».
      return {order:[box(top).bottom<=box(bottom).top+.5,!out.querySelector('.fp-jobs'),box(site).bottom<=box(profile).top+.5,bottom.contains(site)&&!lote.contains(site)],
       headBtn:[outHead.contains(next),box(next).left>=box(title).left+.5,Math.abs((box(next).top+box(next).bottom)/2-(box(title).top+box(title).bottom)/2)<12||box(next).top>=box(title).bottom-.5],
       name:[fs(head.querySelector('h4')),fs(head.querySelector('[data-out=blocks] dd')),getComputedStyle(head.querySelector('h4')).fontWeight,getComputedStyle(head.querySelector('[data-out=blocks] dd')).fontWeight,
        Math.abs(box(nameRow.querySelector('.fp-root-icon')).height-fs(head.querySelector('h4'))*1.2)<2,
        box(head.querySelector('.fp-out-sub')).top>=box(nameRow).bottom-.5],
       headW:box(head).width/inner,hasFigs:!!head.querySelector('[data-out=blocks]')&&!!head.querySelector('[data-out=duration]'),
       headMax:Math.max(...visible.filter(e=>head.contains(e)).map(fs)),otherMax:Math.max(0,...visible.filter(e=>!head.contains(e)&&!outHead.contains(e)).map(fs)),
       figColor:getComputedStyle(head.querySelector('[data-out=duration] dd')).color,blue:probe('color','var(--prod-blue-text)'),
       head:[!!head.querySelector('img.ti'),head.querySelector('h4')?.textContent.trim(),head.querySelector('.fp-out-sub')?.textContent.trim()],
       cells:cells.length,lefts:new Set(cells.map(c=>c.l)).size,tops:new Set(cells.map(c=>c.t)).size,
       place:[!!bottom.contains(profile),!!bottom.contains(next),!!lote.contains(profile),!!lote.contains(next),profile.open],
       accent:getComputedStyle(produce).accentColor,accentBlue:probe('accentColor','var(--prod-blue)'),
       cut:[...out.querySelectorAll('*')].filter(e=>e.getClientRects().length&&e.clientWidth&&e.scrollWidth>e.clientWidth+1&&!e.closest('select')).map(e=>e.tagName+'.'+e.className),
       // CAMBIO-3: «Repetir Lote» left the product card for the installation row, on the right of «Producir Aquí».
       repeat:(()=>{const r=q('[data-plan-repeat]'),cell=r.closest('.fp-repeat'),grid=site.querySelector('.mm-form-grid'),mid=e=>(box(e).top+box(e).bottom)/2;
        return {inSite:site.contains(r)&&!head.contains(r),right:Math.abs(box(cell).right-box(grid).right)<=1,sameRow:Math.abs(mid(cell)-mid(produce.closest('label')))<=2,
         inside:box(cell).left>=box(grid).left-.5,label:cell.textContent.trim()};})(),
       page:document.documentElement.scrollWidth<=innerWidth+1,below:box(out).top>=box(lote).bottom-.5};}''')
     self.assertTrue(info['repeat']['inSite'] and info['repeat']['right'] and info['repeat']['inside'],(label,info['repeat']))
     self.assertNotIn('×',info['repeat']['label'],label)
     if width>630:self.assertTrue(info['repeat']['sameRow'],(label,'«Repetir Lote» on the row of «Producir Aquí»',info['repeat']))
     self.assertEqual(info['order'],[True,True,True,True],(label,'top → bottom, no strip in Plan, installation before the profile in the right card'))
     self.assertTrue(all(info['headBtn']),(label,'«Revisar Materiales» in the card head, right of its title',info['headBtn']))
     self.assertEqual(info['name'][0],info['name'][1],(label,'the product name has the size of the figures'))
     self.assertEqual(info['name'][2],info['name'][3],(label,'and their weight'))
     self.assertTrue(info['name'][4] and info['name'][5],(label,'icon as tall as the name line, jobs · characters under it',info['name']))
     self.assertGreaterEqual(info['headW'],.95,(label,'head spans the segment'))
     self.assertTrue(info['hasFigs'],label)
     self.assertGreater(info['headMax'],info['otherMax'],(label,'head figures are the largest'))
     self.assertEqual(info['figColor'],info['blue'],(label,'figures in --prod-blue-text'))
     self.assertEqual(info['head'][:2],[True,'Helium Fuel Block'],label)
     self.assertRegex(info['head'][2],r'^22 (Trabajos|Jobs) · 2 (Personajes|Characters)$',label)
     self.assertEqual((info['cells'],info['lefts']),(6,3),label)
     self.assertEqual(info['tops'],3 if width<=520 else 2,label)
     self.assertEqual(info['place'],[True,False,False,False,False],(label,'profile closed in the bottom segment; Review Materials left it for the head'))
     self.assertEqual(info['accent'],info['accentBlue'],(label,'«Producir aquí» is blue'))
     self.assertEqual(info['cut'],[],(label,'no text cut'))
     self.assertTrue(info['page'],(label,'horizontal scroll'))
     if width==630:self.assertTrue(info['below'],(label,'right panel below TU LOTE'))
     if width==1440 and lang=='es':self.p.locator('#fp-plan').screenshot(path=str(OUT/f'plan-2seg-es-1440-{"light" if light else "dark"}.png'))

# ---------- FB-JOBS-01: durations, local job timer, pages of 11 ----------
JOBS_OUT=ROOT/'.qa-audit/production-jobs-r1'
JOBS_KEY='mm.production.jobs.v1'
EPOCH=1_700_000_000          # Playwright's Python clock takes seconds; ticks are milliseconds.
PER_JOB=138240               # Default plan: 200 runs, TE 20, Industry I, NPC station.
# window.__fail names the Storage methods that throw for the job key only.
FAIL_JS='''for(const name of ['getItem','setItem','removeItem']){const real=Storage.prototype[name];
 Storage.prototype[name]=function(key,...rest){if(key==='mm.production.jobs.v1'&&(window.__fail||[]).includes(name))throw new DOMException('fixture','QuotaExceededError');return real.call(this,key,...rest);};}'''
# ---------- FB-NAV-MAT-01 / MANUF-SIDE-01: «Manufactura» button, side menu, blue tabs and the vertical Materials layout ----------
class ProductionNavMaterialsTests(unittest.TestCase):
 setUpClass=ProductionTests.__dict__['setUpClass']
 tearDownClass=ProductionTests.__dict__['tearDownClass']
 setUp=ProductionTests.setUp
 tearDown=ProductionTests.tearDown
 route=ProductionTests.route
 show=ProductionTests.show
 fixture=ProductionTests.fixture
 set_pref=ProductionTests.set_pref
 wait_system=ProductionTests.wait_system
 def hash(self):return self.p.evaluate('location.hash')
 def view(self):return self.p.evaluate('document.body.dataset.mmView')
 def tokens(self,*names):
  # Resolved colour of each custom property, read through a probe so the test never hard-codes a theme value it does not state.
  return self.p.evaluate("""names=>names.map(name=>{const probe=document.createElement('span');probe.style.color=`var(${name})`;document.body.append(probe);
   const value=getComputedStyle(probe).color;probe.remove();return value;})""",list(names))

 def test_side_menu_only_in_manufacturing_flat_tabs_and_compact_select(self):
  SIDE_OUT.mkdir(parents=True,exist_ok=True)
  self.p.route('https://images.evetech.net/types/*/icon*',lambda r:r.fulfill(body=PNG64,content_type='image/png'))
  self.show();self.fixture()
  tabs={'ventas':'#mmTabVentas','jita':'#mmTabJita','mining':'#mmTabMining'}
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   # The tab says «Manufactura» / «Manufacturing» and has no chevron.
   self.assertEqual(self.p.evaluate('()=>document.querySelector("#mmTabProduction").textContent.trim()'),'Manufactura' if lang=='es' else 'Manufacturing')
   self.assertEqual(self.p.locator('.mm-prod-chevron').count(),0)
   self.assertEqual(self.p.locator('#mmTabProduction').get_attribute('aria-controls'),'production')
   self.assertIsNone(self.p.locator('#mmTabProduction').get_attribute('aria-expanded'))
   for width in [1440,1100,1024,980,630,390]:
    self.p.set_viewport_size({'width':width,'height':1100})
    geometry=[]
    for light in [False,True]:
     label=(lang,width,'light' if light else 'dark')
     self.p.evaluate('x=>{document.documentElement.classList.toggle("light",x);ProductionUI.setTab("materials")}',light)
     # Hidden outside Manufacturing: Sales, Jita, Guides, Settings and Guide never show the menu or the selector.
     if not light:
      for name,selector in tabs.items():
       self.p.locator(selector).click()
       self.assertEqual(self.view(),name)
       info=self.p.evaluate(SIDE_JS);self.assertEqual((info['navShown'],info['selShown']),(False,False),(label,name))
      for selector,name in [('.top-header-action','settings'),('.top-guide-action','help')]:
       self.p.locator(selector).first.click()
       self.assertEqual(self.view(),name)
       info=self.p.evaluate(SIDE_JS);self.assertEqual((info['navShown'],info['selShown']),(False,False),(label,name))
     # Sales in both themes at 390/980/1440: no menu or selector, and the picture is kept for the pixel review.
     if width in (390,980,1440):
      self.p.locator('#mmTabVentas').click()
      self.assertEqual(self.view(),'ventas',label)
      info=self.p.evaluate(SIDE_JS);self.assertEqual((info['navShown'],info['selShown'],info['page']),(False,False,True),(label,'ventas'))
      self.p.screenshot(path=str(SIDE_OUT/f'manuf-side-ventas-{lang}-{width}-{label[2]}.png'),clip={'x':0,'y':0,'width':width,'height':700})
     self.p.locator('#mmTabProduction').click()
     self.assertEqual((self.view(),self.hash()),('production','#produccion/materiales'),label)
     info=self.p.evaluate(SIDE_JS)
     self.assertTrue(info['page'],(label,'horizontal scroll'))
     self.assertEqual(info['cut'],0,(label,'menu text cut'))
     if width>=1100:
      self.assertEqual((info['navShown'],info['selShown']),(True,False),label)
      self.assertLessEqual(info['nav']['right'],info['prod']['left']+.5,(label,'menu left of the screen'))
      self.assertGreaterEqual(info['nav']['width'],180,label)
      self.assertLess(abs(info['nav']['top']-info['prod']['top']),40,(label,'menu starts at the top of the screen'))
      # The Materials panel keeps its approved three columns with the column beside it.
      fit=self.p.evaluate(FIT_JS)
      self.assertEqual((fit['cut'],fit['outside'],fit['page'],fit['lefts'],len(set(fit['tops']))),([],[],True,3,1),(label,'three columns'))
      self.assertGreaterEqual(self.p.evaluate(PANEL_JS),720,(label,'real panel width'))
     else:
      self.assertEqual((info['navShown'],info['selShown']),(False,True),label)
      self.assertLessEqual(info['sel']['bottom'],info['tabs']['top']+.5,(label,'select above the inner tabs'))
      self.assertGreaterEqual(info['sel']['height'],36,label)
      self.assertLessEqual(info['sel']['right'],width,label)
      if width>=980:
       fit=self.p.evaluate(FIT_JS)
       self.assertEqual((fit['cut'],fit['outside'],fit['lefts'],len(set(fit['tops']))),([],[],3,1),(label,'Materials keeps three columns'))
     # One list of products, in the same order, in the menu and in the select.
     products=self.p.evaluate("""()=>({nav:[...document.querySelectorAll('#mmProductionMenu button')].map(b=>[b.dataset.productionProduct,b.textContent.trim(),b.disabled,b.getAttribute('aria-disabled'),b.getAttribute('aria-current')]),
      select:[...document.querySelectorAll('#mmProductionSelect option')].map(o=>[o.value,o.textContent.trim(),o.disabled])})""")
     ids=['fuel-blocks','components','planetary','reactions','inventions','blueprints']
     self.assertEqual([x[0] for x in products['nav']],ids,label);self.assertEqual([x[0] for x in products['select']],ids,label)
     self.assertEqual([x[1] for x in products['nav']],[x[1] for x in products['select']],label)
     self.assertEqual([x[1] for x in products['nav']],[self.p.evaluate('k=>tx("production."+k)',k) for k in ['menuFuelBlocks','menuComponents','menuPlanetary','menuReactions','menuInventions','menuBlueprints']],label)
     self.assertEqual([x[2] for x in products['nav']],[False]+[True]*5,label);self.assertEqual([x[2] for x in products['select']],[False]+[True]*5,label)
     self.assertEqual([x[3] for x in products['nav']],[None]+['true']*5,label);self.assertEqual([x[4] for x in products['nav']],['page']+[None]*5,label)
     self.assertEqual(self.p.evaluate('()=>document.querySelector("#mmProductionSelect").value'),'fuel-blocks',label)
     self.assertEqual(self.p.locator('#mmProductionMenu').get_attribute('aria-label'),self.p.evaluate('tx("production.menuLabel")'),label)
     self.assertEqual(self.p.locator('#mmProductionSelect').get_attribute('aria-label'),self.p.evaluate('tx("production.menuLabel")'),label)
     geometry.append(self.p.evaluate(SIDE_BOXES_JS))
     self.p.screenshot(path=str(SIDE_OUT/f'manuf-side-{lang}-{width}-{label[2]}.png'),clip={'x':0,'y':0,'width':width,'height':700})
    self.assertEqual(geometry[0],geometry[1],(lang,width,'same geometry in both themes'))
  # Retorno: the route restores Manufacturing with the menu showing and Fuel Blocks active.
  self.p.set_viewport_size({'width':1440,'height':1100})
  self.p.locator('#mmTabVentas').click();self.p.evaluate("()=>{location.hash='#produccion/materiales'}")
  self.p.wait_for_function('()=>document.body.dataset.mmView==="production"')
  info=self.p.evaluate(SIDE_JS);self.assertEqual((info['navShown'],self.hash()),(True,'#produccion/materiales'))
  self.assertEqual(self.p.locator('[data-production-product="fuel-blocks"]').get_attribute('aria-current'),'page')

 def test_side_menu_active_item_and_disabled_items_do_nothing(self):
  self.show()
  for light in [False,True]:
   self.p.evaluate('x=>document.documentElement.classList.toggle("light",x)',light)
   nav,blue=self.tokens('--prod-nav-bg','--prod-blue'),None
   active=self.p.locator('[data-production-product="fuel-blocks"]')
   style=active.evaluate("e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.borderLeftColor,s.borderLeftWidth]}")
   self.assertEqual(style,[nav[0],nav[1],'3px'],light)
   if not light:self.assertEqual(nav[0],'rgb(20, 32, 45)')
   else:self.assertEqual(nav[0],self.tokens('--prod-blue-bg')[0])
   text=self.tokens('--prod-blue-text')[0]
   self.assertEqual(active.evaluate('e=>getComputedStyle(e).color'),text,light)
   for product in ['components','planetary','reactions','inventions','blueprints']:
    entry=self.p.locator(f'[data-production-product="{product}"]')
    self.assertTrue(entry.is_disabled(),product)
    self.assertEqual(entry.evaluate('e=>[getComputedStyle(e).opacity,getComputedStyle(e).cursor,getComputedStyle(e).backgroundColor]'),['0.5','default','rgba(0, 0, 0, 0)'],product)
    before=(self.hash(),self.view());entry.click(force=True)
    self.assertEqual((self.hash(),self.view()),before,product)
   # The current product leaves the screen alone: same route, same inner tab.
   self.p.evaluate('()=>ProductionUI.setTab("materials")');active.click()
   self.assertEqual((self.view(),self.hash()),('production','#produccion/materiales'))
  self.assertEqual(self.p.locator('#mmProductionMenu small,#mmProductionMenu [role=menu]').count(),0)

 def test_top_bar_is_flat_with_orange_underline_and_visible_keyboard_focus(self):
  SIDE_OUT.mkdir(parents=True,exist_ok=True)
  self.show()
  underline={False:'rgb(217, 119, 87)',True:'rgb(182, 83, 52)'}
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [1440,630,390]:
    self.p.set_viewport_size({'width':width,'height':900})
    for light in [False,True]:
     label=(lang,width,'light' if light else 'dark')
     self.p.evaluate('x=>document.documentElement.classList.toggle("light",x)',light)
     txt,mut,clay=self.tokens('--txt','--mut','--clay')
     self.assertEqual(clay,underline[light],label)
     self.p.locator('#mmTabProduction').click();self.p.mouse.move(0,0)
     flat=lambda e:e.evaluate("e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.boxShadow,s.color,getComputedStyle(e,'::after').backgroundColor]}")
     for selector in ['#mmTabVentas','#mmTabJita','#mmTabMining','#mmTabProduction']:
      tab=self.p.locator(selector);active=selector=='#mmTabProduction'
      rest=flat(tab)
      self.assertEqual(rest[:2],['rgba(0, 0, 0, 0)','none'],(label,selector,'rest'))
      self.assertEqual(rest[2],txt if active else mut,(label,selector,'colour'))
      if active:self.assertEqual(rest[3],clay,(label,selector,'underline'))
      tab.hover()
      hover=flat(tab)
      self.assertEqual(hover[:2],['rgba(0, 0, 0, 0)','none'],(label,selector,'hover'))
      self.assertEqual(hover[2],txt,(label,selector,'hover colour'))
      self.p.mouse.move(0,0)
     for selector,view in [('.top-header-action','settings'),('.top-guide-action','help')]:
      button=self.p.locator(selector).first
      look=lambda:button.evaluate("e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.borderTopColor,s.boxShadow]}")
      self.assertEqual(look(),['rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)','none'],(label,selector,'rest'))
      button.hover();self.assertEqual(look(),['rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)','none'],(label,selector,'hover'))
      button.click();self.assertEqual(self.view(),view);self.p.mouse.move(0,0)
      opened=look()
      self.assertEqual((opened[0],opened[1]),('rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)'),(label,selector,'open'))
      self.assertIn(clay,opened[2],(label,selector,'open underline'))
      self.assertEqual(button.evaluate("e=>getComputedStyle(e,'::after').backgroundColor"),clay,(label,selector,'open ::after'))
      self.p.locator('#mmTabProduction').click()
     if width==1440:self.p.screenshot(path=str(SIDE_OUT/f'manuf-bar-{lang}-{label[2]}.png'),clip={'x':0,'y':0,'width':width,'height':160})
  # Keyboard: Tab reaches the tab, the gear, the Guide and (with the column) Fuel Blocks, each with a visible outline.
  self.p.set_viewport_size({'width':1440,'height':900})
  for light in [False,True]:
   self.p.evaluate('x=>document.documentElement.classList.toggle("light",x)',light)
   self.p.locator('#mmTabProduction').click();self.p.locator('#navHome').focus()
   seen={}
   for _ in range(60):
    self.p.keyboard.press('Tab')
    found=self.p.evaluate("""()=>{const e=document.activeElement,s=getComputedStyle(e);
     const key=e.id==='mmTabProduction'?'tab':e.matches('.top-header-action')?'gear':e.matches('.top-guide-action')?'guide':e.dataset.productionProduct==='fuel-blocks'?'fuel':null;
     return key&&[key,s.outlineStyle,s.outlineWidth];}""")
    if found:seen[found[0]]=found[1:]
   self.assertEqual(sorted(seen),['fuel','gear','guide','tab'],light)
   for key,(style,width) in seen.items():
    self.assertNotEqual(style,'none',(light,key));self.assertEqual(width,'2px',(light,key))

 def test_big_title_is_fuel_blocks_and_the_tab_is_manufacturing(self):
  self.show()
  for lang,tab in [('es','Manufactura'),('en','Manufacturing')]:
   self.p.evaluate('setLang',lang)
   self.assertEqual(self.p.evaluate('()=>document.querySelector("#production .fp-heading h2").textContent.trim()'),self.p.evaluate('tx("production.title")'),lang)
   self.assertEqual(self.p.evaluate('tx("production.title")'),'Fuel Blocks',lang)
   self.assertEqual(self.p.evaluate('()=>document.querySelector("#mmTabProduction .mm-mod-label").textContent.trim()'),tab,lang)

 def test_inner_tabs_are_blue_and_the_global_selection_stays_orange(self):
  self.show()
  colour="""name=>{const probe=document.createElement('span');probe.style.color=`var(${name})`;document.querySelector('#production').append(probe);
   const value=getComputedStyle(probe).color;probe.remove();return value;}"""
  seen=[]
  for light in [False,True]:
   self.p.evaluate('x=>{document.documentElement.classList.toggle("light",x);ProductionUI.setTab("materials")}',light)
   blue=self.p.evaluate(colour,'--prod-blue');seen.append(blue)
   tab=self.p.locator('#fp-tab-materials')
   self.assertEqual(tab.evaluate('e=>[getComputedStyle(e).borderBottomColor,getComputedStyle(e).borderBottomWidth]'),[blue,'3px'],light)
   self.assertEqual(self.p.locator('#mmTabProduction').evaluate("e=>getComputedStyle(e,'::after').backgroundColor"),self.p.evaluate(colour,'--clay'),light)
  self.assertEqual(seen,['rgb(74, 144, 217)','rgb(58, 124, 196)'])

 def test_header_total_and_cards_follow_the_real_estimate(self):
  self.show();self.fixture();self.p.evaluate('()=>ProductionUI.setTab("materials")')
  total=self.p.locator('.fp-budget-order')
  value=lambda:float(total.locator('.fp-money').get_attribute('data-value'))
  purchases=lambda:self.p.evaluate('()=>ProductionUI.calculate({...ProductionUI.state,acquire:"buy",outbound:0}).purchases')
  self.assertAlmostEqual(value(),purchases())
  self.p.evaluate('()=>{Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async v=>{window.__copied=v}}});}')
  total.locator('button.copy').click()
  self.assertAlmostEqual(float(self.p.evaluate('window.__copied')),purchases(),places=2)
  card=self.p.locator('.fp-material[data-id="44"]')
  status=lambda:(card.get_attribute('data-status'),card.locator('.fp-mat-status').inner_text(),card.locator('.fp-mat-bar>span').evaluate('e=>e.style.width'))
  required=self.p.evaluate('ProductionUI.calculate().rows.find(x=>x.id===44).required')
  self.assertEqual(status(),('none',self.p.evaluate('tx("production.statusNone")'),'0%'))
  # Every status is drawn in the section blue: accent, status text and bar fill; only the text and the tick tell them apart.
  blue='''e=>{const probe=document.createElement('i');e.append(probe);const tok=v=>{probe.style.color=`var(${v})`;return getComputedStyle(probe).color;};
   const r=[getComputedStyle(e).borderTopColor,getComputedStyle(e.querySelector('.fp-mat-status')).color,getComputedStyle(e.querySelector('.fp-mat-bar>span')).backgroundColor,
    getComputedStyle(e.querySelector('.fp-mat-status'),'::before').content],t=[tok('--prod-blue'),tok('--prod-blue-text'),tok('--prod-blue')];probe.remove();return [r,t];}'''
  seen,expected=card.evaluate(blue);self.assertEqual((seen[:3],seen[3]),(expected,'none'),'none')
  field=card.locator('[data-material="owned"]')
  field.fill(str(required//100));self.assertEqual(status()[0],'most');self.assertAlmostEqual(value(),purchases())
  field.fill(str(required//2));self.assertEqual(status(),('partial',self.p.evaluate('tx("production.statusPartial")'),'50%'))
  self.assertEqual(card.locator('.fp-mat-bar').get_attribute('aria-label'),self.p.evaluate('tx("production.haveShare",{pct:50})'))
  card.locator('[data-complete]').click()
  self.assertEqual(status(),('complete',self.p.evaluate('tx("production.statusComplete")'),'100%'))
  seen,expected=card.evaluate(blue);self.assertEqual(seen[:3],expected,'complete');self.assertIn('\u2714',seen[3])
  self.assertEqual(card.locator('[data-cell="missing"] .fp-v').evaluate('e=>getComputedStyle(e).color'),card.locator('.fp-unit').evaluate('e=>getComputedStyle(e).color'),'zero missing is muted')
  self.assertEqual(card.locator('[data-cell="missing"] .fp-v').inner_text(),'0')
  self.assertEqual(card.locator('[data-cell="cost"] button').evaluate('b=>[b.classList.contains("isk-pos"),b.classList.contains("isk-neg")]'),[False,False])
  self.p.evaluate('()=>{const s=ProductionUI.state;ProductionUI.calculate().rows.forEach(r=>s.owned[r.id]=r.required);ProductionUI.render()}')
  self.assertEqual((value(),total.locator('button.copy').evaluate('b=>[b.classList.contains("isk-pos"),b.classList.contains("isk-neg")]')),(0,[False,False]))
  # A failed refresh keeps the earlier quotes and says so next to the button.
  self.p.route('**/markets/10000002/orders/**',lambda r:r.fulfill(status=503,json={'error':'fixture'}))
  self.p.locator('[data-production-refresh]').click()
  self.p.wait_for_function('()=>!document.querySelector("[data-production-refresh]").disabled')
  self.assertEqual(self.p.locator('.fp-section-head .fp-source-status').inner_text(),self.p.evaluate('tx("production.partialData")'))

 def test_long_figures_switch_every_card_together_and_nothing_is_cut(self):
  self.p.route('https://images.evetech.net/types/*/icon*',lambda r:r.fulfill(body=PNG64,content_type='image/png'))
  self.show();self.fixture();self.p.evaluate('()=>ProductionUI.setTab("materials")')
  for width in [1440,1024]:
   self.p.set_viewport_size({'width':width,'height':1100});self.p.evaluate('()=>ProductionUI.render()')
   info=self.p.evaluate(FIT_JS);self.assertEqual((info['stats'],info['layouts'],info['cut'],info['outside']),('row',['row'],[],[]),width)
  # 999,999,999,999 owned and missing (the requirement is the sum of both).
  self.p.evaluate("""()=>{const s=ProductionUI.state,recipe=FUEL_RECIPES.find(f=>f.id===s.fuel);window.__base=recipe.materials.map(m=>m.quantity);
   Object.assign(s,{chars:[{jobs:1,runs:1,me:0,te:20}]});recipe.materials.forEach(m=>{m.quantity=1999999999998;s.owned[m.id]=999999999999;});ProductionUI.render();}""")
  self.assertEqual(self.p.locator('.fp-material[data-id="44"] [data-cell="missing"] .fp-v').inner_text(),'999,999,999,999')
  # A system font that is not installed (Verdana on Linux) falls back to a narrower one where the row can fit: only a
  # font that really renders requires the stacked layout. Nothing cut and one shared layout are required in all cases.
  self.assertEqual([self.p.evaluate(FONT_INSTALLED_JS,f) for f in ['monospace','NoSuchFont123']],[True,False],'font detection')
  for width in [1440,1024,630,390]:
   self.p.set_viewport_size({'width':width,'height':1100})
   for font in ['Arial','Verdana','monospace','NoSuchFont123']:
    installed=self.p.evaluate(FONT_INSTALLED_JS,font)
    self.p.evaluate('f=>{document.querySelector("#production").style.setProperty("--f-ui",f);ProductionUI.render()}',font)
    info=self.p.evaluate(FIT_JS);label=(width,font,'installed' if installed else 'not installed',info['stats'])
    self.assertEqual((info['cut'],info['outside'],info['page']),([],[],True),label)
    self.assertIn(info['stats'],['stack'] if installed else ['stack','row'],label)
    self.assertEqual((info['layouts'],info['count']),([info['stats']],9),(label,'every card switches together'))
  self.p.evaluate('()=>document.querySelector("#production").style.removeProperty("--f-ui")')
  check_materials(self,self.p,'long-figures',NAV_OUT)
  self.p.evaluate("""()=>{const s=ProductionUI.state,recipe=FUEL_RECIPES.find(f=>f.id===s.fuel);recipe.materials.forEach((m,i)=>{m.quantity=window.__base[i];delete s.owned[m.id];});
   Object.assign(s,{chars:[{jobs:10,runs:200,me:10,te:20}]});ProductionUI.render();}""")
  info=self.p.evaluate(FIT_JS);self.assertEqual((info['stats'],info['layouts']),('row',['row']))
  # The layout also follows a quantity typed by hand, without losing the caret.
  field=self.p.locator('[data-material="owned"][data-id="44"]');field.fill('999999999999999')
  info=self.p.evaluate(FIT_JS);self.assertEqual((info['stats'],info['layouts']),('stack',['stack']))
  self.assertTrue(field.evaluate('e=>e===document.activeElement&&e.selectionStart===e.value.length'))
  # Batch figures of the root card never get cut either (FB-PLAN-03: the largest admitted plan is 909 × 11 jobs + 1).
  self.p.evaluate('()=>{ProductionUI.state.chars=[...Array(909).fill(0).map(()=>({jobs:11,runs:1000000,me:10,te:20})),{jobs:1,runs:1000000,me:10,te:20}];ProductionUI.render()}')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().totalRuns'),10000*1000000)
  for width in [1440,390]:
   self.p.set_viewport_size({'width':width,'height':1100});self.p.evaluate('()=>ProductionUI.render()')
   info=self.p.evaluate(FIT_JS);self.assertEqual((info['cut'],info['outside'],info['page']),([],[],True),width)

 def test_largest_admitted_stock_is_never_cut_in_stacked_cards(self):
  self.p.route('https://images.evetech.net/types/*/icon*',lambda r:r.fulfill(body=PNG64,content_type='image/png'))
  self.show();self.fixture();self.p.evaluate('()=>ProductionUI.setTab("materials")')
  field=self.p.locator('[data-material="owned"][data-id="44"]');field.fill('9007199254740991')
  self.assertEqual(field.input_value(),'9,007,199,254,740,991')
  # Narrowest three-column panel: the container query switches at 720 px of panel content.
  panel=lambda:self.p.evaluate('()=>{const e=document.querySelector(".fp-material-card"),c=getComputedStyle(e);return e.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)}')
  self.p.set_viewport_size({'width':980,'height':1100})
  threshold=980
  for _ in range(4):
   threshold=round(threshold-(panel()-720));self.p.set_viewport_size({'width':threshold,'height':1100})
  self.assertTrue(719.5<=panel()<=722,(threshold,panel()))
  layout="""()=>[...document.querySelectorAll('.fp-material')].map(card=>{
   const cell=card.querySelector('[data-cell="owned"]'),label=cell.querySelector('.fp-k').getBoundingClientRect(),input=cell.querySelector('input'),
    c=cell.getBoundingClientRect(),i=input.getBoundingClientRect(),wrapped=i.top>=label.bottom-.5;
   return {wrapped,left:wrapped?i.left-c.left:i.left-label.right,right:c.right-i.right,fs:getComputedStyle(input).fontSize,spare:input.clientWidth};})"""
  for width,columns in [(1440,3),(1024,3),(980,3),(threshold,3),(630,1),(390,1)]:
   self.p.set_viewport_size({'width':width,'height':1100})
   for lang in ['es','en']:
    self.p.evaluate('setLang',lang)
    for font in [None,'Arial','Verdana','monospace','"Courier New"']:
     for light in [False,True]:
      self.p.evaluate('x=>{document.documentElement.classList.toggle("light",x.light);const s=document.querySelector("#production").style;x.font?s.setProperty("--f-ui",x.font):s.removeProperty("--f-ui");ProductionUI.render()}',{'font':font,'light':light})
      label=(width,lang,font,light)
      info=self.p.evaluate(FIT_JS)
      self.assertEqual((info['cut'],info['outside'],info['page'],info['lefts']),([],[],True,columns),label)
      for card in self.p.evaluate(layout):
       self.assertEqual(card['fs'],'15px',(label,'the figure keeps its size'))
       if info['stats']=='stack':
        # The field takes what the label leaves, or the whole next line when both do not fit together.
        self.assertLessEqual(abs(card['right']),.5,(label,card))
        self.assertAlmostEqual(card['left'],0 if card['wrapped'] else 10,delta=.5,msg=(label,card))
  self.p.evaluate('()=>{document.documentElement.classList.remove("light");document.querySelector("#production").style.removeProperty("--f-ui");setLang("es")}')
  self.p.set_viewport_size({'width':980,'height':1100});self.p.evaluate('()=>ProductionUI.render()')
  check_materials(self,self.p,'largest-stock',NAV_OUT)

 def test_authorize_button_sits_in_the_header_left_of_update_prices(self):
  self.show();self.fixture();self.p.evaluate('ProductionUI.setTab("materials")');self.p.mouse.move(0,0)
  NAV_OUT.mkdir(parents=True,exist_ok=True)
  self.assertEqual(self.p.locator('.fp-section-head [data-import-fetch]').count(),1)
  self.assertEqual(self.p.locator('.fp-source-panels [data-import-fetch]').count(),0)
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [1440,1024,630,390]:
    self.p.set_viewport_size({'width':width,'height':1100})
    geometry=[]
    for light in [False,True]:
     label=(lang,width,'light' if light else 'dark')
     self.p.evaluate('x=>{document.documentElement.classList.toggle("light",x);ProductionUI.render()}',light)
     info=self.p.evaluate(HEAD_JS)
     fetch,refresh,head=info['fetch'],info['refresh'],info['head']
     self.assertEqual(info['fetchStyle'],info['refreshStyle'],(label,'same secondary style'))
     self.assertAlmostEqual(fetch['height'],refresh['height'],delta=.5,msg=label)
     self.assertEqual(info['cut'],[],label)
     for box in [fetch,refresh]:self.assertTrue(box['left']>=head['left'] and box['right']<=head['right'] and box['bottom']<=head['bottom'],(label,box,head))
     if width>=630:
      self.assertAlmostEqual(fetch['top'],refresh['top'],delta=.5,msg=(label,'same row'))
      self.assertLessEqual(fetch['right'],refresh['left'],(label,'left of Update prices'))
     elif abs(fetch['top']-refresh['top'])>.5:
      # Narrower than the pair: it stacks in the same order, on the same centre.
      self.assertLessEqual(fetch['bottom'],refresh['top'],label)
      self.assertAlmostEqual(fetch['left']+fetch['right'],refresh['left']+refresh['right'],delta=1,msg=label)
     system,station,panel=info['selects'][0],info['selects'][1],info['panel']
     self.assertAlmostEqual(system['width'],station['width'],delta=.5,msg=label)
     self.assertAlmostEqual(system['height'],station['height'],delta=.5,msg=label)
     self.assertAlmostEqual(system['left']-panel['left'],panel['right']-station['right'],delta=1,msg=(label,'symmetric margins'))
     if width>=1024:self.assertAlmostEqual(system['top'],station['top'],delta=.5,msg=label)
     else:self.assertAlmostEqual(system['left'],station['left'],delta=.5,msg=label)
     self.assertEqual(info['below'],0,(label,'no button under the selectors'))
     self.assertLessEqual(panel['bottom']-max(system['bottom'],station['bottom']),4.5,(label,'no gap under the selectors'))
     geometry.append([fetch,refresh,system,station])
     self.p.locator('.fp-material-card').screenshot(path=str(NAV_OUT/f'fbnav-authorize-{lang}-{width}-{label[2]}.png'))
    self.assertEqual(geometry[0],geometry[1],(lang,width,'theme geometry'))

 def test_materials_composition_without_sso(self):
  self.p.route('https://images.evetech.net/types/*/icon*',lambda r:r.fulfill(body=PNG64,content_type='image/png'))
  self.show();self.fixture()
  self.p.evaluate('()=>{const s=ProductionUI.state;s.owned[44]=9000;s.owned[9848]=100;s.owned[16274]=400000;ProductionUI.setTab("materials")}')
  ids=self.p.evaluate('ProductionUI.calculate().rows.map(r=>r.id)')
  check_materials(self,self.p,'closed',NAV_OUT)
  self.p.evaluate('()=>ProductionUI.setExpanded([44])')
  check_materials(self,self.p,'one-open',NAV_OUT)
  open_all='ids=>{ProductionUI.setExpanded(ids);document.querySelector("#fp-purchase-options").open=true;ProductionUI.render()}'
  self.p.evaluate(open_all,ids)
  check_materials(self,self.p,'all-open',NAV_OUT)
  # Conditional content: discount field and a shipment with its lines.
  self.p.evaluate('ids=>{const s=ProductionUI.state;s.acquire="discount";s.shipping=123456789.12;ids.forEach(id=>s.included[id]=true);ProductionUI.render()}',ids)
  self.assertEqual(self.p.locator('[data-material="discount"]').count(),9)
  check_materials(self,self.p,'conditional',NAV_OUT)
  # Missing data: no quotes at all and no ESI authorization.
  self.p.evaluate('()=>{S.api={};ProductionUI.setExpanded([44]);ProductionUI.render()}')
  self.assertEqual(self.p.locator('.fp-budget .fp-pending').count(),1)
  self.assertTrue(self.p.locator('[data-import-fetch]').is_visible())
  check_materials(self,self.p,'no-prices',NAV_OUT)

class ProductionJobsTests(unittest.TestCase):
 """FB-PLAN-03: the timer is one aggregated strip (no job list, no marks from the UI); the stored v:1/v:2 batches keep their model."""
 @classmethod
 def setUpClass(cls):
  cls.pw=sync_playwright().start();cls.browser=cls.pw.chromium.launch();JOBS_OUT.mkdir(parents=True,exist_ok=True)
 @classmethod
 def tearDownClass(cls):cls.browser.close();cls.pw.stop()
 def setUp(self):
  self.context=self.browser.new_context(viewport={'width':1440,'height':1100},reduced_motion='reduce')
  self.context.route('https://**/*',self.route)
  self.context.clock.install(time=EPOCH)
  self.errors=[];self.dialogs=[];self.answer=True
 def tearDown(self):
  self.assertEqual(self.errors,[]);self.context.close()
 def route(self,r):
  if 'images.evetech.net' in r.request.url:return r.fulfill(body=PNG64,content_type='image/png')
  return r.abort()
 def open(self,init=None):
  page=self.context.new_page()
  page.on('pageerror',lambda e:self.errors.append(str(e)))
  page.on('console',lambda m:self.errors.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
  page.mm_answer=lambda d:(self.dialogs.append(d.message),d.accept() if self.answer else d.dismiss())
  page.on('dialog',page.mm_answer)
  if init:page.add_init_script(init)
  page.goto((ROOT/'index.html').as_uri(),wait_until='domcontentloaded')
  open_production(page)
  # FB-JOBS-02 (B7): the batch strip is in Result, under the figures.
  page.evaluate('ProductionUI.setTab("result")')
  page.locator('[data-jobs-head]').wait_for(timeout=10000)
  return page
 def reload(self,page):page.reload();open_production(page);page.evaluate('ProductionUI.setTab("result")');page.locator('[data-jobs-head]').wait_for(timeout=10000)
 def paused(self,init=None):
  page=self.open(init);self.context.clock.pause_at(EPOCH+60);return page
 def chars(self,page,*jobs):
  page.evaluate('j=>{ProductionUI.state.chars=j.map(n=>({jobs:n,runs:200,me:10,te:20}));ProductionUI.render()}',list(jobs))
 def start(self,page):page.locator('[data-jobs-start]').click();self.settle(page)
 def stop(self,page):page.locator('[data-jobs-close]').click();self.settle(page)
 # A confirmed dialog is applied one task later; this waits behind it (the fake clock does not hold it).
 def settle(self,page):page.evaluate('()=>new Promise(done=>{const c=new MessageChannel();c.port1.onmessage=()=>done();c.port2.postMessage(0);})')
 def summary(self,page):return page.locator('[data-jobs-summary]').text_content()
 def note(self,page):return page.locator('.fp-jobs-status').inner_text()
 def stored(self,page):
  raw=page.evaluate('k=>localStorage.getItem(k)',JOBS_KEY);return None if raw is None else json.loads(raw)
 def raw(self,page):return page.evaluate('k=>localStorage.getItem(k)',JOBS_KEY)
 def text(self,page,key):return page.evaluate('k=>tx("production."+k)',key)

 # A batch started before the redesign (v:1 pool of slots, v:2 split with a second wave) keeps its states and times:
 # the strip shows them added up, the stored marks are untouched, and it closes by itself once everything is ready.
 def test_started_batches_keep_states_and_times_aggregated(self):
  page=self.paused()
  base={'id':'old','fuel':4051,'bp':4314,'runs':200,'perJob':PER_JOB,'marks':{'0':'done'}}
  for batch in [{**base,'v':1,'jobs':4,'slots':2},{**base,'v':2,'jobs':13,'split':[12,1]}]:
   page.evaluate('x=>localStorage.setItem(x[0],JSON.stringify({...x[1],startedAt:Date.now()}))',[JOBS_KEY,batch])
   self.reload(page)
   self.assertEqual(self.summary(page),f"Lote en curso · 1/{batch['jobs']} · faltan 3d 4h 48m")
   self.assertEqual(page.locator('[data-jobs-close]').text_content(),'Detener')
   self.assertEqual(page.locator('.fp-job,.fp-jobs-more,.fp-pill').count(),0,'no job list, no pills')
   # FB-JOBS-02 (B7): the strip sits inside Result's headline panel, under the row of figures.
   self.assertTrue(page.evaluate('()=>{const e=document.querySelector("#fp-result .fp-earn"),j=e?.querySelector(".fp-jobs")?.getBoundingClientRect();return !!j&&e.querySelector(".fp-earn-row").getBoundingClientRect().bottom<=j.top+.5}'))
   self.context.clock.fast_forward(PER_JOB*1000)
   # v:1: the first wave (jobs 1–2) is ready; v:2: P1's first 11 and P2's job; the 12th of P1 runs a second wave.
   page.wait_for_function('n=>document.querySelector("[data-jobs-summary]").textContent.startsWith("Lote en curso · "+n+"/")',arg=2 if batch['v']==1 else 12,timeout=5000)
   stored=self.stored(page)
   self.assertEqual((stored['v'],stored['marks'],stored['perJob']),(batch['v'],{'0':'done'},PER_JOB),'the model is never rewritten')
   self.context.clock.fast_forward(PER_JOB*1000)
   page.wait_for_function('()=>document.querySelector("[data-jobs-summary]").textContent==="Listo ✔"',timeout=5000)
   self.assertIsNone(self.stored(page));self.assertEqual(page.locator('[data-jobs-start]').text_content(),self.text(page,'jobsStart'))

 # One button: Iniciar lote ↔ Detener. Every character runs its jobs at once, so the batch lasts the slowest one.
 def test_start_stop_and_finish(self):
  page=self.paused();self.chars(page,11,4)
  page.evaluate('()=>{ProductionUI.state.chars[1].runs=100;ProductionUI.render()}')
  self.start(page)
  stored=self.stored(page)
  self.assertEqual((stored['v'],stored['jobs'],stored['split'],stored['runs'],stored['perJob']),(2,15,[11,4],200,PER_JOB))
  self.assertEqual(self.summary(page),'Lote en curso · 0/15 · faltan 1d 14h 24m')
  self.answer=False;self.stop(page)
  self.assertEqual(self.dialogs[-1],self.text(page,'jobsCloseConfirm'));self.assertIsNotNone(self.stored(page))
  self.answer=True;self.stop(page)
  self.assertIsNone(self.stored(page));self.assertEqual(self.summary(page),'')
  self.start(page);self.context.clock.fast_forward(PER_JOB*1000+1000)
  page.wait_for_function('()=>document.querySelector("[data-jobs-summary]").textContent==="Listo ✔"',timeout=5000)
  self.assertIsNone(self.stored(page))

 def test_only_the_job_key_changes_in_storage(self):
  page=self.paused()
  page.evaluate('''()=>{localStorage.setItem('gestorVentas.ajustes.v1',JSON.stringify({v:1,f:{},ui:{light:false}}));localStorage.setItem('mm.other.key','keep me');}''')
  others='k=>JSON.stringify(Object.keys(localStorage).filter(x=>x!==k).sort().map(x=>[x,localStorage.getItem(x)]))'
  before=page.evaluate(others,JOBS_KEY);session=page.evaluate('JSON.stringify(sessionStorage)')
  self.start(page);self.stop(page)
  self.assertEqual(page.evaluate(others,JOBS_KEY),before)
  self.assertEqual(page.evaluate('JSON.stringify(sessionStorage)'),session)
  self.assertIsNone(self.stored(page))

 def test_unreadable_batch_is_kept_until_the_user_confirms_the_replacement(self):
  page=self.paused()
  for raw in ['{"v":2,"id":"future","jobs":3}','{broken']:
   page.evaluate('x=>localStorage.setItem(x[0],x[1])',[JOBS_KEY,raw])
   self.reload(page)
   self.assertEqual(self.note(page),self.text(page,'jobsUnreadable'))
   self.answer=False;self.start(page)
   self.assertEqual(self.dialogs[-1],self.text(page,'jobsReplaceConfirm'))
   self.assertEqual((self.raw(page),self.summary(page)),(raw,''))
  self.answer=True;self.start(page)
  self.assertEqual(self.stored(page)['v'],2);self.assertEqual(self.note(page),'')
  self.assertTrue(self.summary(page).startswith('Lote en curso · 0/10'))

 def test_a_batch_that_cannot_be_saved_keeps_running_in_memory(self):
  page=self.paused(FAIL_JS)
  page.evaluate('window.__fail=["setItem","removeItem"]');self.start(page)
  self.assertEqual(self.note(page),self.text(page,'jobsSaveFail'))
  self.assertTrue(self.summary(page).startswith('Lote en curso · 0/10'))
  page.locator('#fp-tab-materials').click();page.locator('#fp-tab-result').click()
  self.assertTrue(self.summary(page).startswith('Lote en curso · 0/10'))
  self.stop(page)
  page.evaluate('window.__fail=[]');self.assertIsNone(self.stored(page));self.assertEqual(self.summary(page),'')

 def test_stopping_never_deletes_a_batch_stored_while_the_dialog_was_open(self):
  page=self.paused();other=self.open();self.chars(page,3);self.start(page)
  newer=json.dumps({**self.stored(page),'id':'from-another-tab','jobs':2,'split':[2]})
  def answer(dialog):
   other.evaluate('x=>localStorage.setItem(x[0],x[1])',[JOBS_KEY,newer]);page.mm_answer(dialog)
  page.remove_listener('dialog',page.mm_answer);page.on('dialog',answer)
  self.stop(page)
  self.assertEqual((self.raw(page),self.note(page)),(newer,self.text(page,'jobsChanged')))
  self.assertTrue(self.summary(page).startswith('Lote en curso · 0/2'))

 # FB-PLAN-03 minimal browser check: hard limits while typing and «Igual»; nothing is cut at 630 px.
 def test_character_fields_limits_and_same(self):
  page=self.open();page.evaluate('ProductionUI.setTab("plan")')
  field=lambda key,i:page.locator(f'[data-char-field="{key}"][data-char="{i}"]')
  field('jobs',0).fill('25')
  page.wait_for_function('()=>ProductionUI.state.chars[0].jobs===11',timeout=5000)
  self.assertEqual(field('jobs',0).input_value(),'11')
  field('te',0).fill('3x5');self.assertEqual(field('te',0).input_value(),'20')
  field('me',0).fill('');field('me',0).press('Tab');self.assertEqual(field('me',0).input_value(),'10','an emptied field takes its value back')
  self.assertEqual(page.locator('.fp-cf[data-cf=me] .fp-cf-pct').first.text_content(),'%')
  page.locator('[data-char-add]').click()
  self.assertTrue(page.locator('[data-char-same="1"]').is_checked())
  # FB-UI-09 (B2): with «Igual» Runs/ME/TE are folded; the empty area unfolds them, still showing Main's values disabled.
  page.locator('[data-char-fold="1"]').click()
  self.assertEqual([field(k,1).is_disabled() for k in ['jobs','runs','me','te']],[False,True,True,True])
  field('runs',0).fill('150')
  page.wait_for_function('()=>document.querySelector(\'[data-char-field="runs"][data-char="1"]\').value==="150"',timeout=5000)
  self.assertEqual(page.evaluate('ProductionUI.calculate().totalRuns'),11*150+11*150)
  page.locator('[data-char-same="1"]').uncheck()
  self.assertFalse(field('runs',1).is_disabled());field('runs',1).fill('10')
  page.wait_for_function('()=>ProductionUI.calculate().totalRuns===11*150+11*10',timeout=5000)
  saved=json.loads(page.evaluate('()=>localStorage.getItem("mm.production.plan.v1")'))
  # CAMBIO-2: a new plan's Main and an added character start with the implant checked.
  self.assertEqual(saved,{'v':2,'chars':[{'jobs':11,'runs':150,'me':10,'te':20,'implante':True},{'jobs':11,'runs':10,'me':10,'te':20,'implante':True}]})
  # The name is edited with one click; Enter saves it.
  page.locator('[data-char-name="1"]').click();page.locator('[data-char-rename="1"]').fill('Hauler');page.keyboard.press('Enter')
  self.assertEqual(page.locator('[data-char-name="1"]').text_content(),'Hauler')
  page.locator('[data-char-name="1"]').click();page.locator('[data-char-rename="1"]').fill('Alt hauler with a long name');page.keyboard.press('Enter')
  # REVISION-2-1 P1: Main and Alt keep their whole name and controls at every width, ES/EN, Light/Dark; the row stacks
  # by the card's own width (980 px leaves the Plan column narrow too) and no control overlaps another or the fields.
  page.evaluate('()=>{ProductionUI.state.chars[0].name="Fikolasty Industrial";ProductionUI.render()}')
  for width in [390,630,980,1440]:
   for lang in ['es','en']:
    for light in [False,True]:
     label=(width,lang,light)
     page.set_viewport_size({'width':width,'height':1100})
     page.evaluate('x=>{setLang(x.lang);document.documentElement.classList.toggle("light",x.light);ProductionUI.render()}',{'lang':lang,'light':light})
     cut=page.evaluate('''()=>[...document.querySelectorAll('.fp-char-row *')].filter(e=>e.getClientRects().length&&e.clientWidth&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)''')
     self.assertEqual(cut,[],label)
     self.assertTrue(page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),label)
     info=page.evaluate('''()=>[...document.querySelectorAll('.fp-char-row')].map(r=>{
       const box=e=>e.getBoundingClientRect(),row=box(r),f=box(r.querySelector('.fp-char-fields'));
       const parts=[...r.querySelectorAll('.fp-char-name,.fp-same,.fp-char-remove')].map(box);
       const apart=(a,b)=>a.right<=b.left+.5||b.right<=a.left+.5||a.bottom<=b.top+.5||b.bottom<=a.top+.5;
       return {inside:parts.every(b=>b.left>=row.left-.5&&b.right<=row.right+.5),
        clear:parts.every(b=>apart(b,f))&&parts.every((a,i)=>parts.every((b,k)=>i===k||apart(a,b))),
        stacked:f.top>=Math.max(...parts.map(b=>b.bottom))-.5,
        name:box(r.querySelector('.fp-char-name')).width}})''')
     for k,row in enumerate(info):
      self.assertTrue(row['inside'] and row['clear'],(label,k,row))
      self.assertGreaterEqual(row['name'],40,(label,k,'the name keeps room to be read'))
     # tarjetas-personaje: Trabajos is the fourth field of the zone for Main and Alts alike (label above, same box as Runs, same row as Runs
     # whatever the width), and Main and the open Alt share the column of every field.
     jobs=page.evaluate('''()=>{const r=e=>e.getBoundingClientRect(),cf=(k,i)=>document.querySelector(`[data-char-row="${i}"] .fp-char-fields .fp-cf[data-cf="${k}"]`),box=(k,i)=>cf(k,i)?.querySelector('.fp-cf-box');
      const lb=r(cf('jobs',0).firstElementChild),jb=r(box('jobs',0));
      return {head:!!document.querySelector('.fp-char-head [data-char-field]'),zone:[0,1].map(i=>!!cf('jobs',i)),
       left:['runs','me','te','jobs'].map(k=>[0,1].map(i=>r(cf(k,i)).left)),
       top:['jobs','runs'].map(k=>r(box(k,0)).top),
       w:[r(box('jobs',0)).width,r(box('runs',0)).width,r(box('jobs',1)).width],h:[0,1].map(i=>r(box('jobs',i)).height),
       label:{above:lb.bottom<=jb.top+.5,left:Math.abs(lb.left-jb.left)}}}''')
     self.assertEqual((jobs['head'],jobs['zone']),(False,[True,True]),label)
     for k,pair in zip(['runs','me','te','jobs'],jobs['left']):self.assertLessEqual(abs(pair[0]-pair[1]),1,(label,k,'Main and Alt share the column',pair))
     self.assertLessEqual(abs(jobs['top'][0]-jobs['top'][1]),1,(label,'Trabajos on the Runs row',jobs['top']))
     self.assertLessEqual(max(jobs['w'])-min(jobs['w']),1,(label,'Trabajos box = the Runs box',jobs['w']))
     self.assertTrue(all(abs(h-36)<=.6 for h in jobs['h']),(label,'36 px high',jobs['h']))
     self.assertTrue(jobs['label']['above'] and jobs['label']['left']<=1,(label,'the label sits above its box',jobs['label']))
     if width<=980:self.assertTrue(all(row['stacked'] for row in info),(label,'two lines'))
  page.evaluate('()=>{setLang("es");document.documentElement.classList.remove("light");ProductionUI.render()}')

 # REVISION-2-1 P1: each character runs on its own job length; after the faster one finishes the strip counts it,
 # also after a reload (the length per character is stored with the batch).
 def test_each_character_keeps_its_own_time_after_reload(self):
  page=self.paused();self.chars(page,11,4)
  page.evaluate('()=>{ProductionUI.state.chars[1].runs=100;ProductionUI.render()}')
  self.start(page)
  self.assertEqual(self.stored(page)['perChar'],[PER_JOB,PER_JOB//2])
  self.context.clock.fast_forward(PER_JOB//2*1000+1000)
  self.reload(page)
  page.wait_for_function('()=>document.querySelector("[data-jobs-summary]").textContent.startsWith("Lote en curso · 4/15 · ")',timeout=5000)

 # FB-IMPL-01 / FB-REP-01 / FB-UI-09: the implant takes 4 % off, «Repetir lote ×3» triples the blocks and is saved,
 # «Igual» folds and unfolds by keyboard, a reload keeps the implant and the repeat, and the strip says «Lote 1 de 3».
 def test_implant_repeat_and_fold(self):
  page=self.paused();page.evaluate('ProductionUI.setTab("plan")')
  plan=lambda:json.loads(page.evaluate('()=>localStorage.getItem("mm.production.plan.v1")'))
  # CAMBIO-2: a new plan starts with Main's implant checked; unchecked first to measure the time without it.
  self.assertTrue(page.locator('[data-char-implant="0"]').is_checked())
  page.locator('[data-char-implant="0"]').uncheck()
  page.wait_for_function('()=>!ProductionUI.state.chars[0].implante',timeout=5000)
  self.assertNotIn('implante',plan()['chars'][0])
  seconds=page.evaluate('ProductionUI.calculate().seconds')
  page.locator('[data-char-implant="0"]').check()
  page.wait_for_function('s=>ProductionUI.calculate().seconds===s*0.96',arg=seconds,timeout=5000)
  self.assertTrue(plan()['chars'][0]['implante'])
  blocks=page.evaluate('ProductionUI.calculate().blocks')
  repeat=page.locator('[data-plan-repeat]')
  repeat.fill('150')
  page.wait_for_function('()=>document.querySelector("[data-plan-repeat]").value==="99"',timeout=5000)
  repeat.fill('3');repeat.press('Tab')
  page.wait_for_function('b=>ProductionUI.calculate().blocks===3*b',arg=blocks,timeout=5000)
  self.assertEqual(plan()['repeat'],3)
  page.locator('[data-char-add]').click()
  fold=lambda:page.locator('[data-char-fold="1"]')
  fields=lambda:page.locator('[data-char-field][data-char="1"]').count()
  self.assertEqual((fold().get_attribute('aria-expanded'),fields()),('false',0),'«Igual» starts folded: only the head, no field')
  fold().focus();page.keyboard.press('Enter')
  self.assertEqual((fold().get_attribute('aria-expanded'),fields()),('true',4))
  self.assertTrue(page.evaluate('()=>document.activeElement.matches("[data-char-fold=\'1\']")'),'the focus stays on the fold area')
  # CAMBIO-2: the added character starts with its own implant checked, inside the zone; unchecking it leaves Main's.
  self.assertTrue(page.locator('[data-char-implant="1"]').is_checked())
  page.locator('[data-char-implant="1"]').uncheck()
  self.assertEqual(page.evaluate('ProductionUI.state.chars.map(c=>!!c.implante)'),[True,False],'«Igual» never copies the implant')
  fold().focus();page.keyboard.press('Space')
  self.assertEqual((fold().get_attribute('aria-expanded'),fields()),('false',0))
  self.assertEqual(page.locator('[data-char-implant="1"]').count(),0,'the implant is inside the folded zone')
  # tarjetas-personaje: folded, the card is only its head (no fields row, no Trabajos, no chip); unchecking «Igual» unfolds to four fields + the implant
  # + the chip in the fields row, checking folds again.
  zone=lambda:page.locator('[data-char-row="1"] .fp-char-fields [data-char-field]').count()
  rowfold=lambda:(page.locator('[data-char-row="1"][data-folded]').count(),page.locator('[data-char-row="1"] .fp-char-fields').count())
  self.assertEqual((zone(),rowfold()),(0,(1,0)))
  page.locator('[data-char-same="1"]').uncheck()
  self.assertEqual((zone(),rowfold(),page.locator('[data-char-row="1"] .fp-char-fields .fp-implant').count(),page.locator('[data-char-row="1"] .fp-char-fields .fp-slots').count()),(4,(0,1),1,1))
  page.locator('[data-char-same="1"]').check()
  self.assertEqual((zone(),rowfold(),page.locator('[data-char-implant="1"]').count()),(0,(1,0),0))
  self.reload(page)
  self.assertEqual(page.evaluate('[ProductionUI.state.repeat,ProductionUI.state.chars.map(c=>!!c.implante)]'),[3,[True,False]])
  self.assertEqual(page.locator('[data-plan-repeat]').input_value(),'3')
  self.assertTrue(page.locator('[data-char-implant="0"]').is_checked())
  self.start(page)
  self.assertEqual(self.stored(page)['repeat'],3)
  self.assertTrue(self.summary(page).startswith('Lote en curso · Lote 1 de 3 · 0/'),self.summary(page))

 # REVISION-2-1 P1: a v:1 plan that loses jobs to the 11-per-character cut stays stored until the user confirms it.
 def test_cut_v1_plan_is_kept_until_confirmed(self):
  page=self.open()
  original=json.dumps({'v':1,'split':[25,5]})
  page.evaluate('x=>localStorage.setItem("mm.production.plan.v1",x)',original)
  self.reload(page);page.evaluate('ProductionUI.setTab("plan")')
  stored=lambda:page.evaluate('()=>localStorage.getItem("mm.production.plan.v1")')
  note=page.locator('.fp-plan-cut')
  self.assertIn('30',note.text_content());self.assertIn('16',note.text_content())
  self.assertEqual(page.evaluate('ProductionUI.state.chars.map(c=>c.jobs)'),[11,5])
  # Renaming Main or editing a field does not replace the stored plan before confirming.
  page.locator('[data-char-name="0"]').click();page.locator('[data-char-rename="0"]').fill('Main renamed');page.keyboard.press('Enter')
  page.locator('[data-char-field="runs"][data-char="0"]').fill('150')
  page.wait_for_function('()=>ProductionUI.state.chars[0].runs===150',timeout=5000)
  self.assertEqual(stored(),original)
  self.reload(page);page.evaluate('ProductionUI.setTab("plan")')
  self.assertEqual(stored(),original);self.assertEqual(page.locator('.fp-plan-cut').count(),1)
  page.locator('[data-plan-cut-confirm]').click()
  self.assertEqual(page.locator('.fp-plan-cut').count(),0)
  self.assertEqual([c['jobs'] for c in json.loads(stored())['chars']],[11,5])
  self.reload(page)
  self.assertEqual(page.locator('.fp-plan-cut').count(),0)
