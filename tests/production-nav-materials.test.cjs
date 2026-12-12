// FB-NAV-MAT-01 / MANUF-MENU-01: global «Manufactura» disclosure menu and the vertical Materials layout.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const {productionMaterialStatus}=vm.runInNewContext(read('src/js/ui/format.js')+'\n({productionMaterialStatus})');
const messages=JSON.parse(read('src/i18n/ui.json'));
const production=read('src/js/ui/production.js');
const shell=read('src/shell.html');

const row=(required,owned,missing)=>({required,owned,missing});

test('material status follows what is owned and what is missing',()=>{
  assert.equal(productionMaterialStatus(row(100,100,0),false),'complete');
  assert.equal(productionMaterialStatus(row(100,10,90),false),'partial');
  assert.equal(productionMaterialStatus(row(75060,909,74151),false),'most');
  assert.equal(productionMaterialStatus(row(100,0,100),false),'none');
});
test('uncertain or missing data is unknown, wins over every other rule and never throws',()=>{
  for(const known of [row(100,100,0),row(100,10,90),row(100,0,100)])assert.equal(productionMaterialStatus(known,true),'unknown');
  for(const bad of [row(null,5,0),row(100,NaN,90),row(100,5,null),row(NaN,5,5),{},null,undefined])
    assert.equal(productionMaterialStatus(bad,false),'unknown',JSON.stringify(bad));
});

const COPY={
  'production.menuLabel':[],'production.menuFuelBlocks':[],'production.menuComponents':[],'production.menuPlanetary':[],'production.menuReactions':[],'production.menuInventions':[],
  'production.materialsHeading':[],'production.toBuyOrder':[],'production.needed':[],'production.have':[],'production.lack':[],
  'production.lackIsk':['{amount}'],'production.eachUnit':['{price}'],'production.haveShare':['{pct}'],'production.rootKind':['{me}','{te}'],
  'production.produced':[],'production.perJobShort':[],'production.namePending':[],
  'production.statusComplete':[],'production.statusPartial':[],'production.statusMost':[],'production.statusNone':[],
};
test('new copy exists in ES and EN, in normal case, with its placeholders',()=>{
  for(const [key,placeholders] of Object.entries(COPY)){
    for(const locale of ['es','en']){
      const text=messages[key]?.[locale];
      assert.ok(text,`${key}.${locale}`);
      assert.deepEqual((text.match(/\b[A-ZÁÉÍÓÚÑ]{3,}\b/g)||[]).filter(word=>word!=='ISK'),[],`${key}.${locale} shouts`);
      assert.doesNotMatch(text,/[Íí]tems?\b/u,`${key}.${locale}`);
      assert.deepEqual(text.match(/\{\w+\}/g)||[],placeholders,`${key}.${locale}`);
    }
  }
});
// CAMBIO-2: Production labels and buttons are short and capitalize each word.
test('the two reused labels are short and in Title Case',()=>{
  assert.deepEqual(messages['production.update'],{es:'Actualizar Precios',en:'Update Prices'});
  assert.deepEqual(messages['production.compareOptions'],{es:'Envío Materiales',en:'Materials Shipping'});
});

const block=(from,to)=>{const a=production.indexOf(from),b=production.indexOf(to,a);assert.ok(a>=0&&b>a,from);return production.slice(a,b);};
// FB-CHECKLIST-01 removed renderManufacturing: the Materials block now ends where Result's model starts.
const materials=()=>block('function renderMaterialSources','function resultModel');

