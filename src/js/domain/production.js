// Pure manufacturing estimates. Rates are fractions supplied by the caller.
// CCP: material minimum/ceil per job; installation EIV uses BASE recipe, not ME.
// Security multiplier applied to structure rig bonuses (PRODUCTION_205).
// A missing security (JS null) must stay unknown: it never coerces to the 'null' key.
const productionSecurityMultiplier=security=>typeof security==='string'&&Object.hasOwn({high:1,low:1.9,null:2.1},security)?{high:1,low:1.9,null:2.1}[security]:null;
// Effective rig bonus (fractions) for one facility and security; null if any input is unknown.
// NPC stations take no rig bonus whatever the rig values are.
function productionRigBonus(facility,security,rigM,rigT){
 const mult=productionSecurityMultiplier(security),m=[0,.02,.024][rigM],t=[0,.20,.24][rigT];
 if(!['station','raitaru','azbel','sotiyo'].includes(facility)||mult==null||m==null||t==null)return null;
 return facility==='station'?{material:0,time:0}:{material:m*mult,time:t*mult};
}
// FB-SPLIT-01: jobs are split between manual characters (P1, P2…); each runs up to 11 at once.
// FB-PLAN-03: there is no cap on characters; the 10000-job total bounds the split (each character has ≥1 job).
const PRODUCTION_SLOTS_PER_CHARACTER=11,PRODUCTION_MAX_CHARACTERS=10000;
// Whole counts ≥1 whose total stays within the 10000-job cap; anything else is not a split.
const productionSplitValid=split=>Array.isArray(split)&&split.length>=1&&split.length<=PRODUCTION_MAX_CHARACTERS&&
 split.every(n=>Number.isSafeInteger(n)&&n>=1)&&split.reduce((a,b)=>a+b,0)<=10000;
// The busiest character sets the waves: max(ceil(j_i/11)).
const productionWaves=split=>Math.max(...split.map(n=>Math.ceil(n/PRODUCTION_SLOTS_PER_CHARACTER)));
// FB-PLAN-03: every character is a group {jobs,runs,me,te}. With ≤11 jobs each, all of a character's jobs run at once.
// Hard limits of the Plan fields (whole numbers): jobs 1–11, runs ≥1, ME 0–10, TE 0–20.
const PRODUCTION_GROUP_LIMITS={jobs:[1,PRODUCTION_SLOTS_PER_CHARACTER],runs:[1,1000000],me:[0,10],te:[0,20]};
const PRODUCTION_GROUP_DEFAULTS={jobs:10,runs:200,me:10,te:20};
// FB-IMPL-01: Zainou 'Beancounter' Industry BX-804 implant, −4 % manufacturing time for the character that wears it.
const PRODUCTION_IMPLANT_TIME=0.96;
// IND-02: the Zainou 'Beancounter' Industry BX implants a character can wear, by type ID (checked 2026-12-11):
// [code shown on screen, time factor]. The factor of an implant is used only when it was read from the character.
const PRODUCTION_IMPLANTS={27170:['BX-801',.99],27167:['BX-802',.98],27171:['BX-804',.96]};
const PRODUCTION_IMPLANT_FACTORS=[.99,.98,.96];
// FB-REP-01: «Repetir lote ×N» runs the whole batch N times in a row (whole numbers 1–99; none is 1).
const PRODUCTION_REPEAT_LIMITS=[1,99];
const productionRepeatValid=v=>Number.isSafeInteger(v)&&v>=PRODUCTION_REPEAT_LIMITS[0]&&v<=PRODUCTION_REPEAT_LIMITS[1];
// What the repeat field may hold: digits only, clamped to 1–99. null when nothing numeric was typed.
function productionClampRepeat(text){
 const digits=String(text??'').replace(/\D/g,''),[lo,hi]=PRODUCTION_REPEAT_LIMITS;
 return digits?Math.min(hi,Math.max(lo,Number(digits))):null;
}
// What a field may hold: digits only, clamped to its limits. null when nothing numeric was typed.
function productionClampField(key,text){
 const digits=String(text??'').replace(/\D/g,''),[lo,hi]=PRODUCTION_GROUP_LIMITS[key];
 return digits?Math.min(hi,Math.max(lo,Number(digits))):null;
}
const productionGroupValid=g=>!!g&&typeof g==='object'&&
 Object.entries(PRODUCTION_GROUP_LIMITS).every(([k,[lo,hi]])=>Number.isSafeInteger(g[k])&&g[k]>=lo&&g[k]<=hi);
