// FB-PLAN-03: Plan per character group {jobs,runs,me,te}. Pure domain; no DOM, storage or ESI.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
// productionEstimate as it was on 36dd520 (before the groups), kept verbatim to prove one group gives the same result.
const LEGACY=`function legacyProductionEstimate(p,recipe,quotes,adjusted,rates){
 const integer=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
 const percent=v=>Number.isFinite(v)&&v>=0&&v<=100;
 const money=v=>Number.isFinite(v)&&v>=0;
 const positive=v=>Number.isFinite(v)&&v>0;
 const facilities={station:[1,1,1],raitaru:[.99,.85,.97],azbel:[.99,.8,.96],sotiyo:[.99,.7,.95]};
 const facility=facilities[p.facility],mult=productionSecurityMultiplier(p.security);
 const rigM=[0,.02,.024][p.rigM],rigT=[0,.20,.24][p.rigT];
 // With a split, it alone decides the waves (and must add up to the total); without one, the single-pool slots do.
 const pool=p.split!=null?productionSplitValid(p.split)&&p.split.reduce((a,b)=>a+b,0)===p.jobs:integer(p.slots,1);
 const valid=!!recipe&&integer(p.jobs,1)&&integer(p.runs,1)&&pool&&
  p.jobs<=10000&&p.runs<=1000000&&percent(p.me)&&p.me<=10&&percent(p.te)&&p.te<=20&&
  integer(p.industry,1)&&p.industry<=5&&integer(p.advanced)&&p.advanced<=5&&
  ['BPO','BPC'].includes(p.kind)&&(p.kind!=='BPC'||integer(p.available,1)&&p.runs<=p.available)&&
  !!facility&&mult!=null&&rigM!=null&&rigT!=null&&(!['azbel','sotiyo'].includes(p.facility)||p.rigM===p.rigT)&&
  ['sell','buy','discount'].includes(p.acquire)&&['order','instant'].includes(p.sale)&&
  money(p.shipping)&&Number.isSafeInteger(Math.round(p.shipping*100))&&Math.abs(p.shipping*100-Math.round(p.shipping*100))<1e-6&&money(p.outbound)&&
  percent(p.facilityTax)&&percent(p.sccTax)&&percent(p.alphaTax)&&percent(p.regionTax)&&
  (p.index==null||percent(p.index))&&(p.install==null||money(p.install));
 if(!valid)return {valid:false,rows:[],blocks:0,complete:false,priceComplete:false,shipped:[],purchases:0};
 const bonus=productionRigBonus(p.facility,p.security,p.rigM,p.rigT);
 const mFactor=facility[0]*(1-bonus.material)*(1-p.me/100);
 const seconds=recipe.time*p.runs*(1-p.te/100)*facility[1]*(1-bonus.time)*(1-.04*p.industry)*(1-.03*p.advanced);
 const waves=p.split!=null?productionWaves(p.split):Math.ceil(p.jobs/p.slots),blocks=p.jobs*p.runs*recipe.quantity;
 let purchases=0,opportunity=0,priceComplete=true,opportunityComplete=true,eiv=0,eivComplete=true;
 const rows=recipe.materials.map(material=>{
  const id=material.id,base=material.quantity;
  const perJob=Math.max(p.runs,Math.ceil(Math.round(base*p.runs*mFactor*100)/100));
  const stock=productionStock(perJob*p.jobs,p.owned[id]??0),q=quotes[id];
  const buy=positive(q?.topBuy)?q.topBuy:null,sell=positive(q?.topSell)?q.topSell:null;
  const discount=p.discount[id]??0;
  if(!percent(discount))throw new RangeError('Invalid material discount');
  const price=p.manual[id]??(p.acquire==='buy'?buy:p.acquire==='discount'&&sell!=null?sell*(1-discount/100):sell);
  const broker=p.acquire==='sell'?0:rates.broker;
  const cost=stock.missing===0?0:positive(price)?stock.missing*price*(1+broker):null;
  if(cost==null)priceComplete=false;else purchases+=cost;
  const ownedValue=stock.used===0?0:buy!=null?stock.used*buy*rates.instant:null;
  if(ownedValue==null)opportunityComplete=false;else opportunity+=ownedValue;
  const adj=adjusted[id];if(!money(adj))eivComplete=false;else eiv+=base*p.runs*adj;
  const units=p.sent[id]??stock.missing;productionWhole(units,'shipped units');
  return {id,name:material.name,...stock,perJob,buy,sell,price:positive(price)?price:null,cost,
   included:p.included[id]??false,units,shipping:0,queriedAt:q?.queriedAt||null,
   source:p.manual[id]!=null?'manual':'esi',volume:stock.missing*material.volume};
 });
 const allocation=productionShipping(Math.round(p.shipping*100),rows.map(r=>({typeId:r.id,units:r.units,selected:r.included})));
 rows.forEach(r=>{r.shipping=allocation.rows.find(x=>x.typeId===r.id).shippingCents/100;
  r.landed=r.cost==null?null:r.cost+r.shipping;r.shippingUnit=r.units>0?r.shipping/r.units:null;});
 const install=p.install??(eivComplete&&p.index!=null?Math.ceil(eiv*(p.index/100*facility[2]+(p.facilityTax+p.sccTax+p.alphaTax+p.regionTax)/100))*p.jobs:null);
 const expenses=priceComplete&&install!=null?purchases+p.shipping+p.outbound+install:null;
 const economic=expenses!=null&&opportunityComplete?expenses+opportunity:null;
 const product=quotes[recipe.id],salePrice=p.fuelPrice??(p.sale==='order'?product?.topSell:product?.topBuy);
 const rate=p.sale==='order'?rates.order:rates.instant;
 const net=positive(salePrice)&&positive(rate)?blocks*salePrice*rate:null;
 const complete=allocation.complete&&expenses!=null&&economic!=null&&net!=null;
 const cashProfit=allocation.complete&&expenses!=null&&net!=null?net-expenses:null;
 const profit=complete?net-economic:null;
 return {valid:true,complete,priceComplete,opportunityComplete,allocation,rows,shipped:rows.filter(r=>r.included&&r.units>0),
  blocks,purchases,opportunity:opportunityComplete?opportunity:null,install,eiv:eivComplete?eiv*p.jobs:null,
  expenses,economic,net,profit,cashProfit,even:allocation.complete&&economic!=null&&rate>0?economic/(blocks*rate):null,
  buySaving:allocation.complete&&economic!=null&&positive(product?.topSell)?blocks*product.topSell-economic:null,
  seconds:seconds*waves,perJobSeconds:seconds,waves,volume:blocks*recipe.volume,
  blocksPerHour:blocks*3600/(seconds*waves),profitPerHour:profit!=null?profit*3600/(seconds*waves):null,
  profitPerBlock:profit!=null?profit/blocks:null,jobLong:seconds>30*86400,
  salePrice:positive(salePrice)?salePrice:null,materialVolume:rows.reduce((a,r)=>a+r.volume,0)};
}`;
const d=vm.runInNewContext(read('src/js/domain/production-materials.js')+read('src/js/domain/production-data.js')+read('src/js/domain/production.js')+
 read('src/js/ui/production-jobs.js')+LEGACY+'\n({productionEstimate,legacyProductionEstimate,productionClampField,productionGroupsValid,productionResolveGroups,'+
 'productionGroupsTotals,productionFacilityOf,readProductionPlan,productionPlanText,productionPlanCut,PRODUCTION_GROUP_LIMITS,recipes:FUEL_RECIPES})');
