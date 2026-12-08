// FB-JOBS-01: local job timer of Production. Pure helpers only; no DOM, storage or ESI.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const jobs=vm.runInNewContext(read('src/js/domain/production-materials.js')+read('src/js/domain/production-data.js')+read('src/js/domain/production.js')+read('src/js/ui/production-jobs.js')+
 '\n({jobsBatchFrom,readJobsBatch,mutateJobsBatch,jobsView,jobsPage,jobsSource,readProductionPlan,productionSplitValid,resizeSplit,productionSplitPills,jobsBatchProgress,PRODUCTION_JOBS_KEY,PRODUCTION_PLAN_KEY,recipes:FUEL_RECIPES})');
// Values built inside the vm belong to another realm: compare them as plain JSON.
const plain=value=>JSON.parse(JSON.stringify(value));
const T0=1_700_000_000_000,PER=3600;
const nitrogen=jobs.recipes.find(r=>r.id===4051);
const batch=(extra={})=>({v:1,id:'lot-x',fuel:4051,bp:4314,runs:200,jobs:13,slots:2,perJob:PER,startedAt:T0,marks:{},...extra});
const raw=extra=>JSON.stringify(batch(extra));
const statuses=(b,now)=>plain(jobs.jobsView(b,now).list.map(x=>x.status));

test('the snapshot copies the plan and its split, and takes the per-job time from the estimate',()=>{
 assert.equal(jobs.PRODUCTION_JOBS_KEY,'mm.production.jobs.v1');
 // FB-SPLIT-01: new batches are v:2 with the split per character, never slots.
 const plan={runs:200,jobs:13,split:[12,1]},made=jobs.jobsBatchFrom(plan,{perJobSeconds:PER},nitrogen,T0,'lot-x');
 const expected=batch({v:2,split:[12,1]});delete expected.slots;
 assert.deepEqual(plain(made),expected);
 plan.split.push(9);
 assert.deepEqual(plain(made.split),[12,1],'the snapshot never shares the live split');
});

test('13 jobs on 2 slots follow the fixed calendar derived from the start instant',()=>{
 const b=batch();
 assert.deepEqual(statuses(b,T0),['active','active',...Array(11).fill('queued')]);
 assert.deepEqual(statuses(b,T0+PER*1000),['ready','ready','active','active',...Array(9).fill('queued')]);
 const view=jobs.jobsView(b,T0+PER*1000+900_000);
 assert.equal(view.list.length,13);
 assert.equal(view.list[2].left,2700);
 assert.equal(view.list[2].progress,.25);
 assert.equal(view.list[0].left,0);
 assert.equal(view.list[4].left,PER);
 assert.equal(view.hasPending,true);
 const end=jobs.jobsView(b,T0+7*PER*1000);
 assert.ok(end.list.every(x=>x.status==='ready'&&x.left===0));
 assert.equal(end.hasPending,false);
 assert.ok(jobs.jobsView(b,T0+1e12).list.every(x=>x.left>=0),'remaining never goes negative');
 // A clock moved back keeps every job waiting, never a negative or longer-than-job figure.
 assert.ok(jobs.jobsView(b,T0-10_000).list.every(x=>x.status==='queued'&&x.left===PER&&x.progress===0));
});

test('marks win over the calendar and never advance the queue',()=>{
 const b=batch({marks:{0:'done',1:'cancel',5:'cancel'}});
 const now=statuses(b,T0);
 assert.deepEqual(now.slice(0,6),['done','cancelled','queued','queued','queued','cancelled']);
 assert.equal(statuses(b,T0+PER*1000)[2],'active');
});

test('a queued job keeps the batch pending even when nothing is running',()=>{
 const b=batch({jobs:2,slots:1,marks:{0:'done'}});
 const early=jobs.jobsView(b,T0+1000);
 assert.deepEqual(plain(early.list.map(x=>x.status)),['done','queued']);
 assert.equal(early.hasPending,true);
 assert.deepEqual(statuses(b,T0+PER*1000),['done','active']);
 assert.equal(jobs.jobsView(batch({jobs:2,slots:1,marks:{0:'done',1:'cancel'}}),T0).hasPending,false);
});

