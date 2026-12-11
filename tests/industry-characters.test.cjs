'use strict';
// IND-01..IND-06: industry per character (slots, implant, skills, jobs). ESI and accounts are simulated;
// the clock is injected. Two "tabs" are two Accounts instances sharing one fake storage and one fake lock.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const Accounts=require('../src/js/services/accounts.js');
const Industry=require('../src/js/services/industry.js');
const ROOT=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
const domain=vm.runInNewContext(read('src/js/domain/production-materials.js')+read('src/js/domain/production-data.js')+
 read('src/js/domain/production.js')+read('src/js/ui/production-jobs.js')+
 '\n({PRODUCTION_IMPLANTS,productionEstimate,productionResolveGroups,productionPlanText,readProductionPlan,readProductionRepeat,recipes:FUEL_RECIPES})');
const plain=v=>JSON.parse(JSON.stringify(v));

const CLIENT='114bbd2659384151ac3b0096f183dd3b';
const SK='esi-skills.read_skills.v1',ST='esi-characters.read_standings.v1',AS='esi-assets.read_assets.v1',US='esi-universe.read_structures.v1';
const IMP='esi-clones.read_implants.v1',JOBS='esi-industry.read_character_jobs.v1';
const BASE=[SK,ST,AS,US];
const CATALOG=[...BASE,IMP,'esi-characters.read_blueprints.v1',JOBS,'esi-wallet.read_character_wallet.v1','esi-contracts.read_character_contracts.v1','esi-industry.read_character_mining.v1'];
const A=90000001,B=90000002;
const FULL=[...BASE,IMP,JOBS];

const memory=()=>{const map=new Map();return {map,getItem:k=>map.has(k)?map.get(k):null,setItem(k,v){map.set(k,String(v));},removeItem(k){map.delete(k);}};};
function fakeLocks(){
 const queues=new Map();
 return {request(name,opts,fn){if(typeof opts==='function')fn=opts;const run=(queues.get(name)||Promise.resolve()).then(()=>fn());queues.set(name,run.catch(()=>{}));return run;}};
}
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt=(id,scopes,now)=>b64({alg:'RS256',kid:'k'})+'.'+b64({sub:'CHARACTER:EVE:'+id,aud:[CLIENT,'EVE Online'],iss:'https://login.eveonline.com',
 exp:Math.floor(now/1000)+1200,scp:scopes})+'.sig';
const gate=()=>{let open;const promise=new Promise(r=>{open=r;});return {promise,open};};
const tick=()=>new Promise(r=>setImmediate(r));

// One world: storage + locks + a token server + an ESI simulation. open() returns a "tab".
function world({clock=1.7e12}={}){
 const time={t:clock},storage=memory(),locks=fakeLocks();
 const w={time,storage,locks,posts:[],esi:[],tokenScopes:{},refreshes:new Map(),held:new Map(),failing:new Map(),bodies:{},expires:new Map(),tokenHold:null};
 const bodyOf=(id,kind)=>w.bodies[id]?.[kind];
 w.tokenFetch=async(url,opt)=>{
  const refresh=opt.body.get('refresh_token');w.posts.push(refresh);
  if(w.tokenHold)await w.tokenHold.promise;
  const entry=w.refreshes.get(refresh);
  if(!entry)return {ok:false,status:400};
  const next=refresh+'+';w.refreshes.delete(refresh);w.refreshes.set(next,entry);
  const scopes=w.tokenScopes[entry.id]??entry.scopes;
  return {ok:true,status:200,json:async()=>({access_token:jwt(entry.id,scopes,time.t),refresh_token:next,expires_in:1200})};
 };
 w.esiFetch=async(url,opt)=>{
  const m=/characters\/(\d+)\/(skills|implants|industry\/jobs)\//.exec(url),id=Number(m[1]),kind=m[2]==='industry/jobs'?'jobs':m[2];
  const token=/Bearer (.+)/.exec(opt.headers.Authorization)[1];
  w.esi.push({id,kind,token,url});
  const hold=w.held.get(id+':'+kind);if(hold)await hold.promise;
  const fail=w.failing.get(id+':'+kind);
  if(fail==='timeout')throw Error('timeout');
  if(typeof fail==='number')return {ok:false,status:fail,headers:{get:()=>null},json:async()=>({})};
  const expires=w.expires.get(id+':'+kind);
  return {ok:true,status:200,headers:{get:name=>name==='Expires'&&expires?new Date(expires).toUTCString():null},json:async()=>bodyOf(id,kind)};
 };
 w.accounts=()=>Accounts.create({storage,locks,now:()=>time.t,fetch:w.tokenFetch,client:CLIENT,base:BASE,catalog:CATALOG,verifyJwt:async()=>true,validators:{}});
 // As in eve-sso.js: a renewal of any character tells the cache to look at the records again (changed -> sync).
 w.tab=({session=()=>null,renew=async()=>{},fetch=w.esiFetch,timeout}={})=>{
  const accounts=w.accounts();let industry=null;
  const auth=Industry.createAuth({accounts,now:()=>time.t,session,renew,fetch,changed:()=>industry?.sync()});
  industry=Industry.create({accounts,auth,now:()=>time.t,table:domain.PRODUCTION_IMPLANTS,names:async ids=>ids.map(id=>({id,name:'Type '+id})),...(timeout?{timeout}:{})});
  return {accounts,auth,industry};
 };
 return w;
}
async function connect(w,tab,id,scopes,refresh='r'+id){
 w.refreshes.set(refresh,{id,scopes});
 const r=await tab.accounts.login({id,name:'Pilot '+id,refresh,scopes},{});assert.equal(r.status,'ok');
 tab.industry.sync(); // as refreshUI() does after a login in eve-sso.js
}
const skillsBody=levels=>({skills:Object.entries(levels).map(([skill_id,l])=>({skill_id:Number(skill_id),active_skill_level:l,trained_skill_level:l,skillpoints_in_skill:1}))});
const job=(activity,status,extra={})=>({activity_id:activity,status,runs:10,blueprint_type_id:1000+activity,product_type_id:activity===1?4247:undefined,
 end_date:'2026-12-11T12:00:00Z',job_id:Math.floor(Math.random()*1e9),...extra});
const red=jobs=>jobs.map(j=>({activity:j.activity_id,status:j.status,runs:j.runs,type:j.product_type_id??j.blueprint_type_id,end:0}));
const LEVELS={3387:5,24625:5,3406:5,24624:4,3380:5,3388:4};
function seed(w,id,{levels=LEVELS,implants=[27171],jobs=[]}={}){w.bodies[id]={skills:skillsBody(levels),implants,jobs};}

