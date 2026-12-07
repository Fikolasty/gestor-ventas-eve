// FB-JOBS-01: local job timer of Production. Pure helpers only; no DOM, storage or ESI.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const jobs=vm.runInNewContext(read('src/js/domain/production-materials.js')+read('src/js/domain/production-data.js')+read('src/js/ui/production-jobs.js')+
 '\n({jobsBatchFrom,readJobsBatch,mutateJobsBatch,jobsView,jobsPage,jobsSource,PRODUCTION_JOBS_KEY,recipes:FUEL_RECIPES})');
// Values built inside the vm belong to another realm: compare them as plain JSON.
const plain=value=>JSON.parse(JSON.stringify(value));
const T0=1_700_000_000_000,PER=3600;
const nitrogen=jobs.recipes.find(r=>r.id===4051);
const batch=(extra={})=>({v:1,id:'lot-x',fuel:4051,bp:4314,runs:200,jobs:13,slots:2,perJob:PER,startedAt:T0,marks:{},...extra});
const raw=extra=>JSON.stringify(batch(extra));
const statuses=(b,now)=>plain(jobs.jobsView(b,now).list.map(x=>x.status));

test('the snapshot copies the plan and takes the per-job time from the estimate',()=>{
 assert.equal(jobs.PRODUCTION_JOBS_KEY,'mm.production.jobs.v1');
 const made=jobs.jobsBatchFrom({runs:200,jobs:13,slots:2},{perJobSeconds:PER},nitrogen,T0,'lot-x');
 assert.deepEqual(plain(made),batch());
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