test('reading is defensive: anything this version cannot trust is unreadable and never throws',()=>{
 assert.deepEqual(plain(jobs.readJobsBatch(null)),{batch:null});
 assert.deepEqual(plain(jobs.readJobsBatch(raw())),{batch:batch()});
 assert.deepEqual(plain(jobs.readJobsBatch(raw({marks:{0:'done',12:'cancel'}}))).batch.marks,{0:'done',12:'cancel'});
 const noId=batch();delete noId.id;
 const bad=['','{','null','[]','7','"x"',raw({v:2}),raw({jobs:0}),raw({jobs:10001}),raw({jobs:1.5}),raw({runs:0}),raw({slots:0}),
  raw({perJob:0}),raw({perJob:-1}),raw({perJob:'3600'}),raw({startedAt:null}),raw({startedAt:'now'}),raw({fuel:34}),raw({id:''}),
  JSON.stringify(noId),raw({marks:null}),raw({marks:[]}),raw({marks:{0:'paused'}}),raw({marks:{13:'done'}}),raw({marks:{x:'done'}})];
 for(const text of bad)assert.deepEqual(plain(jobs.readJobsBatch(text)),{unreadable:true},text);
 assert.equal(jobs.readJobsBatch(raw({jobs:10000})).batch.jobs,10000);
});

// FB-SPLIT-01: v:1 batches keep their calendar; v:2 batches queue per character (11 slots each).
const v2=(extra={})=>{const b=batch({v:2,split:[12,1],...extra});delete b.slots;return b;};
test('a running v:1 batch keeps exactly the same calendar and marks',()=>{
 const legacy=raw({marks:{0:'done',4:'cancel'}}),read=jobs.readJobsBatch(legacy);
 assert.deepEqual(plain(read),{batch:batch({marks:{0:'done',4:'cancel'}})});
 for(const now of [T0,T0+PER*1000+900_000,T0+5*PER*1000]){
  const view=plain(jobs.jobsView(read.batch,now));
  // The v:1 rule as it was before the split existed: wave = floor(index/slots).
  const expected=Array.from({length:13},(_,index)=>{
   const mark={0:'done',4:'cancel'}[index];
   if(mark)return {index,status:mark==='done'?'done':'cancelled',left:null,progress:0};
   const start=T0+Math.floor(index/2)*PER*1000,end=start+PER*1000;
   if(now>=end)return {index,status:'ready',left:0,progress:1};
   return now<start?{index,status:'queued',left:PER,progress:0}:{index,status:'active',left:(end-now)/1000,progress:(now-start)/(PER*1000)};
  });
  assert.deepEqual(view.list,expected,String(now));
 }
 const marked=jobs.mutateJobsBatch(legacy,'lot-x',{mark:1,value:'done'});
 assert.equal(marked.outcome,'ok');
 assert.equal(marked.next.v,1);assert.equal(marked.next.slots,2);assert.equal(marked.next.split,undefined);
});
test('a v:2 batch queues each character on its own 11 slots',()=>{
 const read=jobs.readJobsBatch(JSON.stringify(v2()));
 assert.deepEqual(plain(read),{batch:v2()});
 const list=plain(jobs.jobsView(read.batch,T0).list);
 // P1 has jobs 0..11 (#12 waits for a second wave); P2 #1 is job 12 and starts at once.
 assert.deepEqual(list.map(x=>x.status),[...Array(11).fill('active'),'queued','active']);
 assert.deepEqual(list.map(x=>x.char),[...Array(12).fill(1),2]);
 assert.equal(jobs.jobsView(read.batch,T0+PER*1000).list[11].status,'active');
 const marked=jobs.mutateJobsBatch(JSON.stringify(v2()),'lot-x',{mark:12,value:'done'});
 assert.equal(marked.next.v,2);assert.deepEqual(plain(marked.next.split),[12,1]);
 const bad=[v2({split:[12,2]}),v2({jobs:100,split:Array(100).fill(1)}),v2({split:[13,0]}),v2({split:[12.5,.5]}),v2({split:'13'}),v2({split:[]}),v2({split:null}),
  v2({slots:2,split:undefined}),{...v2(),v:3}];
 for(const value of bad)assert.deepEqual(plain(jobs.readJobsBatch(JSON.stringify(value))),{unreadable:true},JSON.stringify(value));
 assert.equal(jobs.readJobsBatch(JSON.stringify(v2({jobs:6,split:[1,1,1,1,1,1]}))).batch.split.length,6);
});
test('the plan split is read defensively and falls back to [10]',()=>{
 assert.equal(jobs.PRODUCTION_PLAN_KEY,'mm.production.plan.v1');
 assert.deepEqual(plain(jobs.readProductionPlan(JSON.stringify({v:1,split:[10,9,11]}))),[10,9,11]);
 assert.deepEqual(plain(jobs.readProductionPlan(JSON.stringify({v:1,split:[1,1,1,1,1,1]}))),[1,1,1,1,1,1]);
 for(const text of [null,'','{','null','[]','7',JSON.stringify({v:2,split:[3]}),JSON.stringify({v:1}),JSON.stringify({v:1,split:[]}),
  JSON.stringify({v:1,split:[0]}),JSON.stringify({v:1,split:[1.5]}),JSON.stringify({v:1,split:['3']}),JSON.stringify({v:1,split:Array(100).fill(1)}),
  JSON.stringify({v:1,split:[5000,5001]}),JSON.stringify({v:1,split:{0:3}})])
  assert.deepEqual(plain(jobs.readProductionPlan(text)),[10],String(text));
});