// ---------- 1. Slots ----------
test('slots: 1 + Mass Production + Advanced Mass Production; research from the Laboratory pair',()=>{
 assert.deepEqual(plain(Industry.slots({3387:5,24625:5,3406:5,24624:4})),{manufacturing:11,research:10});
 assert.deepEqual(plain(Industry.slots({})),{manufacturing:1,research:1});
 assert.deepEqual(plain(Industry.levels({3380:5,3388:4})),{industry:5,advanced:4});
 assert.deepEqual(plain(Industry.levels({})),{industry:0,advanced:0});
 const nine=Array.from({length:9},()=>job(1,'active'));
 assert.equal(Industry.free(11,Industry.busy(red(nine)).manufacturing),2);
 const many=Array.from({length:14},()=>job(1,'active'));
 assert.equal(Industry.free(11,Industry.busy(red(many)).manufacturing),0,'more jobs than slots never goes negative');
});
test('busy: manufacturing is activity 1, research 3/4/5/8, reactions take neither; active, paused and ready count',()=>{
 const busy=Industry.busy(red([job(1,'active'),job(1,'paused'),job(1,'ready'),job(1,'delivered'),job(1,'cancelled'),
  job(3,'active'),job(4,'ready'),job(5,'paused'),job(8,'active'),job(9,'active'),job(11,'active'),job(8,'delivered')]));
 assert.deepEqual(plain(busy),{manufacturing:3,research:4});
});

// ---------- 2. Implant ----------
test('implant: the best Zainou BX in the clone; none is null; the code never says ESI',()=>{
 const table=domain.PRODUCTION_IMPLANTS;
 assert.deepEqual(plain(Industry.implant([27171,1],table)),{code:'BX-804',time:.96});
 assert.deepEqual(plain(Industry.implant([27167,27170],table)),{code:'BX-802',time:.98});
 assert.deepEqual(plain(Industry.implant([27170],table)),{code:'BX-801',time:.99});
 assert.equal(Industry.implant([],table),null);
 assert.equal(Industry.implant([12345],table),null);
 assert.equal(Industry.implantLabel({code:'BX-804',time:.96}),'BX-804 −4%');
 assert.ok(!/esi/i.test(Industry.implantLabel({code:'BX-802',time:.98})));
});
const view=(over={})=>({skills:{status:'ok'},implants:{status:'ok'},levels:{industry:5,advanced:4},implant:null,...over});
const groupsOf=(chars,extras)=>domain.productionResolveGroups(chars,extras);
const base=()=>({fuel:4247,kind:'BPO',available:200,shipping:0,outbound:0,install:null,acquire:'sell',sale:'order',owned:{},sent:{},included:{},manual:{},discount:{},
 fuelPrice:null,facility:'sotiyo',security:'null',rigM:2,rigT:2,industry:3,advanced:2,index:5.37,facilityTax:1,sccTax:4,alphaTax:0,regionTax:0});
const recipe=domain.recipes.find(x=>x.id===4247);
const quotes=()=>Object.fromEntries(domain.recipes.flatMap(f=>[f,...f.materials]).map(x=>[x.id,{topBuy:10,topSell:20,queriedAt:1}]));
const adj=()=>Object.fromEntries(domain.recipes.flatMap(f=>f.materials).map((x,i)=>[x.id,7.3+i*13.1]));
const rates={broker:.0115,instant:.9663,order:.9548};
const seconds=(chars,rows,p={})=>{
 const extras=rows.map((row,i)=>Industry.rowExtra(chars[i].implante===true,row).extra);
 return domain.productionEstimate({...base(),...p,groups:groupsOf(chars,extras)},recipe,quotes(),adj(),rates).groups.map(g=>g.seconds);
};
const noImplant=(chars,rows,p)=>seconds(chars.map(c=>({...c,implante:false})),rows,p);
test('implant factor: the saved preference is not the effective factor',()=>{
 const c={jobs:5,runs:100,me:10,te:20,implante:true};
 const [unlinked]=seconds([c],[null]);
 const [plainTime]=seconds([{...c,implante:false}],[null]);
 assert.ok(Math.abs(unlinked/plainTime-.96)<1e-12,'unlinked: manual checkbox keeps ×0.96');
 // Linked, loaded, BX-802 worn, checked: its own ×0.98.
 const bx={...view(),implant:{code:'BX-802',time:.98}};
 const [withBx]=seconds([c],[bx]),[withBxOff]=seconds([{...c,implante:false}],[bx]);
 assert.ok(Math.abs(withBx/withBxOff-.98)<1e-12);
 assert.equal(withBxOff,seconds([{...c,implante:false}],[view()])[0],'BX unchecked is ×1');
 // Saved implante:true but the character wears none: ×1, whatever the preference says.
 const [none]=seconds([c],[view()]),[noneOff]=seconds([{...c,implante:false}],[view()]);
 assert.equal(none,noneOff);assert.equal(Industry.rowExtra(true,view()).implant,'none');
 // Loading or failed: ×1 and pending, never the +4 % assumed.
 for(const status of ['loading','none','error']){
  const pending=view({implants:{status},skills:{status},levels:null});
  const r=Industry.rowExtra(true,pending);
  assert.equal(r.pending,true,status);assert.equal(r.implant,'pending');
  assert.equal(seconds([c],[pending])[0],plainTime,status+' is ×1');
 }
 // No permission: the manual checkbox (×0.96) and the manual levels.
 for(const status of ['denied','noAccess']){
  const off=view({implants:{status},skills:{status},levels:null});
  const r=Industry.rowExtra(true,off);
  assert.equal(r.implant,'manual');assert.equal(r.skills,'manual');assert.equal(r.pending,false,status);
  assert.ok(Math.abs(seconds([c],[off])[0]/plainTime-.96)<1e-12,status+' keeps the manual ×0.96');
 }
});

