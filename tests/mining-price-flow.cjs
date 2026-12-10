// Regression: mining materials are quoted before fits and ESI failures are visible.
// Run with: node tests/mining-price-flow.cjs
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/mining.js','utf8');
new Function(source);
function segment(start,end){
  const first=source.indexOf(start),last=source.indexOf(end,first);
  assert(first>=0&&last>first,'Missing source boundary '+start);
  return source.slice(first,last);
}
const need=segment('  function needPrices(){','  function drawCharts(){');
const state={mat:'moon',cmp:true,iceLoc:'jita',imp:0,dmat:'gas',item:{moon:'Monazite',ice:'Clear Icicle',gas:'Golden Cytoserocin'}};
// OQ-027: iceProducts real (no un sustituto). Antes no existía y needPrices lanzaba ReferenceError con
// iceLoc=refine. Se evalúan REFINE (src/refine.js), resolveOre (refining.js), ICE_PROD_ID e iceProducts.
const refining=fs.readFileSync('src/js/domain/refining.js','utf8');
const resolveOreSource=refining.slice(refining.indexOf('const REFINE_LC='),refining.indexOf('const skLv='));
assert(resolveOreSource.includes('function resolveOre('),'resolveOre segment');
const iceProductSource=segment('  const ICE_PROD_ID=','  function paintRefineryStatus(){');
// Editorial navigation replaced S.view with the mounted guide view; run the
// actual toolsOpen predicate from production rather than duplicating its logic.
const root={dataset:{guideView:'compare'}};
const tools={open:false};
const toolScope=segment('  const toolsOpen=()=>','  let plexLoading=');
const mats={moon:{id:45511,cid:62507},ice:{id:16262,cid:28434},gas:{id:30370,cid:30370}};
const calls=[],paintCalls=[],skillsCalls=[],prices={};
const ctx={
  S:state, PRICE:prices,MINE:{impl:{moon:[9],ice:[10],gas:[11]},attrImpl:{'3':[12]}},
  matPriceId:m=>state.cmp?mats[m].cid:mats[m].id,
  shipFitIds:()=>[22544,17482],planFit:m=>({items:[[m==='moon'?95:96,2]]}),
  matItem:m=>({n:state.item[m]}),loadMany:(ids,done)=>{calls.push(ids);done(null)},
  paint:()=>paintCalls.push(1),loadSkillBooks:()=>skillsCalls.push(1),
  PLEX:{at:Date.now()},bulkBusy:0,root,$q:selector=>{
    assert.equal(selector,'.mn-comparison-tools');
    return tools;
  }
};
const needPrices=vm.runInNewContext(fs.readFileSync('src/refine.js','utf8')+'\n'+resolveOreSource+'\n'+
  iceProductSource+'\n'+toolScope+'\nlet plexLoading=false;\n'+need+'\nneedPrices;',ctx);
function check(view,mat,cmp,iceLoc,expected,toolsOpen=false){
  root.dataset.guideView=view;
  tools.open=toolsOpen;
  Object.assign(state,{mat,cmp,iceLoc,dmat:'gas',imp:0});
  needPrices();const ids=calls.at(-1);
  assert.equal(ids[0],expected,'Priority: selected item '+view+'/'+mat+'/'+cmp);
  assert.equal(new Set(ids).size,ids.length,'Deduplicate price queries');
  return ids;
}
let ids=check('compare','moon',true,'jita',62507);
assert(ids.includes(22544)&&ids.includes(17482),'Loading the mineral must not drop ship and fit');
assert.equal(skillsCalls.length,1,'Mining training gets skillbook prices');
assert(!ids.includes(22615)&&!ids.includes(22623),'Closed comparison tools must not fetch maximum-fit upgrades');
ids=check('scenario','moon',false,'jita',45511);
ids=check('scenario','ice',true,'refine',28434);
assert(ids.includes(16272)&&ids.includes(16274),'Ice refine requires isotope/product market prices');
for(const id of [16272,16273,16274,16275])assert(ids.includes(id),'Clear Icicle product '+id);
assert(!ids.includes(17887)&&!ids.includes(17888)&&!ids.includes(17889),'Only the valuation ice products');
state.item.ice='Krystallos';
ids=check('scenario','ice',true,'refine',28434);
for(const id of [16272,16273,16275])assert(ids.includes(id),'Krystallos product '+id);
assert(!ids.includes(16274),'Krystallos has no Helium Isotopes');
state.item.ice='Clear Icicle';
ids=check('scenario','ice',true,'jita',28434);
assert(!ids.includes(16272),'Jita ice does not quote refined products');
ids=check('omega','moon',true,'jita',mats.moon.cid);
assert(ids.includes(mats.moon.cid)&&ids.includes(mats.ice.cid)&&ids.includes(mats.gas.cid),'Plan Omega needs all material valuations');
assert(ids.includes(12)&&ids.includes(95),'Plan Omega includes attribute implants and fittings');
ids=check('compare','ice',false,'jita',16262,true);
assert(ids.includes(22615)&&ids.includes(22623),'Nave Maxeada includes expensive upgrades');
assert.equal(skillsCalls.length,2,'Skillbook loading stays scoped to the comparison view');
// main (unión paso 03): the original cases in the comparison view, now through the real predicate.
ids=check('compare','moon',false,'jita',45511);
ids=check('compare','ice',true,'refine',28434);
assert(ids.includes(16272)&&ids.includes(16274),'Ice refine requires isotope/product market prices');
ids=check('compare','moon',true,'jita',mats.moon.cid,true);
assert(ids.includes(mats.moon.cid)&&ids.includes(mats.ice.cid),'Open comparison tools need all material valuations');
assert(ids.includes(12)&&ids.includes(95),'Open comparison tools include attribute implants and fittings');
assert(ids.includes(22615)&&ids.includes(22623),'Nave Maxeada includes expensive upgrades');
assert.equal(paintCalls.length,calls.length*2,'Show loading and finished prices');
// REVISION-1-2 P1: la tarifa de refinería usa el Jita Sell de Minería solo cuando no hay referencia
// (manual, inventario o S.api); la fórmula feeISK no cambia.
const feeSource=refining.slice(refining.indexOf('function refineryFee('),refining.indexOf('// Valor estimado al reprocesar'));
const refs={'Heavy Water':10};
const feeOf=vm.runInNewContext(feeSource+'\nrefineryFee;',{
  minPrice:m=>refs[m]??null,reproNets:()=>({}),$:()=>({value:'5'}),
  MaterialEconomy:{feeISK:(base,pct)=>base*pct/100}});