// FB-PLAN-02: the cap of 6 characters was a mistake of the brief; 99 only guards the input.
test('the split takes up to 99 characters and nothing else changes',()=>{
 for(const split of [Array(20).fill(10),Array(7).fill(1),Array(99).fill(1)])assert.equal(jobs.productionSplitValid(split),true,String(split.length));
 for(const split of [Array(100).fill(1),[],[0],[1.5],['3'],[5000,5001]])assert.equal(jobs.productionSplitValid(split),false,JSON.stringify(split).slice(0,60));
 const twenty=Array(20).fill(10);
 assert.deepEqual(plain(jobs.readProductionPlan(JSON.stringify({v:1,split:twenty}))),twenty);
 assert.equal(jobs.readJobsBatch(JSON.stringify(v2({jobs:200,split:twenty}))).batch.split.length,20);
});
test('changing the number of characters keeps their values; new ones copy the last',()=>{
 assert.deepEqual(plain(jobs.resizeSplit([10,9,11],5)),[10,9,11,11,11]);
 assert.deepEqual(plain(jobs.resizeSplit([10,9,11,11,11],2)),[10,9]);
 assert.deepEqual(plain(jobs.resizeSplit([10,NaN],3).slice(2)),[1]);
 assert.deepEqual(plain(jobs.resizeSplit([4,0],3).slice(2)),[1]);
});
test('pills: one per character up to 12, then equal neighbours are grouped and the rest counted',()=>{
 const pills=split=>plain(jobs.productionSplitPills(split));
 assert.deepEqual(pills([10,10,11]),[{from:1,to:1,value:10},{from:2,to:2,value:10},{from:3,to:3,value:11}]);
 assert.equal(pills(Array(12).fill(10)).length,12);
 assert.deepEqual(pills(Array(20).fill(10)),[{from:1,to:20,value:10}]);
 const alternate=pills(Array.from({length:20},(_,i)=>i%2?9:10));
 assert.equal(alternate.length,12);
 assert.deepEqual(alternate[10],{from:11,to:11,value:10});
 assert.deepEqual(alternate[11],{more:9});
 assert.deepEqual(pills([...Array(6).fill(10),...Array(7).fill(9)]),[{from:1,to:6,value:10},{from:7,to:13,value:9}]);
 // An unfinished draft never joins a valid group.
 assert.deepEqual(pills([...Array(12).fill(10),NaN]),[{from:1,to:12,value:10},{from:13,to:13,value:null}]);
});
test('the progress of a started batch follows the same calendar as its list, v:1 and v:2',()=>{
 const progress=(b,now)=>plain(jobs.jobsBatchProgress(b,now));
 // v:1: 13 jobs on 2 slots are 7 waves.
 const one=batch({marks:{0:'done',4:'cancel'}});
 assert.deepEqual(progress(one,T0),{done:1,total:12,left:7*PER});
 assert.deepEqual(progress(one,T0+PER*1000+900_000),{done:2,total:12,left:6*PER-900});
 assert.deepEqual(progress(one,T0+7*PER*1000),{done:12,total:12,left:0});
 // v:2: P1 needs a second wave for its 12th job.
 const two=v2({marks:{12:'cancel'}});
 assert.deepEqual(progress(two,T0),{done:0,total:12,left:2*PER});
 assert.deepEqual(progress(two,T0+PER*1000),{done:11,total:12,left:PER});
 assert.deepEqual(progress(two,T0+2*PER*1000),{done:12,total:12,left:0});
 // The last pending wave rules: once its jobs are marked, only the first one is left.
 assert.deepEqual(progress(v2({marks:{11:'cancel'}}),T0),{done:0,total:12,left:PER});
 assert.deepEqual(progress(batch({jobs:2,slots:1,marks:{0:'cancel',1:'cancel'}}),T0),{done:0,total:0,left:0});
});