const plain=v=>JSON.parse(JSON.stringify(v));
const rates={broker:.0115,instant:.9663,order:.9548};
const base=()=>({fuel:4247,kind:'BPO',available:200,shipping:0,outbound:0,install:null,acquire:'sell',sale:'order',owned:{},sent:{},included:{},manual:{},discount:{},
 fuelPrice:null,facility:'sotiyo',security:'null',rigM:2,rigT:2,industry:5,advanced:4,index:5.37,facilityTax:1,sccTax:4,alphaTax:0,regionTax:0});
const quotes=()=>Object.fromEntries(d.recipes.flatMap(f=>[f,...f.materials]).map(x=>[x.id,{topBuy:10,topSell:20,queriedAt:1}]));
const adj=()=>Object.fromEntries(d.recipes.flatMap(f=>f.materials).map((x,i)=>[x.id,7.3+i*13.1]));
const recipe=d.recipes.find(x=>x.id===4247);
const run=p=>d.productionEstimate(p,recipe,quotes(),adj(),rates);
const legacy=p=>d.legacyProductionEstimate(p,recipe,quotes(),adj(),rates);
const req=(m,id)=>m.rows.find(r=>r.id===id).required;

test('one group gives exactly what the previous formula gave for the same inputs',()=>{
 for(const [jobs,runs,me,te] of [[10,200,10,20],[1,1,0,0],[11,37,7,13],[5,1000,10,0],[3,3,0,20]])for(const extra of [{},{facility:'station',rigM:0,rigT:0,security:'high',facilityTax:.25},{facility:'raitaru',rigM:1,rigT:2,security:'low'}]){
  const p={...base(),...extra},old=legacy({...p,jobs,runs,me,te,split:[jobs]}),now=run({...p,groups:[{jobs,runs,me,te}]});
  for(const key of ['valid','blocks','seconds','perJobSeconds','waves','volume','blocksPerHour','install','eiv','purchases','materialVolume','net','profit','cashProfit','even'])
   assert.equal(now[key],old[key],`${key} ${[jobs,runs,me,te]} ${JSON.stringify(extra)}`);
  assert.deepEqual(plain(now.rows),plain(old.rows));
 }
});
test('materials, blocks and runs add up over the groups, each with its own ME',()=>{
 const a={jobs:10,runs:200,me:10,te:20},b={jobs:4,runs:50,me:0,te:4},p=base();
 const both=run({...p,groups:[a,b]}),one=run({...p,groups:[a]}),two=run({...p,groups:[b]});
 for(const r of recipe.materials)assert.equal(req(both,r.id),req(one,r.id)+req(two,r.id),r.name);
 assert.equal(both.blocks,one.blocks+two.blocks);
 assert.equal(both.blocks,(10*200+4*50)*40);
 assert.equal(both.totalRuns,10*200+4*50);assert.equal(both.jobs,14);
 assert.deepEqual(plain(d.productionGroupsTotals([a,b])),{jobs:14,runs:2200,chars:2});
});
test('the batch lasts as long as the slowest group and every group is one wave',()=>{
 const p=base(),fast={jobs:11,runs:100,me:10,te:20},slow={jobs:2,runs:300,me:10,te:0};
 const m=run({...p,groups:[fast,slow]}),s=run({...p,groups:[slow]});
 assert.equal(m.waves,1);assert.equal(m.seconds,s.seconds);assert.equal(m.perJobSeconds,s.seconds);
 assert.equal(m.blocksPerHour,m.blocks*3600/s.seconds);
 assert.equal(run({...p,groups:[fast,{...fast,jobs:11}]}).seconds,run({...p,groups:[fast]}).seconds,'two full characters still run at once');
});
test('installation and the station tax are summed per group',()=>{
 const p={...base(),install:null},a={jobs:10,runs:200,me:10,te:20},b={jobs:3,runs:40,me:2,te:6};
 const both=run({...p,groups:[a,b]}),one=run({...p,groups:[a]}),two=run({...p,groups:[b]});
 assert.equal(both.install,one.install+two.install);
 assert.equal(both.eiv,one.eiv+two.eiv);
 assert.ok(Math.abs(both.stationTax-(one.stationTax+two.stationTax))<1e-6);
 const prices=adj(),eivJob=recipe.materials.reduce((s,mat)=>s+mat.quantity*a.runs*prices[mat.id],0);
 assert.ok(Math.abs(one.stationTax-eivJob*p.facilityTax/100*a.jobs)<1e-6);
 assert.ok(Math.abs(both.stationTaxPerJob-both.stationTax/13)<1e-9);
 const missing=d.productionEstimate({...p,groups:[a]},recipe,quotes(),{},rates);
 assert.equal(missing.stationTax,null);assert.equal(missing.stationTaxPerJob,null);
});
test('hard limits: jobs 1–11, ME 0–10, TE 0–20, runs ≥1, digits only',()=>{
 const c=d.productionClampField;
 assert.equal(c('jobs','12'),11);assert.equal(c('jobs','0'),1);assert.equal(c('jobs','7'),7);
 assert.equal(c('me','15'),10);assert.equal(c('me','0'),0);assert.equal(c('te','25'),20);assert.equal(c('te','20'),20);
 assert.equal(c('runs','0'),1);assert.equal(c('runs','1.5'),15);assert.equal(c('runs','-3'),3);assert.equal(c('runs',''),null);assert.equal(c('me','abc'),null);
 assert.equal(c('runs','99999999999'),1000000);
 const g={jobs:11,runs:1,me:10,te:20};
 assert.equal(d.productionGroupsValid([g]),true);
 for(const bad of [{jobs:12},{jobs:0},{me:11},{te:21},{runs:0},{me:1.5},{jobs:'3'}])assert.equal(d.productionGroupsValid([{...g,...bad}]),false,JSON.stringify(bad));
 assert.equal(d.productionGroupsValid([]),false);
 assert.equal(run({...base(),groups:[{...g,jobs:12}]}).valid,false);
 assert.equal(d.productionGroupsValid(Array(909).fill(g)),true);
 assert.equal(d.productionGroupsValid(Array(910).fill(g)),false,'the 10000-job total still applies');
});
test('«Igual» copies runs, ME and TE from Main and keeps the Alt jobs',()=>{
 const chars=[{jobs:10,runs:200,me:10,te:20},{jobs:4,runs:9,me:1,te:2,same:true},{jobs:6,runs:9,me:1,te:2}];
 assert.deepEqual(plain(d.productionResolveGroups(chars)),[{jobs:10,runs:200,me:10,te:20},{jobs:4,runs:200,me:10,te:20},{jobs:6,runs:9,me:1,te:2}]);
 // Main is never «Igual».
 assert.deepEqual(plain(d.productionResolveGroups([{jobs:3,runs:5,me:1,te:2,same:true}])),[{jobs:3,runs:5,me:1,te:2}]);
});
test('migration: v:1 numbers take the global runs/ME/TE, jobs above 11 are cut, invalid values are ignored',()=>{
 const g={jobs:10,runs:150,me:8,te:16};
 assert.deepEqual(plain(d.readProductionPlan(JSON.stringify({v:1,split:[10,12,3]}),g)),[{jobs:10,runs:150,me:8,te:16},{jobs:11,runs:150,me:8,te:16},{jobs:3,runs:150,me:8,te:16}]);
 assert.deepEqual(plain(d.readProductionPlan(JSON.stringify({v:1,split:[5000,0,'3',1.5,2]}),g)).map(c=>c.jobs),[11,2]);
 const def={jobs:10,runs:200,me:10,te:20};
 for(const text of [null,'','{','null','[]','7',JSON.stringify({v:3,split:[3]}),JSON.stringify({v:1}),JSON.stringify({v:1,split:[]}),JSON.stringify({v:1,split:[0]}),JSON.stringify({v:1,split:{0:3}})])
  assert.deepEqual(plain(d.readProductionPlan(text)),[def],String(text));
 // Invalid globals never leak in.
 assert.deepEqual(plain(d.readProductionPlan(JSON.stringify({v:1,split:[4]}),{runs:0,me:30,te:NaN})),[{...def,jobs:4}]);
});
test('v:2 keeps names and «Igual»; each bad field falls back alone and the text round-trips',()=>{
 const chars=[{jobs:10,runs:200,me:10,te:20,name:'Fiko'},{jobs:4,runs:200,me:10,te:20,same:true},{jobs:2,runs:30,me:5,te:4,name:'Alt hauler'}];
 const text=d.productionPlanText(chars);
 assert.deepEqual(plain(d.readProductionPlan(text)),chars);
 const messy={v:2,chars:[{jobs:40,runs:0,me:12,te:8,name:'  Main  ',same:true},'x',null,{jobs:'3',runs:7,me:2,te:30,same:'yes',name:5}]};
 assert.deepEqual(plain(d.readProductionPlan(JSON.stringify(messy))),[{jobs:11,runs:200,me:10,te:8,name:'Main'},{jobs:10,runs:7,me:2,te:20}]);
 assert.equal(JSON.parse(d.productionPlanText([{jobs:1,runs:1,me:0,te:0,same:true}])).chars[0].same,undefined,'Main never stores «Igual»');
});
test('the installation type comes from the structure type ID; NPC stations by their ID range',()=>{
 const f=(loc,type)=>plain(d.productionFacilityOf(loc,type));
 assert.deepEqual(f(60003760,undefined),{name:null,facility:'station'});
 assert.deepEqual(f(1035466617946,35827),{name:'Sotiyo',facility:'sotiyo'});
 assert.deepEqual(f(1035466617946,35826),{name:'Azbel',facility:'azbel'});
 assert.deepEqual(f(1035466617946,35825),{name:'Raitaru',facility:'raitaru'});
 for(const [type,name] of [[35835,'Athanor'],[35836,'Tatara'],[35832,'Astrahus'],[35833,'Fortizar'],[35834,'Keepstar']])
  assert.deepEqual(f(1035466617946,type),{name,facility:'station'},name);
 assert.equal(d.productionFacilityOf(1035466617946,undefined),null);
 assert.equal(d.productionFacilityOf(1035466617946,12345),null);
 assert.equal(d.productionFacilityOf(null,null),null);
});

// REVISION-2-1 P1: a v:1 plan that loses jobs to the 11-per-character cut is reported, so the UI keeps it stored until confirmed.
test('a v:1 plan cut to 11 per character reports its original and kept totals; anything else reports nothing',()=>{
 assert.deepEqual(plain(d.productionPlanCut(JSON.stringify({v:1,split:[25,5]}))),{from:30,to:16});
 assert.deepEqual(plain(d.productionPlanCut(JSON.stringify({v:1,split:[5000,0,'3',2]}))),{from:5002,to:13});
 for(const text of [null,'{',JSON.stringify({v:1,split:[11,5]}),JSON.stringify({v:2,chars:[{jobs:11,runs:1,me:0,te:0}]}),JSON.stringify({v:1,split:'x'})])
  assert.equal(d.productionPlanCut(text),null,String(text));
});