const nets={'Heavy Water':2,'Liquid Ozone':3};
assert.equal(feeOf(null,1,nets),null,'Without a fallback a missing reference keeps the fee unknown');
assert.equal(feeOf(null,1,nets,()=>100),(2*10+3*100)*5/100,'Existing reference first, Mining Jita Sell as fallback');
assert.equal(feeOf(null,1,nets,()=>null),null,'Missing fallback quote keeps the fee unknown');
assert.match(iceProductSource+source,/refineryFee\(ore,1,products,n=>quote\(ICE_PROD_ID\[n\],'sell'\)\)/,
  'Refined ice passes the Mining Jita Sell as fee fallback');
// Test that a manual entry overrides ESI but deleting it recovers ESI unchanged.
const pricing=segment('  const PRICE={};','  // Formatos admitidos:');
const values=vm.runInNewContext(pricing+'\n({PRICE,PRICE_ERRORS,quote,setManual});');
values.PRICE[62507]={buy:500,sell:600,at:Date.now()};
assert.equal(values.quote(62507,'buy'),500);
values.setManual(62507,'buy',725);
assert.equal(values.quote(62507,'buy'),725);
values.setManual(62507,'buy',null);
assert.equal(values.quote(62507,'buy'),500);
assert.equal(values.quote(62507,'sell'),600);
// Network error, successfully fetched empty orderbook and quote have distinct states.
const fetchLogic=segment('  function fetchPrice(id,force=false){','  async function loadPrice(){');
const market={
  PRICE:{},PRICE_ERRORS:new Map(),priceInflight:new Map(),
  omegaJitaQuotes:new Map(),omegaJitaStale:new Set(),
  quote:(id,side)=>market.PRICE[id]?.[side]??null,
  fetchPriceCore:async()=>{throw new Error('ESI 503');}
};
const f=vm.runInNewContext(fetchLogic+'\n({fetchPrice,marketPriceState});',market);
(async()=>{
  assert.match(f.marketPriceState(62507,'buy'),/pendiente/);
  await assert.rejects(f.fetchPrice(62507),/503/);
  assert.match(f.marketPriceState(62507,'buy'),/Error.*503/);
  market.PRICE[62507]={buy:null,sell:null,at:Date.now()};
  market.fetchPriceCore=async()=>market.PRICE[62507];
  await f.fetchPrice(62507,true);
  assert.match(f.marketPriceState(62507,'buy'),/No hay una orden de compra/);
  market.PRICE[62507].buy=700;
  assert.equal(f.marketPriceState(62507,'buy'),null);
  // Skill Plan prices intentionally come from a separate iframe and retain
  // labeled base-price estimates rather than substituting inaccurate Jita quotes.
  const skillPlan=fs.readFileSync('src/skills_preview.html','utf8');
  assert.match(skillPlan,/const quotes=new Map\(\)/);
  assert.match(skillPlan,/function planQuote\(skills\)/);
  assert.match(skillPlan,/function resolveQuote\(name\)/);
  assert.match(skillPlan,/referencePrice/);
  assert.match(source,/if\(quoteError\)skillError=/,'Failed mining skillbook API queries are surfaced');
  console.log('PASS: mining prices in Rendimiento, Plan Omega, Max, manual quotes, errors and Skill Plan');
})().catch(err=>{console.error(err);process.exitCode=1});