test('marks from two tabs applied in series are both kept',()=>{
 const first=jobs.mutateJobsBatch(raw(),'lot-x',{mark:0,value:'done'});
 assert.equal(first.outcome,'ok');
 const second=jobs.mutateJobsBatch(JSON.stringify(first.next),'lot-x',{mark:1,value:'cancel'});
 assert.equal(second.outcome,'ok');
 assert.deepEqual(plain(second.next),batch({marks:{0:'done',1:'cancel'}}));
 // Repeating the same mark is harmless; a different mark never overwrites the other tab's decision.
 assert.equal(jobs.mutateJobsBatch(raw({marks:{0:'done'}}),'lot-x',{mark:0,value:'done'}).outcome,'ok');
 const clash=jobs.mutateJobsBatch(raw({marks:{0:'done'}}),'lot-x',{mark:0,value:'cancel'});
 assert.equal(clash.outcome,'stale');
 assert.equal(clash.next.marks[0],'done');
});

test('a stale tab neither marks nor deletes another batch',()=>{
 const other=raw({id:'lot-y'});
 for(const op of [{mark:0,value:'done'},{close:true}]){
  const result=jobs.mutateJobsBatch(other,'lot-x',op);
  assert.equal(result.outcome,'stale');
  assert.equal(result.next.id,'lot-y');
  for(const gone of [null,'{']){
   const empty=jobs.mutateJobsBatch(gone,'lot-x',op);
   assert.equal(empty.outcome,'stale');
   assert.equal(empty.next,null);
  }
 }
 const closed=jobs.mutateJobsBatch(raw(),'lot-x',{close:true});
 assert.deepEqual(plain(closed),{next:null,outcome:'ok'});
});

test('starting adopts a stored batch and replaces only the unreadable value the user confirmed',()=>{
 const mine=batch({id:'lot-new'});
 const adopted=jobs.mutateJobsBatch(raw(),null,{start:mine});
 assert.equal(adopted.outcome,'adopted');
 assert.equal(adopted.next.id,'lot-x');
 assert.deepEqual(plain(jobs.mutateJobsBatch(null,null,{start:mine})),{next:mine,outcome:'ok'});
 const future=raw({v:2});
 assert.deepEqual(plain(jobs.mutateJobsBatch(future,null,{start:mine})),{next:null,outcome:'unreadable'});
 assert.deepEqual(plain(jobs.mutateJobsBatch(future,null,{start:mine,replace:future})),{next:mine,outcome:'ok'});
 // The confirmation covers the value that was shown, not whatever is stored by the time it is accepted.
 assert.deepEqual(plain(jobs.mutateJobsBatch(raw({v:3}),null,{start:mine,replace:future})),{next:null,outcome:'unreadable'});
 assert.deepEqual(plain(jobs.mutateJobsBatch('',null,{start:mine,replace:''})),{next:mine,outcome:'ok'});
 assert.equal(jobs.mutateJobsBatch(raw(),null,{start:mine,replace:raw()}).outcome,'adopted','a readable batch is never replaced');
});

