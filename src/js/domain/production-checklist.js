// FB-CHECKLIST-01: Fuel Blocks step-by-step plan (brief §6/§13). Pure: no DOM, settings or storage.
// Option costs, the recommendation (maximum profit / fastest to get without a loss), mining figures and
// the derived «have» steps and the defensive reader/writer of mm.production.checklist.v1 (one plan per Fuel Block). Quotes, rates and tariffs come in as arguments.
const PRODUCTION_CHECKLIST_KEY='mm.production.checklist.v1';
// PASOS-HIELO-01: six steps; Liquid Ozone is one more row of the ice step (it comes from the same reprocessing).
const CHECKLIST_STEPS=['pi','ice','haul','stock','jobs','sell'];
const CHECKLIST_BUY_STEPS=['pi','ice'];
// Plans saved before PASOS-HIELO-01 (plan v:1) had a separate ozone step; only the reader migrates them.
const CHECKLIST_V1_STEPS=['pi','ice','ozone','haul','stock','jobs','sell'],CHECKLIST_V1_BUY=['pi','ice','ozone'];
// List order (make always first); ties in maximum profit follow it.
const CHECKLIST_OPTIONS=['make','contract','order','instant','local'];
// Relative convenience for «Fastest to get», no times: instant > local > contract > order > make.
const CHECKLIST_FAST=['instant','local','contract','order','make'];
const CHECKLIST_EDITABLE=['contract','order','instant','local'];
// Brief §13, region Catch (constant, no setting): yield per unit of ice at 100%. Verify against the SDE;
// the Node test compares them with REFINE in src/refine.js («Clear Icicle IV-Grade» = key «Enriched Clear Icicle»).
const CHECKLIST_ICE={icicle:{name:'Clear Icicle IV-Grade',out:{He:483,HW:104,LO:55,Sr:1}},krystallos:{HW:173,LO:691,Sr:173}};
const checklistNumber=v=>typeof v==='number'&&Number.isFinite(v);
const checklistObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
// Your price is a whole ISK total for the step.
const checklistIsk=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e15;
// One option of one step. rows=[{id,qty,volume}] (volume per unit), quotes {topBuy,topSell} by id.
// Courier (m³ × tariff) only where the goods travel from Jita: buy order and instant purchase.
// qty null = still unknown (partial ESI inventory): the whole step stays pending, whatever the option.
// Nothing to get = 0 ISK: your saved price is kept for later shortages but never charged on a covered step.
function checklistOptionCost({option,rows,quotes,broker,courierM3,custom}){
 if(rows.some(row=>!Number.isSafeInteger(row.qty)))return {key:option,price:null,courier:0,total:null,available:false,custom:false};
 const wanted=rows.filter(row=>row.qty>0),own=wanted.length>0&&checklistIsk(custom)&&CHECKLIST_EDITABLE.includes(option);
 const travels=option==='order'||option==='instant';
 const courier=travels?wanted.reduce((sum,row)=>sum+row.qty*row.volume*courierM3,0):0;
 const quote=(row,key)=>{const v=quotes[row.id]?.[key];return checklistNumber(v)&&v>0?v:null;};
 let price=null;
 if(option==='make')price=0;
 else if(own)price=custom;
 else if(!wanted.length)price=0;
 else if(option==='contract'||option==='order'){
  const sum=wanted.every(row=>quote(row,'topBuy')!=null)?wanted.reduce((s,row)=>s+row.qty*quote(row,'topBuy'),0):null;
  price=sum==null?null:option==='order'?sum*(1+broker):sum;
 }else if(option==='instant')
  price=wanted.every(row=>quote(row,'topSell')!=null)?wanted.reduce((s,row)=>s+row.qty*quote(row,'topSell'),0):null;
 if(price==null||!checklistNumber(courier))return {key:option,price:null,courier:0,total:null,available:false,custom:own};
 return {key:option,price,courier:option==='make'?0:courier,total:Math.round(price+(option==='make'?0:courier)),available:true,custom:own};
}
// EVE rounds reprocessing output down. A tiny tolerance keeps exact products from flipping on float noise.
const checklistFloor=v=>Math.floor(v+1e-9),checklistCeil=v=>Math.max(0,Math.ceil(v-1e-9));
// Isotopes from Clear Icicle IV-Grade; whatever Strontium, Heavy Water or Liquid Ozone is still short comes from
// Krystallos. ozoneGift is only the Liquid Ozone left over above what you need (0 when nothing is left).
function iceMiningPlan({isotope,heavyWater,strontium,ozone},pct){
 if(!checklistNumber(pct)||pct<=0||pct>100)return null;
 const y=pct/100,ice=CHECKLIST_ICE,kry=ice.krystallos,whole=v=>Number.isSafeInteger(v)&&v>0?v:0;
 const N=checklistCeil(whole(isotope)/(ice.icicle.out.He*y));
 const hw1=checklistFloor(N*ice.icicle.out.HW*y),lo1=checklistFloor(N*ice.icicle.out.LO*y),sr1=checklistFloor(N*ice.icicle.out.Sr*y);
 const srShort=Math.max(0,whole(strontium)-sr1),hwShort=Math.max(0,whole(heavyWater)-hw1),loShort=Math.max(0,whole(ozone)-lo1);
 const M=Math.max(checklistCeil(srShort/(kry.Sr*y)),checklistCeil(hwShort/(kry.HW*y)),checklistCeil(loShort/(kry.LO*y)));
 return {icicle:N,krystallos:M,heavyWater:hw1,liquidOzone:lo1,ozoneGift:Math.max(0,lo1+checklistFloor(M*kry.LO*y)-whole(ozone)),
  strontiumShort:srShort,heavyWaterShort:hwShort,ozoneShort:loShort};
}
const checklistUsable=o=>!!o&&o.available&&checklistNumber(o.total);
function checklistCheapest(options){
 let best=null;
 for(const o of options)if(checklistUsable(o)&&(best==null||o.total<best.total))best=o;
 return best;
}
// steps=[{id,options:[{key,total,available}]}] for the buying steps 1–2 (3–6 cost nothing).
// base = revenue − installation − outbound (null when unknown); bp = blueprint cost (0 when not counted, null without a price).
function checklistRecommend({steps,mode,done={},over={},base,bp=0}){
 const find=(options,key)=>options.find(o=>o.key===key);
 const ownKey=(step,options)=>{const key=over[step.id];return key&&checklistUsable(find(options,key))?key:null;};
 const budget=checklistNumber(base)&&checklistNumber(bp)?base-bp:null;
 const recommended={},chosen={};
 const priced=(choices)=>{let sum=0;for(const step of steps){const o=find(step.options,choices[step.id]);if(!checklistUsable(o))return null;sum+=o.total;}return sum;};
 steps.forEach((step,i)=>{
  const options=step.options;
  let pick=checklistCheapest(options)?.key??null;
  if(mode==='fast'&&budget!=null){
   // Greedy by convenience: earlier steps as chosen, later ones fixed (done/own choice) or at their cheapest.
   for(const key of CHECKLIST_FAST){
    if(!checklistUsable(find(options,key)))continue;
    const trial={...chosen,[step.id]:key};
    for(const later of steps.slice(i+1)){
     trial[later.id]=done[later.id]??ownKey(later,later.options)??checklistCheapest(later.options)?.key;
    }
    const spent=priced(trial);
    if(spent!=null&&budget-spent>0){pick=key;break;}
   }
  }
  recommended[step.id]=pick;
  chosen[step.id]=done[step.id]??ownKey(step,options)??pick;
 });
 // Done steps are facts, not proposals: both mixes keep them, so «extra» only measures the open own choices.
 const materials=priced(chosen),reference=priced(Object.fromEntries(steps.map(step=>[step.id,done[step.id]??recommended[step.id]])));
 const cost=materials==null||!checklistNumber(bp)?null:materials+bp;
 const recommendedCost=reference==null||!checklistNumber(bp)?null:reference+bp;
 const profit=cost!=null&&checklistNumber(base)?base-cost:null;
 return {recommended,chosen,cost,recommendedCost,extra:cost!=null&&recommendedCost!=null?cost-recommendedCost:null,profit,loss:profit!=null&&profit<0};
}
const checklistDefaults=()=>({v:2,done:{},mode:'profit',includeBp:false,over:{},custom:{}});
const checklistClone=state=>JSON.parse(serializeChecklist(state));
// Changing the priority clears own choices of unfinished steps; done steps and your prices stay.
function checklistSetMode(state,mode){
 if(!['profit','fast'].includes(mode))return state;
 // A done step never keeps an own choice (checklistDone clears it), so every own choice left is an unfinished one.
 const next=checklistClone(state);next.mode=mode;next.over={};
 return next;
}
// PASOS-FALTA-01: steps already covered by your inventory are derived «have» (never stored, recalculated each time).
// steps=[{id,rows}] buying steps (qty = what is missing; null = unknown); chosen = rec.chosen; done = state.done.
// A buying step is «have» when every row misses exactly 0. The haul is «have» only when both buying steps are
// resolved (done or have) and none travels from Jita (order/instant with something to get; unknown counts as travelling).
function checklistDerived({steps,chosen,done}){
 const have=steps.filter(s=>s.rows.every(r=>r.qty===0)).map(s=>s.id);
 const resolved=steps.every(s=>Object.hasOwn(done,s.id)||have.includes(s.id));
 const travels=steps.some(s=>!have.includes(s.id)&&['order','instant'].includes(chosen[s.id])&&s.rows.some(r=>r.qty!==0));
 return resolved&&!travels?[...have,'haul']:have;
}
// The next step is the first one neither done nor derived: if stock drops again, a covered step comes back as current.
const checklistNext=(state,derived=[])=>CHECKLIST_STEPS.find(id=>!Object.hasOwn(state.done,id)&&!derived.includes(id));
// Status per step: done (marked by you, always wins) | have (derived) | current (= next) | locked.
function checklistProgress(state,derived=[]){
 const next=checklistNext(state,derived)??null,status={};
 for(const id of CHECKLIST_STEPS)status[id]=Object.hasOwn(state.done,id)?'done':derived.includes(id)?'have':id===next?'current':'locked';
 return {status,next,count:CHECKLIST_STEPS.filter(id=>status[id]==='done'||status[id]==='have').length};
}
// Marking a step freezes its effective choice (steps 1–2) or true (3–6). Only the next step can be marked: a derived one never.
function checklistDone(state,id,key,derived=[]){
 if(checklistNext(state,derived)!==id)return state;
 const buy=CHECKLIST_BUY_STEPS.includes(id);
 if(buy&&!CHECKLIST_OPTIONS.includes(key))return state;
 const next=checklistClone(state);next.done[id]=buy?key:true;delete next.over[id];
 return next;
}
// Undo only the last done step; a frozen choice other than the current recommendation becomes an own choice again.
function checklistUndo(state,id,recommended){
 const done=CHECKLIST_STEPS.filter(step=>Object.hasOwn(state.done,step));
 if(done.at(-1)!==id)return state;
 const next=checklistClone(state),frozen=next.done[id];delete next.done[id];
 if(CHECKLIST_BUY_STEPS.includes(id)&&frozen!==recommended)next.over[id]=frozen;
 return next;
}
const checklistStepValue=(id,value,buy)=>buy.includes(id)?CHECKLIST_OPTIONS.includes(value):value===true;
const checklistPrices=entry=>{const kept={};if(checklistObject(entry))for(const key of CHECKLIST_EDITABLE)if(checklistIsk(entry[key]))kept[key]=entry[key];return kept;};
// Defensive reader of one plan: anything unreadable gives the defaults and each invalid field is dropped on its own.
// Plan v:2 = six steps, each done step checked on its own (derived steps may leave gaps). Plan v:1 = the old seven
// steps (contiguous prefix), migrated (PASOS-MIGRA-01): the joined ice step is done only if ice and ozone were.
function readChecklistPlan(raw){
 const out=checklistDefaults();
 let data=raw;
 try{if(typeof raw==='string')data=JSON.parse(raw);}catch(e){return out;}
 if(!checklistObject(data)||(data.v!==1&&data.v!==2))return out;
 if(['profit','fast'].includes(data.mode))out.mode=data.mode;
 if(typeof data.includeBp==='boolean')out.includeBp=data.includeBp;
 const done=checklistObject(data.done)?data.done:{},over=checklistObject(data.over)?data.over:{},custom=checklistObject(data.custom)?data.custom:{};
 const option=v=>CHECKLIST_OPTIONS.includes(v)?v:null;
 let frozen=null,prices={pi:checklistPrices(custom.pi),ice:checklistPrices(custom.ice)};
 if(data.v===2){
  for(const id of CHECKLIST_STEPS)if(Object.hasOwn(done,id)&&checklistStepValue(id,done[id],CHECKLIST_BUY_STEPS))out.done[id]=done[id];
 }else{
  const old={};
  for(const id of CHECKLIST_V1_STEPS){if(!Object.hasOwn(done,id)||!checklistStepValue(id,done[id],CHECKLIST_V1_BUY))break;old[id]=done[id];}
  for(const id of CHECKLIST_STEPS)if(Object.hasOwn(old,id)&&(id!=='ice'||Object.hasOwn(old,'ozone')))out.done[id]=old[id];
  if(Object.hasOwn(old,'ice')&&!Object.hasOwn(old,'ozone'))frozen=old.ice;
  // Own prices: ice + ozone = the joined step's total; ozone alone has no joined total to map to and is dropped.
  const ozone=checklistPrices(custom.ozone);
  for(const [key,value] of Object.entries(prices.ice))if(Object.hasOwn(ozone,key)&&checklistIsk(value+ozone[key]))prices.ice[key]=value+ozone[key];
 }
 for(const id of CHECKLIST_BUY_STEPS){
  if(Object.hasOwn(out.done,id))continue;
  const pick=id==='ice'?frozen??option(over.ice)??(data.v===1?option(over.ozone):null):option(over[id]);
  if(pick)out.over[id]=pick;
 }
 for(const id of CHECKLIST_BUY_STEPS)if(Object.keys(prices[id]).length)out.custom[id]=prices[id];
 if(checklistIsk(custom.bp))out.custom.bp=custom.bp;
 return out;
}
// ESI-ACC-001 (REVISION-2-1 P1): a v:1 plan in a backup is valid only when readChecklistPlan migrates everything it
// carries: done = a prefix of the seven old steps with their values; own choices only for buying steps not done;
// own prices only of the editable options. The migration's own merges (ozone into ice) stay valid.
function checklistV1Valid(data){
 if(!checklistObject(data)||data.v!==1||Object.keys(data).some(k=>!['v','done','mode','includeBp','over','custom'].includes(k)))return false;
 if(data.mode!==undefined&&!['profit','fast'].includes(data.mode)||data.includeBp!==undefined&&typeof data.includeBp!=='boolean')return false;
 // REVISION-3-2 P1: only an absent field defaults to empty; an explicit null is a value the reader would discard.
 const done=data.done===undefined?{}:data.done,over=data.over===undefined?{}:data.over,custom=data.custom===undefined?{}:data.custom;
 if(![done,over,custom].every(checklistObject))return false;
 const ids=Object.keys(done),prefix=CHECKLIST_V1_STEPS.slice(0,ids.length);
 // REVISION-2-2 P1: exactly a prefix of the seven steps; any other key is one the reader drops.
 if(ids.length>CHECKLIST_V1_STEPS.length||!ids.every(id=>prefix.includes(id)))return false;
 if(!prefix.every(id=>Object.hasOwn(done,id)&&checklistStepValue(id,done[id],CHECKLIST_V1_BUY)))return false;
 if(!Object.entries(over).every(([id,v])=>CHECKLIST_V1_BUY.includes(id)&&!Object.hasOwn(done,id)&&CHECKLIST_OPTIONS.includes(v)))return false;
 const prices=entry=>checklistObject(entry)&&Object.entries(entry).every(([k,v])=>CHECKLIST_EDITABLE.includes(k)&&checklistIsk(v));
 return Object.entries(custom).every(([id,v])=>id==='bp'?checklistIsk(v):CHECKLIST_V1_BUY.includes(id)&&prices(v))&&
  // REVISION-4-1 P1: an ozone price is kept only by adding it to the same ice price; alone, the reader drops it.
  Object.keys(custom.ozone??{}).every(k=>Object.hasOwn(custom.ice??{},k)&&checklistIsk(custom.ice[k]+custom.ozone[k]));
}
// Whitelist writer of one plan: confirm, copied, editing and draft can never reach storage.
function serializeChecklist(state){
 const {done,mode,includeBp,over,custom}=state;
 return JSON.stringify({v:2,done,mode,includeBp,over,custom});
}
// Stored value: {v:1, plans:{<Fuel Block type id>: plan v:2}}. Choices and prices belong to one recipe, so switching
// recipe shows that recipe's own plan and the previous one stays untouched for when you come back.
const checklistFuelKey=fuel=>/^[1-9]\d{0,9}$/.test(String(fuel))?String(fuel):null;
function checklistPlans(raw){
 let data=raw;
 try{if(typeof raw==='string')data=JSON.parse(raw);}catch(e){return {};}
 const plans={};
 if(!checklistObject(data)||data.v!==1||!checklistObject(data.plans))return plans;
 for(const [fuel,plan] of Object.entries(data.plans)){const key=checklistFuelKey(fuel);if(key&&checklistObject(plan))plans[key]=readChecklistPlan(plan);}
 return plans;
}
function readProductionChecklist(raw,fuel){
 const key=checklistFuelKey(fuel),plans=checklistPlans(raw);
 return key&&Object.hasOwn(plans,key)?plans[key]:checklistDefaults();
}
// The text to store after setting (or, with state null, removing) one recipe's plan; null = nothing left to store.
function writeProductionChecklist(raw,fuel,state){
 const key=checklistFuelKey(fuel),plans=checklistPlans(raw);
 if(key){if(state)plans[key]=JSON.parse(serializeChecklist(state));else delete plans[key];}
 const out={};for(const [id,plan] of Object.entries(plans))out[id]=JSON.parse(serializeChecklist(plan));
 return Object.keys(out).length?JSON.stringify({v:1,plans:out}):null;
}
// Every change is an operation on the plan as currently stored (another tab may have changed it): op(stored plan)
// returns the next plan, or null to reset it. A stale view therefore never restores or overwrites what is stored.
function checklistApply(raw,fuel,op){
 const next=op(readProductionChecklist(raw,fuel)),text=writeProductionChecklist(raw,fuel,next);
 return {state:readProductionChecklist(text,fuel),text};
}