// ---------- 3. Permissions ----------
test('without the scope: denied and zero ESI requests; Sin Acceso is noAccess',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,BASE);seed(w,A);
 await connect(w,tab,B,FULL);seed(w,B);
 await tab.industry.ensure([A]);
 assert.equal(w.esi.filter(r=>r.id===A&&r.kind!=='skills').length,0,'implants and jobs were never asked for A');
 assert.equal(w.esi.filter(r=>r.id===A&&r.kind==='skills').length,1);
 assert.equal(tab.industry.get(A,'implants').status,'denied');
 assert.equal(tab.industry.get(A,'jobs').status,'denied');
 assert.equal(tab.industry.get(A,'skills').status,'ok');
 // Sin Acceso: refresh null with the same gen.
 const doc=JSON.parse(w.storage.getItem(Accounts.KEY));doc.chars[B].refresh=null;w.storage.setItem(Accounts.KEY,JSON.stringify(doc));
 const before=w.esi.length;
 await tab.industry.ensure([B]);
 assert.equal(w.esi.length,before,'a record without access asks nothing');
 assert.equal(tab.industry.get(B,'skills').status,'noAccess');
});
test('a renewed token that lacks the scope: denied and no ESI request, memo dropped',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A);
 w.tokenScopes[A]=BASE; // EVE issues a token without the optional scopes although the record lists them
 await tab.industry.ensure([A],{kinds:['jobs']});
 assert.equal(w.esi.length,0);
 assert.equal(tab.industry.get(A,'jobs').status,'denied');
 // The same token does serve skills (a scope it carries).
 await tab.industry.ensure([A],{kinds:['skills']});
 assert.equal(w.esi.filter(r=>r.kind==='skills').length,1);
});

// ---------- 4. Cache ----------
test('cache: a second ensure before Expires does not fetch, after it does; get never fetches',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A,{jobs:[job(1,'active')]});
 for(const k of ['skills','implants','jobs'])w.expires.set(A+':'+k,w.time.t+120000);
 await tab.industry.ensure([A]);
 assert.equal(w.esi.length,3);
 for(let i=0;i<5;i++){for(const k of ['skills','implants','jobs'])tab.industry.get(A,k);}
 await tab.industry.ensure([A]);
 assert.equal(w.esi.length,3,'inside Expires nothing is asked');
 assert.equal(tab.industry.next([A]),w.time.t+120000);
 w.time.t+=121000;
 for(const k of ['skills','implants','jobs'])tab.industry.get(A,k);
 assert.equal(w.esi.length,3,'get has no effects even when expired');
 await tab.industry.ensure([A]);
 assert.equal(w.esi.length,6);
 // REVISION-1-2 P1: an Expires already in the past is an expired answer, never a current one: no data, asked again after 60 s.
 for(const k of ['skills','implants','jobs'])assert.equal(tab.industry.get(A,k).data,null,k+' expired on arrival');
 assert.equal(tab.industry.view(A).slots,null);
 w.time.t+=59000;await tab.industry.ensure([A]);assert.equal(w.esi.length,6,'a bounded wait before asking again');
 w.time.t+=2000;await tab.industry.ensure([A]);assert.equal(w.esi.length,9);
 // Without an Expires header (or an invalid one) the answer lasts 300 s.
 w.expires.clear();w.time.t+=1000;await tab.industry.ensure([A],{force:true});assert.equal(w.esi.length,12);
 assert.equal(tab.industry.get(A,'jobs').status,'ok');assert.equal(tab.industry.next([A]),w.time.t+300000);
});
test('expiry: an Expires that passes while the answer is processed is expired, never current (REVISION-1-2 P1)',async()=>{
 const w=world(),bodyHold=gate();
 // The answer arrives with Expires 10 s ahead; its body takes 15 s (the clock moves while it is processed).
 const fetch=async(url,opt)=>{const r=await w.esiFetch(url,opt);return {...r,json:async()=>{await bodyHold.promise;return r.json();}};};
 const tab=w.tab({fetch});
 await connect(w,tab,A,FULL);seed(w,A,{implants:[27171],jobs:[job(1,'active')]});
 for(const k of ['skills','implants','jobs'])w.expires.set(A+':'+k,w.time.t+10000);
 const loading=tab.industry.ensure([A]);
 for(let i=0;i<40&&w.esi.length<3;i++)await tick();
 w.time.t+=15000;bodyHold.open();await loading;
 const v=tab.industry.view(A);
 assert.equal(v.implant,undefined,'the BX-804 of an expired answer gives no bonus');
 assert.equal(v.slots,null,'the slots of an expired answer are unknown');
 for(const k of ['skills','implants','jobs'])assert.equal(tab.industry.get(A,k).data,null,k);
 const extra=Industry.rowExtra(true,v);
 assert.equal(extra.implant,'pending');assert.equal(extra.extra.implante,false,'×1, never the −4 % of an expired read');
 // It is asked again after a bounded wait, not at once and not after 300 s.
 assert.equal(tab.industry.next([A]),w.time.t+60000);
 await tab.industry.ensure([A]);assert.equal(w.esi.length,3);
 w.expires.clear();w.time.t+=60000;await tab.industry.ensure([A]);assert.equal(w.esi.length,6);
 assert.equal(tab.industry.view(A).implant.code,'BX-804');
});
test('two ensures at once share one request per pair',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A);
 const hold=gate();w.held.set(A+':skills',hold);
 const one=tab.industry.ensure([A]),two=tab.industry.ensure([A,A]);
 await tick();hold.open();await Promise.all([one,two]);
 assert.equal(w.esi.filter(r=>r.kind==='skills').length,1);
});

