// FB-CHECKLIST-01: Fuel Blocks step-by-step plan (brief §6/§13). Pure: no DOM, settings or storage.
// Option costs, the recommendation (maximum profit / fastest to get without a loss), mining figures and
// the defensive reader/writer of mm.production.checklist.v1 (one plan per Fuel Block). Quotes, rates and tariffs come in as arguments.
const PRODUCTION_CHECKLIST_KEY='mm.production.checklist.v1';
const CHECKLIST_STEPS=['pi','ice','ozone','haul','stock','jobs','sell'];
const CHECKLIST_BUY_STEPS=['pi','ice','ozone'];
// List order (make always first); ties in maximum profit follow it.
const CHECKLIST_OPTIONS=['make','contract','order','instant','local'];
// Relative convenience for «Fastest to get», no times: instant > local > contract > order > make.
const CHECKLIST_FAST=['instant','local','contract','order','make'];
const CHECKLIST_EDITABLE=['contract','order','instant','local'];
// Brief §13, region Catch (constant, no setting): yield per unit of ice at 100%. Verify against the SDE;
// the Node test compares them with REFINE in src/refine.js («Clear Icicle IV-Grade» = key «Enriched Clear Icicle»).
const CHECKLIST_ICE={icicle:{name:'Clear Icicle IV-Grade',out:{He:483,HW:104,LO:55,Sr:1}},krystallos:{HW:173,LO:691,Sr:173},darkGlitter:{HW:691,LO:1381,Sr:69}};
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
// Isotopes from Clear Icicle IV-Grade; whatever Strontium/Heavy Water is still short comes from Krystallos.
function iceMiningPlan({isotope,heavyWater,strontium},pct){
 if(!checklistNumber(pct)||pct<=0||pct>100)return null;
 const y=pct/100,ice=CHECKLIST_ICE,whole=v=>Number.isSafeInteger(v)&&v>0?v:0;
 const N=checklistCeil(whole(isotope)/(ice.icicle.out.He*y));
 const hw1=checklistFloor(N*ice.icicle.out.HW*y),lo1=checklistFloor(N*ice.icicle.out.LO*y),sr1=checklistFloor(N*ice.icicle.out.Sr*y);
 const srShort=Math.max(0,whole(strontium)-sr1),hwShort=Math.max(0,whole(heavyWater)-hw1);
 const M=checklistCeil(Math.max(srShort,hwShort)/(ice.krystallos.Sr*y));
 return {icicle:N,krystallos:M,heavyWater:hw1,ozoneGift:lo1+checklistFloor(M*ice.krystallos.LO*y),strontiumShort:srShort,heavyWaterShort:hwShort};
}
// Liquid Ozone from Dark Glitter.
function ozoneMiningPlan(ozone,pct){
 if(!checklistNumber(pct)||pct<=0||pct>100)return null;
 return checklistCeil((Number.isSafeInteger(ozone)&&ozone>0?ozone:0)/(CHECKLIST_ICE.darkGlitter.LO*pct/100));
}
// A step can carry gift options: the ozone step uses them when the ice step is mined (§13).
const checklistStepOptions=(step,chosen)=>step.gift&&chosen[step.gift.step]===step.gift.key?step.gift.options:step.options;
const checklistUsable=o=>!!o&&o.available&&checklistNumber(o.total);
function checklistCheapest(options){
 let best=null;
 for(const o of options)if(checklistUsable(o)&&(best==null||o.total<best.total))best=o;
 return best;
}
// steps=[{id,options:[{key,total,available}],gift?}] for steps 1–3 (4–7 cost nothing).
// base = revenue − installation − outbound (null when unknown); bp = blueprint cost (0 when not counted, null without a price).
function checklistRecommend({steps,mode,done={},over={},base,bp=0}){
 const find=(options,key)=>options.find(o=>o.key===key);
 const ownKey=(step,options)=>{const key=over[step.id];return key&&checklistUsable(find(options,key))?key:null;};
 const budget=checklistNumber(base)&&checklistNumber(bp)?base-bp:null;
 const recommended={},chosen={};
 const priced=(choices)=>{let sum=0;for(const step of steps){const o=find(checklistStepOptions(step,choices),choices[step.id]);if(!checklistUsable(o))return null;sum+=o.total;}return sum;};
 steps.forEach((step,i)=>{
  const options=checklistStepOptions(step,chosen);
  let pick=checklistCheapest(options)?.key??null;
  if(mode==='fast'&&budget!=null){
   // Greedy by convenience: earlier steps as chosen, later ones fixed (done/own choice) or at their cheapest.
   for(const key of CHECKLIST_FAST){
    if(!checklistUsable(find(options,key)))continue;
    const trial={...chosen,[step.id]:key};
    for(const later of steps.slice(i+1)){
     const laterOptions=checklistStepOptions(later,trial),fixed=done[later.id]??ownKey(later,laterOptions);
     trial[later.id]=fixed??checklistCheapest(laterOptions)?.key;
    }
    const spent=priced(trial);
    if(spent!=null&&budget-spent>0){pick=key;break;}
   }
  }
  recommended[step.id]=pick;
  chosen[step.id]=done[step.id]??ownKey(step,options)??pick;
 });
 // The recommended mix is priced with its own chain of choices (its ozone gift depends on its ice choice).
 // Done steps are facts, not proposals: both mixes keep them, so «extra» only measures the open own choices.
 const materials=priced(chosen),reference=priced(Object.fromEntries(steps.map(step=>[step.id,done[step.id]??recommended[step.id]])));
 const cost=materials==null||!checklistNumber(bp)?null:materials+bp;
 const recommendedCost=reference==null||!checklistNumber(bp)?null:reference+bp;
 const profit=cost!=null&&checklistNumber(base)?base-cost:null;
 return {recommended,chosen,cost,recommendedCost,extra:cost!=null&&recommendedCost!=null?cost-recommendedCost:null,profit,loss:profit!=null&&profit<0};
}
const checklistDefaults=()=>({v:1,done:{},mode:'profit',includeBp:false,over:{},custom:{}});
const checklistClone=state=>JSON.parse(serializeChecklist(state));
// Changing the priority clears own choices of unfinished steps; done steps and your prices stay.
function checklistSetMode(state,mode){
 if(!['profit','fast'].includes(mode))return state;
 // A done step never keeps an own choice (checklistDone clears it), so every own choice left is an unfinished one.
 const next=checklistClone(state);next.mode=mode;next.over={};
 return next;
}
const checklistNext=state=>CHECKLIST_STEPS.find(id=>!Object.hasOwn(state.done,id));
// Marking a step freezes its effective choice (steps 1–3) or true (4–7). Only the next step can be marked.
function checklistDone(state,id,key){
 if(checklistNext(state)!==id)return state;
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
// Defensive reader of one plan: anything unreadable gives the defaults and each invalid field is dropped on its own.
function readChecklistPlan(raw){
 const out=checklistDefaults();
 let data=raw;
 try{if(typeof raw==='string')data=JSON.parse(raw);}catch(e){return out;}
 if(!checklistObject(data)||data.v!==1)return out;
 if(['profit','fast'].includes(data.mode))out.mode=data.mode;
 if(typeof data.includeBp==='boolean')out.includeBp=data.includeBp;
 if(checklistObject(data.done)){
  for(const id of CHECKLIST_STEPS){
   const value=data.done[id],ok=CHECKLIST_BUY_STEPS.includes(id)?CHECKLIST_OPTIONS.includes(value):value===true;
   if(!Object.hasOwn(data.done,id)||!ok)break;
   out.done[id]=value;
  }
 }
 if(checklistObject(data.over))
  for(const id of CHECKLIST_BUY_STEPS)if(!Object.hasOwn(out.done,id)&&CHECKLIST_OPTIONS.includes(data.over[id]))out.over[id]=data.over[id];
 if(checklistObject(data.custom)){
  for(const id of CHECKLIST_BUY_STEPS){
   const entry=data.custom[id];if(!checklistObject(entry))continue;
   const kept={};for(const key of CHECKLIST_EDITABLE)if(checklistIsk(entry[key]))kept[key]=entry[key];
   if(Object.keys(kept).length)out.custom[id]=kept;
  }
  if(checklistIsk(data.custom.bp))out.custom.bp=data.custom.bp;
 }
 return out;
}
// Whitelist writer of one plan: confirm, copied, editing and draft can never reach storage.
function serializeChecklist(state){
 const {done,mode,includeBp,over,custom}=state;
 return JSON.stringify({v:1,done,mode,includeBp,over,custom});
}
// Stored value: {v:1, plans:{<Fuel Block type id>: plan}}. Choices and prices belong to one recipe, so switching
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
