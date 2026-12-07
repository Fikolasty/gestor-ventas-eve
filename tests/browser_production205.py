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
LOTE_BASE={'BPO-1440':[603,[[0,603,0],[0,190,1],[206,190,1],[412,190,1],[0,190,2],[206,190,2],[412,190,2],[0,603,3]]],
 'BPO-390':[313,[[0,313,0],[0,148,1],[164,148,1],[0,148,2],[164,148,2],[0,148,3],[164,148,3],[0,313,4]]],
 'BPC-1440':[603,[[0,603,0],[0,190,1],[206,190,1],[412,190,1],[0,190,2],[206,190,2],[412,190,2],[0,603,3],[0,603,4]]],
 'BPC-390':[313,[[0,313,0],[0,148,1],[164,148,1],[0,148,2],[164,148,2],[0,148,3],[164,148,3],[0,313,4],[0,313,5]]]}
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
 def show(self):self.p.locator('#mmTabProduction').click()
 def fixture(self):
  self.p.evaluate('''()=>{const s=ProductionUI.state;s.install=100;s.industry=1;
   FUEL_RECIPES.flatMap(f=>[f,...f.materials]).forEach(t=>{S.api[t.name.toLowerCase()]={id:t.id,topBuy:10,topSell:20,queriedAt:1700000000000};});ProductionUI.render();}''')
 def test_native_market_system_and_navigation(self):
  self.show();self.p.locator('#fp-tab-plan').press('End');self.assertTrue(self.p.locator('#fp-result').is_visible())
  self.p.locator('#fp-tab-result').press('Home');self.assertTrue(self.p.locator('#fp-plan').is_visible())
  self.p.locator('#fp-tab-materials').click();self.p.locator('[data-production-refresh]').click();self.p.wait_for_function('()=>!document.querySelector("[data-production-refresh]").disabled')
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().purchases>0'),True)
  self.p.locator('#fp-tab-plan').click()
  self.p.locator('#fp-plan details').evaluate('(e)=>e.open=true')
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
  self.assertEqual(self.p.locator('.fp-result-metrics .fp-pending').count(),0)
  self.assertEqual(self.p.locator('.fp-profit-card .fp-pending').count(),0)
 def test_composition_and_editing(self):
  self.show();self.fixture()
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [1440,980,630,390]:
    self.p.set_viewport_size({'width':width,'height':1100})
    for tab in ['plan','materials','result']:
     geometry=[]
     for light in [False,True]:
      self.p.evaluate('x=>{document.documentElement.classList.toggle("light",x.light);ProductionUI.setTab(x.tab)}',{'tab':tab,'light':light})
      self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(lang,width,tab,light))
      if tab=='materials':
       self.assertTrue(self.p.locator('.fp-material-table').evaluate('''table=>{
        const cells=[...table.querySelector('.fp-material-row').cells].slice(4);
        return [...table.tHead.rows[1].cells].every((header,i)=>{
         const start=e=>e.getBoundingClientRect().left+parseFloat(getComputedStyle(e).paddingLeft);
         return Math.abs(start(header)-start(cells[i]))<1;
        });
       }'''),(lang,width,light))
       if width>=980:
        self.assertTrue(self.p.locator('.fp-table-scroll').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(lang,width,light))
       if width==980:
        root=self.p.locator('#production')
        for font in ['Arial','Verdana']:
         root.evaluate('(el,font)=>el.style.setProperty("--f-ui",font+", sans-serif")',font)
         dimensions=self.p.locator('.fp-table-scroll').evaluate('e=>[e.scrollWidth,e.clientWidth]')
         self.assertLessEqual(dimensions[0],dimensions[1]+1,(lang,width,light,font,dimensions))
        root.evaluate('el=>el.style.removeProperty("--f-ui")')
      geometry.append(self.p.locator('#production').evaluate('e=>[...e.querySelectorAll("input,select,button,.panel")].filter(x=>x.getBoundingClientRect().width).map(x=>{const r=x.getBoundingClientRect();return[r.x,r.y,r.width,r.height]})'))
      if width==1440 and lang=='es':self.p.screenshot(path=str(OUT/f'{tab}-es-1440-{"light" if light else "dark"}.png'),full_page=True)
      if tab=='result':
       breakdown=self.p.locator('#fp-cost-breakdown')
       help_panel=self.p.locator('#fp-cost-help')
       sale=self.p.locator('#fp-sale-analysis')
       breakdown.evaluate('e=>e.open=true')
       if width==1440 and lang=='es':
        self.p.locator('#fp-result').screenshot(path=str(OUT/f'breakdown-es-1440-{"light" if light else "dark"}.png'))
       help_panel.evaluate('e=>e.open=true');sale.evaluate('e=>e.open=true')
       self.assertTrue(self.p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(lang,width,light))
       for panel in [breakdown,help_panel,sale]:panel.evaluate('e=>e.open=false')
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
  self.p.locator('#fp-tab-result').click()
  self.p.locator('[data-state="acquire"]').click();option=self.p.locator('[data-state="acquire"] option').nth(1)
  self.assertTrue(option.evaluate('(e)=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e}'))
  option.click();self.assertEqual(self.p.evaluate('ProductionUI.state.acquire'),'buy')
  self.p.locator('#fp-back-materials').click()
  self.p.evaluate('()=>{window.__copied="";Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async v=>{window.__copied=v}}});}')
  self.p.locator('[data-id="44"].fp-material .fp-material-row td:nth-child(4) button.copy').click()
  self.assertEqual(self.p.evaluate('window.__copied'),'200')
  self.p.evaluate('()=>ProductionUI.setTab("plan")')
  self.p.locator('.fp-overview .fp-value[data-copy="38.4"] button.copy').click()
  self.assertEqual(self.p.evaluate('window.__copied'),'38.4')
  self.p.locator('[data-state="facility"]').select_option('azbel')
  self.p.locator('#fp-plan details').evaluate('(e)=>e.open=true')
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
   Object.assign(s,{jobs:1,runs:1,me:0,outbound:50,fuelPrice:1000});
   s.owned=Object.fromEntries(recipe.materials.map(r=>[r.id,r.quantity]));
   s.owned[44]=2;
   ProductionUI.setTab('result');}''')
  order=self.p.locator('[data-sale-mode="order"]')
  instant=self.p.locator('[data-sale-mode="instant"]')
  self.assertEqual(order.locator('.fp-sale-quote [data-value]').get_attribute('data-value'),'500')
  self.assertEqual(instant.locator('.fp-sale-quote [data-value]').get_attribute('data-value'),'200')
  self.assertAlmostEqual(float(order.locator('.fp-profit-value .pos').get_attribute('data-value')),8201)
  self.assertAlmostEqual(float(instant.locator('.fp-profit-value .neg').get_attribute('data-value')),-2299)
  for light in [False,True]:
   self.p.evaluate('(light)=>document.documentElement.classList.toggle("light",light)',light)
   self.p.locator('#fp-result').screenshot(path=str(OUT/f'profit-es-1440-{"light" if light else "dark"}.png'))
  self.p.locator('[data-state="acquire"]').select_option('buy')
  self.assertAlmostEqual(float(order.locator('.fp-profit-value .pos').get_attribute('data-value')),8220.4)
  self.p.evaluate('()=>{S.api["helium fuel block"].topBuy=null;ProductionUI.render()}')
  self.assertEqual(instant.locator('.fp-profit-value .fp-pending').count(),1)
  self.assertAlmostEqual(float(order.locator('.fp-profit-value .pos').get_attribute('data-value')),8220.4)

 def test_purchase_modes_reconcile_and_missing_buy_stays_independent(self):
  self.show();self.fixture()
  self.p.evaluate('''()=>{const s=ProductionUI.state;
   Object.assign(s,{jobs:1,runs:1,me:0,shipping:12,outbound:50,included:{44:true},acquire:'discount'});
   C.broker=.03;
   s.owned=Object.fromEntries(FUEL_RECIPES.find(f=>f.id===s.fuel).materials.map(r=>[r.id,r.quantity]));
   s.owned[44]=2;
   ProductionUI.setTab('materials');}''')
  amounts=lambda locator: [float(v) for v in self.p.locator(locator).evaluate_all('items=>items.map(x=>x.dataset.value)')]
  self.assertEqual(amounts('.fp-budget .fp-money'),[20.6,40])
  row=self.p.locator('.fp-material[data-id="44"] .fp-material-row')
  self.assertEqual(row.locator('td').count(),8)
  self.assertEqual(row.locator('td').nth(5).inner_text(),'10')
  self.assertEqual(row.locator('td').nth(7).inner_text(),'20')
  self.p.locator('#fp-tab-result').click()
  self.assertTrue(self.p.locator('#fp-tab-result').evaluate('e=>e===document.activeElement'))
  self.assertEqual(amounts('.fp-result-metrics .fp-money'),[-132.6/40,-152/40])
  self.assertFalse(self.p.locator('#fp-cost-breakdown').evaluate('e=>e.open'))
  self.p.locator('#fp-cost-breakdown>summary').press('Enter')
  self.assertEqual(amounts('.fp-cost-total .fp-money')[:2],[-132.6,-152])
  help_text=self.p.locator('#fp-cost-help p')
  self.assertFalse(help_text.is_visible())
  self.p.locator('#fp-cost-help>summary').press('Space')
  self.assertTrue(help_text.is_visible())
  self.p.evaluate('()=>{S.api["enriched uranium"].topBuy=null;ProductionUI.render()}')
  self.assertTrue(help_text.is_visible())
  self.assertEqual(self.p.locator('.fp-result-metrics .fp-pending').count(),1)
  self.assertEqual(amounts('.fp-result-metrics .fp-money'),[-152/40])
  self.assertEqual(self.p.locator('.fp-cost-total').last.locator('td').all_inner_texts(),['—','—'])
  self.p.locator('#fp-back-materials').click()
  self.assertTrue(self.p.locator('#fp-tab-materials').evaluate('e=>e===document.activeElement'))
  self.assertEqual(self.p.locator('.fp-budget .fp-pending').count(),1)
  self.assertEqual(amounts('.fp-budget .fp-money'),[40])
  self.p.evaluate('()=>{Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async v=>{window.__copied=v}}});}')
  self.p.locator('.fp-budget .fp-money button').click()
  self.assertEqual(self.p.evaluate('window.__copied'),'40')
  self.p.evaluate('()=>{ProductionUI.state.manual[44]=15;ProductionUI.render()}')
  order,instant=amounts('.fp-budget .fp-money')
  self.assertAlmostEqual(order,30.9);self.assertEqual(instant,30)
  self.p.evaluate('()=>{ProductionUI.state.outbound=-1;ProductionUI.render()}')
  self.assertEqual(row.locator('td').count(),8)
  self.assertFalse(self.p.evaluate('ProductionUI.calculate().valid'))
  self.p.evaluate('()=>{ProductionUI.state.included={};ProductionUI.setTab("result")}')
  self.assertEqual(self.p.locator('.fp-result-metrics .fp-pending').count(),2)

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
     self.p.evaluate('()=>ProductionUI.setTab("plan")');self.p.locator('#fp-plan details').evaluate('(e)=>e.open=true')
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
  self.assertFalse(self.p.locator('#fp-plan details').evaluate('(e)=>e.open'))
  for lang in ['es','en']:
   self.p.evaluate('setLang',lang)
   for width in [1440,980,630,390]:
    self.p.set_viewport_size({'width':width,'height':1100})
    for light in [False,True]:
     self.p.evaluate('(light)=>{document.documentElement.classList.toggle("light",light);ProductionUI.setTab("plan")}',light)
     profile=self.p.locator('#fp-plan details');profile.locator('summary').click()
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
  self.assertEqual(self.p.locator('.fp-material[data-id="44"] .fp-material-row td').nth(1).inner_text(),'—')
  self.assertEqual(self.p.locator('.fp-material[data-id="44"] .fp-material-row td').nth(3).inner_text(),'—')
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
  captions=self.p.locator('#fp-result .fp-result-metrics p').all_inner_texts()
  self.assertEqual(captions.count(expected),2,captions)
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
  self.assertEqual(self.p.locator('#fp-result .fp-result-metrics .fp-pending').count(),2)
 def test_out_of_order_system_responses(self):
  self.show();self.fixture();self.wait_system(30000142,'high')
  self.p.evaluate('()=>{Object.assign(ProductionUI.state,{facility:"raitaru",rigM:2,rigT:0});ProductionUI.render()}')
  self.hold.add(30001234)
  self.set_pref('HY-RWO');self.p.evaluate('()=>ProductionUI.setTab("materials")')
  self.p.wait_for_function('()=>ProductionUI.state.systemId===30001234')
  self.assertIsNone(self.p.evaluate('ProductionUI.state.security'))
  self.assertEqual(self.p.evaluate('ProductionUI.calculate().pending'),'system')
  self.assertEqual(self.p.locator('.fp-material[data-id="44"] .fp-material-row td').nth(1).inner_text(),'—','pending: dash, never a x1 value')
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