// ---------- 5. Changes in the middle of a load ----------
async function midLoad(change){
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);await connect(w,tab,B,FULL);seed(w,A,{levels:{...LEVELS,3387:1},implants:[27167]});seed(w,B,{levels:{...LEVELS,3387:2},implants:[]});
 const hold=gate();w.held.set(A+':skills',hold);w.held.set(A+':jobs',hold);
 const loading=tab.industry.ensure([A,B]);
 for(let i=0;i<40&&w.esi.filter(r=>r.id===A).length<3;i++)await tick();
 await change(w,tab);
 hold.open();await loading;await tick();
 return {w,tab};
}
const levelsOf=(tab,id)=>{const r=tab.industry.get(id,'skills');return r.status==='ok'?r.data[3387]:null;};
test('A changes gen mid-load: the answer is discarded',async()=>{
 const {w,tab}=await midLoad(async(w,tab)=>{const r=await tab.accounts.login({id:A,name:'Pilot '+A,refresh:'r'+A+'x',scopes:FULL},{char:A});w.refreshes.set('r'+A+'x',{id:A,scopes:FULL});assert.equal(r.status,'ok');tab.industry.invalidate();});
 assert.notEqual(tab.industry.get(A,'skills').status,'ok');assert.equal(tab.industry.get(A,'skills').data,null);
 assert.equal(levelsOf(tab,B),2,'B keeps its own data');
});
test('A loses access with the same gen mid-load: nothing of A is shown',async()=>{
 const {w,tab}=await midLoad(async(w,tab)=>{const doc=JSON.parse(w.storage.getItem(Accounts.KEY));doc.chars[A].refresh=null;w.storage.setItem(Accounts.KEY,JSON.stringify(doc));});
 assert.equal(tab.industry.get(A,'skills').status,'noAccess');assert.equal(tab.industry.get(A,'skills').data,null);
 assert.equal(tab.industry.get(A,'jobs').data,null);
 assert.equal(levelsOf(tab,B),2);
});
test('A loses a scope with the same gen mid-load: that read is dropped',async()=>{
 const {w,tab}=await midLoad(async(w)=>{const doc=JSON.parse(w.storage.getItem(Accounts.KEY));doc.chars[A].scopes=doc.chars[A].scopes.filter(s=>s!==JOBS);w.storage.setItem(Accounts.KEY,JSON.stringify(doc));});
 const jobs=tab.industry.get(A,'jobs');assert.equal(jobs.status,'denied');assert.equal(jobs.data,null);
 assert.equal(levelsOf(tab,B),2);
});
test('the active character changes without a new gen mid-load: discarded, then A reloads with its own data',async()=>{
 const {w,tab}=await midLoad(async(w,tab)=>{await tab.accounts.use(B);tab.industry.invalidate();});
 assert.equal(tab.industry.get(A,'skills').status==='ok'&&levelsOf(tab,A)===1,false,'the answer of the old epoch was dropped');
 assert.equal(tab.industry.get(A,'skills').data,null);assert.equal(tab.industry.get(A,'jobs').data,null);
 await tab.industry.ensure([A]);
 assert.equal(levelsOf(tab,A),1,'A has its own level');assert.equal(levelsOf(tab,B),2,'B never holds A data');
 assert.deepEqual(plain(tab.industry.get(A,'implants').data),[27167]);assert.deepEqual(plain(tab.industry.get(B,'implants').data),[]);
});
test('«Borrar Caché» mid-load: discarded; the next ensure fills it again',async()=>{
 const {tab}=await midLoad(async(w,tab)=>{tab.industry.clear();});
 assert.equal(tab.industry.get(A,'skills').status==='ok',false);
 assert.equal(tab.industry.get(B,'skills').status==='ok',false,'clear empties every entry');
 await tab.industry.ensure([A,B]);assert.equal(levelsOf(tab,A),1);assert.equal(levelsOf(tab,B),2);
});
test('gen changes while the token is being renewed: no ESI request',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A);
 w.tokenHold=gate();
 const loading=tab.industry.ensure([A],{kinds:['skills']});
 for(let i=0;i<20&&!w.posts.length;i++)await tick();
 assert.equal(w.posts.length,1);
 const doc=JSON.parse(w.storage.getItem(Accounts.KEY));doc.chars[A].gen+=10;w.storage.setItem(Accounts.KEY,JSON.stringify(doc));
 w.tokenHold.open();await loading;
 assert.equal(w.esi.length,0,'the gen no longer matches: the request is never sent');
});

// ---------- 6. Errors ----------
test('a 500 or a timeout is an error entry, never an exception, and the other character is untouched',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);await connect(w,tab,B,FULL);seed(w,A);seed(w,B);
 w.failing.set(A+':jobs',500);w.failing.set(A+':skills','timeout');
 await tab.industry.ensure([A,B]);
 assert.equal(tab.industry.get(A,'jobs').status,'error');assert.equal(tab.industry.get(A,'skills').status,'error');
 assert.equal(tab.industry.get(A,'implants').status,'ok');
 assert.equal(tab.industry.get(B,'skills').status,'ok');assert.equal(tab.industry.get(B,'jobs').status,'ok');
 // The error waits before asking again; «Reintentar» forces it.
 const n=w.esi.length;await tab.industry.ensure([A]);assert.equal(w.esi.length,n);
 w.failing.clear();await tab.industry.ensure([A],{force:true});
 assert.equal(tab.industry.get(A,'jobs').status,'ok');
});
test('an answer with an invalid body is an error entry',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A);
 w.bodies[A].skills={skills:[{skill_id:3387,active_skill_level:9}]};
 w.bodies[A].jobs=[{activity_id:'x'}];
 await tab.industry.ensure([A]);
 assert.equal(tab.industry.get(A,'skills').status,'error');assert.equal(tab.industry.get(A,'jobs').status,'error');
});
test('view: slots free need skills and jobs; the implant is unknown until it is read',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A,{jobs:Array.from({length:9},()=>job(1,'active')).concat([job(4,'active'),job(9,'active')])});
 w.tokenHold=null;
 let v=tab.industry.view(A);assert.equal(v.slots,null);assert.equal(v.implant,undefined);
 await tab.industry.ensure([A]);
 v=tab.industry.view(A);
 assert.deepEqual(plain(v.slots),{manufacturing:{free:2,max:11},research:{free:9,max:10}});
 assert.deepEqual(plain(v.levels),{industry:5,advanced:4});
 assert.equal(v.implant.code,'BX-804');
 assert.equal(v.list.length,11);
 assert.equal(tab.industry.view(99),null);
});
test('product names are catalog data: asked once, kept in memory, dropped by clear()',async()=>{
 const w=world();let asked=0;const tab=w.tab();
 const industry=Industry.create({accounts:tab.accounts,auth:tab.auth,now:()=>w.time.t,table:domain.PRODUCTION_IMPLANTS,names:async ids=>{asked++;return ids.map(id=>({id,name:'N'+id}));}});
 const seen=[];industry.onChange(r=>seen.push(r));
 await industry.names([4247,4247,4246]);assert.equal(industry.nameOf(4247),'N4247');
 await industry.names([4247]);assert.equal(asked,1);
 assert.ok(seen.includes('names'));
 industry.clear();assert.equal(industry.nameOf(4247),null);
});