test('Materials is a card layout, not a table',()=>{
  assert.ok(!production.includes('fp-material-table'));
  assert.ok(!production.includes('fp-table-scroll'));
  for(const cell of ['required','owned','missing','cost'])assert.ok(materials().includes(`data-cell="${cell}"`),cell);
});
test('the icon stays before and outside the detail toggle',()=>{
  const html=materials();
  const wrap=html.indexOf('<span class="mm-type-label">'),icon=html.indexOf('typeIconHtml(r.id)'),button=html.indexOf('<button type="button" class="fp-material-toggle"');
  assert.ok(wrap>0&&wrap<icon&&icon<button);
  assert.ok(!html.slice(button,html.indexOf('</button>',button)).includes('typeIconHtml'));
});
test('the header total and the per card figures keep the pending guards',()=>{
  const html=materials();
  assert.match(html,/estimate\.priceComplete\?money\(estimate\.purchases\):pending\(\)/);
  assert.match(html,/stockUncertain\(r\.id\)&&r\.missing/);
  assert.match(html,/data-cell="missing"[\s\S]{0,200}uncertain\?'—'/);
  assert.match(html,/data-cell="cost"[\s\S]{0,200}uncertain\?'—'/);
});
test('Materials keeps the structures authorization and the price notice',()=>{
  assert.ok(materials().includes('data-import-structures'));
  assert.ok(materials().includes('priceNotice'));
});
test('authorize/retry sits in the header, left of Update prices, and still submits the source form',()=>{
  const sources=block('function renderMaterialSources','function inventorySources');
  assert.doesNotMatch(sources,/data-import-fetch/);
  assert.match(sources,/<form class="fp-import-system-form" id="fp-import-form" data-import-form>/);
  const html=block('function renderMaterials(','function resultModel');
  const fetch=html.indexOf('<button type="submit" form="fp-import-form" class="ghost" data-import-fetch');
  assert.ok(fetch>html.indexOf('class="fp-head-buttons"')&&fetch<html.indexOf('data-production-refresh'));
  assert.match(html,/!pilot\?\.assets\|\|importError==='inventoryFailed'\?/);
});

test('the Production tab is a disclosure trigger, not an ARIA menu button',()=>{
  const trigger=shell.match(/<button[^>]*id="mmTabProduction"[^>]*>/)?.[0]??'';
  assert.match(trigger,/role="tab"/);
  assert.match(trigger,/aria-controls="production mmProductionMenu"/);
  assert.match(trigger,/aria-expanded="false"/);
  assert.doesNotMatch(trigger,/aria-haspopup/);
  assert.match(shell,/class="mm-prod-chevron" aria-hidden="true">⌄</);
});
test('the menu lists Fuel Blocks (active) and four disabled products, outside the tablist',()=>{
  const start=shell.indexOf('<div id="mmProductionMenu"');
  assert.ok(start>shell.indexOf('id="mmTabProduction"'));
  const menu=shell.slice(start,shell.indexOf('</div>',start));
  assert.match(menu,/role="group"/);
  assert.match(menu,/\shidden[\s>]/);
  const buttons=[...menu.matchAll(/<button\b[^>]*data-production-product="([\w-]+)"[^>]*>/g)];
  assert.deepEqual(buttons.map(m=>m[1]),['fuel-blocks','components','planetary','reactions','inventions']);
  for(const [tag,id] of buttons)assert.equal(/\sdisabled[\s>]/.test(tag),id!=='fuel-blocks',id);
  assert.match(menu,/<button type="button" data-production-product="fuel-blocks"/);
  assert.doesNotMatch(menu,/<small|menuSoon|blueprints|Próximamente/i);
  assert.doesNotMatch(menu,/data-mm-module|role="menu|role="menuitem/);
  assert.match(read('src/js/app/refresh.js'),/headerMain\.append\(\$\('navHome'\),group\);\s*headerMain\.append\(\$\('mmProductionMenu'\)\)/);
});
test('the section is «Manufactura» / «Manufacturing» and its big title is «Fuel Blocks»',()=>{
  assert.deepEqual(messages['module.production'],{es:'Manufactura',en:'Manufacturing'});
  assert.deepEqual(messages['production.title'],{es:'Fuel Blocks',en:'Fuel Blocks'});
  assert.deepEqual(messages['production.menuLabel'],{es:'Productos de Manufactura',en:'Manufacturing products'});
  assert.match(shell,/data-i18n="module\.production">Manufactura</);
  assert.match(shell,/aria-label="Productos de Manufactura"/);
  for(const key of ['production.menuFuelBlocks','production.menuComponents','production.menuPlanetary','production.menuReactions','production.menuInventions','production.menuLabel'])
    for(const locale of ['es','en'])assert.doesNotMatch(messages[key][locale],/Hielo|Ice/i,`${key}.${locale}`);
  assert.deepEqual(messages['production.menuPlanetary'],{es:'Planetary',en:'Planetary'});
});
