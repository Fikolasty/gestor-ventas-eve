// FB-NAV-MAT-01 / MANUF-MENU-01: global «Manufactura» button, MANUF-SIDE-01 side menu and the vertical Materials layout.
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
  'production.menuLabel':[],'production.menuFuelBlocks':[],'production.menuComponents':[],'production.menuPlanetary':[],'production.menuReactions':[],'production.menuInventions':[],'production.menuBlueprints':[],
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

test('the Production tab is a plain button like Sales, Jita and Guides: no chevron, no disclosure',()=>{
  const trigger=shell.match(/<button[^>]*id="mmTabProduction"[^>]*>/)?.[0]??'';
  assert.match(trigger,/role="tab"/);
  assert.match(trigger,/aria-controls="production"/);
  assert.doesNotMatch(trigger,/aria-expanded|aria-haspopup|mmProductionMenu/);
  assert.doesNotMatch(shell,/mm-prod-chevron/);
  const tab=shell.slice(shell.indexOf('id="mmTabProduction"'),shell.indexOf('</button>',shell.indexOf('id="mmTabProduction"')));
  assert.match(tab,/data-i18n="module\.production">Manufactura</);
});
const PRODUCTS=['fuel-blocks','components','planetary','reactions','inventions','blueprints'];
const KEYS=['production.menuFuelBlocks','production.menuComponents','production.menuPlanetary','production.menuReactions','production.menuInventions','production.menuBlueprints'];
const sideMenu=()=>{
  const start=shell.indexOf('<nav id="mmProductionMenu"');
  assert.ok(start>0,'nav#mmProductionMenu');
  return shell.slice(start,shell.indexOf('</nav>',start));
};
test('the side menu sits in .mm-mfg right before #production, outside the header and the tablist',()=>{
  const wrap=shell.indexOf('<div class="mm-mfg">'),nav=shell.indexOf('<nav id="mmProductionMenu"'),section=shell.indexOf('<section id="production"');
  assert.ok(wrap>0&&wrap<nav&&nav<section,'order wrapper, nav, section');
  const tabs=shell.indexOf('id="mmTabs"');assert.ok(tabs>0&&nav>shell.indexOf('</nav>',tabs),'outside the top tab bar');
  assert.ok(section<shell.indexOf('<main id="salesBody">'));
  assert.ok(shell.indexOf('</section>',section)<shell.indexOf('</div>',section),'section closes inside the wrapper');
  assert.match(shell,/<nav id="mmProductionMenu" class="mm-mfg-nav" aria-label="Productos de Manufactura" data-i18n-aria-label="production\.menuLabel">/);
});
test('the side menu lists six products in order: Fuel Blocks active, five disabled and dimmed',()=>{
  const menu=sideMenu();
  const buttons=[...menu.matchAll(/<button\b[^>]*data-production-product="([\w-]+)"[^>]*>/g)];
  assert.deepEqual(buttons.map(m=>m[1]),PRODUCTS);
  for(const [tag,id] of buttons){
    assert.equal(/\sdisabled[\s>]/.test(tag),id!=='fuel-blocks',id);
    assert.equal(/aria-disabled="true"/.test(tag),id!=='fuel-blocks',id);
    assert.equal(/aria-current="page"/.test(tag),id==='fuel-blocks',id);
  }
  assert.deepEqual([...menu.matchAll(/data-i18n="(production\.menu\w+)"/g)].map(m=>m[1]),KEYS);
  assert.doesNotMatch(menu,/<small|menuSoon|Próximamente|Coming soon|mm-prod-check|✔|role="menu|role="group|data-mm-module/i);
});
test('the compact select repeats the same six products, only Fuel Blocks enabled',()=>{
  const start=shell.indexOf('<select id="mmProductionSelect"');
  assert.ok(start>shell.indexOf('<nav id="mmProductionMenu"'));
  const select=shell.slice(start,shell.indexOf('</select>',start));
  assert.match(select,/class="mm-mfg-select"/);
  assert.match(select,/data-i18n-aria-label="production\.menuLabel"/);
  const options=[...select.matchAll(/<option\b([^>]*)data-i18n="(production\.menu\w+)"[^>]*>|<option\b([^>]*)>/g)];
  assert.deepEqual([...select.matchAll(/data-i18n="(production\.menu\w+)"/g)].map(m=>m[1]),KEYS);
  const tags=[...select.matchAll(/<option\b[^>]*>/g)].map(m=>m[0]);
  assert.equal(tags.length,6);
  tags.forEach((tag,i)=>assert.equal(/\sdisabled[\s>]/.test(tag),i!==0,tag));
  assert.match(tags[0],/value="fuel-blocks"/);
  assert.ok(options.length>=6);
});
test('Blueprints exists in ES and EN and the menu copy keeps its case rules',()=>{
  assert.deepEqual(messages['production.menuBlueprints'],{es:'Blueprints',en:'Blueprints'});
  assert.match(read('src/styles/95-production.css'),/body:not\(\[data-mm-view=production\]\)\s*\.mm-mfg\{display:none\}/);
  assert.match(read('src/styles/95-production.css'),/@media\(max-width:1099px\)\{[^]*\.mm-mfg-nav\{display:none\}[^]*\.mm-mfg-select\{display:block/);
});
test('the old floating menu is gone: no JS to open, position or sync it, and refresh.js does not move it',()=>{
  const settings=read('src/js/ui/settings.js'),refresh=read('src/js/app/refresh.js');
  assert.doesNotMatch(refresh,/mmProductionMenu/);
  assert.doesNotMatch(settings,/setProductionMenu|syncProductionMenu|mm-prod-check/);
  assert.doesNotMatch(read('src/styles/50-navigation.css'),/mm-prod-menu|mm-prod-chevron/);
  assert.doesNotMatch(read('src/styles/themes/light-components.css'),/mm-prod-menu/);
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