// ---------- 7. Domain ----------
test('domain: an implantTime or per-group skill levels change only that group',()=>{
 const p={...base(),groups:undefined};
 const g=(extra={})=>({jobs:5,runs:100,me:10,te:20,...extra});
 const plainRun=(groups,over={})=>domain.productionEstimate({...p,...over,groups},recipe,quotes(),adj(),rates);
 const baseline=plainRun([g(),g()]).groups.map(x=>x.seconds);
 const faster=plainRun([g({implante:true,implantTime:.98}),g()]).groups.map(x=>x.seconds);
 assert.ok(Math.abs(faster[0]/baseline[0]-.98)<1e-12);assert.equal(faster[1],baseline[1]);
 const levels=plainRun([g({industry:5,advanced:5}),g()]).groups.map(x=>x.seconds);
 assert.ok(Math.abs(levels[0]/baseline[0]-(1-.04*5)*(1-.03*5)/((1-.04*3)*(1-.03*2)))<1e-12);assert.equal(levels[1],baseline[1]);
 // An out-of-table implantTime falls back to the standard −4 % (never a made-up bonus), levels out of range are invalid.
 const odd=plainRun([g({implante:true,implantTime:.5})]).groups[0].seconds;
 assert.ok(Math.abs(odd/plainRun([g()]).groups[0].seconds-.96)<1e-12);
 assert.equal(plainRun([g({industry:0})]).valid,false);
 assert.equal(plainRun([g({industry:6})]).valid,false);
 assert.equal(plainRun([g({advanced:6})]).valid,false);
 assert.equal(plainRun([g({advanced:0})]).valid,true);
 // implantTime without implante:true is ignored.
 assert.equal(plainRun([g({implantTime:.98})]).groups[0].seconds,plainRun([g()]).groups[0].seconds);
});
test('domain: the manual levels are required only when some row has no levels of its own (REVISION-1-2 P1)',()=>{
 const p={...base(),groups:undefined};
 const g=(extra={})=>({jobs:5,runs:100,me:10,te:20,...extra});
 const run=(groups,over={})=>domain.productionEstimate({...p,...over,groups},recipe,quotes(),adj(),rates);
 const linked=[g({industry:5,advanced:4}),g({industry:5,advanced:4})];
 // Every row carries the levels read for its character: a manual Industry 0 (or any manual value) is never used.
 const zero=run(linked,{industry:0,advanced:0}),one=run(linked,{industry:1,advanced:0});
 assert.equal(zero.valid,true,'all rows linked: the manual Industry 0 does not invalidate the batch');
 assert.equal(zero.blocks,one.blocks);assert.deepEqual(zero.groups.map(x=>x.seconds),one.groups.map(x=>x.seconds));
 assert.equal(run(linked,{industry:9,advanced:-1}).valid,true,'nor does any other manual value out of range');
 // One row still on the manual profile: the manual levels keep their range (Industry 1–5, Advanced 0–5).
 const mixed=[g({industry:5,advanced:4}),g()];
 assert.equal(run(mixed,{industry:0}).valid,false);
 assert.equal(run(mixed,{industry:1}).valid,true);
 assert.equal(run([g({industry:5}),g({industry:5})],{advanced:6}).valid,false,'Advanced still manual for both rows');
 assert.equal(run([g({advanced:5}),g({advanced:5})],{industry:0}).valid,false,'Industry still manual for both rows');
 // The effective levels of each group keep the same range.
 assert.equal(run([g({industry:0,advanced:4})],{industry:3}).valid,false);
 // Legacy (no groups) and unlinked rows: exactly as before.
 assert.equal(run([g()],{industry:0}).valid,false);
 assert.equal(domain.productionEstimate({...base(),industry:0,jobs:10,runs:200,me:10,te:20,slots:11},recipe,quotes(),adj(),rates).valid,false);
});
test('domain: without extra the groups are identical to the current ones',()=>{
 const chars=[{jobs:10,runs:200,me:10,te:20,implante:true},{jobs:4,runs:9,me:1,te:2,same:true},{jobs:6,runs:9,me:1,te:2}];
 const expected=[{jobs:10,runs:200,me:10,te:20,implante:true},{jobs:4,runs:200,me:10,te:20},{jobs:6,runs:9,me:1,te:2}];
 assert.equal(JSON.stringify(domain.productionResolveGroups(chars)),JSON.stringify(expected));
 assert.equal(JSON.stringify(domain.productionResolveGroups(chars,[])),JSON.stringify(expected));
 assert.equal(JSON.stringify(domain.productionResolveGroups(chars,[null,{},undefined])),JSON.stringify(expected));
});
test('domain: two groups linked to A and B use each their own levels whoever is active',()=>{
 const chars=[{jobs:5,runs:100,me:10,te:20},{jobs:5,runs:100,me:10,te:20}];
 const a=view({levels:{industry:5,advanced:5}}),b=view({levels:{industry:1,advanced:0}});
 const forward=seconds(chars,[a,b]),reverse=seconds(chars,[b,a]);
 assert.equal(forward[0],reverse[1]);assert.equal(forward[1],reverse[0]);
 assert.ok(forward[0]<forward[1]);
});

// ---------- 8. Slot limit ----------
test('overLimit: the sum per id against the free slots (exact, zero, two rows of one id, unknown)',()=>{
 const over=rows=>[...Industry.overLimit(rows)].map(([id,free])=>[id,free]);
 assert.deepEqual(over([{id:A,jobs:11,free:11}]),[],'the exact limit starts');
 assert.deepEqual(over([{id:A,jobs:12,free:11}]),[[A,11]],'one more does not');
 assert.deepEqual(over([{id:A,jobs:1,free:0}]),[[A,0]],'zero free never starts');
 assert.deepEqual(over([{id:A,jobs:6,free:10},{id:A,jobs:5,free:10}]),[[A,10]],'two rows of one id add up');
 assert.deepEqual(over([{id:A,jobs:6,free:11},{id:A,jobs:5,free:11}]),[]);
 assert.deepEqual(over([{id:A,jobs:11,free:null},{id:null,jobs:11,free:0},{id:B,jobs:3,free:3}]),[],'unknown slots neither warn nor block');
 assert.equal(Industry.overLimit([{id:A,jobs:3,free:2}]).has(A),true);
});

// ---------- 9. No automatic writes ----------
test('the data module never touches storage, and a plan with character names passes the backup validator unchanged',()=>{
 const source=read('src/js/services/industry.js');
 assert.doesNotMatch(source,/localStorage|sessionStorage|setItem|removeItem/);
 const chars=[{jobs:10,runs:200,me:10,te:20,implante:true,name:'Fiko'},{jobs:4,runs:9,me:1,te:2,same:true,name:'Alt Uno'}];
 const text=domain.productionPlanText(chars,2);
 assert.deepEqual(plain(domain.readProductionPlan(text)).map(c=>c.name),['Fiko','Alt Uno']);
 const validators=Accounts.validatorsFrom({readProductionPlan:domain.readProductionPlan,productionPlanText:domain.productionPlanText,readProductionRepeat:domain.readProductionRepeat});
 assert.equal(validators['mm.production.plan.v1'](text),true);
});