const productionGroupsValid=groups=>Array.isArray(groups)&&groups.length>=1&&groups.every(productionGroupValid)&&
 groups.reduce((a,g)=>a+g.jobs,0)<=10000;
// «Igual»: an Alt marked same takes Main's runs, ME and TE; its jobs and its implant stay its own. Main is the first character.
// IND-02/IND-04: `extra[i]` (optional, by row) carries what the screen read for that row's own character:
// {implante, implantTime, industry, advanced}. `implante` overrides the saved preference (a character that wears no
// implant is ×1 whatever was saved); without extra the result is exactly what it always was.
function productionResolveGroups(chars,extra){
 const main=chars[0];
 return chars.map((c,i)=>{
  const from=i>0&&c.same?main:c,e=extra&&extra[i]&&typeof extra[i]==='object'?extra[i]:{};
  const wearing=(Object.hasOwn(e,'implante')?e.implante:c.implante)===true;
  return {jobs:c.jobs,runs:from.runs,me:from.me,te:from.te,...(wearing?{implante:true}:{}),
   ...(wearing&&e.implantTime!=null?{implantTime:e.implantTime}:{}),
   ...(e.industry!=null?{industry:e.industry}:{}),...(e.advanced!=null?{advanced:e.advanced}:{})};
 });
}
// Totals of a plan: jobs, runs (Σ jobs×runs) and characters.
const productionGroupsTotals=groups=>({jobs:groups.reduce((a,g)=>a+g.jobs,0),runs:groups.reduce((a,g)=>a+g.jobs*g.runs,0),chars:groups.length});
// FB-PLAN-03: the installation type from the structure type the inventory already reads (no new ESI call).
// Type IDs and names checked against ESI /universe/types (2026-12-08); see docs/PRODUCTION_205.md.
// Only Raitaru/Azbel/Sotiyo carry a manufacturing bonus; the other Upwell types take the NPC station figures.
const PRODUCTION_STRUCTURE_TYPES={35825:'Raitaru',35826:'Azbel',35827:'Sotiyo',35832:'Astrahus',35833:'Fortizar',35834:'Keepstar',
 35835:'Athanor',35836:'Tatara',47512:"'Moreau' Fortizar",47513:"'Draccous' Fortizar",47514:"'Horizon' Fortizar",47515:"'Marginis' Fortizar",
 47516:"'Prometheus' Fortizar",40340:'Upwell Palatine Keepstar'};
