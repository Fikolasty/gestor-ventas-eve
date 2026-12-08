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
# Lote grid measured on the base commit (profile closed): [width,[x,width,row] per cell]. Only x/width/row are
# font independent; heights and y depend on the platform fallback font, so they are not pinned.
# FB-SPLIT-01 re-measured it on purpose: characters, the P fields and the batch blueprint card are full-width rows and
# Jobs/Concurrent jobs are gone; the three-column cells keep their x and width (190 px / 148 px).
# FB-PLAN-02: the batch blueprint card moved to the right panel, so there is one full-width row less.
LOTE_BASE={'BPO-1440':[603,[[0,603,0],[0,603,1],[0,603,2],[0,190,3],[206,190,3],[413,190,3],[0,190,4],[0,603,5]]],
 'BPO-390':[313,[[0,313,0],[0,313,1],[0,313,2],[0,148,3],[164,148,3],[0,148,4],[164,148,4],[0,313,5]]],
 'BPC-1440':[603,[[0,603,0],[0,603,1],[0,603,2],[0,190,3],[206,190,3],[413,190,3],[0,190,4],[0,603,5],[0,603,6]]],
 'BPC-390':[313,[[0,313,0],[0,313,1],[0,313,2],[0,148,3],[164,148,3],[0,148,4],[164,148,4],[0,313,5],[0,313,6]]]}