// ---------- 10. Rotation between two tabs ----------
test('two tabs read a character that is not active: each refresh is used once and nobody ends Sin Acceso',async()=>{
 const w=world(),one=w.tab(),two=w.tab();
 await connect(w,one,A,FULL);seed(w,A);
 two.industry.sync(); // the storage event of the login reaches the second tab
 w.tokenHold=gate();
 const first=one.industry.ensure([A],{kinds:['skills']}),second=two.industry.ensure([A],{kinds:['skills']});
 for(let i=0;i<40&&w.posts.length<1;i++)await tick();
 w.tokenHold.open();await Promise.all([first,second]);
 assert.equal(new Set(w.posts).size,w.posts.length,'no refresh token was used twice');
 assert.equal(w.posts.length,2,'each tab renews its own memo, one after the other under the lock');
 assert.equal(one.industry.get(A,'skills').status,'ok');assert.equal(two.industry.get(A,'skills').status,'ok');
 assert.notEqual(JSON.parse(w.storage.getItem(Accounts.KEY)).chars[A].refresh,null);
 // Inside the life of the token neither tab renews again.
 const posts=w.posts.length;
 await one.industry.ensure([A],{kinds:['skills'],force:true});await two.industry.ensure([A],{kinds:['skills'],force:true});
 assert.equal(w.posts.length,posts);
});
test('the active session token is used for the active character; another one renews its own',async()=>{
 const w=world();
 const sessions={};let active=null;
 const tab=w.tab({session:()=>active,renew:async()=>{active={...active,expires:w.time.t+600000};}});
 await connect(w,tab,A,FULL);await connect(w,tab,B,FULL);seed(w,A);seed(w,B);
 active={id:A,token:'SESSION',expires:w.time.t+600000,gen:tab.accounts.read().chars[A].gen,scopes:FULL};
 await tab.industry.ensure([A,B],{kinds:['skills']});
 assert.equal(w.esi.find(r=>r.id===A).token,'SESSION');
 assert.notEqual(w.esi.find(r=>r.id===B).token,'SESSION');
 assert.equal(w.posts.length,1,'only B needed a renewal');
});
test('another tab reauthorizes the active character: the reads come back once the new session is installed (REVISION-2-1 P1)',async()=>{
 const w=world();let active=null;
 const tab=w.tab({session:()=>active});
 await connect(w,tab,A,FULL);seed(w,A);
 const gen=()=>tab.accounts.read().chars[A].gen;
 active={id:A,token:'S1',expires:w.time.t+600000,gen:gen(),scopes:FULL};tab.industry.sync(); // refreshUI() after the session
 // The screen asks again on every reset, as the onChange listener of production.js does.
 const loads=[];tab.industry.onChange(r=>{if(r==='reset')loads.push(tab.industry.ensure([A]));});
 await tab.industry.ensure([A]);assert.equal(tab.industry.get(A,'skills').status,'ok');
 // The other tab: a new consent for A (a new gen). Here the storage event comes first (industryCheck) while the old session is
 // still installed: those reads are refused (stale), nothing is written.
 const two=w.tab();w.refreshes.set('r'+A+'n',{id:A,scopes:FULL});
 assert.equal((await two.accounts.login({id:A,name:'Pilot '+A,refresh:'r'+A+'n',scopes:FULL},{char:A})).status,'ok');
 tab.industry.sync();await Promise.all(loads.splice(0));
 assert.notEqual(tab.industry.get(A,'skills').status,'ok','nothing of the old session is data');
 // reconcile() drops the old session and activate() installs the new one, then refreshUI() (industryCheck).
 active=null;tab.industry.sync();await Promise.all(loads.splice(0));
 active={id:A,token:'S2',expires:w.time.t+600000,gen:gen(),scopes:FULL};tab.industry.sync();await Promise.all(loads.splice(0));
 for(const k of ['skills','implants','jobs'])assert.equal(tab.industry.get(A,k).status,'ok',k+' is back without entering the view again');
});
test('prune: invalidate drops the token memo of a record that lost access or changed gen',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A);
 await tab.industry.ensure([A],{kinds:['skills']});assert.equal(w.posts.length,1);
 tab.industry.invalidate();await tab.industry.ensure([A],{kinds:['implants'],force:true});assert.equal(w.posts.length,1,'the memo of a valid record survives');
 const doc=JSON.parse(w.storage.getItem(Accounts.KEY));doc.chars[A].gen+=1;w.storage.setItem(Accounts.KEY,JSON.stringify(doc));
 tab.industry.invalidate();
 await tab.industry.ensure([A],{kinds:['implants']});assert.equal(w.posts.length,2,'a new gen renews again');
});