const PRODUCTION_FACILITY_BY_NAME={Raitaru:'raitaru',Azbel:'azbel',Sotiyo:'sotiyo'};
// {name,facility} for a location: NPC stations by their ID range, structures by type ID. null when it cannot be told.
function productionFacilityOf(locationId,typeId){
 if(Number.isSafeInteger(locationId)&&locationId>=60000000&&locationId<64000000)return {name:null,facility:'station'};
 const name=PRODUCTION_STRUCTURE_TYPES[typeId];
 return name?{name,facility:PRODUCTION_FACILITY_BY_NAME[name]??'station'}:null;
}
// FB-PLAN-03: with p.groups each character is a group; materials, runs, blocks, EIV and installation add up over the groups
// and the batch lasts as long as the slowest group's job. Without groups the legacy single pool (jobs/runs/me/te) applies.
// FB-REP-01: p.repeat (none = 1) repeats the batch N times: materials, blocks, runs, EIV, installation, tax and time are ×N;
// the jobs, each job's length and the waves are those of one batch. The hangar stock is one, used once for all of them.
function productionEstimate(p,recipe,quotes,adjusted,rates){
 const integer=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
 const percent=v=>Number.isFinite(v)&&v>=0&&v<=100;
 const money=v=>Number.isFinite(v)&&v>=0;
 const positive=v=>Number.isFinite(v)&&v>0;
 const facilities={station:[1,1,1],raitaru:[.99,.85,.97],azbel:[.99,.8,.96],sotiyo:[.99,.7,.95]};
 const facility=facilities[p.facility],mult=productionSecurityMultiplier(p.security);
 const rigM=[0,.02,.024][p.rigM],rigT=[0,.20,.24][p.rigT];
 const grouped=p.groups!=null,groups=grouped?p.groups:[{jobs:p.jobs,runs:p.runs,me:p.me,te:p.te}];
 // Groups: each one ≤11 jobs (one wave). Legacy: a split alone decides the waves (and must add up to the total), else the slots do.
 const pool=grouped?productionGroupsValid(groups):p.split!=null?productionSplitValid(p.split)&&p.split.reduce((a,b)=>a+b,0)===p.jobs:integer(p.slots,1);
 const jobs=grouped&&pool?groups.reduce((a,g)=>a+g.jobs,0):p.jobs;
 // REVISION-1-2 P1: the levels are checked as each group uses them (its own, else the manual profile's), with the same
 // ranges as always (Industry 1–5, Advanced 0–5): the manual ones are required only by a group that has none of its own.
 const valid=!!recipe&&pool&&integer(jobs,1)&&jobs<=10000&&
  groups.every(g=>{const industry=g.industry??p.industry,advanced=g.advanced??p.advanced;
   return integer(g.runs,1)&&g.runs<=1000000&&percent(g.me)&&g.me<=10&&percent(g.te)&&g.te<=20&&
    integer(industry,1)&&industry<=5&&integer(advanced)&&advanced<=5;})&&
  ['BPO','BPC'].includes(p.kind)&&(p.kind!=='BPC'||integer(p.available,1)&&groups.every(g=>g.runs<=p.available))&&
  !!facility&&mult!=null&&rigM!=null&&rigT!=null&&(!['azbel','sotiyo'].includes(p.facility)||p.rigM===p.rigT)&&
  ['sell','buy','discount'].includes(p.acquire)&&['order','instant'].includes(p.sale)&&
  money(p.shipping)&&Number.isSafeInteger(Math.round(p.shipping*100))&&Math.abs(p.shipping*100-Math.round(p.shipping*100))<1e-6&&money(p.outbound)&&
  percent(p.facilityTax)&&percent(p.sccTax)&&percent(p.alphaTax)&&percent(p.regionTax)&&
  (p.index==null||percent(p.index))&&(p.install==null||money(p.install))&&(p.repeat==null||productionRepeatValid(p.repeat));
 if(!valid)return {valid:false,rows:[],blocks:0,complete:false,priceComplete:false,shipped:[],purchases:0};
 const bonus=productionRigBonus(p.facility,p.security,p.rigM,p.rigT);
 const per=groups.map(g=>({jobs:g.jobs,runs:g.runs,me:g.me,te:g.te,mFactor:facility[0]*(1-bonus.material)*(1-g.me/100),eiv:0,
  seconds:recipe.time*g.runs*(1-g.te/100)*facility[1]*(1-bonus.time)*(1-.04*(g.industry??p.industry))*(1-.03*(g.advanced??p.advanced))*
   (g.implante===true?PRODUCTION_IMPLANT_FACTORS.includes(g.implantTime)?g.implantTime:PRODUCTION_IMPLANT_TIME:1)}));
 const repeat=p.repeat??1;
 // Characters run in parallel: the slowest group's job is the batch (legacy: one pool, its waves in series).
 const seconds=Math.max(...per.map(g=>g.seconds));
 const waves=grouped?1:p.split!=null?productionWaves(p.split):Math.ceil(p.jobs/p.slots);
 const blocks=per.reduce((a,g)=>a+g.jobs*g.runs*recipe.quantity,0)*repeat;
 let purchases=0,opportunity=0,priceComplete=true,opportunityComplete=true,eivComplete=true;
 const rows=recipe.materials.map(material=>{
  const id=material.id,base=material.quantity;
  // Per job and per group (each with its own runs and ME), then summed over the groups' jobs.
  const perJobs=per.map(g=>Math.max(g.runs,Math.ceil(Math.round(base*g.runs*g.mFactor*100)/100)));
  const perJob=per.length===1?perJobs[0]:null;
  const stock=productionStock(per.reduce((a,g,i)=>a+perJobs[i]*g.jobs,0)*repeat,p.owned[id]??0),q=quotes[id];
  const buy=positive(q?.topBuy)?q.topBuy:null,sell=positive(q?.topSell)?q.topSell:null;
  const discount=p.discount[id]??0;
  if(!percent(discount))throw new RangeError('Invalid material discount');
  const price=p.manual[id]??(p.acquire==='buy'?buy:p.acquire==='discount'&&sell!=null?sell*(1-discount/100):sell);
  const broker=p.acquire==='sell'?0:rates.broker;
  const cost=stock.missing===0?0:positive(price)?stock.missing*price*(1+broker):null;
  if(cost==null)priceComplete=false;else purchases+=cost;
  const ownedValue=stock.used===0?0:buy!=null?stock.used*buy*rates.instant:null;
  if(ownedValue==null)opportunityComplete=false;else opportunity+=ownedValue;
  const adj=adjusted[id];if(!money(adj))eivComplete=false;else per.forEach(g=>{g.eiv+=base*g.runs*adj;});
  const units=p.sent[id]??stock.missing;productionWhole(units,'shipped units');
  return {id,name:material.name,...stock,perJob,buy,sell,price:positive(price)?price:null,cost,
   included:p.included[id]??false,units,shipping:0,queriedAt:q?.queriedAt||null,
   source:p.manual[id]!=null?'manual':'esi',volume:stock.missing*material.volume};
 });
 const allocation=productionShipping(Math.round(p.shipping*100),rows.map(r=>({typeId:r.id,units:r.units,selected:r.included})));
 rows.forEach(r=>{r.shipping=allocation.rows.find(x=>x.typeId===r.id).shippingCents/100;
  r.landed=r.cost==null?null:r.cost+r.shipping;r.shippingUnit=r.units>0?r.shipping/r.units:null;});
 // EIV uses the BASE recipe; the fee is rounded up per job and summed over each group's jobs.
 // REVISION-1-1: the manual or calculated fee is one batch's; ×N pays it N times.
 const batchInstall=p.install??(eivComplete&&p.index!=null?per.reduce((a,g)=>a+Math.ceil(g.eiv*(p.index/100*facility[2]+(p.facilityTax+p.sccTax+p.alphaTax+p.regionTax)/100))*g.jobs,0):null);
 const install=batchInstall==null?null:batchInstall*repeat;
 // The facility (station) tax alone: per batch and the average per job.
 const stationTax=eivComplete?per.reduce((a,g)=>a+g.eiv*p.facilityTax/100*g.jobs,0)*repeat:null;
 const expenses=priceComplete&&install!=null?purchases+p.shipping+p.outbound+install:null;
 const economic=expenses!=null&&opportunityComplete?expenses+opportunity:null;
 const product=quotes[recipe.id],salePrice=p.fuelPrice??(p.sale==='order'?product?.topSell:product?.topBuy);
 const rate=p.sale==='order'?rates.order:rates.instant;
 const net=positive(salePrice)&&positive(rate)?blocks*salePrice*rate:null;
 const complete=allocation.complete&&expenses!=null&&economic!=null&&net!=null;
 const cashProfit=allocation.complete&&expenses!=null&&net!=null?net-expenses:null;
 const profit=complete?net-economic:null;
 return {valid:true,complete,priceComplete,opportunityComplete,allocation,rows,shipped:rows.filter(r=>r.included&&r.units>0),
  jobs,repeat,totalRuns:per.reduce((a,g)=>a+g.jobs*g.runs,0)*repeat,groups:per.map(({jobs,runs,me,te,seconds})=>({jobs,runs,me,te,seconds})),
  stationTax,stationTaxPerJob:stationTax==null?null:stationTax/(jobs*repeat),
  blocks,purchases,opportunity:opportunityComplete?opportunity:null,install,eiv:eivComplete?per.reduce((a,g)=>a+g.eiv*g.jobs,0)*repeat:null,
  expenses,economic,net,profit,cashProfit,even:allocation.complete&&economic!=null&&rate>0?economic/(blocks*rate):null,
  buySaving:allocation.complete&&economic!=null&&positive(product?.topSell)?blocks*product.topSell-economic:null,
  seconds:seconds*waves*repeat,perJobSeconds:seconds,waves,volume:blocks*recipe.volume,
  blocksPerHour:blocks*3600/(seconds*waves*repeat),profitPerHour:profit!=null?profit*3600/(seconds*waves*repeat):null,
  profitPerBlock:profit!=null?profit/blocks:null,jobLong:seconds>30*86400,
  salePrice:positive(salePrice)?salePrice:null,materialVolume:rows.reduce((a,r)=>a+r.volume,0)};
}