def open_production(page):
 # «Producción ⌄» is a disclosure (FB-NAV-MAT-01): open it, then choose Fuel Blocks.
 page.locator('#mmTabProduction').click()
 page.locator('[data-production-product="fuel-blocks"]').click()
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
PROFILE_JS='''()=>{
 const profile=document.querySelector('#fp-industry-profile'),grid=profile.querySelector('.mm-form-grid'),g=grid.getBoundingClientRect();
 const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
 const cells=[...grid.children].filter(e=>e.tagName!=='P').map(e=>{
  // The visible control box: ISK wrapper, rig select, output or select/input; the checkbox row is its own label.
  const produce=e.classList.contains('fp-produce-here'),c=produce?e:e.matches('input,select,button')?e:e.querySelector('.fp-isk-input,.fp-rig-pick>select,output,select,input'),r=e.getBoundingClientRect(),cr=c.getBoundingClientRect();
  const inner=c.matches('.fp-isk-input')?c.querySelector('input'):c;
  const key=e.dataset.productionSystem!==undefined?'system':e.dataset.productionSkills!==undefined?'skills':produce?'produce':c.tagName==='OUTPUT'?'security':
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
  self.assertEqual(self.p.locator('.fp-tabs [role=tab]').evaluate_all('l=>l.map(e=>[e.id,e.textContent.trim()])'),[['fp-tab-plan','Planeación'],['fp-tab-materials','Materiales'],['fp-tab-steps','Pasos'],['fp-tab-result','Resultado']])
  self.p.locator('#fp-tab-plan').press('End');self.assertTrue(self.p.locator('#fp-result').is_visible())
  self.p.locator('#fp-tab-result').press('ArrowLeft');self.assertTrue(self.p.locator('#fp-steps').is_visible())
  self.p.locator('#fp-tab-steps').press('Home');self.assertTrue(self.p.locator('#fp-plan').is_visible())
  self.p.locator('#fp-tab-plan').press('ArrowLeft');self.assertTrue(self.p.locator('#fp-result').is_visible())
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
  self.assertEqual(self.p.locator('[data-result-price]').all_inner_texts(),['Jita','HY-RWO','Mi precio'])
  transport='[data-paid-total="transport"] [data-value]';profit='[data-result="profit"] [data-value]'
  self.p.wait_for_function('s=>document.querySelector(s)?.dataset.value==="0"',arg=transport)
  before=self.p.locator(profit).get_attribute('data-value')
  self.p.locator('[data-result-where="jita"]').click()
  self.p.wait_for_function('s=>document.querySelector(s)?.dataset.value==="500"',arg=transport)
  self.p.wait_for_function('x=>document.querySelector(x[0])?.dataset.value!==x[1]',arg=[profit,before])
  self.p.locator('[data-result-price="mine"]').click()
  self.p.locator('[data-result-mine]').press_sequentially('1234567')
  self.p.wait_for_function('()=>document.querySelector("[data-result-mine]")?.value==="1,234,567"')
  card='[data-paid-id="9848"]'
  self.p.locator(card+' [data-paid-origin="player"]').click()
  self.p.wait_for_function('s=>document.querySelector(s)?.dataset.origin==="player"',arg=card)
  self.assertEqual(self.p.locator(card+' .fp-paid-field>span').first.inner_text(),'Precio del lote')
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
  self.p.wait_for_function('s=>document.querySelector(s)?.dataset.value==="500"',arg=transport)
  self.p.evaluate('x=>localStorage.setItem(x[0],x[1])',[RESULT_KEY,'{"v":1,"where":"x","materials":{"9848":{"origin":"zz"}}}'])
  self.result_reload()
  self.p.wait_for_function('()=>document.querySelector(\'[data-result-where="system"]\')?.getAttribute("aria-pressed")==="true"')
  self.assertEqual(self.p.locator('[data-result-price="jita"]').get_attribute('aria-pressed'),'true')
  self.assertEqual(self.p.locator('[data-result-mine]').count(),0)
  self.assertEqual(self.p.locator(card).get_attribute('data-origin'),'order')
  self.p.wait_for_function('s=>document.querySelector(s)?.dataset.value==="0"',arg=transport)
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
 # FB-SPLIT-01 P2: an old consent draft never overwrites the saved split; an invalid split leaves nothing copyable.
 def test_p2_draft_and_invalid_split(self):
  self.p.evaluate('''()=>{localStorage.setItem('mm.production.plan.v1',JSON.stringify({v:1,split:[12,9,11]}));
   const state={...ProductionUI.state,split:[10,9,11],jobs:3,chars:3};
   sessionStorage.setItem('mm.production.authDraft',JSON.stringify({at:Date.now(),state,system:''}));}''')
  self.p.reload(wait_until='domcontentloaded')
  self.p.locator('#fp-materials').wait_for(timeout=10000)
  self.p.wait_for_function('()=>[...document.querySelectorAll("[data-split]")].map(e=>e.value).join()==="12,9,11"')
  self.assertEqual(self.p.evaluate('ProductionUI.state.jobs'),32)
  self.p.locator('#fp-tab-plan').click()
  self.p.locator('[data-split="0"]').fill('1.5')
  self.p.wait_for_function('()=>ProductionUI.state.split[0]===1.5')
  for key in ['jobs','totalRuns']:
   cell=self.p.locator(f'[data-root="{key}"] .fp-v')
   self.assertEqual(cell.text_content(),'—',key)
   self.assertEqual(cell.locator('.fp-copy').count(),0,key)
  self.assertEqual(self.p.locator('.fp-overview dd').nth(1).text_content(),'—')
  self.assertEqual(self.p.locator('#fp-result .fp-summary .fp-copy').count(),0)
  self.assertEqual(self.p.locator('.fp-verdict-banner').get_attribute('data-tone'),'pending')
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
  self.p.evaluate('()=>ProductionUI.setTab("plan")')
  # The label reads like the game; the clipboard keeps the plain number of hours.
  per_job=self.p.locator('.fp-overview .fp-value[data-copy="38.4"] button.copy')
  self.assertEqual(per_job.inner_text(),'1d 14h 24m')
  per_job.click()
  self.assertEqual(self.p.evaluate('window.__copied'),'38.4')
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
   Object.assign(s,{split:[1],runs:1,me:0,outbound:50,fuelPrice:1000});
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
   Object.assign(s,{split:[1],runs:1,me:0,shipping:12,outbound:50,included:{44:true},acquire:'discount'});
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
  names={'skills':self.p.evaluate('()=>tx("production.syncSkills")'),'system':self.p.evaluate('()=>tx("production.systemLoad")')}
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
    [['site-system','site-station','produce'],['index','security','system'],['industry','advanced','skills'],['facilityTax','sccTax','alphaTax'],['regionTax','install','outbound']],(label,'rows'))
   for row in info['rows']:
    self.assertLessEqual(max(row['bottoms'])-min(row['bottoms']),.5,(label,'row bottoms',row))
  else:
   byk={c['key']:c for c in info['controls']}
   for c in info['controls']:
    if c['isButton']:self.assertLessEqual(abs(c['width']-info['gridW']),1,(label,'button full width',c['key']))
   order=[c['key'] for c in info['controls']]
   self.assertEqual(order[:3],['site-system','site-station','produce'],(label,'first row'))
   self.assertLessEqual(abs(byk['produce']['width']-info['gridW']),1,(label,'produce here spans the row'))
   for button,pair in (('skills',['industry','advanced']),('system',['index','security'])):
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
     self.assertEqual(cols(),3 if forced>580 else 2,(label,'columns before tabbing to skills'))
     self.p.locator('[data-state="advanced"]').focus();self.p.keyboard.press('Tab')
     self.assertTrue(self.p.evaluate('()=>document.activeElement.matches("[data-production-skills]")'),label)
     self.assertNotEqual(self.p.evaluate('()=>getComputedStyle(document.activeElement).outlineStyle'),'none',label)
     self.p.keyboard.press('Space')
     self.assertEqual(self.p.locator('#fp-industry-profile [role=status]').inner_text().lower(),self.p.evaluate('()=>tx("production.noSkills")').lower(),label)
     self.assertEqual(cols(),3 if forced>580 else 2,(label,'columns before tabbing to system'))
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
 def test_lote_panel_geometry_is_unchanged(self):
  self.show()
  for kind in ['BPO','BPC']:
   for width in [1440,390]:
    for light in [False,True]:
     self.p.set_viewport_size({'width':width,'height':1100})
     self.p.evaluate('x=>{document.documentElement.classList.toggle("light",x.light);ProductionUI.state.kind=x.kind;ProductionUI.render()}',{'light':light,'kind':kind})
     got=self.p.evaluate('''()=>{const g=document.querySelector('#fp-plan .panel:first-child > .fp-fields'),gr=g.getBoundingClientRect();
      const cells=[...g.children].filter(e=>e.id!=='fp-industry-profile').map(e=>e.getBoundingClientRect());
      const ys=[...new Set(cells.map(r=>Math.round(r.y*2)/2))].sort((a,b)=>a-b);
      return {grid:gr.width,cells:cells.map(r=>[Math.round(r.x-gr.x),Math.round(r.width),ys.indexOf(Math.round(r.y*2)/2)])}}''')
     expected=LOTE_BASE[f'{kind}-{width}']
     self.assertLessEqual(abs(got['grid']-expected[0]),1,(kind,width,light))
     self.assertEqual(len(got['cells']),len(expected[1]),(kind,width,light))
     for cell,base in zip(got['cells'],expected[1]):
      self.assertLessEqual(abs(cell[0]-base[0])+abs(cell[1]-base[1]),2,(kind,width,light,cell,base));self.assertEqual(cell[2],base[2],(kind,width,light))
     self.assertEqual(self.p.locator('#fp-plan .panel:first-child > .fp-fields.mm-form-grid').count(),0)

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
 def lote_cells(self):
  return self.p.evaluate('''()=>{const g=document.querySelector('#fp-plan .panel:first-child > .fp-fields'),gr=g.getBoundingClientRect();
   const cells=[...g.children].filter(e=>e.id!=='fp-industry-profile').map(e=>e.getBoundingClientRect());
   const ys=[...new Set(cells.map(r=>Math.round(r.y*2)/2))].sort((a,b)=>a-b);
   return {grid:gr.width,cells:cells.map(r=>[Math.round(r.x-gr.x),Math.round(r.width),ys.indexOf(Math.round(r.y*2)/2)])}}''')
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
  """Same state in ES/EN x Dark/Light at 1440 and 390: grid, focus, contrast, identical Light/Dark geometry and an untouched Lote."""
  for lang in ['es','en']:
   for width in widths:
    self.p.set_viewport_size({'width':width,'height':1100});geoms={}
    for light in [False,True]:
     self.set_theme_lang(lang,light)
     self.p.evaluate('o=>{ProductionUI.setTab("plan");document.querySelector("#fp-industry-profile").open=o;ProductionUI.render()}',is_open)
     label=(name,lang,width,light)
     self.check_state(label,is_open)
     lote=self.lote_cells();expected=LOTE_BASE[f'BPO-{width}']
     self.assertLessEqual(abs(lote['grid']-expected[0]),1,(label,'Lote'))
     for cell,base in zip(lote['cells'],expected[1]):
      self.assertLessEqual(abs(cell[0]-base[0])+abs(cell[1]-base[1]),2,(label,'Lote',cell,base));self.assertEqual(cell[2],base[2],(label,'Lote'))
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

# ---------- FB-JOBS-01: durations, local job timer, pages of 11 ----------
JOBS_OUT=ROOT/'.qa-audit/production-jobs-r1'
JOBS_KEY='mm.production.jobs.v1'
EPOCH=1_700_000_000          # Playwright's Python clock takes seconds; ticks are milliseconds.
PER_JOB=138240               # Default plan: 200 runs, TE 20, Industry I, NPC station.
# window.__fail names the Storage methods that throw for the job key only.
FAIL_JS='''for(const name of ['getItem','setItem','removeItem']){const real=Storage.prototype[name];
 Storage.prototype[name]=function(key,...rest){if(key==='mm.production.jobs.v1'&&(window.__fail||[]).includes(name))throw new DOMException('fixture','QuotaExceededError');return real.call(this,key,...rest);};}'''
# A tab that never hears about the writes of the others.
DEAF_JS="window.addEventListener('storage',e=>e.stopImmediatePropagation(),true)"
# Text colour against the composited backgrounds below it (WCAG contrast ratio).
CONTRAST_JS=r'''e=>{
 const parse=c=>{const n=c.match(/[\d.]+/g).map(Number);return c.startsWith('color(srgb')?[n[0]*255,n[1]*255,n[2]*255,n[3]??1]:[n[0],n[1],n[2],n[3]??1];};
 const over=(top,base)=>[0,1,2].map(i=>top[i]*top[3]+base[i]*(1-top[3]));
 const chain=[];for(let x=e;x;x=x.parentElement)chain.unshift(parse(getComputedStyle(x).backgroundColor));
 let bg=document.documentElement.classList.contains('light')?[255,255,255]:[0,0,0];
 for(const layer of chain)bg=over(layer,bg);
 const lum=c=>c.map(v=>v/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const a=lum(over(parse(getComputedStyle(e).color),bg)),b=lum(bg);
 return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}'''
JOBS_GEOM_JS='''()=>{
 const box=document.querySelector('#production .fp-jobs'),o=box.getBoundingClientRect(),r1=n=>Math.round(n*2)/2;
 return [box,...box.querySelectorAll('*')].filter(e=>e.getClientRects().length).map(e=>{
  const r=e.getBoundingClientRect(),c=getComputedStyle(e),side=p=>['Top','Right','Bottom','Left'].map(k=>c[p+k]);
  return [e.tagName,String(e.className),r1(r.left-o.left),r1(r.top-o.top),r1(r.width),r1(r.height),['Top','Right','Bottom','Left'].map(k=>c['border'+k+'Width']+c['border'+k+'Style']),c.borderRadius,side('padding'),side('margin'),c.fontSize,c.fontWeight,c.lineHeight];
 });
}'''
# ---------- FB-NAV-MAT-01: «Producción ⌄», blue tabs and the vertical Materials layout ----------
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
 def menu_state(self):
  return self.p.evaluate("""()=>{const menu=document.querySelector('#mmProductionMenu'),tab=document.querySelector('#mmTabProduction'),a=document.activeElement;
   return [!menu.hidden,tab.getAttribute('aria-expanded'),a===tab?'tab':a.dataset.productionProduct??a.id];}""")
 def hash(self):return self.p.evaluate('location.hash')
 def view(self):return self.p.evaluate('document.body.dataset.mmView')

 def test_menu_geometry_follows_its_tab_in_every_width_language_and_theme(self):
  self.assertTrue(self.p.evaluate('document.querySelector("#mmProductionMenu").parentElement.classList.contains("mm-ho-main")'))
  NAV_OUT.mkdir(parents=True,exist_ok=True)
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [1440,1024,630,390]:
    self.p.set_viewport_size({'width':width,'height':900})
    # A resize closes the list; wait for that event before opening it again.
    self.p.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
    geometry=[]
    for light in [False,True]:
     self.p.evaluate('x=>document.documentElement.classList.toggle("light",x)',light)
     if self.p.locator('#mmProductionMenu').is_hidden():self.p.locator('#mmTabProduction').click()
     m=self.p.evaluate("""()=>{const menu=document.querySelector('#mmProductionMenu'),a=document.querySelector('#mmTabProduction').getBoundingClientRect(),r=menu.getBoundingClientRect();
      return {offset:Math.abs((r.left+r.right)/2-(a.left+a.right)/2),gap:r.top-a.bottom,left:r.left,right:document.documentElement.clientWidth-r.right,
       onTop:[...menu.querySelectorAll('button')].every(b=>{const x=b.getBoundingClientRect(),hit=document.elementFromPoint(x.left+x.width/2,x.top+x.height/2);return hit===b||b.contains(hit)||b.disabled&&hit===menu;}),
       cut:[menu,...menu.querySelectorAll('*')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).length,
       boxes:[menu,...menu.querySelectorAll('button')].map(e=>{const x=e.getBoundingClientRect();return [Math.round(x.left),Math.round(x.top),Math.round(x.width),Math.round(x.height)];}),
       text:menu.innerText.replace(/\\s+/g,' ').trim(),label:menu.getAttribute('aria-label')};}""")
     label=(lang,width,light,m)
     if width>=1024:self.assertLessEqual(m['offset'],1,label)
     self.assertGreaterEqual(min(m['left'],m['right']),16,label)
     self.assertAlmostEqual(m['gap'],8,delta=1,msg=label)
     self.assertTrue(m['onTop'],label);self.assertEqual(m['cut'],0,label)
     self.assertEqual(m['label'],self.p.evaluate('tx("production.menuLabel")'),label)
     for key in ['menuFuelBlocks','menuComponents','menuSoon']:self.assertIn(self.p.evaluate('k=>tx("production."+k)',key),m['text'],label)
     geometry.append(m['boxes'])
     self.p.screenshot(path=str(NAV_OUT/f'fbnav-menu-{lang}-{width}-{"light" if light else "dark"}.png'),clip={'x':0,'y':0,'width':width,'height':320})
    self.assertEqual(geometry[0],geometry[1],(lang,width,'theme geometry'))

 def test_menu_keyboard_mouse_and_current_product(self):
  mark=lambda:self.p.evaluate("""()=>{const b=document.querySelector('[data-production-product="fuel-blocks"]');return [b.getAttribute('aria-current'),!b.querySelector('.mm-prod-check').hidden];}""")
  before=self.hash()
  self.p.locator('#mmTabProduction').click()
  self.assertEqual(self.menu_state(),[True,'true','tab'])
  self.assertEqual((self.hash(),self.view()),(before,'ventas'),'opening never navigates')
  self.assertEqual(mark(),[None,False],'no product is current outside Production')
  components=self.p.locator('[data-production-product="components"]')
  self.assertTrue(components.is_disabled());components.click(force=True)
  self.assertEqual((self.hash(),self.view(),self.menu_state()[0]),(before,'ventas',True))
  self.p.locator('#mmTabProduction').click();self.assertEqual(self.menu_state()[:2],[False,'false'],'a second click closes')
  self.p.keyboard.press('Enter');self.assertEqual(self.menu_state(),[True,'true','tab'])
  self.p.keyboard.press('Tab');self.assertEqual(self.menu_state(),[True,'true','fuel-blocks'])
  self.p.keyboard.press('Enter')
  self.assertEqual((self.hash(),self.view(),self.menu_state()),('#produccion/plan','production',[False,'false','tab']))
  self.assertEqual(mark(),['page',True])
  self.p.keyboard.press('Space');self.assertEqual(self.menu_state(),[True,'true','tab'])
  self.p.keyboard.press('ArrowDown');self.assertEqual(self.menu_state(),[True,'true','fuel-blocks'])
  self.p.keyboard.press('Escape');self.assertEqual(self.menu_state(),[False,'false','tab'])
  self.p.keyboard.press('Enter');self.p.keyboard.press('Escape');self.assertEqual(self.menu_state(),[False,'false','tab'],'Escape on the trigger')
  self.p.keyboard.press('Enter');self.p.keyboard.press('Tab');self.p.keyboard.press('Tab')
  self.assertEqual(self.menu_state()[:2],[False,'false'],'leaving the pair closes it')
  self.p.locator('#mmTabProduction').click();self.p.locator('#production .fp-heading').click()
  self.assertEqual(self.menu_state()[:2],[False,'false'],'a click outside closes it')
  self.p.locator('#mmTabProduction').click();self.p.set_viewport_size({'width':1200,'height':900})
  self.p.wait_for_function('()=>document.querySelector("#mmProductionMenu").hidden')
  # The inner tab survives choosing the product again.
  self.p.locator('#fp-tab-materials').click();self.p.locator('#mmTabMining').click();self.assertEqual(mark(),[None,False])
  self.show();self.assertEqual(self.hash(),'#produccion/materiales')
  # Arrows on the tablist keep activating the module itself, with the list closed.
  self.p.locator('#mmTabMining').click();self.p.locator('#mmTabMining').press('ArrowRight')
  self.assertEqual((self.view(),self.menu_state()),('production',[False,'false','tab']));self.assertEqual(mark(),['page',True])
  self.p.locator('#mmTabProduction').click();self.p.keyboard.press('ArrowRight')
  self.assertEqual((self.view(),self.menu_state()[:2]),('ventas',[False,'false']));self.assertEqual(mark(),[None,False])
  self.p.locator('#mmTabVentas').press('ArrowLeft');self.assertEqual((self.view(),self.menu_state()[0]),('production',False))
  self.p.locator('.top-header-action').first.click();self.assertEqual(mark(),[None,False],'Settings is not the Production view')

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
   Object.assign(s,{split:[1],runs:1,me:0});recipe.materials.forEach(m=>{m.quantity=1999999999998;s.owned[m.id]=999999999999;});ProductionUI.render();}""")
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
   Object.assign(s,{split:[10],runs:200,me:10});ProductionUI.render();}""")
  info=self.p.evaluate(FIT_JS);self.assertEqual((info['stats'],info['layouts']),('row',['row']))
  # The layout also follows a quantity typed by hand, without losing the caret.
  field=self.p.locator('[data-material="owned"][data-id="44"]');field.fill('999999999999999')
  info=self.p.evaluate(FIT_JS);self.assertEqual((info['stats'],info['layouts']),('stack',['stack']))
  self.assertTrue(field.evaluate('e=>e===document.activeElement&&e.selectionStart===e.value.length'))
  # Batch figures of the root card never get cut either.
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{split:[10000],runs:1000000});ProductionUI.render()}')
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
  open_production(page);self.expand(page)
  return page
 # FB-PLAN-02: the job list is folded by default; it stays open across repaints, not across reloads.
 def expand(self,page):page.locator('.fp-jobs-more').evaluate('e=>e.open=true')
 def reload(self,page):page.reload();open_production(page);self.expand(page)
 def paused(self,init=None):
  page=self.open(init);self.context.clock.pause_at(EPOCH+60);return page
 def plan(self,page,**values):
  # FB-SPLIT-01: the total is the split per character; jobs=n puts the whole total on P1.
  if 'jobs' in values:values['split']=[values.pop('jobs')]
  page.evaluate('v=>{Object.assign(ProductionUI.state,v);ProductionUI.render()}',values)
 def start(self,page):self.expand(page);page.locator('[data-jobs-start]').click();self.settle(page)
 # A v:1 batch (single pool of slots) as stored by the version before the split; it must keep its calendar.
 def seed_v1(self,page,jobs,slots):
  page.evaluate('x=>localStorage.setItem(x.key,JSON.stringify({v:1,id:"legacy-v1",fuel:4051,bp:4314,runs:200,jobs:x.jobs,slots:x.slots,perJob:x.per,startedAt:Date.now(),marks:{}}))',
   {'key':JOBS_KEY,'jobs':jobs,'slots':slots,'per':PER_JOB})
 def close(self,page):page.locator('[data-jobs-close]').click();self.settle(page)
 # A confirmed dialog is applied one task later; this waits behind it (the fake clock does not hold it).
 def settle(self,page):page.evaluate('()=>new Promise(done=>{const c=new MessageChannel();c.port1.onmessage=()=>done();c.port2.postMessage(0);})')
 def statuses(self,page):return page.locator('.fp-job').evaluate_all('es=>es.map(e=>e.dataset.status)')
 def left(self,page,i):return page.locator(f'.fp-job[data-job="{i}"] [data-job-left]').inner_text()
 def act(self,page,i,what):self.expand(page);page.locator(f'.fp-job[data-job="{i}"] [data-jobs-{what}]').click()
 def note(self,page):return page.locator('.fp-jobs-status').inner_text()
 def stored(self,page):
  raw=page.evaluate('k=>localStorage.getItem(k)',JOBS_KEY);return None if raw is None else json.loads(raw)
 def text(self,page,key):return page.evaluate('k=>tx("production."+k)',key)
 def focused(self,page):
  return page.evaluate('''()=>{const e=document.activeElement,card=e.closest('.fp-job');
   const kind=['jobsDone','jobsCancel','jobsStart','jobsClose','jobsPage','job','state'].find(k=>k in e.dataset);
   return [card?card.dataset.job:null,kind?kind+(['jobsPage','state'].includes(kind)?':'+e.dataset[kind]:''):e.tagName];}''')

 # FB-PLAN-02: a batch started before the redesign keeps its states and times inside the folded list.
 def test_started_batches_keep_states_and_times_behind_the_fold(self):
  page=self.paused()
  base={'id':'old','fuel':4051,'bp':4314,'runs':200,'perJob':PER_JOB,'marks':{'0':'done'}}
  cases=[({**base,'v':1,'jobs':4,'slots':2},['done','active','queued','queued']),
   ({**base,'v':2,'jobs':13,'split':[12,1]},['done']+['active']*10)]
  for batch,statuses in cases:
   page.evaluate('x=>localStorage.setItem(x[0],JSON.stringify({...x[1],startedAt:Date.now()}))',[JOBS_KEY,batch])
   page.reload();open_production(page)
   more=page.locator('.fp-jobs-more')
   self.assertFalse(more.evaluate('e=>e.open'),'folded by default')
   self.assertFalse(page.locator('.fp-jobs-list').is_visible())
   self.assertEqual(page.locator('#fp-jobs-title').text_content(),'Lote en curso')
   summary=page.locator('[data-jobs-summary]')
   self.assertEqual(summary.text_content(),f"1/{batch['jobs']} listos · faltan 3d 4h 48m 0s")
   self.assertTrue(page.locator('[data-jobs-close]').is_visible())
   self.context.clock.run_for(1000)
   self.assertEqual(summary.text_content(),f"1/{batch['jobs']} listos · faltan 3d 4h 47m 59s",'the strip ticks while folded')
   self.assertEqual(more.locator('summary').text_content(),f"Ver trabajos ({batch['jobs']})")
   more.locator('summary').click()
   page.locator('.fp-jobs-list').wait_for(state='visible',timeout=5000)
   self.assertEqual(self.statuses(page),statuses)
   self.assertEqual(self.left(page,1),'1d 14h 23m 59s')
   if batch['v']==1:self.assertEqual(self.left(page,2),'1d 14h 24m')
   page.locator('.fp-job[data-job="1"] [data-jobs-done]').click()
   page.locator('.fp-job[data-job="2"] [data-jobs-cancel]').click()
   self.assertEqual(self.statuses(page)[:3],['done','done','cancelled'])
   self.assertTrue(summary.text_content().startswith(f"2/{batch['jobs']-1} listos"))
   share=page.locator('.fp-jobs-track>span').evaluate('e=>parseFloat(e.style.width)')
   self.assertAlmostEqual(share,200/(batch['jobs']-1),delta=.01)
   stored=self.stored(page)
   self.assertEqual((stored['v'],stored['marks']),(batch['v'],{'0':'done','1':'done','2':'cancel'}))
   self.assertTrue(more.evaluate('e=>e.open'),'repaints keep the choice')
   # The keyboard can fold it again and the focus stays on the summary across a repaint.
   more.locator('summary').focus();page.keyboard.press('Enter');page.evaluate('ProductionUI.render()')
   self.assertEqual(page.evaluate('[document.activeElement.tagName,document.querySelector(".fp-jobs-more").open]'),['SUMMARY',False])

 def test_twenty_characters_with_the_stepper(self):
  # The clock runs: the repaint after typing the number of characters waits in a timer.
  page=self.open()
  chars=page.locator('[data-chars]');splits=page.locator('[data-split]')
  pills=page.locator('#fp-plan .fp-pill')
  self.assertEqual((chars.input_value(),splits.count()),('1',1))
  self.assertTrue(page.locator('[data-stepper="chars"][data-delta="-1"]').is_disabled())
  chars.fill('20');chars.press('Enter')
  page.wait_for_function('()=>document.querySelectorAll("[data-split]").length===20',timeout=5000)
  self.assertEqual(json.loads(page.evaluate('()=>localStorage.getItem("mm.production.plan.v1")'))['split'],[10]*20)
  self.assertEqual(pills.all_text_contents(),['P1–P20 · 10'])
  self.assertEqual(page.locator('label[for="fp-split-19"]').text_content(),'Personaje 20 · trabajos')
  fits='''()=>{const split=document.querySelector('.fp-split'),labels=[...split.querySelectorAll('label'),document.querySelector('label[for=fp-chars]')];
   return {columns:getComputedStyle(split).gridTemplateColumns.split(' ').length,scrolls:split.scrollHeight>split.clientHeight&&getComputedStyle(split).overflowY==='auto',
    cut:labels.filter(e=>!e.clientWidth||e.scrollWidth>e.clientWidth).map(e=>e.textContent),page:document.documentElement.scrollWidth<=innerWidth+1};}'''
  for lang in ['es','en']:
   page.evaluate('setLang',lang)
   for width,columns in [(1440,3),(630,3),(390,2)]:
    page.set_viewport_size({'width':width,'height':1100})
    self.assertEqual(page.evaluate(fits),{'columns':columns,'scrolls':True,'cut':[],'page':True},(lang,width))
  page.evaluate('setLang','es');page.set_viewport_size({'width':1440,'height':1100})
  # A per-character button keeps the focus and the place in the scrolled grid.
  more=page.locator('[data-stepper="19"][data-delta="1"]');more.scroll_into_view_if_needed();more.focus()
  top=page.locator('.fp-split').evaluate('e=>e.scrollTop');self.assertGreater(top,0)
  page.keyboard.press('Enter')
  self.assertEqual(splits.nth(19).input_value(),'11')
  self.assertEqual(page.evaluate('()=>[document.activeElement.dataset.stepper,document.activeElement.dataset.delta]'),['19','1'])
  self.assertEqual(page.locator('.fp-split').evaluate('e=>e.scrollTop'),top)
  self.assertEqual(pills.all_text_contents(),['P1–P19 · 10','P20 · 11'])
  # Fewer keeps the first values, more copies the last one.
  page.locator('[data-stepper="chars"][data-delta="-1"]').click()
  self.assertEqual((chars.input_value(),splits.count()),('19',19))
  splits.nth(18).fill('7')
  page.locator('[data-stepper="chars"][data-delta="1"]').click()
  self.assertEqual((splits.count(),splits.nth(19).input_value()),(20,'7'))
  # Out of range: marked, nothing changes.
  for text in ['100','0','']:
   chars.fill(text);chars.press('Tab')
   self.assertEqual(chars.get_attribute('aria-invalid'),'true',text)
   self.assertEqual((splits.count(),page.evaluate('ProductionUI.state.chars')),(20,20),text)
  # Typing a number and clicking a button right away: the click is not swallowed.
  chars.fill('2');page.locator('[data-stepper="0"][data-delta="1"]').click()
  page.wait_for_function('()=>document.querySelectorAll("[data-split]").length===2&&ProductionUI.state.split[0]===11',timeout=5000)
  # Reaching the minimum disables «−» and hands the focus to the field.
  down=page.locator('[data-stepper="chars"][data-delta="-1"]');down.focus();page.keyboard.press('Enter')
  self.assertEqual((splits.count(),down.is_disabled(),page.evaluate('document.activeElement.id')),(1,True,'fp-chars'))
  self.reload(page)
  self.assertEqual((splits.count(),splits.first.input_value()),(1,'11'))

 def test_planned_durations_use_the_game_format(self):
  page=self.paused()
  value=lambda i:page.locator('.fp-overview dd').nth(i).inner_text()
  # One character with 10 jobs: one wave, so the batch lasts one job; 12 jobs on P1 need a second wave.
  self.assertEqual((value(4),value(5),value(6)),('1d 14h 24m','1','1d 14h 24m'))
  self.assertEqual(self.left(page,0),'1d 14h 24m')
  self.plan(page,split=[12,1])
  self.assertEqual((value(4),value(5),value(6)),('1d 14h 24m','2','3d 4h 48m'))
  self.plan(page,jobs=0)
  self.assertEqual((value(4),value(6)),('—','—'))

 def test_preview_start_countdown_reload_finish_cancel_and_close(self):
  page=self.paused()
  self.assertEqual(self.statuses(page),['planned']*10)
  self.assertEqual(page.locator('.fp-job button').count(),0)
  self.assertTrue(page.locator('.fp-pager').is_hidden())
  self.assertEqual(page.locator('.fp-job').first.locator('img').get_attribute('src'),'https://images.evetech.net/types/4315/bp?size=64')
  self.assertIsNone(self.stored(page))
  self.plan(page,fuel=4051,jobs=3)
  self.assertEqual(page.locator('.fp-job-name').first.inner_text(),'Nitrogen Fuel Block Blueprint')
  self.start(page)
  self.assertEqual(self.statuses(page),['active']*3)
  self.assertEqual(page.locator('#fp-jobs-title').text_content(),'Lote en curso')
  batch=self.stored(page)
  self.assertEqual({k:batch[k] for k in ['v','fuel','bp','runs','jobs','split','perJob','marks']},
   {'v':2,'fuel':4051,'bp':4314,'runs':200,'jobs':3,'split':[3],'perJob':PER_JOB,'marks':{}})
  self.assertNotIn('slots',batch)
  self.assertEqual(batch['startedAt'],(EPOCH+60)*1000)
  self.assertEqual(self.left(page,0),'1d 14h 24m 0s')
  self.context.clock.run_for(1000)
  self.assertEqual(self.left(page,0),'1d 14h 23m 59s')
  # Editing the plan does not touch the running batch.
  self.plan(page,jobs=7,runs=5,fuel=4247)
  self.assertEqual((page.locator('.fp-job').count(),page.locator('.fp-job-name').first.inner_text()),(3,'Nitrogen Fuel Block Blueprint'))
  self.context.clock.fast_forward(3_599_000)
  self.assertEqual(self.left(page,0),'1d 13h 24m 0s')
  self.assertGreater(page.locator('.fp-job-bar').first.evaluate('e=>parseFloat(e.style.width)'),2)
  self.reload(page)
  self.assertEqual(self.statuses(page),['active']*3)
  self.assertEqual(self.left(page,0),'1d 13h 24m 0s')
  self.act(page,0,'done');self.act(page,1,'cancel')
  self.assertEqual(self.statuses(page),['done','cancelled','active'])
  self.assertEqual(self.stored(page)['marks'],{'0':'done','1':'cancel'})
  self.assertEqual(page.locator('.fp-job[data-job="0"] button,.fp-job[data-job="1"] button').count(),0)
  # With a job still running, closing asks first.
  self.answer=False;self.close(page)
  self.assertEqual(self.dialogs,[self.text(page,'jobsCloseConfirm')])
  self.assertEqual(self.statuses(page),['done','cancelled','active'])
  self.act(page,2,'cancel');self.close(page)
  self.assertEqual(len(self.dialogs),1,'nothing queued or running: no confirmation')
  self.assertIsNone(self.stored(page))
  self.assertEqual(self.statuses(page)[0],'planned')
  self.plan(page,jobs=1);self.start(page);self.answer=True;self.close(page)
  self.assertEqual(len(self.dialogs),2);self.assertIsNone(self.stored(page))

 def test_queued_job_starts_by_itself_and_hidden_views_recalculate(self):
  # A queue inside the first page only exists in a v:1 batch (one pool of slots); v:2 gives each character 11.
  page=self.paused();self.seed_v1(page,2,1);self.reload(page);self.act(page,0,'done')
  self.assertEqual(self.statuses(page),['done','queued'])
  self.context.clock.fast_forward(PER_JOB*1000)
  self.assertEqual(self.statuses(page),['done','active'])
  self.assertEqual(self.left(page,1),'1d 14h 24m 0s')
  self.context.clock.run_for(5000)
  self.assertEqual(self.left(page,1),'1d 14h 23m 55s')
  frozen=lambda:page.locator('[data-job-left]').nth(1).text_content()
  # Production hidden: the tick stops; coming back recalculates at once.
  page.locator('[data-mm-module="ventas"]').click();self.context.clock.run_for(10_000)
  self.assertEqual(frozen(),'1d 14h 23m 55s')
  open_production(page)
  self.assertEqual(self.left(page,1),'1d 14h 23m 45s')
  # Another Production tab, then back to Plan.
  page.locator('#fp-tab-materials').click();self.context.clock.run_for(5000);page.locator('#fp-tab-plan').click()
  self.assertEqual(self.left(page,1),'1d 14h 23m 40s')
  visibility='v=>{Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>v});document.dispatchEvent(new Event("visibilitychange"))}'
  page.evaluate(visibility,'hidden');self.context.clock.run_for(10_000)
  self.assertEqual(frozen(),'1d 14h 23m 40s')
  page.evaluate(visibility,'visible')
  self.assertEqual(self.left(page,1),'1d 14h 23m 30s')
  self.context.clock.fast_forward(PER_JOB*1000)
  self.assertEqual((self.statuses(page),self.left(page,1)),(['done','ready'],'0m'))

 def test_two_tabs_keep_both_marks_and_a_stale_tab_never_destroys_a_new_batch(self):
  a=self.paused();self.plan(a,jobs=4)
  b=self.open();self.start(a)
  b.wait_for_selector('.fp-job[data-status=active]')   # storage event: B follows without reloading
  deaf=DEAF_JS
  c=self.open(deaf)
  self.act(a,0,'done');self.act(c,1,'cancel')          # C never heard about A's mark
  for page in (a,c):
   self.reload(page)
   self.assertEqual(self.statuses(page),['done','cancelled','active','active'])
  b.wait_for_selector('.fp-job[data-job="1"][data-status=cancelled]')
  # C keeps showing batch X while A replaces it with Y.
  first=self.stored(a)['id']
  self.close(a);self.plan(a,jobs=2);self.start(a)
  second=self.stored(a)['id'];self.assertNotEqual(first,second)
  self.assertEqual(c.locator('.fp-job').count(),4)
  self.close(c)
  self.assertEqual(self.stored(c)['id'],second)
  self.assertEqual(c.locator('.fp-job').count(),2)
  self.assertEqual(self.note(c),self.text(c,'jobsChanged'))
  # A stale mark does not write either.
  self.close(a);self.start(a);third=self.stored(a)
  self.act(c,0,'done')
  self.assertEqual(self.stored(c),third);self.assertEqual(self.note(c),self.text(c,'jobsChanged'))
  # A deaf tab that still shows the preview adopts the stored batch instead of overwriting it.
  self.close(a)
  d=self.open(deaf);self.start(a);fourth=self.stored(a)
  self.start(d)
  self.assertEqual(self.stored(d),fourth);self.assertEqual(self.note(d),self.text(d,'jobsChanged'))
  self.assertEqual(d.locator('.fp-job[data-status=active]').count(),2)
  self.close(a)
  b.wait_for_selector('.fp-job[data-status=planned]')

 def test_only_the_job_key_changes_in_storage(self):
  page=self.paused()
  page.evaluate('''()=>{localStorage.setItem('gestorVentas.ajustes.v1',JSON.stringify({v:1,f:{},ui:{light:false}}));localStorage.setItem('mm.other.key','keep me');}''')
  others='k=>JSON.stringify(Object.keys(localStorage).filter(x=>x!==k).sort().map(x=>[x,localStorage.getItem(x)]))'
  before=page.evaluate(others,JOBS_KEY);session=page.evaluate('JSON.stringify(sessionStorage)')
  self.plan(page,jobs=3);self.start(page);self.act(page,0,'done');self.act(page,1,'cancel')
  self.close(page)
  self.assertEqual(page.evaluate(others,JOBS_KEY),before)
  self.assertEqual(page.evaluate('JSON.stringify(sessionStorage)'),session)
  self.assertIsNone(self.stored(page))

 def test_unreadable_batch_is_kept_until_the_user_confirms_the_replacement(self):
  page=self.paused()
  for raw in ['{"v":2,"id":"future","jobs":3}','{broken']:
   page.evaluate('x=>localStorage.setItem(x[0],x[1])',[JOBS_KEY,raw])
   self.reload(page)
   self.assertEqual(self.note(page),self.text(page,'jobsUnreadable'))
   self.assertEqual(self.statuses(page),['planned']*10)
   raw_now=lambda:page.evaluate('k=>localStorage.getItem(k)',JOBS_KEY)
   self.answer=False;self.start(page)
   self.assertEqual(self.dialogs[-1],self.text(page,'jobsReplaceConfirm'))
   self.assertEqual((raw_now(),self.statuses(page)[0]),(raw,'planned'))
  self.answer=True;self.start(page)
  self.assertEqual(self.stored(page)['v'],2);self.assertEqual(self.note(page),'')
  self.assertEqual(self.statuses(page)[0],'active')

 def test_storage_failures_are_explained_and_the_batch_keeps_working(self):
  page=self.paused(FAIL_JS);self.plan(page,jobs=3)
  failing=lambda *names:page.evaluate('x=>window.__fail=x',list(names))
  def revisit():
   page.locator('#fp-tab-materials').click();page.locator('#fp-tab-plan').click()
  # Nothing can be written: the batch and its marks live in memory, and the panel says so.
  for names in (['setItem','removeItem'],['getItem','setItem','removeItem']):
   failing(*names);self.start(page)
   self.assertEqual(self.note(page),self.text(page,'jobsSaveFail'))
   self.act(page,0,'done');revisit()
   self.assertEqual(self.statuses(page),['done','active','active'])
   self.assertEqual(self.note(page),self.text(page,'jobsSaveFail'))
   self.context.clock.run_for(1000);self.assertEqual(self.left(page,1),'1d 14h 23m 59s')
   self.close(page)
   self.assertEqual((self.statuses(page),self.note(page)),(['planned']*3,''))
   failing();self.assertIsNone(self.stored(page))
   self.context.clock.pause_at(EPOCH+120+len(names)*60)
  # A mark that cannot be saved stays on screen.
  self.start(page);failing('setItem');self.act(page,1,'cancel');revisit()
  self.assertEqual((self.statuses(page)[1],self.note(page)),('cancelled',self.text(page,'jobsSaveFail')))
  self.assertEqual(self.stored(page)['marks'],{})
  failing();self.act(page,0,'done')
  self.assertEqual((self.stored(page)['marks'],self.note(page)),({'0':'done','1':'cancel'},''))
  # A delete that fails returns to the preview and warns that the batch may come back.
  failing('removeItem');self.close(page);revisit()
  self.assertEqual((self.statuses(page),self.note(page)),(['planned']*3,self.text(page,'jobsClearFail')))
  # The batch is still stored, so starting again adopts it instead of writing over it.
  failing('setItem','removeItem');self.start(page);revisit()
  self.assertEqual((self.statuses(page),self.note(page)),(['done','cancelled','active'],self.text(page,'jobsChanged')))
  self.close(page);revisit()
  self.assertEqual((self.statuses(page),self.note(page)),(['planned']*3,self.text(page,'jobsClearFail')))
  self.reload(page)
  self.assertEqual(self.statuses(page),['done','cancelled','active'])

 def raw(self,page):return page.evaluate('k=>localStorage.getItem(k)',JOBS_KEY)

 def test_a_tab_that_cannot_read_storage_never_writes_or_deletes(self):
  a=self.paused(DEAF_JS+';'+FAIL_JS);self.plan(a,jobs=3);self.start(a)
  b=self.open()
  self.close(b);self.plan(b,jobs=2);self.start(b);other=self.raw(b)
  a.evaluate('window.__fail=["getItem"]')
  self.act(a,0,'done')
  self.assertEqual(self.raw(b),other)
  self.assertEqual((self.statuses(a),self.note(a)),(['done','active','active'],self.text(a,'jobsSaveFail')))
  self.close(a)
  self.assertEqual(self.raw(b),other)
  self.assertEqual((self.statuses(a),self.note(a)),(['planned']*3,self.text(a,'jobsClearFail')))
  self.start(a)
  self.assertEqual(self.raw(b),other)
  self.assertEqual((self.statuses(a),self.note(a)),(['active']*3,self.text(a,'jobsSaveFail')))
  # Once it can read again, the other tab's batch is what this one shows.
  a.evaluate('window.__fail=[]');a.locator('#fp-tab-materials').click();a.locator('#fp-tab-plan').click()
  self.assertEqual(self.statuses(a),['active']*2)

 def test_a_batch_whose_delete_failed_is_adopted_with_the_marks_of_other_tabs(self):
  a=self.paused(DEAF_JS+';'+FAIL_JS);self.plan(a,jobs=3);self.start(a)
  b=self.open()
  a.evaluate('window.__fail=["removeItem"]');self.close(a)
  self.assertEqual((self.statuses(a),self.note(a)),(['planned']*3,self.text(a,'jobsClearFail')))
  self.act(b,0,'done');marked=self.raw(b)
  a.evaluate('window.__fail=[]');self.start(a)
  self.assertEqual(self.raw(b),marked)
  self.assertEqual((self.statuses(a),self.note(a)),(['done','active','active'],self.text(a,'jobsChanged')))

 def test_the_replacement_confirmation_only_covers_the_value_that_was_shown(self):
  page=self.paused(FAIL_JS);other=self.open()
  put=lambda target,value:target.evaluate('x=>localStorage.setItem(x[0],x[1])',[JOBS_KEY,value])
  shown,newer,newest=['{"v":%d,"id":"future"}'%v for v in (2,3,4)]
  put(page,shown);self.reload(page)
  # Another tab stores something else while the dialog is open.
  during=[newer]
  def answer(dialog):
   if during:put(other,during.pop())
   page.mm_answer(dialog)
  page.remove_listener('dialog',page.mm_answer);page.on('dialog',answer)
  self.start(page)
  self.assertEqual(self.raw(page),newer)
  self.assertEqual(self.statuses(page),['planned']*10)
  self.assertEqual(self.note(page),self.text(page,'jobsChanged')+' '+self.text(page,'jobsUnreadable'))
  # Deciding again, now about the newer value, but it cannot be saved: the retry must not widen the permission.
  page.evaluate('window.__fail=["setItem"]');self.start(page)
  self.assertEqual(len(self.dialogs),2)
  self.assertEqual((self.raw(page),self.note(page)),(newer,self.text(page,'jobsSaveFail')))
  put(other,newest);page.evaluate('window.__fail=[]');self.act(page,0,'done')
  self.assertEqual(self.raw(page),newest)
  self.assertEqual((self.statuses(page)[0],self.note(page)),('done',self.text(page,'jobsSaveFail')))
  # The confirmed value itself may still be replaced by the retry.
  self.reload(page)
  page.evaluate('window.__fail=["setItem"]');self.start(page)
  page.evaluate('window.__fail=[]');self.act(page,0,'done')
  self.assertEqual(self.stored(page)['marks'],{'0':'done'})

 def test_closing_never_deletes_a_batch_stored_while_the_dialog_was_open(self):
  page=self.paused();other=self.open();self.plan(page,jobs=3);self.start(page)
  newer=json.dumps({**self.stored(page),'id':'from-another-tab','jobs':2,'split':[2]})
  def answer(dialog):
   other.evaluate('x=>localStorage.setItem(x[0],x[1])',[JOBS_KEY,newer]);page.mm_answer(dialog)
  page.remove_listener('dialog',page.mm_answer);page.on('dialog',answer)
  self.close(page)
  self.assertEqual((self.raw(page),self.statuses(page),self.note(page)),(newer,['active']*2,self.text(page,'jobsChanged')))

 def test_keyboard_focus_survives_ticks_transitions_actions_and_pages(self):
  page=self.paused()
  start=page.locator('[data-jobs-head]');self.plan(page,jobs=2)
  start.focus();page.keyboard.press('Enter')
  self.assertEqual(self.focused(page),[None,'jobsClose'])
  # A plan field keeps its focus and draft while the countdown ticks.
  field=page.locator('[data-state="runs"]');field.focus();page.keyboard.press('Control+A');page.keyboard.type('35')
  self.context.clock.run_for(3000)
  self.assertEqual((self.focused(page)[1],field.input_value()),('state:runs','35'))
  field.fill('200');field.press('Tab')
  # Focus survives a full repaint of Production.
  page.locator('.fp-job[data-job="0"] [data-jobs-cancel]').focus();page.evaluate('ProductionUI.render()')
  self.assertEqual(self.focused(page),['0','jobsCancel'])
  # Cancel disappears when the job becomes ready: focus moves to Finish on the same card.
  self.context.clock.fast_forward(PER_JOB*1000)
  self.assertEqual(self.statuses(page),['ready','ready'])
  self.assertEqual(self.focused(page),['0','jobsDone'])
  page.keyboard.press('Enter')
  self.assertEqual(self.focused(page),['0','job'])
  page.locator('[data-jobs-head]').focus();page.keyboard.press('Enter');self.settle(page)
  self.assertEqual(self.focused(page),[None,'jobsStart'])
  # Pager: at an edge the focus jumps to the other button and the page text is a polite live region.
  self.plan(page,jobs=13)
  label=page.locator('.fp-pager span')
  self.assertEqual((label.inner_text(),label.get_attribute('aria-live')),('Página 1 de 2','polite'))
  next_button=page.locator('[data-jobs-page="next"]');prev_button=page.locator('[data-jobs-page="prev"]')
  self.assertEqual((next_button.get_attribute('aria-label'),prev_button.get_attribute('aria-label')),('Página siguiente','Página anterior'))
  self.assertTrue(prev_button.is_disabled())
  live=label.element_handle()
  next_button.focus();y=page.evaluate('scrollY');page.keyboard.press('Enter')
  self.assertEqual((label.inner_text(),page.locator('.fp-job').count(),self.focused(page)[1]),('Página 2 de 2',2,'jobsPage:prev'))
  self.assertTrue(live.evaluate('e=>e.isConnected'),'the live region is the same node, so it is announced')
  self.assertEqual(page.locator('.fp-job').first.get_attribute('data-job'),'11')
  page.keyboard.press('Enter')
  self.assertEqual((label.inner_text(),page.locator('.fp-job').count(),self.focused(page)[1]),('Página 1 de 2',11,'jobsPage:next'))
  # A shorter plan clamps the page.
  next_button.click();self.plan(page,jobs=3)
  self.assertEqual(page.locator('.fp-job').count(),3);self.assertTrue(page.locator('.fp-pager').is_hidden())

 def test_eleven_cards_keep_both_panels_aligned_and_compact(self):
  page=self.paused();self.plan(page,jobs=13);self.start(page)
  info=page.evaluate('''()=>{
   const grid=document.querySelector('#fp-plan .fp-grid'),jobs=grid.querySelector('.fp-jobs'),list=jobs.querySelector('.fp-jobs-list');
   const heights=()=>[...grid.children].map(x=>x.getBoundingClientRect().height);
   const after={grid:grid.getBoundingClientRect().height,panels:heights(),cards:[...jobs.querySelectorAll('.fp-job')].map(x=>x.getBoundingClientRect().height),
    scroll:[list.scrollHeight-list.clientHeight,getComputedStyle(list).overflowY],
    pager:jobs.querySelector('.fp-pager').getBoundingClientRect().bottom<=grid.children[1].getBoundingClientRect().bottom};
   jobs.style.display='none';after.base=grid.getBoundingClientRect().height;jobs.style.display='';
   return after;}''')
  self.assertEqual(len(info['cards']),11)
  self.assertLessEqual(max(info['cards']),48,info)
  self.assertAlmostEqual(info['panels'][0],info['panels'][1],delta=1)
  self.assertLess(info['grid'],info['base']+640,info)
  self.assertEqual(info['scroll'],[0,'visible']);self.assertTrue(info['pager'])

 def jobs_state(self,page,name):
  page.evaluate('k=>localStorage.removeItem(k)',JOBS_KEY)
  if name=='unreadable':page.evaluate('k=>localStorage.setItem(k,\'{"v":2}\')',JOBS_KEY)
  # Every status at once on one page needs the v:1 pool of 3 slots: a v:2 character runs its first 11 together.
  if name=='active':self.seed_v1(page,11,3)
  self.reload(page)
  self.plan(page,fuel=4051)
  if name=='invalid':self.plan(page,jobs=0)
  if name=='pending':self.plan(page,facility='raitaru',rigM=1,security=None)
  if name in ('active','second'):
   if name=='second':self.plan(page,jobs=13);self.start(page)
   self.context.clock.fast_forward((PER_JOB+60)*1000)
   if name=='active':
    self.act(page,3,'done');self.act(page,6,'cancel')
    self.assertEqual(set(self.statuses(page)),{'ready','active','queued','done','cancelled'})
   else:page.locator('[data-jobs-page="next"]').click()

 def test_narrow_job_clock_stacks_like_desktop(self):
  page=self.paused();self.jobs_state(page,'active')
  read='''es=>es.map(e=>{
   const box=s=>e.querySelector(s).getBoundingClientRect();
   return {card:e.getBoundingClientRect(),clock:box('.fp-job-clock'),time:box('.fp-job-time'),state:box('.fp-job-state'),actions:box('.fp-job-actions')};})'''
  # Production speaks in its section blue (no status colours); compared against the token resolved on the same element.
  clay='''e=>{const probe=document.createElement('i');probe.style.color='var(--prod-blue-text)';e.append(probe);
   const expected=getComputedStyle(probe).color;probe.remove();return [getComputedStyle(e).color,expected];}'''
  for lang in ['es','en']:
   page.evaluate('setLang',lang)
   for width in [1440,630,390]:
    page.set_viewport_size({'width':width,'height':1100})
    for light in [False,True]:
     page.evaluate('light=>document.documentElement.classList.toggle("light",light)',light)
     for status in ['active','queued','ready']:
      label=(lang,width,light,status)
      cards=page.locator(f'.fp-job[data-status={status}]').evaluate_all(read)
      self.assertTrue(cards,label)
      for c in cards:
       self.assertGreaterEqual(c['state']['top'],c['time']['bottom']-.5,label)
       for line in ('time','state'):
        self.assertAlmostEqual(c[line]['right'],c['clock']['right'],delta=1,msg=str((label,line)))
       if width<1440:
        self.assertGreaterEqual(c['actions']['top'],c['clock']['bottom']-.5,label)
        self.assertLessEqual(c['actions']['right'],c['card']['right']+.5,label)
        self.assertLessEqual(c['card']['height'],84,label)
     if width==630:
      state=page.locator('.fp-job[data-status=active] .fp-job-state').first
      colour,expected=state.evaluate(clay)
      self.assertEqual(colour,expected,(lang,light))
      self.assertGreaterEqual(state.evaluate(CONTRAST_JS),4.5,(lang,light))

 def test_visual_matrix_of_the_job_panel(self):
  page=self.paused()
  cards={'preview':10,'invalid':0,'pending':0,'active':11,'second':2,'unreadable':10}
  for state,count in cards.items():
   self.jobs_state(page,state)
   for lang in ['es','en']:
    page.evaluate('setLang',lang)
    for width in [1440,980,630,390]:
     page.set_viewport_size({'width':width,'height':1100})
     for profile in [False,True]:
      geometry=[]
      for light in [False,True]:
       label=(state,lang,width,profile,light)
       page.evaluate('x=>{document.documentElement.classList.toggle("light",x.light);document.querySelector("#fp-industry-profile").open=x.profile}',{'light':light,'profile':profile})
       self.assertTrue(page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),label)
       self.assertEqual(page.locator('.fp-job').count(),count,label)
       self.assertTrue(page.evaluate('''()=>{const box=document.querySelector('.fp-jobs'),o=box.getBoundingClientRect();
        return [...box.querySelectorAll('*')].filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect();return r.left>=o.left-.5&&r.right<=o.right+.5;});}'''),(label,'overflow inside the panel'))
       heights=page.locator('.fp-job').evaluate_all('es=>es.map(e=>e.getBoundingClientRect().height)')
       self.assertTrue(all(h<=(48 if width>=1440 else 84) for h in heights),(label,heights))
       if state in ('invalid','pending'):
        self.assertEqual(page.locator('.fp-jobs-empty').inner_text(),self.text(page,'jobsEmpty'),label)
        self.assertTrue(page.locator('[data-jobs-start]').is_disabled(),label)
       if state=='unreadable':self.assertEqual(self.note(page),self.text(page,'jobsUnreadable'),label)
       if count:
        self.assertEqual(page.locator('.fp-job-name').first.evaluate('e=>[e.textContent,getComputedStyle(e).textOverflow]'),['Nitrogen Fuel Block Blueprint','ellipsis'],label)
       geometry.append(page.evaluate(JOBS_GEOM_JS))
       if state=='active':
        for status in ['cancelled','done','ready']:
         ratio=page.locator(f'.fp-job[data-status={status}] .fp-job-state').first.evaluate(CONTRAST_JS)
         self.assertGreaterEqual(ratio,4.5,(label,status))
       if state in ('active','second') and width==1440 and lang=='es' and not profile:
        page.screenshot(path=str(JOBS_OUT/f'jobs-{"e4" if state=="active" else "e5"}-es-1440-{"light" if light else "dark"}-r1.png'),full_page=True)
       elif width in (1440,390) and lang=='es' and not profile:
        page.locator('.fp-jobs').screenshot(path=str(JOBS_OUT/f'panel-{state}-es-{width}-{"light" if light else "dark"}-r1.png'))
      self.assertEqual(geometry[0],geometry[1],(state,lang,width,profile,'theme geometry'))
    # The legacy DOM translator must not rewrite the keyed copy.
    running=state in ('active','second')
    self.assertEqual(page.locator('#fp-jobs-title').text_content(),('Lote en curso' if running else 'Trabajos') if lang=='es' else ('Batch in progress' if running else 'Jobs'))
    self.assertEqual(page.locator('.fp-jobs>.fp-note').text_content(),self.text(page,'jobsNote'))
