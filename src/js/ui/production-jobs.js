// Local job timer for Production (FB-JOBS-01). Pure helpers only: the UI owns the browser storage, DOM and clock.
// The calendar is derived from one fixed snapshot, so it survives reloads and never drifts.
// v:1 batches (one pool of `slots`) stay readable and keep their calendar; new batches are v:2 with the split per character.
const PRODUCTION_JOBS_KEY='mm.production.jobs.v1';
// FB-SPLIT-01: the plan per character, kept apart from the timer so closing a batch never erases it.
const PRODUCTION_PLAN_KEY='mm.production.plan.v1';
// FB-PLAN-03: v:2 keeps one entry per character {jobs,runs,me,te} with its optional name and «Igual» (same, Alts only).
// A v:1 split (job counts only) migrates with the global runs/ME/TE given in defaults; jobs above 11 are cut to 11.
// Read entry by entry and field by field: an invalid value is ignored (the default stands) and never discards the rest.
function readProductionPlan(raw,defaults=PRODUCTION_GROUP_DEFAULTS){
 const limits=PRODUCTION_GROUP_LIMITS,keys=Object.keys(limits);
 const inRange=(k,v)=>Number.isSafeInteger(v)&&v>=limits[k][0]&&v<=limits[k][1];
 const base=Object.fromEntries(keys.map(k=>[k,inRange(k,defaults?.[k])?defaults[k]:PRODUCTION_GROUP_DEFAULTS[k]]));
 // Jobs are never invalid for being many: they are cut to the 11 slots of one character.
 const jobs=v=>Number.isSafeInteger(v)&&v>=1?Math.min(v,limits.jobs[1]):null;
 const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
 let chars=[];
 try{
  const plan=JSON.parse(raw);
  if(plan?.v===1&&Array.isArray(plan.split))chars=plan.split.map(jobs).filter(n=>n!=null).map(n=>({...base,jobs:n}));
  else if(plan?.v===2&&Array.isArray(plan.chars))chars=plan.chars.filter(object).map(c=>{
   const out={...base,jobs:jobs(c.jobs)??base.jobs};
   for(const k of ['runs','me','te'])if(inRange(k,c[k]))out[k]=c[k];
   if(typeof c.name==='string'&&c.name.trim())out.name=c.name.trim().slice(0,40);
   if(c.same===true)out.same=true;
   // FB-IMPL-01: only true is an implant; anything else is none.
   if(c.implante===true)out.implante=true;
   return out;
  });
 }catch(e){}
 if(!chars.length)chars=[{...base}];
 // Main is never «Igual»: there is nothing to copy from.
 delete chars[0].same;
 return chars;
}
// CAMBIO-2: a new plan (nothing stored) starts with Main's implant checked, and so does an added character (an Alt
// «Igual» to Main with the last character's jobs). A stored plan without the field keeps it unchecked.
const productionDefaultPlan=defaults=>readProductionPlan(null,defaults).map(c=>({...c,implante:true}));
function productionNewChar(chars){
 const main=chars[0],last=chars.at(-1);
 return {jobs:last.jobs,runs:main.runs,me:main.me,te:main.te,same:true,implante:true};
}
// REVISION-2-1: a v:1 plan that loses jobs to the cut ({from,to} totals), else null. The UI keeps such a plan stored
// as it was until the user confirms the cut, so no unrelated edit replaces it silently.
function productionPlanCut(raw){
 try{
  const plan=JSON.parse(raw);
  if(plan?.v!==1||!Array.isArray(plan.split))return null;
  const kept=plan.split.filter(v=>Number.isSafeInteger(v)&&v>=1);
  const from=kept.reduce((a,n)=>a+n,0),to=kept.reduce((a,n)=>a+Math.min(n,PRODUCTION_GROUP_LIMITS.jobs[1]),0);
  return from>to?{from,to}:null;
 }catch(e){return null;}
}
// FB-REP-01: the repeat ×N of a v:2 plan, read on its own so readProductionPlan keeps returning the characters. None or invalid is 1.
function readProductionRepeat(raw){
 try{const plan=JSON.parse(raw);return plan?.v===2&&Array.isArray(plan.chars)&&productionRepeatValid(plan.repeat)?plan.repeat:1;}
 catch(e){return 1;}
}
// The stored form of a plan: only what a character really has. The implant and a repeat above 1 only when set.
const productionPlanText=(chars,repeat=1)=>JSON.stringify({v:2,chars:chars.map(({jobs,runs,me,te,name,same,implante},i)=>({jobs,runs,me,te,...(name?{name}:{}),...(i&&same?{same:true}:{}),...(implante===true?{implante:true}:{})})),
 ...(productionRepeatValid(repeat)&&repeat>1?{repeat}:{})});