// ---------- REVISION-1-1 (P1): queue, capability, renewal, deadline, expiry, consent by kind ----------
const {script:bundle}=require('./source-bundle.cjs');
// The real ESI limiter of esi.js (12 at a time), over a fetch the test controls.
function limiter(fetch){
 const src=bundle(),from=src.indexOf('const ESI_BASES='),to=src.indexOf('// v105: hasta 10 items',from);
 return vm.runInNewContext(src.slice(from,to)+'\n({esiNetworkFetch,state:()=>[esiNetworkActive,esiNetworkQueue.length]})',{fetch,setTimeout,URLSearchParams});
}
test('queue: a read waiting for a turn of the ESI limiter is withdrawn by invalidate and never reaches fetch',async()=>{
 const w=world(),seen=[],busy=gate();
 const net=limiter(async(url,opt)=>{seen.push(url);if(url.startsWith('/busy'))await busy.promise;return w.esiFetch(url,opt);});
 const tab=w.tab({fetch:(url,opt,ready)=>net.esiNetworkFetch(url,opt,ready)});
 await connect(w,tab,A,FULL);seed(w,A);
 // The 12 places are taken.
 const others=Array.from({length:12},(_,i)=>net.esiNetworkFetch('/busy/'+i,{}).catch(()=>{}));
 const loading=tab.industry.ensure([A],{kinds:['jobs']});
 for(let i=0;i<40&&net.state()[1]<1;i++)await tick();
 assert.deepEqual(Array.from(net.state()),[12,1],'the read of A waits in the queue');
 // The Trabajos scope is withdrawn and the epoch invalidated while it waits.
 const doc=JSON.parse(w.storage.getItem(Accounts.KEY));doc.chars[A].scopes=doc.chars[A].scopes.filter(s=>s!==JOBS);w.storage.setItem(Accounts.KEY,JSON.stringify(doc));
 tab.industry.invalidate();
 await tick();
 assert.equal(net.state()[1],0,'the queued read was cancelled');
 busy.open();await Promise.all(others);await loading;
 assert.equal(seen.filter(u=>/characters\//.test(u)).length,0,'no authenticated request left after the scope was withdrawn');
 assert.equal(tab.industry.get(A,'jobs').status,'denied');
 assert.deepEqual(Array.from(net.state()),[0,0]);
});
test('queue: when the limiter gives the turn, permission, generation and epoch are checked again before fetch',async()=>{
 const w=world(),seen=[],busy=gate();
 const net=limiter(async(url,opt)=>{seen.push(url);if(url.startsWith('/busy'))await busy.promise;return w.esiFetch(url,opt);});
 const tab=w.tab({fetch:(url,opt,ready)=>net.esiNetworkFetch(url,opt,ready)});
 await connect(w,tab,A,FULL);seed(w,A);
 const others=Array.from({length:12},(_,i)=>net.esiNetworkFetch('/busy/'+i,{}).catch(()=>{}));
 const loading=tab.industry.ensure([A],{kinds:['jobs']});
 for(let i=0;i<40&&net.state()[1]<1;i++)await tick();
 // Access is lost with the same gen and nobody invalidates (another tab, before its storage event arrives).
 const doc=JSON.parse(w.storage.getItem(Accounts.KEY));doc.chars[A].refresh=null;w.storage.setItem(Accounts.KEY,JSON.stringify(doc));
 busy.open();await Promise.all(others);await loading;
 assert.equal(seen.filter(u=>/characters\//.test(u)).length,0,'the turn came, the record said no: nothing was sent');
 assert.equal(tab.industry.get(A,'jobs').status,'noAccess');
 assert.deepEqual(Array.from(net.state()),[0,0],'the permit was given back');
});
test('capability: read(id, kind) builds its own path from a closed list; another path or kind is never asked',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A);
 const r=await tab.auth.read(A,'jobs','characters/'+A+'/wallet/');
 assert.equal(r.status,'ok');
 assert.equal(w.esi.length,1);assert.match(w.esi[0].url,new RegExp(`/characters/${A}/industry/jobs/\\?compatibility_date=`));
 assert.doesNotMatch(w.esi[0].url,/wallet/);
 for(const kind of ['wallet','assets','__proto__','toString',undefined]){
  const x=await tab.auth.read(A,kind);assert.notEqual(x.status,'ok',String(kind));
 }
 assert.equal(w.esi.length,1,'a kind outside the list asks nothing');
 // The window capability exposes read(id, kind) only: no path, no guard of the caller.
 const sso=read('src/js/auth/eve-sso.js');
 assert.match(sso,/window\.mmIndustryAuth=Object\.freeze\(\{read:\(id,kind\)=>industryAuth\.read\(id,kind\),/);
 assert.doesNotMatch(sso,/read:industryAuth\.read/);
});
test('capability: the public read(id, kind) checks access, generation and scope when the queue gives the turn and before it returns (REVISION-1-2 P1)',async()=>{
 const withdraw=(w,change)=>{const doc=JSON.parse(w.storage.getItem(Accounts.KEY));change(doc.chars[A]);w.storage.setItem(Accounts.KEY,JSON.stringify(doc));};
 const changes={scope:c=>{c.scopes=c.scopes.filter(s=>s!==JOBS);},access:c=>{c.refresh=null;},gen:c=>{c.gen+=1;}};
 const expected={scope:'denied',access:'noAccess',gen:'stale'};
 for(const [name,change] of Object.entries(changes)){
  // 1. Withdrawn while the read waits for a turn of the ESI limiter: the turn comes and nothing is sent.
  const w=world(),seen=[],busy=gate();
  const net=limiter(async(url,opt)=>{seen.push(url);if(url.startsWith('/busy'))await busy.promise;return w.esiFetch(url,opt);});
  const tab=w.tab({fetch:(url,opt,ready)=>net.esiNetworkFetch(url,opt,ready)});
  await connect(w,tab,A,FULL);seed(w,A);
  const others=Array.from({length:12},(_,i)=>net.esiNetworkFetch('/busy/'+i,{}).catch(()=>{}));
  const reading=tab.auth.read(A,'jobs'); // exactly what window.mmIndustryAuth.read(id, kind) calls: no guard, no signal
  for(let i=0;i<40&&net.state()[1]<1;i++)await tick();
  assert.deepEqual(Array.from(net.state()),[12,1],name+': the public read waits in the queue');
  withdraw(w,change);
  busy.open();await Promise.all(others);
  const r=await reading;
  assert.equal(r.status,expected[name],name+': withdrawn in the queue');assert.equal(r.body,undefined);
  assert.equal(seen.filter(u=>/characters\//.test(u)).length,0,name+': no authenticated request after the change');
  assert.deepEqual(Array.from(net.state()),[0,0],name+': the permit was given back');
  // 2. Withdrawn while the body is read: the answer is never handed over.
  const w2=world(),bodyHold=gate();
  const tab2=w2.tab({fetch:async(url,opt)=>{const x=await w2.esiFetch(url,opt);return {...x,json:async()=>{await bodyHold.promise;return x.json();}};}});
  await connect(w2,tab2,A,FULL);seed(w2,A,{jobs:[job(1,'active')]});
  const late=tab2.auth.read(A,'jobs');
  for(let i=0;i<40&&!w2.esi.length;i++)await tick();
  assert.equal(w2.esi.length,1);
  withdraw(w2,change);bodyHold.open();
  const r2=await late;
  assert.equal(r2.status,expected[name],name+': withdrawn during the body');assert.equal(r2.body,undefined,name+': no data handed over');
 }
 // Nothing changed: the same public read returns the body.
 const w=world(),tab=w.tab();await connect(w,tab,A,FULL);seed(w,A);
 const ok=await tab.auth.read(A,'implants');assert.equal(ok.status,'ok');assert.deepEqual(plain(ok.body),[27171]);
 // One function decides it for every read, from the cache or from the ESI queue.
 const src=read('src/js/services/industry.js');
 assert.match(src,/function standing\(c,kind,gen\)/);
 assert.equal((src.match(/c\.scopes\.includes\(SCOPE\[kind\]\)/g)||[]).length,1,'the scope is checked in one place only');
});
test('renewal of a character that is not active: losing access or a scope tells the screens (reset) at once',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A,{jobs:[job(1,'active')]});
 for(const k of ['skills','implants'])w.expires.set(A+':'+k,w.time.t+3600000);
 w.expires.set(A+':jobs',w.time.t+60000);
 await tab.industry.ensure([A]);
 assert.equal(tab.industry.get(A,'jobs').status,'ok');
 const seen=[];tab.industry.onChange(r=>seen.push(r));
 // Only Trabajos expired and the memo token too; EVE refuses the refresh: the record goes Sin Acceso in this tab.
 w.time.t+=1300000;w.refreshes.clear();
 await tab.industry.ensure([A]);
 assert.equal(JSON.parse(w.storage.getItem(Accounts.KEY)).chars[A].refresh,null);
 assert.ok(seen.includes('reset'),'the loss of access is announced, not only visible to the next get()');
 for(const k of ['skills','implants','jobs'])assert.equal(tab.industry.get(A,k).status,'noAccess',k);
 // A renewal that brings fewer scopes: the record loses Trabajos and the change is announced too.
 const w2=world(),tab2=w2.tab();
 await connect(w2,tab2,A,FULL);seed(w2,A);
 for(const k of ['skills','implants'])w2.expires.set(A+':'+k,w2.time.t+3600000);
 w2.expires.set(A+':jobs',w2.time.t+60000);
 await tab2.industry.ensure([A]);
 const seen2=[];tab2.industry.onChange(r=>seen2.push(r));
 w2.time.t+=1300000;w2.tokenScopes[A]=[...BASE,IMP];
 await tab2.industry.ensure([A]);
 assert.ok(seen2.includes('reset'));
 assert.equal(tab2.industry.get(A,'jobs').status,'denied');
 assert.equal(tab2.industry.get(A,'implants').status,'ok','what the token still grants stays');
});
test('deadline: a request that never answers becomes an error with Reintentar; the signal is aborted',async()=>{
 const w=world();let signal=null;
 const tab=w.tab({timeout:40,fetch:(url,opt)=>{signal=opt.signal;return new Promise(()=>{});}});
 await connect(w,tab,A,FULL);seed(w,A);
 const started=Date.now();
 await tab.industry.ensure([A],{kinds:['skills']});
 assert.ok(Date.now()-started<2000);
 assert.equal(tab.industry.get(A,'skills').status,'error','after the deadline the card offers Reintentar');
 assert.ok(signal&&signal.aborted,'the request itself was aborted');
 assert.notEqual(tab.industry.next([A]),null,'the timer has an expiry to wake up for');
});
test('deadline: a body that never ends becomes an error too',async()=>{
 const w=world();
 const tab=w.tab({timeout:40,fetch:async()=>({ok:true,status:200,headers:{get:()=>null},json:()=>new Promise(()=>{})})});
 await connect(w,tab,A,FULL);seed(w,A);
 await tab.industry.ensure([A],{kinds:['jobs']});
 assert.equal(tab.industry.get(A,'jobs').status,'error');
});
test('expiry: while an expired read reloads, its data is out of every calculation (×1, slots unknown)',async()=>{
 const w=world(),tab=w.tab();
 await connect(w,tab,A,FULL);seed(w,A,{implants:[27171],jobs:[job(1,'active')]});
 w.expires.set(A+':skills',w.time.t+3600000);
 for(const k of ['implants','jobs'])w.expires.set(A+':'+k,w.time.t+60000);
 await tab.industry.ensure([A]);
 let v=tab.industry.view(A);assert.equal(v.implant.code,'BX-804');assert.ok(v.slots);
 w.time.t+=61000;
 // Expired and not asked yet: nothing of it is data any more.
 v=tab.industry.view(A);
 assert.equal(v.implants.data,null);assert.equal(v.jobs.data,null);
 assert.equal(v.slots,null,'slots are unknown until jobs are current');
 const hold=gate();w.held.set(A+':implants',hold);w.held.set(A+':jobs',hold);
 const reloading=tab.industry.ensure([A]);await tick();
 v=tab.industry.view(A);
 assert.equal(v.implants.status,'loading');assert.equal(v.jobs.status,'loading');
 assert.equal(v.slots,null);assert.equal(v.implant,undefined);
 const extra=Industry.rowExtra(true,v);
 assert.equal(extra.implant,'pending');assert.equal(extra.pending,true);assert.equal(extra.extra.implante,false,'×1 while it reloads');
 assert.equal(Industry.overLimit([{id:A,jobs:99,free:v.slots?.manufacturing.free??null}]).size,0,'no limit from expired jobs');
 assert.equal(tab.industry.get(A,'skills').status,'ok','a current read stays');
 // The reload brings a new Expires (an answer that came back already expired would not count either).
 for(const k of ['implants','jobs'])w.expires.set(A+':'+k,w.time.t+60000);
 hold.open();await reloading;
 v=tab.industry.view(A);assert.equal(v.implant.code,'BX-804');assert.ok(v.slots);
});
test('consent: «Dar Permiso» of one read asks only its own scope, keeping the ones granted',()=>{
 const rec=scopes=>({id:A,refresh:'r',scopes,gen:1});
 assert.deepEqual(plain(Industry.grantScopes(rec(BASE),'jobs')),[JOBS]);
 assert.deepEqual(plain(Industry.grantScopes(rec(BASE),'implants')),[IMP]);
 assert.deepEqual(plain(Industry.grantScopes(rec([...BASE,IMP]),'jobs')),[JOBS]);
 assert.deepEqual(plain(Industry.grantScopes(rec(FULL),'jobs')),[]);
 assert.deepEqual(plain(Industry.grantScopes(rec(BASE),undefined)),[],'the whole card (Sin Acceso) only reconnects');
 assert.deepEqual(plain(Industry.grantScopes({...rec(BASE),refresh:null},'jobs')),[]);
 assert.deepEqual(plain(Industry.grantScopes(rec(BASE),'wallet')),[]);
 // The button carries its kind and the capability passes it on.
 const sso=read('src/js/auth/eve-sso.js'),ui=read('src/js/ui/production.js');
 assert.match(sso,/function industryAuthorize\(id,kind\)/);
 assert.match(sso,/Industry\.grantScopes\(c,kind\)/);
 assert.match(ui,/data-ind-kind=/);
});