test('what the tab trusts: storage, plus whatever it could not save or delete',()=>{
 const memory=batch({marks:{1:'cancel'}});
 const read=(stored,local)=>plain(jobs.readJobsBatch(jobs.jobsSource(stored,local)));
 // Nothing pending: storage is the truth.
 assert.deepEqual(read(null,{batch:memory,unsaved:null,closedId:null}),{batch:null});
 assert.equal(jobs.jobsSource('{',{batch:null,unsaved:null,closedId:null}),'{');
 // A start that could not be saved survives in memory, also over the unreadable value it replaced.
 assert.deepEqual(read(null,{batch:memory,unsaved:'new',closedId:null}),{batch:memory});
 assert.deepEqual(read(raw({v:2}),{batch:memory,unsaved:'new',closedId:null}),{batch:memory});
 // A mark that could not be saved is kept next to the marks other tabs saved.
 assert.deepEqual(read(raw({marks:{0:'done'}}),{batch:memory,unsaved:'changed',closedId:null}).batch.marks,{0:'done',1:'cancel'});
 // Another tab's batch, or its deletion, wins over a pending mark.
 assert.equal(read(raw({id:'lot-y'}),{batch:memory,unsaved:'changed',closedId:null}).batch.id,'lot-y');
 assert.deepEqual(read(null,{batch:memory,unsaved:'changed',closedId:null}),{batch:null});
 // A batch this tab closed but could not delete stays closed here.
 assert.deepEqual(read(raw(),{batch:null,unsaved:null,closedId:'lot-x'}),{batch:null});
 // ...and does not swallow a newer batch that could not be saved over it.
 assert.equal(read(raw(),{batch:batch({id:'lot-new'}),unsaved:'new',closedId:'lot-x'}).batch?.id,'lot-new');
 // Storage that cannot even be read (undefined) leaves the memory copy in charge.
 assert.deepEqual(read(undefined,{batch:memory,unsaved:'new',closedId:null}),{batch:memory});
 assert.deepEqual(read(undefined,{batch:null,unsaved:null,closedId:null}),{batch:null});
});

test('pages of 11: 13 jobs give two pages and the page index is clamped',()=>{
 const list=Array.from({length:13},(_,i)=>i);
 assert.deepEqual(plain(jobs.jobsPage(list,0)),{items:list.slice(0,11),page:0,pages:2});
 assert.deepEqual(plain(jobs.jobsPage(list,1)),{items:[11,12],page:1,pages:2});
 assert.equal(jobs.jobsPage(list,7).page,1);
 assert.equal(jobs.jobsPage(list,-3).page,0);
 assert.deepEqual(plain(jobs.jobsPage([],0)),{items:[],page:0,pages:1});
 assert.equal(jobs.jobsPage(Array(11).fill(0),0).pages,1);
 assert.equal(jobs.jobsPage(Array(10000).fill(0),0).pages,910);
});

test('the module is bundled right before the Production UI and never touches storage or the DOM',()=>{
 const sources=read('src/build_sources.py');
 assert.ok(sources.indexOf('__MODULE_PRODUCTION_JOBS__')>0);
 assert.ok(sources.indexOf('__MODULE_PRODUCTION_JOBS__')<sources.indexOf('__MODULE_PRODUCTION_UI__'));
 assert.match(read('src/script.js'),/\/\*__MODULE_PRODUCTION_JOBS__\*\/\/\*__MODULE_PRODUCTION_UI__\*\//);
 const code=read('src/js/ui/production-jobs.js').replace(/\/\/.*$/gm,'');
 assert.doesNotMatch(code,/localStorage|sessionStorage|document\.|window\.|fetch\(/);
});
