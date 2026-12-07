// Local job timer for Production (FB-JOBS-01). Pure helpers only: the UI owns the browser storage, DOM and clock.
// The calendar is derived from one fixed snapshot, so it survives reloads and never drifts.
const PRODUCTION_JOBS_KEY='mm.production.jobs.v1';
function jobsBatchFrom(plan,estimate,recipe,now,id){
 return {v:1,id,fuel:recipe.id,bp:recipe.bp,runs:plan.runs,jobs:plan.jobs,slots:plan.slots,perJob:estimate.perJobSeconds,startedAt:now,marks:{}};
}
// {batch} (null when nothing is stored) or {unreadable:true}: anything this version cannot trust is left untouched.
function readJobsBatch(raw){
 if(raw==null)return {batch:null};
 try{
  const b=JSON.parse(raw),whole=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=1&&v<=max;
  const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const valid=object(b)&&b.v===1&&typeof b.id==='string'&&b.id!==''&&FUEL_RECIPES.some(r=>r.id===b.fuel)&&
   whole(b.jobs,10000)&&whole(b.runs)&&whole(b.slots)&&Number.isFinite(b.perJob)&&b.perJob>0&&Number.isFinite(b.startedAt)&&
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
// Job i starts when its wave does; a mark wins over the clock. Finishing early never moves the calendar.
function jobsView(batch,now){
 const length=batch.perJob*1000;
 let hasPending=false;
 const list=Array.from({length:batch.jobs},(_,index)=>{
  const mark=batch.marks[index];
  if(mark)return {index,status:mark==='done'?'done':'cancelled',left:null,progress:0};
  const start=batch.startedAt+Math.floor(index/batch.slots)*length,end=start+length;
  if(now>=end)return {index,status:'ready',left:0,progress:1};
  hasPending=true;
  return now<start?{index,status:'queued',left:batch.perJob,progress:0}:
   {index,status:'active',left:(end-now)/1000,progress:(now-start)/length};
 });
 return {list,hasPending};
}
function jobsPage(list,page,size=11){
 const pages=Math.max(1,Math.ceil(list.length/size)),at=Math.min(pages-1,Math.max(0,page));
 return {items:list.slice(at*size,at*size+size),page:at,pages};
}