// REVISION-2-1: perChar (one job length per character, from the group estimate) is a compatible extension of v:2;
// perJob stays the slowest one, so a version that ignores perChar still reads the batch.
// FB-JOBS-02: repeat (2–99, the plan's ×N) is another compatible extension: each job lasts N batches in a row; perJob and
// perChar stay the length of one batch. A version that ignores it shows one batch.
function jobsBatchFrom(plan,estimate,recipe,now,id){
 const perChar=estimate.groups?.length===plan.split.length?{perChar:estimate.groups.map(g=>g.seconds)}:{};
 const repeat=productionRepeatValid(estimate.repeat)&&estimate.repeat>1?{repeat:estimate.repeat}:{};
 return {v:2,id,fuel:recipe.id,bp:recipe.bp,runs:plan.runs,jobs:plan.jobs,split:[...plan.split],perJob:estimate.perJobSeconds,...perChar,...repeat,startedAt:now,marks:{}};
}
// {batch} (null when nothing is stored) or {unreadable:true}: anything this version cannot trust is left untouched.
function readJobsBatch(raw){
 if(raw==null)return {batch:null};
 try{
  const b=JSON.parse(raw),whole=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=1&&v<=max;
  const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const pool=b?.v===1?whole(b.slots):b?.v===2&&productionSplitValid(b.split)&&b.split.reduce((a,n)=>a+n,0)===b.jobs&&
   (b.perChar===undefined||Array.isArray(b.perChar)&&b.perChar.length===b.split.length&&b.perChar.every(s=>Number.isFinite(s)&&s>0))&&
   (b.repeat===undefined||productionRepeatValid(b.repeat));
  const valid=object(b)&&pool&&typeof b.id==='string'&&b.id!==''&&FUEL_RECIPES.some(r=>r.id===b.fuel)&&
   whole(b.jobs,10000)&&whole(b.runs)&&Number.isFinite(b.perJob)&&b.perJob>0&&Number.isFinite(b.startedAt)&&
   object(b.marks)&&Object.entries(b.marks).every(([i,mark])=>/^\d+$/.test(i)&&Number(i)<b.jobs&&(mark==='done'||mark==='cancel'));
  return valid?{batch:b}:{unreadable:true};
 }catch(e){return {unreadable:true};}
}
// Read-modify-write over what is stored now, never over the memory copy. Only outcome 'ok' may be written
// (next===null deletes); any other outcome leaves storage alone and next is the batch to show instead.
// op.replace is the unreadable raw value the user agreed to discard: it authorizes that content and no other.
function mutateJobsBatch(raw,expectId,op){
 const {batch=null,unreadable}=readJobsBatch(raw);
 if(op.start){
  if(batch)return {next:batch,outcome:'adopted'};
  return unreadable&&op.replace!==raw?{next:null,outcome:'unreadable'}:{next:op.start,outcome:'ok'};
 }
 if(!batch||batch.id!==expectId)return {next:batch,outcome:'stale'};
 if(op.close)return {next:null,outcome:'ok'};
 const current=batch.marks[op.mark];
 if(current&&current!==op.value)return {next:batch,outcome:'stale'};
 return {next:{...batch,marks:{...batch.marks,[op.mark]:op.value}},outcome:'ok'};
}
// The value this tab shows and builds marks on; whether storage may be written is decided from a real read.
// raw is undefined when storage cannot be read. local describes what could not be persisted:
// unsaved 'new' (the batch never got in) or 'changed' (a mark did not), closedId (a delete that failed).
function jobsSource(raw,{batch,unsaved,closedId}){
 if(raw===undefined)return batch?JSON.stringify(batch):null;
 let stored=readJobsBatch(raw).batch??null;
 if(stored&&stored.id===closedId)stored=raw=null;
 if(!unsaved||!batch)return raw;
 if(stored)return stored.id===batch.id?JSON.stringify({...stored,marks:{...batch.marks,...stored.marks}}):raw;
 return unsaved==='new'?JSON.stringify(batch):raw;
}
// The wave of every job, its length in seconds and, in v:2, its character. v:1: floor(i/slots). v:2: jobs go to P1, P2…
// in order and the wave is floor(k/11) within the character; the length is the character's own when perChar is stored.
// FB-JOBS-02: with repeat each job runs its N batches in a row, so its length is N times one batch.
function jobsCalendar(batch){
 if(batch.v!==2)return Array.from({length:batch.jobs},(_,index)=>({wave:Math.floor(index/batch.slots),length:batch.perJob}));
 const n=batch.repeat??1;
 return batch.split.flatMap((jobs,c)=>Array.from({length:jobs},(_,k)=>({char:c+1,wave:Math.floor(k/PRODUCTION_SLOTS_PER_CHARACTER),length:(batch.perChar?.[c]??batch.perJob)*n})));
}
// «Lote k de N»: which of the N batches is running now, by the slowest job (perJob); it stays on N once all have run.
function jobsLot(batch,now){
 const n=batch.repeat??1;
 return {k:Math.max(1,Math.min(n,Math.floor((now-batch.startedAt)/(batch.perJob*1000))+1)),n};
}
// Job i starts when its wave does; a mark wins over the clock. Finishing early never moves the calendar.
function jobsView(batch,now){
 const calendar=jobsCalendar(batch);
 let hasPending=false;
 const list=Array.from({length:batch.jobs},(_,index)=>{
  const {char,wave}=calendar[index],length=calendar[index].length*1000,who=char?{char}:{};
  const mark=batch.marks[index];
  if(mark)return {index,...who,status:mark==='done'?'done':'cancelled',left:null,progress:0};
  const start=batch.startedAt+wave*length,end=start+length;
  if(now>=end)return {index,...who,status:'ready',left:0,progress:1};
  hasPending=true;
  return now<start?{index,...who,status:'queued',left:calendar[index].length,progress:0}:
   {index,...who,status:'active',left:(end-now)/1000,progress:(now-start)/length};
 });
 return {list,hasPending};
}
// Summary of a started batch: finished over not cancelled, and the seconds until its last pending wave ends.
function jobsBatchProgress(batch,now){
 const calendar=jobsCalendar(batch);
 let done=0,total=0,end=now;
 for(const {index,status} of jobsView(batch,now).list){
  if(status==='cancelled')continue;
  total++;
  if(status==='done'||status==='ready')done++;
  else end=Math.max(end,batch.startedAt+(calendar[index].wave+1)*calendar[index].length*1000);
 }
 return {done,total,left:(end-now)/1000};
}
