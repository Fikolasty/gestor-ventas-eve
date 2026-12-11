'use strict';
// ESI-ACC-001: account store, cross-tab lock, refresh rotation, identity rules and versioned backup.
// Two "tabs" are two Accounts instances sharing one fake storage and one fake navigator.locks.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const Accounts=require('../src/js/services/accounts.js');
const ROOT=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
const readers=vm.runInNewContext(read('src/js/domain/production-materials.js')+read('src/js/domain/production-data.js')+
 read('src/js/domain/production.js')+read('src/js/domain/production-result.js')+read('src/js/domain/production-checklist.js')+
 read('src/js/ui/production-jobs.js')+'\n({readProductionPlan,readProductionResult,readChecklistPlan,checklistV1Valid,readJobsBatch,productionPlanText,readProductionRepeat,recipes:FUEL_RECIPES})');
const OmegaPersistence=require('../src/js/domain/omega-persistence.js');
// REVISION-1-2 P1: the Mining plan is validated with Mining's own reader (src/mining.js), run here on its defaults.
const miningSource=read('src/mining.js');
const miningPart=(a,b)=>{const i=miningSource.indexOf(a),j=miningSource.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a+' -> '+b);return miningSource.slice(i,j);};
// mineria-sistema-hielo: the reader also needs ice-mining.js and the SDE catalogs that build.py injects.
const sdeJson=name=>JSON.parse(read('src/data/sde/'+name+'.json'));
const SDE_CONTEXT={SDE_ICE:{ices:sdeJson('ice_yields').ices,names:Object.fromEntries(Object.entries(sdeJson('types').types).map(([id,t])=>[id,{es:t.es,en:t.en}]))},
 SDE_SYSTEMS:{r:sdeJson('systems').regions,s:sdeJson('systems').systems}};
const miningReader=()=>vm.runInNewContext(read('src/js/domain/ice-mining.js')+'\n'+read('src/mining_data.js')+'\n'+
 miningPart('  const COLS=MINE.cols','  let saveTimer=0')+
 miningPart('  function readMiningPlan(','  function restoreMiningPlan(')+'\n({miningPlanExact})',{...SDE_CONTEXT});
// A missing reader is not swallowed: every Mining case of test 3 and the round trip of test 4 then fail.
try{readers.miningPlanExact=miningReader().miningPlanExact;}catch(e){readers.miningPlanExact=()=>{throw e;};}

const CLIENT='114bbd2659384151ac3b0096f183dd3b';
const BASE=['esi-skills.read_skills.v1','esi-characters.read_standings.v1','esi-assets.read_assets.v1','esi-universe.read_structures.v1'];
const IMPLANTS='esi-clones.read_implants.v1',BLUEPRINTS='esi-characters.read_blueprints.v1';
const OPTIONAL=[IMPLANTS,BLUEPRINTS,'esi-industry.read_character_jobs.v1','esi-wallet.read_character_wallet.v1',
 'esi-contracts.read_character_contracts.v1','esi-industry.read_character_mining.v1'];
const CATALOG=[...BASE,...OPTIONAL];
const {KEY,CACHE_KEY,LEGACY_KEY,PLAN_KEYS,SETTING_KEYS}=Accounts;
const validators=Accounts.validatorsFrom({...readers,nullMarkets:{'HY-RWO':{},'UALX-3':{},'C-J6MT':{}}});

function memory(seed={}){
 const map=new Map(Object.entries(seed));
 return {map,getItem:k=>map.has(k)?map.get(k):null,setItem(k,v){map.set(k,String(v));},removeItem(k){map.delete(k);},
  snapshot:()=>JSON.stringify([...map].sort())};
}
function fakeLocks(){
 const queues=new Map();
 return {request(name,opts,fn){
  if(typeof opts==='function')fn=opts;
  const run=(queues.get(name)||Promise.resolve()).then(()=>fn());
  queues.set(name,run.catch(()=>{}));return run;
 }};
}
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(id,scopes,extra={}){
 return b64({alg:'RS256',kid:'k'})+'.'+b64({sub:'CHARACTER:EVE:'+id,aud:[CLIENT,'EVE Online'],iss:'https://login.eveonline.com',
  exp:Math.floor(Date.now()/1000)+1200,scp:scopes,name:'Pilot '+id,...extra})+'.sig';
}
// Token endpoint: tokens[refresh]={id,next,scopes,claims}. A rotated refresh is consumed; unknown -> 400.
function server(tokens){
 const s={posts:[],tokens:new Map(Object.entries(tokens)),gate:null};
 s.fetch=async(url,opt)=>{
  const refresh=opt.body.get('refresh_token');s.posts.push(refresh);
  if(s.gate)await s.gate;
  const t=s.tokens.get(refresh);
  if(!t)return {ok:false,status:400,json:async()=>({error:'invalid_grant'})};
  if(t.next){s.tokens.delete(refresh);if(!s.tokens.has(t.next))s.tokens.set(t.next,{id:t.id,scopes:t.scopes,claims:t.claims});}
  return {ok:true,status:200,json:async()=>({access_token:jwt(t.id,t.scopes||BASE,t.claims),expires_in:1200,...(t.next?{refresh_token:t.next}:{})})};
 };
 s.hold=()=>{let release;s.gate=new Promise(r=>release=r);return ()=>{s.gate=null;release();};};
 return s;
}
function tab(storage,{locks=fakeLocks(),srv=server({}),verifyJwt=async()=>true,fetch=srv.fetch,timeoutMs,extraPlans}={}){
 return Accounts.create({storage,locks,fetch,client:CLIENT,base:BASE,catalog:CATALOG,validators,verifyJwt,
  ...(timeoutMs?{timeoutMs}:{}),...(extraPlans?{extraPlans}:{})});
}
// localStorage with a total quota (key + value lengths) that also applies while a failed import rolls back.
function quota(seed,limit){
 const st=memory(seed),size=()=>[...st.map].reduce((n,[k,v])=>n+k.length+v.length,0);
 st.setItem=(k,v)=>{v=String(v);const next=size()-(st.map.has(k)?k.length+st.map.get(k).length:0)+k.length+v.length;
  if(next>limit)throw Error('QuotaExceededError');st.map.set(k,v);};
 st.size=size;return st;
}
function doc(chars,active=chars[0]?.id??null){
 return JSON.stringify({version:1,client:CLIENT,active,chars:Object.fromEntries(chars.map(c=>[c.id,
  {id:c.id,name:'Pilot '+c.id,refresh:null,scopes:BASE,gen:1,verified:true,addedAt:0,...c}]))});
}
const tick=()=>new Promise(r=>setTimeout(r,5));

// Data written by the application itself (formats of each module's writer).
const recipe=readers.recipes[0];
const APP={
 'mm.production.plan.v1':JSON.stringify({v:2,chars:[{jobs:3,runs:10,me:10,te:20,implante:true},{jobs:2,runs:10,me:10,te:20,same:true}]}),
 'mm.production.result.v1':JSON.stringify({v:1,where:'system',price:'jita',materials:{}}),
 'mm.production.checklist.v1':JSON.stringify({v:1,plans:{[recipe.id]:{v:2,done:{},mode:'profit',includeBp:false,over:{},custom:{}}}}),
 'mm.production.jobs.v1':JSON.stringify({v:1,id:'batch-1',fuel:recipe.id,bp:recipe.bp,runs:10,jobs:2,slots:2,perJob:3600,startedAt:1,marks:{0:'done'}}),
 'marketMoves.miningPlan.v1':JSON.stringify({version:1,values:{mat:'ice',lv:3,imp:0,boost:'',met:'isk',tier:'T2',shipClass:'exhumer',
  costShip:'Hulk',att:'remap',patt:'base',acc:3,hrs:2.5,daysAfter:12,barge:'Covetor',ptier:'T1',plexManual:null,esPlex:0,omegaPlex:500,
  cmp:false,base:'sell',boost2:'',pimp:'1',dmat:'moon',freeSP:0,iceLoc:'jita',unloadSec:65,item:{moon:'Monazite',ice:'Krystallos',gas:'Golden Cytoserocin'},
  miningSystem:'UALX-3',iceType:17978,iceMiners:3,iceAmount:101,iceUnit:'u',iceShip:'Hulk'}}),
 'gestorVentas.ajustes.v1':JSON.stringify({v:1,f:{skAcc:'4',cTax:'4.2',shipOn:true,refImp:'0.02'},ui:{light:false}}),
 'mm.nullMarket.v1':'HY-RWO',
 'marketmoves.skillbooks.v1':JSON.stringify({skAcc:true,skBR:false})
};

test('whitelists name the eight plan and setting keys (the Omega candidate library is not published)',()=>{
 assert.deepEqual([...PLAN_KEYS,...SETTING_KEYS].sort(),Object.keys(APP).sort());
 assert.ok(!PLAN_KEYS.some(k=>/omega/i.test(k)));
 assert.equal(KEY,'mm.eve.accounts.v1');assert.equal(CACHE_KEY,'mm.esi.cache.v1');
});

test('1 · two tabs refreshing the same character POST R0 once; the second uses R1',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R0'}])}),locks=fakeLocks(),srv=server({R0:{id:1,next:'R1'},R1:{id:1}});
 const a=tab(st,{locks,srv}),b=tab(st,{locks,srv});
 const [x,y]=await Promise.all([a.refresh(1),b.refresh(1)]);
 assert.equal(x.status,'ok');assert.equal(y.status,'ok');
 assert.deepEqual(srv.posts,['R0','R1']);
 assert.equal(a.read().chars[1].refresh,'R1');assert.equal(a.read().chars[1].gen,1,'rotation keeps gen');
});

test('1b · a 400 after another tab rotated the refresh never marks the record Sin Acceso',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R0'}])}),srv=server({R1:{id:1}});
 const a=tab(st,{srv}),release=srv.hold();
 const pending=a.refresh(1);await tick();
 // Another device/tab without the lock rotated R0 -> R1 while the POST with R0 was in flight.
 const other=JSON.parse(st.getItem(KEY));other.chars[1].refresh='R1';st.setItem(KEY,JSON.stringify(other));
 release();const r=await pending;
 assert.equal(r.status,'ok');assert.equal(a.read().chars[1].refresh,'R1');
 assert.deepEqual(srv.posts,['R0','R1'],'retried with the stored refresh');
});

test('1c · simultaneous refreshes of A and B do not overwrite each other',async()=>{
 for(const locks of [fakeLocks(),null]){
  const st=memory({[KEY]:doc([{id:1,refresh:'A0'},{id:2,refresh:'B0'}])}),srv=server({A0:{id:1,next:'A1'},B0:{id:2,next:'B1'}});
  const a=tab(st,{locks,srv}),b=tab(st,{locks,srv});
  await Promise.all([a.refresh(1),b.refresh(2)]);
  const d=a.read();assert.equal(d.chars[1].refresh,'A1');assert.equal(d.chars[2].refresh,'B1');
 }
});

test('2 · Forget, Remove Permission and Clear All during a pending refresh never keep the POST refresh',async()=>{
 for(const locks of [fakeLocks(),null])for(const action of ['forget','remove','clearAll']){
  const st=memory({[KEY]:doc([{id:1,refresh:'R0'},{id:2,refresh:'S0'}]),...APP}),srv=server({R0:{id:1,next:'R1'}});
  const a=tab(st,{locks,srv}),b=tab(st,{locks,srv}),release=srv.hold();
  const pending=a.refresh(1);await tick();
  const act=action==='forget'?b.forget(1):action==='remove'?b.removePermission(1,IMPLANTS):b.clearAll();
  release();await Promise.allSettled([pending,act]);
  assert.ok(!st.snapshot().includes('R1'),`${action} locks=${!!locks}`);
  if(action==='remove')assert.equal(a.read().chars[1].refresh,null);
  if(action==='forget')assert.equal(a.read().chars[1],undefined);
  if(action==='clearAll')assert.equal(st.getItem(KEY),null);
 }
});

test('2b · without locks a 400 leaves the record Sin Acceso and never deletes records',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R0'},{id:2,refresh:'S0'}])}),srv=server({});
 const r=await tab(st,{locks:null,srv}).refresh(1);
 assert.equal(r.status,'lost');
 const d=JSON.parse(st.getItem(KEY));assert.equal(d.chars[1].refresh,null);assert.equal(d.chars[2].refresh,'S0');
});

test('3 · invalid backups are rejected and storage stays byte-identical',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R0'}]),...APP,'foreign.key':'x'}),a=tab(st);
 const good={version:1,app:'market-moves',exportedAt:'2026-12-10T10:00:00.000Z',plans:{},settings:{}};
 const acc=chars=>({...good,accounts:{client:CLIENT,active:chars[0]?.id??null,chars}});
 const ch=(o={})=>({id:7,name:'Seven',refresh:'X',scopes:BASE,...o});
 const bad={
  'not json':'{nope','version 2':JSON.stringify({...good,version:2}),'wrong app':JSON.stringify({...good,app:'other'}),
  'unknown top field':JSON.stringify({...good,extra:1}),'unknown plan key':JSON.stringify({...good,plans:{'evil.key':'1'}}),
  'unknown setting key':JSON.stringify({...good,settings:{'mm.eve.accounts.v1':'{}'}}),
  'non-string value':JSON.stringify({...good,settings:{'mm.nullMarket.v1':5}}),
  'foreign client':JSON.stringify({...acc([ch()]),accounts:{client:'other',active:7,chars:[ch()]}}),
  'duplicate id':JSON.stringify(acc([ch(),ch()])),'zero id':JSON.stringify(acc([ch({id:0})])),
  'negative id':JSON.stringify(acc([ch({id:-3})])),'missing active':JSON.stringify({...acc([ch()]),accounts:{client:CLIENT,active:99,chars:[ch()]}}),
  'unknown scope':JSON.stringify(acc([ch({scopes:['esi-evil.v1']})])),'unknown char field':JSON.stringify(acc([ch({token:'x'})])),
  'unknown accounts field':JSON.stringify({...acc([ch()]),accounts:{client:CLIENT,active:7,chars:[ch()],extra:1}}),
  'empty refresh':JSON.stringify(acc([ch({refresh:''})])),'long name':JSON.stringify(acc([ch({name:'x'.repeat(65)})])),
  'too many':JSON.stringify(acc(Array.from({length:51},(_,i)=>ch({id:i+1})))),
  'market not plain text':JSON.stringify({...good,settings:{'mm.nullMarket.v1':'"HY-RWO"'}}),
  'settings shape':JSON.stringify({...good,settings:{'gestorVentas.ajustes.v1':JSON.stringify({v:1,f:{a:{}}})}}),
  'settings extra':JSON.stringify({...good,settings:{'gestorVentas.ajustes.v1':JSON.stringify({v:1,f:{},x:1})}}),
  'skillbooks':JSON.stringify({...good,settings:{'marketmoves.skillbooks.v1':JSON.stringify({skAcc:'yes'})}}),
  'plan':JSON.stringify({...good,plans:{'mm.production.plan.v1':JSON.stringify({v:3,chars:[]})}}),
  'result':JSON.stringify({...good,plans:{'mm.production.result.v1':JSON.stringify({v:2})}}),
  'checklist':JSON.stringify({...good,plans:{'mm.production.checklist.v1':JSON.stringify({v:1,plans:{abc:{v:2}}})}}),
  'jobs':JSON.stringify({...good,plans:{'mm.production.jobs.v1':JSON.stringify({v:1,id:'',fuel:1})}}),
  'mining':JSON.stringify({...good,plans:{'marketMoves.miningPlan.v1':JSON.stringify({version:2,values:{}})}}),
  // REVISION-1-2 P1: fields Mining's reader ignores or replaces are discarded values, never a valid plan.
  ...Object.fromEntries(Object.entries({'mining review case':{version:1,values:{hrs:'bad',other:1}},
   'mining wrong type':{version:1,values:{hrs:'bad'}},'mining unknown field':{version:1,values:{acc:3,other:1}},
   'mining unknown top field':{version:1,values:{acc:3},extra:1},'mining values array':{version:1,values:[]},
   'mining clamped hours':{version:1,values:{hrs:99}},'mining level':{version:1,values:{lv:2}},'mining implant':{version:1,values:{imp:3}},
   'mining ship':{version:1,values:{costShip:'Raven'}},'mining tier':{version:1,values:{tier:'T3'}},
   'mining item':{version:1,values:{item:{moon:5}}},'mining item field':{version:1,values:{item:{rock:'x'}}},
   'mining null number':{version:1,values:{acc:null}},
   // REVISION-2-1 P1: combinations Mining changes on restore (the interface never saves them).
   'mining implant under level III':{version:1,values:{lv:3,imp:5}},
   'mining barge with an exhumer class':{version:1,values:{shipClass:'exhumer',costShip:'Covetor'}},
   // Integration with mineria-sistema-hielo: its fields go through the same reader.
   'mining unknown system':{version:1,values:{miningSystem:'Nowhere'}},'mining system by id':{version:1,values:{miningSystem:'30000142'}},
   'mining ice type':{version:1,values:{iceType:34}},'mining ice miners':{version:1,values:{iceMiners:0}},
   'mining ice unit':{version:1,values:{iceUnit:'kg'}},'mining ice amount':{version:1,values:{iceAmount:1.5,iceUnit:'u'}},
   'mining ice ship':{version:1,values:{iceShip:'Raven'}},
   // REVISION-5-1 P1: units declared without their own valid amount; the reader would load the default as units.
   'mining ice units without an amount':{version:1,values:{iceUnit:'u'}},
   'mining ice units with an amount of the wrong type':{version:1,values:{iceUnit:'u',iceAmount:'101'}}}).map(([name,plan])=>
   [name,JSON.stringify({...good,plans:{'marketMoves.miningPlan.v1':JSON.stringify(plan)}})])),
  'omega candidate key':JSON.stringify({...good,plans:{'marketMoves.omegaLibrary.v1':JSON.stringify({version:1})}}),
  // REVISION-1-1 P1: a known version whose inner fields the reader would drop or replace with defaults.
  'plan null char':JSON.stringify({...good,plans:{'mm.production.plan.v1':JSON.stringify({v:2,chars:[null]})}}),
  'plan empty chars':JSON.stringify({...good,plans:{'mm.production.plan.v1':JSON.stringify({v:2,chars:[]})}}),
  'plan bad field':JSON.stringify({...good,plans:{'mm.production.plan.v1':JSON.stringify({v:2,chars:[{jobs:3,runs:10,me:99,te:20}]})}}),
  'plan unknown field':JSON.stringify({...good,plans:{'mm.production.plan.v1':JSON.stringify({v:2,chars:[{jobs:3,runs:10,me:10,te:20,x:1}]})}}),
  'plan v1 bad split':JSON.stringify({...good,plans:{'mm.production.plan.v1':JSON.stringify({v:1,split:[2,'x']})}}),
  'result bad fields':JSON.stringify({...good,plans:{'mm.production.result.v1':JSON.stringify({v:1,where:'nowhere',price:'jita',materials:{}})}}),
  'result mine without system':JSON.stringify({...good,plans:{'mm.production.result.v1':JSON.stringify({v:1,where:'system',price:'mine',materials:{}})}}),
  'result bad material':JSON.stringify({...good,plans:{'mm.production.result.v1':JSON.stringify({v:1,where:'system',price:'jita',materials:{1:{origin:'order'}}})}}),
  'checklist done array':JSON.stringify({...good,plans:{'mm.production.checklist.v1':JSON.stringify({v:1,plans:{[recipe.id]:{v:2,done:[],mode:'profit',includeBp:false,over:{},custom:{}}}})}}),
  'checklist bad mode':JSON.stringify({...good,plans:{'mm.production.checklist.v1':JSON.stringify({v:1,plans:{[recipe.id]:{v:2,done:{},mode:'slow',includeBp:false,over:{},custom:{}}}})}}),
  'checklist v1 done array':JSON.stringify({...good,plans:{'mm.production.checklist.v1':JSON.stringify({v:1,plans:{[recipe.id]:{v:1,done:[]}}})}}),
  // REVISION-2-1 P1: a v:1 checklist plan or a jobs batch carrying anything its reader drops is not a valid backup.
  ...Object.fromEntries(Object.entries({'checklist v1 unknown step':{done:{unknown:true}},'checklist v1 gap':{done:{pi:'make',haul:true}},
   'checklist v1 bad value':{done:{pi:true}},'checklist v1 over of a done step':{done:{pi:'make'},over:{pi:'order'}},
   'checklist v1 over unknown step':{over:{haul:'make'}},'checklist v1 bad price':{custom:{pi:{order:-1}}},
   'checklist v1 unknown price field':{custom:{pi:{cheap:5}}},'checklist v1 unknown custom':{custom:{haul:{order:5}}},
   'checklist v1 bad blueprint price':{custom:{bp:'x'}},
   // REVISION-2-2 P1: the seven old steps and one key more; the reader would drop it on restore.
   'checklist v1 seven steps and an extra key':{done:{pi:'make',ice:'order',ozone:'order',haul:true,stock:true,jobs:true,sell:true,extra:true}},
   // REVISION-3-2 P1: an explicit null is not an absent field; the reader would restore an empty default checklist.
   'checklist v1 null done, over and custom':{done:null,over:null,custom:null},'checklist v1 null done':{done:null},
   'checklist v1 null over':{over:null},'checklist v1 null custom':{custom:null},
   // REVISION-4-1 P1: an ozone price without its ice price has no joined total; the reader would drop it.
   'checklist v1 ozone price without ice':{custom:{ozone:{order:3}}},
   'checklist v1 ozone price without that ice price':{custom:{ice:{local:5},ozone:{order:3}}}}).map(([name,plan])=>
   [name,JSON.stringify({...good,plans:{'mm.production.checklist.v1':JSON.stringify({v:1,plans:{[recipe.id]:{v:1,...plan}}})}})])),
  ...Object.fromEntries(Object.entries({'jobs v1 unexpected field':{...JSON.parse(APP['mm.production.jobs.v1']),extra:1},
   'jobs v1 with a split':{...JSON.parse(APP['mm.production.jobs.v1']),split:[2]},
   'jobs v2 unexpected field':{v:2,id:'b',fuel:recipe.id,bp:recipe.bp,runs:10,jobs:3,split:[2,1],perJob:3600,startedAt:1,marks:{},extra:1},
   'jobs v2 with slots':{v:2,id:'b',fuel:recipe.id,bp:recipe.bp,runs:10,jobs:3,split:[2,1],slots:3,perJob:3600,startedAt:1,marks:{}},
   'jobs bad blueprint':{...JSON.parse(APP['mm.production.jobs.v1']),bp:'x'}}).map(([name,batch])=>
   [name,JSON.stringify({...good,plans:{'mm.production.jobs.v1':JSON.stringify(batch)}})])),
  'too large':JSON.stringify({...good,exportedAt:'x'.repeat(5*1024*1024)})
 };
 for(const [name,text] of Object.entries(bad)){
  const before=st.snapshot(),r=await a.importBackup(text);
  assert.equal(r.status,'invalid',name);assert.equal(st.snapshot(),before,name);
 }
});

test('3b · a quota failure after the first write restores the whole snapshot',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R0'}]),...APP});
 const source=tab(memory({...APP,'mm.nullMarket.v1':'UALX-3'}));
 const text=JSON.stringify(source.exportBackup({includeAccess:false}));
 let writes=0;const real=st.setItem;st.setItem=(k,v)=>{if(++writes===2)throw Error('QuotaExceededError');real(k,v);};
 const before=JSON.stringify([...st.map].sort());
 const r=await tab(st).importBackup(text);
 st.setItem=real;
 assert.equal(r.status,'write-failed');assert.equal(st.snapshot(),before);
});

test('3d · Borrar Todo and an import refuse to write when other tabs cannot be told to freeze (REVISION-1-2 P1)',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R0'}]),...APP,'foreign.key':'x'});
 const real=st.setItem.bind(st);st.setItem=(k,v)=>{if(k===Accounts.RESTORE_KEY)throw Error('QuotaExceededError');real(k,v);};
 const a=tab(st),before=st.snapshot();
 const cleared=await a.clearAll();
 assert.equal(cleared.status,'signal-failed');assert.equal(st.snapshot(),before,'nothing removed');
 const text=JSON.stringify(tab(memory({...APP,'mm.nullMarket.v1':'UALX-3'})).exportBackup({includeAccess:false}));
 const imported=await a.importBackup(text);
 // REVISION-2-1 P1: its own status, so the page says «Almacenamiento Lleno» and the same file can be used again.
 assert.equal(imported.status,'signal-failed');
 assert.equal(st.snapshot(),before,'nothing written');
});

test('3c · with a cumulative quota the rollback frees the imported values before restoring the originals',async()=>{
 // The original plan is large; the backup brings a small plan, then large Settings that fill the quota,
 // then skill books that no longer fit. Restoring the plan first would not fit beside the imported Settings.
 const seed={[KEY]:doc([{id:1,refresh:'R0'}]),'mm.production.plan.v1':'x'.repeat(2000),
  'gestorVentas.ajustes.v1':APP['gestorVentas.ajustes.v1'],'marketmoves.skillbooks.v1':APP['marketmoves.skillbooks.v1'],'foreign.key':'kept'};
 const st=quota(seed,0);const limit=st.size()+100;const fresh=quota(seed,limit);
 const books=Object.fromEntries(Array.from({length:60},(_,i)=>['book'+i,true]));
 const text=JSON.stringify({version:1,app:'market-moves',exportedAt:'2026-12-10T10:00:00.000Z',
  plans:{'mm.production.plan.v1':APP['mm.production.plan.v1']},
  settings:{'gestorVentas.ajustes.v1':JSON.stringify({v:1,f:{cMargin:'x'.repeat(1900)}}),'marketmoves.skillbooks.v1':JSON.stringify(books)}});
 const before=fresh.snapshot(),r=await tab(fresh).importBackup(text);
 assert.equal(r.status,'write-failed');assert.equal(r.restored,true);
 assert.equal(fresh.snapshot(),before,'every original value is back, the plan included');
});

test('4 · export/import round trip of application data, plain-text market and a disconnected record',async()=>{
 const from=memory({...APP,'mm.nullMarket.v1':'HY-RWO',[KEY]:doc([{id:1,refresh:'R0'},{id:2,refresh:null,scopes:[...BASE,IMPLANTS]}],2),
  [CACHE_KEY]:JSON.stringify({version:1,chars:{1:{x:1}}})});
 const withAccess=JSON.stringify(tab(from).exportBackup({includeAccess:true}));
 const plain=JSON.stringify(tab(from).exportBackup({includeAccess:false}));
 assert.ok(!plain.includes('refresh')&&!plain.includes('R0')&&!plain.includes('accounts'));
 assert.ok(!withAccess.includes('"x":1'),'cache never exported');
 const to=memory({'mm.production.jobs.v1':'stale','foreign.key':'kept'}),dest=tab(to);
 assert.equal((await dest.importBackup(withAccess)).status,'ok');
 for(const k of [...PLAN_KEYS,...SETTING_KEYS])assert.equal(to.getItem(k),from.getItem(k),k);
 assert.equal(to.getItem('foreign.key'),'kept');
 const d=dest.read();
 assert.equal(d.active,2);assert.equal(d.chars[1].refresh,'R0');assert.equal(d.chars[2].refresh,null);
 assert.deepEqual(d.chars[2].scopes,[...BASE,IMPLANTS]);assert.equal(d.chars[1].verified,false);
 assert.deepEqual(JSON.parse(to.getItem(CACHE_KEY)),{version:1,chars:{}});
 // Without accounts the current records are kept; absent plan keys are removed (import = restore).
 const keep=memory({[KEY]:doc([{id:5,refresh:'K'}]),'mm.production.jobs.v1':APP['mm.production.jobs.v1']});
 const only=JSON.stringify({version:1,app:'market-moves',exportedAt:'2026-12-10T10:00:00.000Z',plans:{},settings:{'mm.nullMarket.v1':'auto'}});
 assert.equal((await tab(keep).importBackup(only)).status,'ok');
 assert.equal(keep.getItem('mm.production.jobs.v1'),null);assert.equal(keep.getItem('mm.nullMarket.v1'),'auto');
 assert.equal(JSON.parse(keep.getItem(KEY)).chars[5].refresh,'K');
});

test('5 · removing a permission clears only that record and returns base ∪ granted − removed',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R0',scopes:[...BASE,IMPLANTS,BLUEPRINTS]},{id:2,refresh:'S0'}])}),a=tab(st);
 const scopes=await a.removePermission(1,BLUEPRINTS);
 assert.deepEqual(scopes,[...BASE,IMPLANTS]);
 const d=a.read();
 assert.equal(d.chars[1].refresh,null);assert.equal(d.chars[1].gen,2);assert.deepEqual(d.chars[1].scopes,[...BASE,IMPLANTS]);
 assert.equal(d.chars[2].refresh,'S0');assert.equal(d.chars[2].gen,1);
 assert.deepEqual(a.scopesFor(2,{add:[BLUEPRINTS]}),[...BASE,BLUEPRINTS]);
});

test('6 · forgetting a character keeps every plan and setting and promotes the next record',async()=>{
 const st=memory({...APP,[KEY]:doc([{id:1,refresh:'R0'},{id:2,refresh:'S0'}],1),[CACHE_KEY]:JSON.stringify({version:1,chars:{1:{a:1},2:{b:2}}})});
 const r=await tab(st).forget(1);
 assert.equal(r.wasActive,true);
 for(const [k,v] of Object.entries(APP))assert.equal(st.getItem(k),v,k);
 const d=JSON.parse(st.getItem(KEY));assert.equal(d.chars[1],undefined);assert.equal(d.active,2);
 assert.deepEqual(JSON.parse(st.getItem(CACHE_KEY)).chars,{2:{b:2}});
 await tab(st).clearCache();assert.deepEqual(JSON.parse(st.getItem(CACHE_KEY)),{version:1,chars:{}});
 st.setItem('foreign.key','x');await tab(st).clearAll();
 // OQ-032 (accepted by the owner): the record revision survives Clear All, so no older consent recreates a record.
 assert.deepEqual([...st.map.keys()].sort(),[Accounts.REV_KEY,'foreign.key'].sort(),'Clear All only removes the whitelist');
});

test('7 · identity: consent for A returning B, existing B with more scopes, wrong sub, bad signature',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R0'},{id:2,refresh:'S0',scopes:[...BASE,IMPLANTS]}])}),a=tab(st);
 const before=st.snapshot();
 assert.equal((await a.login({id:2,name:'Pilot 2',refresh:'NEW',scopes:BASE},{char:1})).status,'other');
 assert.equal((await a.login({id:2,name:'Pilot 2',refresh:'NEW',scopes:BASE},{char:null})).status,'already');
 assert.equal(st.snapshot(),before,'both cases discard the token');
 // REVISION-1-1 P1: a «Sin Acceso» record keeps its granted scopes; an open consent with fewer never replaces it.
 const off=memory({[KEY]:doc([{id:1,refresh:null,scopes:[...BASE,IMPLANTS]}])}),offBefore=off.snapshot();
 assert.equal((await tab(off).login({id:1,name:'Pilot 1',refresh:'NEW',scopes:BASE},{char:null})).status,'already');
 assert.equal(off.snapshot(),offBefore);
 assert.equal((await tab(off).login({id:1,name:'Pilot 1',refresh:'NEW',scopes:BASE},{char:1})).status,'ok','a consent fixed on the record (Reconectar, Quitar) still replaces it');
 const ok=await a.login({id:2,name:'Pilot 2',refresh:'NEW',scopes:[...BASE,IMPLANTS,BLUEPRINTS]},{char:null});
 assert.equal(ok.status,'ok');assert.equal(a.read().chars[2].gen,2);assert.equal(a.read().chars[2].refresh,'NEW');
 const added=await a.login({id:3,name:'Pilot 3',refresh:'T0',scopes:BASE},{char:null});
 assert.equal(added.status,'ok');assert.equal(a.read().active,1,'adding does not switch the active character');
 // A refresh whose token belongs to another character.
 const wrong=memory({[KEY]:doc([{id:1,refresh:'R0'}])});
 const r=await tab(wrong,{srv:server({R0:{id:1,next:'R1',claims:{sub:'CHARACTER:EVE:2'}}})}).refresh(1);
 assert.equal(r.status,'invalid');assert.equal(JSON.parse(wrong.getItem(KEY)).chars[1].refresh,null);
 for(const claims of [{aud:['other','EVE Online']},{iss:'https://evil.example'},{exp:1}]){
  const s=memory({[KEY]:doc([{id:1,refresh:'R0'}])});
  assert.equal((await tab(s,{srv:server({R0:{id:1,claims}})}).refresh(1)).status,'invalid',JSON.stringify(claims));
 }
 // Imported record: the first refresh checks the signature too.
 const imported=memory({[KEY]:doc([{id:1,refresh:'R0',verified:false}])});
 const sig=await tab(imported,{srv:server({R0:{id:1,next:'R1'}}),verifyJwt:async()=>{throw Error('Firma JWT inválida.');}}).refresh(1);
 assert.equal(sig.status,'invalid');assert.equal(JSON.parse(imported.getItem(KEY)).chars[1].refresh,null);
 const good=memory({[KEY]:doc([{id:1,refresh:'R0',verified:false}])});let checked=0;
 const passed=await tab(good,{srv:server({R0:{id:1,next:'R1'}}),verifyJwt:async(t,o)=>{checked++;assert.equal(o.signature,true);return true;}}).refresh(1);
 assert.equal(passed.status,'ok');assert.equal(checked,1);assert.equal(JSON.parse(good.getItem(KEY)).chars[1].verified,true);
});

test('8 · a backup copied to another device: the origin rotates, the destination asks to reconnect',async()=>{
 const shared={[KEY]:doc([{id:1,refresh:'R0'}]),...APP},srv=server({R0:{id:1,next:'R1'}});
 const origin=memory(shared),dest=memory(shared);
 assert.equal((await tab(origin,{srv}).refresh(1)).status,'ok');
 const r=await tab(dest,{srv}).refresh(1);
 assert.equal(r.status,'lost');
 const d=JSON.parse(dest.getItem(KEY));assert.equal(d.chars[1].refresh,null);assert.equal(d.chars[1].name,'Pilot 1');
 for(const [k,v] of Object.entries(APP))assert.equal(dest.getItem(k),v,k);
 assert.equal(JSON.parse(origin.getItem(KEY)).chars[1].refresh,'R1');
});

test('9 · the old single session migrates once to the first active record',async()=>{
 const st=memory({[LEGACY_KEY]:JSON.stringify({client:CLIENT,id:90000001,name:'Synthetic pilot',refresh:'legacy'})}),a=tab(st);
 await a.migrate();
 const d=a.read();
 assert.equal(st.getItem(LEGACY_KEY),null);assert.equal(d.active,90000001);
 assert.deepEqual(d.chars[90000001],{id:90000001,name:'Synthetic pilot',refresh:'legacy',scopes:[],gen:1,verified:true,addedAt:d.chars[90000001].addedAt});
 const foreign=memory({[LEGACY_KEY]:JSON.stringify({client:'other',id:1,name:'x',refresh:'y'})});
 await tab(foreign).migrate();assert.equal(foreign.getItem(KEY),null);assert.equal(foreign.getItem(LEGACY_KEY),null);
});

test('10 · a record forgotten or cleared and connected again never repeats its generation (REVISION-2-2 P1)',async()=>{
 const srv=server({R9:{id:1,next:'R10'}}),st=memory({[KEY]:doc([{id:1,refresh:'R0'}])}),a=tab(st,{srv}),b=tab(st,{srv});
 const login=refresh=>b.login({id:1,name:'Pilot 1',refresh,scopes:BASE},{char:null});
 const first=a.read().chars[1].gen;
 await b.forget(1);assert.equal((await login('R9')).status,'ok');
 const second=a.read().chars[1].gen;
 assert.notEqual(second,first,'another tab holding the first record sees a different generation');
 // An ordinary rotation keeps the generation: the other tab keeps its access token.
 assert.equal((await a.refresh(1)).status,'ok');
 assert.equal(a.read().chars[1].refresh,'R10');assert.equal(a.read().chars[1].gen,second);
 await b.clearAll();assert.equal((await login('R11')).status,'ok');
 const third=a.read().chars[1].gen;
 assert.ok(third!==first&&third!==second,'nor after Clear All');
});

test('11 · OQ-032: a consent started before a newer change of the records is discarded',async()=>{
 const WALLET='esi-wallet.read_character_wallet.v1';
 const st=memory({[KEY]:doc([{id:1,refresh:'R0'}])}),a=tab(st),b=tab(st);
 const consent=(scopes,refresh,intent)=>a.login({id:1,name:'Pilot 1',refresh,scopes},intent);
 // Planos asked first, Billetera after; Billetera comes back first, then the old Planos consent.
 const planos=a.revision(),billetera=a.revision();
 assert.equal((await consent([...BASE,WALLET],'W',{char:1,rev:billetera})).status,'ok');
 const before=st.snapshot();
 assert.equal((await consent([...BASE,BLUEPRINTS],'P',{char:1,rev:planos})).status,'stale');
 assert.equal(st.snapshot(),before,'the newer record stays as it was');
 // A rotation is not a newer change: a consent started before it still applies.
 const rt=memory({[KEY]:doc([{id:1,refresh:'R0'}])}),rtab=tab(rt,{srv:server({R0:{id:1,next:'R1'}})}),started=rtab.revision();
 assert.equal((await rtab.refresh(1)).status,'ok');assert.equal(rtab.revision(),started);
 assert.equal((await rtab.login({id:1,name:'Pilot 1',refresh:'N',scopes:BASE},{char:1,rev:started})).status,'ok');
 // Clear All in another tab: the consent never recreates the record.
 const cleared=a.revision();
 await b.clearAll();
 assert.equal((await consent(BASE,'Z',{char:null,rev:cleared})).status,'stale');
 assert.equal(st.getItem(KEY),null);
 // A draft saved before this version carries no revision: it applies as before.
 assert.equal((await consent(BASE,'Y',{char:null})).status,'ok');
});

test('refresh of a record without access never POSTs',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:null}])}),srv=server({});
 assert.equal((await tab(st,{srv}).refresh(1)).status,'no-access');
 assert.equal((await tab(st,{srv}).refresh(9)).status,'no-access');
 assert.deepEqual(srv.posts,[]);
});

test('another tab already rotated and this tab still holds a valid access token: no POST',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R1'}])}),srv=server({R1:{id:1,next:'R2'}});
 const r=await tab(st,{srv}).refresh(1,{refresh:'R0',gen:1,expires:Date.now()+60000});
 assert.equal(r.status,'current');assert.equal(r.refresh,'R1');assert.deepEqual(srv.posts,[]);
});

test('a stalled token request, body or JWKS lookup releases the lock and keeps the record',async()=>{
 const never=()=>new Promise(()=>{});
 const phases={
  headers:{fetch:never},
  body:{fetch:async()=>({ok:true,status:200,json:never})},
  // REVISION-3-2 P1: EVE already rotated R0 to R1 here, so the record keeps its access with R1, never with R0.
  jwks:{fetch:server({R0:{id:1,next:'R1'}}).fetch,verifyJwt:never,verified:false,kept:'R1'}
 };
 for(const [phase,{fetch,verifyJwt,verified=true,kept='R0'}] of Object.entries(phases)){
  const st=memory({[KEY]:doc([{id:1,refresh:'R0',verified}])}),locks=fakeLocks();
  const a=tab(st,{locks,fetch,timeoutMs:40,...(verifyJwt?{verifyJwt}:{})}),b=tab(st,{locks});
  const started=Date.now();
  await assert.rejects(a.refresh(1),/timeout/i,phase);
  assert.ok(Date.now()-started<2000,phase);
  assert.equal((await b.clearCache()).status,'ok',phase+': the lock is free');
  const c=JSON.parse(st.getItem(KEY)).chars[1];
  assert.equal(c.refresh,kept,phase+': the record keeps its access');assert.equal(c.verified,verified,phase);
 }
});

test('a rotated refresh whose signature check times out is kept, and the retry signs in with it',async()=>{
 // REVISION-3-2 P1: an imported record (unverified); the first POST rotates R0 to R1 and the JWKS lookup stalls.
 const st=memory({[KEY]:doc([{id:1,refresh:'R0',verified:false}])}),srv=server({R0:{id:1,next:'R1'}});
 await assert.rejects(tab(st,{srv,timeoutMs:40,verifyJwt:()=>new Promise(()=>{})}).refresh(1),/timeout/i);
 const c=JSON.parse(st.getItem(KEY)).chars[1];
 assert.equal(c.refresh,'R1','the consumed R0 is never left as the access');assert.equal(c.verified,false,'still to be verified');
 let checked=0;
 const r=await tab(st,{srv,verifyJwt:async(t,o)=>{checked++;assert.equal(o.signature,true);return true;}}).refresh(1);
 assert.equal(r.status,'ok','the retry keeps access instead of «Reconectar»');assert.deepEqual(srv.posts,['R0','R1']);
 assert.equal(checked,1,'the signature is checked on the retry');assert.equal(JSON.parse(st.getItem(KEY)).chars[1].verified,true);
});

test('a rotated refresh that cannot be stored after a JWKS timeout leaves the record without access',async()=>{
 // REVISION-3-2 P1: storage refuses to write R1: R0 (already consumed by EVE) is never left marked as access.
 const st=memory({[KEY]:doc([{id:1,refresh:'R0',verified:false}])}),srv=server({R0:{id:1,next:'R1'}}),set=st.setItem;
 st.setItem=(k,v)=>{if(k===KEY&&String(v).includes('"R1"'))throw Error('QuotaExceededError');set(k,v);};
 await assert.rejects(tab(st,{srv,timeoutMs:40,verifyJwt:()=>new Promise(()=>{})}).refresh(1),/timeout/i);
 assert.equal(JSON.parse(st.getItem(KEY)).chars[1].refresh,null,'«Sin Acceso»: the row shows «Reconectar»');
});

test('a valid renewal whose rotated refresh cannot be stored leaves the record without access at once',async()=>{
 // REVISION-4-1 P0: EVE consumed R0 and the quota refuses R1: «Reconectar» from this first failure, no second POST.
 for(const verified of [true,false]){
  const st=memory({[KEY]:doc([{id:1,refresh:'R0',verified},{id:2,refresh:'S0'}])}),srv=server({R0:{id:1,next:'R1'}}),set=st.setItem;
  st.setItem=(k,v)=>{if(k===KEY&&String(v).includes('"R1"'))throw Error('QuotaExceededError');set(k,v);};
  const r=await tab(st,{srv}).refresh(1);
  assert.equal(r.status,'lost',String(verified));assert.equal(r.token,undefined,'no access is installed');
  const d=JSON.parse(st.getItem(KEY));
  assert.equal(d.chars[1].refresh,null,'«Sin Acceso»: the row shows «Reconectar»');
  assert.equal(d.chars[1].gen,1,'same generation');assert.equal(d.chars[2].refresh,'S0','the other record is untouched');
  assert.deepEqual(srv.posts,['R0']);
 }
});

test('a rotation storage refuses after another tab changed the record never marks it Sin Acceso',async()=>{
 // REVISION-4-1 P0: the generation and the refresh used are checked before «Sin Acceso».
 const st=memory({[KEY]:doc([{id:1,refresh:'R0'}])}),srv=server({R0:{id:1,next:'R1'}}),set=st.setItem;
 const newer=doc([{id:1,refresh:'N0',gen:5}]);
 st.setItem=(k,v)=>{if(k===KEY&&String(v).includes('"R1"')){set(k,newer);throw Error('QuotaExceededError');}set(k,v);};
 assert.equal((await tab(st,{srv}).refresh(1)).status,'stale');
 assert.equal(st.getItem(KEY),newer);
});

test('a stalled JWKS lookup is aborted at the deadline, so the next renewal in the same tab looks it up again',async()=>{
 // REVISION-4-1 P1: eve-sso.js's own jwks() and verifyJwt(), run with Accounts as the page runs them.
 const source=read('src/js/auth/eve-sso.js'),from=source.indexOf('  let jwksWait'),to=source.indexOf('  let storage=null');
 assert.ok(from>0&&to>from);
 const {subtle}=require('node:crypto').webcrypto;
 const keys=await subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk={...await subtle.exportKey('jwk',keys.publicKey),kid:'k'};
 const signed=async token=>{const body=token.split('.').slice(0,2).join('.');
  return body+'.'+Buffer.from(await subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(body))).toString('base64url');};
 const srv=server({R0:{id:1,next:'R1'},R1:{id:1,next:'R2'}}),tokenFetch=srv.fetch;
 const lookups=[];let stall=true;
 const fetch=async(url,opt={})=>{
  if(String(url).includes('/oauth/token')){const r=await tokenFetch(url,opt);const body=await r.json();
   return {...r,json:async()=>({...body,access_token:await signed(body.access_token)})};}
  lookups.push(String(url));
  if(String(url).includes('.well-known')){
   if(stall)return new Promise((_,reject)=>opt.signal?.addEventListener('abort',()=>reject(Error('aborted'))));
   return {ok:true,json:async()=>({jwks_uri:'https://login.eveonline.com/oauth/jwks'})};
  }
  return {ok:true,json:async()=>({keys:[jwk]})};
 };
 const ctx=vm.createContext({fetch,URL,AbortController,TextEncoder,Uint8Array,Error,Date,Array,Number,String,JSON,
  crypto:{subtle},atob:s=>Buffer.from(s,'base64').toString('binary'),EVE_CLIENT_ID:CLIENT,
  jsonPart:x=>JSON.parse(Buffer.from(x,'base64url').toString())});
 vm.runInContext(source.slice(from,to),ctx);
 const verifyJwt=vm.runInContext('verifyJwt',ctx);
 const st=memory({[KEY]:doc([{id:1,refresh:'R0',verified:false}])});
 const a=tab(st,{fetch,verifyJwt:(t,o)=>verifyJwt(t,o),timeoutMs:60});
 await assert.rejects(a.refresh(1),/timeout/i,'first renewal: the lookup stalls');
 stall=false;
 const r=await a.refresh(1);
 assert.equal(r.status,'ok','second renewal in the same tab');
 assert.equal(lookups.filter(u=>u.includes('.well-known')).length,2,'the stalled lookup is not reused');
 assert.equal(JSON.parse(st.getItem(KEY)).chars[1].verified,true);
});

test('app data with every optional field is accepted (plan name and repeat, Result price of my system)',async()=>{
 const mat=String(recipe.materials[0].id);
 const values={
  'mm.production.plan.v1':JSON.stringify({v:2,chars:[{jobs:11,runs:5,me:0,te:0,name:'Main',implante:true},{jobs:1,runs:5,me:0,te:0,same:true}],repeat:3}),
  'mm.production.result.v1':JSON.stringify({v:1,where:'jita',price:'mine',mine:30001234,materials:{[mat]:{origin:'player',paid:1500}}}),
  'mm.production.checklist.v1':APP['mm.production.checklist.v1']
 };
 // REVISION-2-1 P1: the migrations the readers make stay valid: an old seven-step checklist and a v:2 batch per character.
 const v1Plan={v:1,done:{pi:'make',ice:'order',ozone:'order',haul:true},mode:'fast',includeBp:true,over:{},custom:{ice:{order:5},ozone:{order:3},pi:{local:7},bp:9}};
 assert.equal(validators['mm.production.checklist.v1'](JSON.stringify({v:1,plans:{[recipe.id]:v1Plan}})),true,'v:1 checklist migration');
 assert.equal(validators['mm.production.checklist.v1'](JSON.stringify({v:1,plans:{[recipe.id]:{v:1,done:{pi:'make',ice:'order'},over:{ozone:'contract'}}}})),true,'ice frozen while ozone was pending');
 const seven={pi:'make',ice:'order',ozone:'order',haul:true,stock:true,jobs:true,sell:true};
 assert.equal(validators['mm.production.checklist.v1'](JSON.stringify({v:1,plans:{[recipe.id]:{v:1,done:seven}}})),true,'v:1 checklist with the seven steps done');
 assert.equal(validators['mm.production.jobs.v1'](APP['mm.production.jobs.v1']),true,'v:1 batch');
 assert.equal(validators['mm.production.jobs.v1'](JSON.stringify({v:2,id:'b',fuel:recipe.id,bp:recipe.bp,runs:10,jobs:3,split:[2,1],perJob:3600,perChar:[3600,3000],repeat:2,startedAt:1,marks:{1:'cancel'}})),true,'v:2 batch');
 for(const [k,v] of Object.entries(values))assert.equal(validators[k](v),true,k);
 assert.equal(validators['mm.production.plan.v1'](JSON.stringify({v:1,split:[2,14]})),true,'a v:1 split above 11 is kept until the user confirms the cut');
 // REVISION-5-1 P1: v1 Mining plans written before the ice fields stay valid, and so do units with their own amount.
 const mining=values=>validators['marketMoves.miningPlan.v1'](JSON.stringify({version:1,values}));
 assert.equal(mining({acc:3,hrs:2.5}),true,'v1 plan before the ice fields');
 assert.equal(mining({iceUnit:'m3'}),true,'cubic metres without an amount keep the default volume');
 assert.equal(mining({iceUnit:'u',iceAmount:100000}),true,'units with their own amount');
});

test('the Plan Omega library joins the backup only where its module is present (local build, D5)',async()=>{
 const omega={key:OmegaPersistence.key,validate:raw=>{const r=OmegaPersistence.load({getItem:()=>raw});return r.status==='ok'&&JSON.stringify(r.library)===raw;}};
 const lib={version:1,profiles:[{id:'pilot',name:'Pilot',source:'manual',skills:{3386:4}}],fittings:[],scenarios:[],draft:null};
 const from=memory({...APP});assert.equal(OmegaPersistence.save(from,lib).status,'ok');
 const local=tab(from,{extraPlans:()=>[omega]}),text=JSON.stringify(local.exportBackup());
 assert.equal(JSON.parse(text).plans[OmegaPersistence.key],from.getItem(OmegaPersistence.key));
 const to=memory({}),dest=tab(to,{extraPlans:()=>[omega]});
 assert.equal((await dest.importBackup(text)).status,'ok');
 assert.equal(to.getItem(OmegaPersistence.key),from.getItem(OmegaPersistence.key),'round trip');
 const broken=JSON.parse(text);broken.plans[OmegaPersistence.key]=JSON.stringify({...lib,profiles:[{id:'pilot'}]});
 const before=to.snapshot();
 assert.equal((await dest.importBackup(JSON.stringify(broken))).status,'invalid');assert.equal(to.snapshot(),before);
 to.setItem('foreign.key','x');await dest.clearAll();
 assert.equal(to.getItem(OmegaPersistence.key),null,'Borrar Todo removes the library');assert.equal(to.getItem('foreign.key'),'x');
 // Public build: no Omega module, the key stays outside the backup, the import and Borrar Todo.
 const pub=memory({...APP,[OmegaPersistence.key]:from.getItem(OmegaPersistence.key)});
 assert.ok(!JSON.stringify(tab(pub).exportBackup()).includes('omegaLibrary'));
 assert.equal((await tab(memory({})).importBackup(text)).status,'invalid');
 await tab(pub).clearAll();assert.notEqual(pub.getItem(OmegaPersistence.key),null);
});

test('12 · REVISION-3-1 P0: with an exact quota a failed import also restores the record revision byte for byte',async()=>{
 // Revision 9 rises to 10 with the imported records: that extra byte must never keep the originals from fitting.
 const seed={[KEY]:doc([{id:1,refresh:'R0',gen:9},{id:2,refresh:'S0',gen:3}]),[Accounts.REV_KEY]:'9',...APP,
  [CACHE_KEY]:JSON.stringify({version:1,chars:{1:{x:1}}}),'foreign.key':'kept'};
 const from=memory({...APP,[KEY]:doc([{id:1,refresh:'N0'},{id:2,refresh:'N1'}])});
 const text=JSON.stringify(tab(from).exportBackup({includeAccess:true}));
 const base=quota(seed,Infinity).size(),signal=Accounts.RESTORE_KEY.length+String(Date.now()).length;
 let failures=0;
 for(let limit=base+signal;limit<base+signal+400;limit++){
  const st=quota(seed,limit),before=st.snapshot(),r=await tab(st).importBackup(text);
  if(r.status==='ok')continue;
  failures++;
  assert.equal(r.status,'write-failed',String(limit));assert.equal(r.restored,true,'limit '+limit);
  assert.equal(st.snapshot(),before,'every original key is back at limit '+limit);
 }
 assert.ok(failures>0,'some limit makes the import fail');
});

test('13 · REVISION-3-1 P1: a backup that empties the records still raises the revision',async()=>{
 const st=memory({[KEY]:doc([{id:1,refresh:'R0',gen:9}]),[Accounts.REV_KEY]:'9'}),a=tab(st);
 const started=a.revision();assert.equal(started,9);
 const text=JSON.stringify({version:1,app:'market-moves',exportedAt:'2026-12-10T10:00:00.000Z',plans:{},settings:{},
  accounts:{client:CLIENT,active:null,chars:[]}});
 assert.equal((await a.importBackup(text)).status,'ok');
 assert.deepEqual(a.read().chars,{});assert.ok(a.revision()>started);
 // A consent started before the restore never recreates the record it removed.
 assert.equal((await a.login({id:1,name:'Pilot 1',refresh:'Z',scopes:BASE},{char:1,rev:started})).status,'stale');
 assert.deepEqual(a.read().chars,{});
});

test('14 · REVISION-3-1 P1: other tabs are told when an import or Borrar Todo was rolled back',async()=>{
 const trace=st=>{const seen=[],set=st.setItem,remove=st.removeItem;
  st.setItem=(k,v)=>{set.call(st,k,v);if(k===Accounts.RESTORE_KEY)seen.push(String(v));};
  st.removeItem=k=>{if(k===Accounts.RESTORE_KEY&&st.getItem(k)!=null)seen.push(null);remove.call(st,k);};return seen;};
 const text=JSON.stringify(tab(memory({...APP,'mm.nullMarket.v1':'UALX-3'})).exportBackup({includeAccess:false}));
 // Rolled back: the signal's last value says so before it goes.
 const failed=memory({[KEY]:doc([{id:1,refresh:'R0'}]),...APP}),failedSeen=trace(failed);
 const real=failed.setItem;failed.setItem=(k,v)=>{if(k===CACHE_KEY)throw Error('QuotaExceededError');real(k,v);};
 const r=await tab(failed).importBackup(text);
 assert.equal(r.status,'write-failed');assert.equal(r.restored,true);
 assert.equal(failedSeen.at(-2),Accounts.RESTORE_REVERTED);assert.equal(failedSeen.at(-1),null);
 assert.equal(failed.getItem(Accounts.RESTORE_KEY),null);
 // Committed: the signal goes without that mark.
 const done=memory({[KEY]:doc([{id:1,refresh:'R0'}]),...APP}),doneSeen=trace(done);
 assert.equal((await tab(done).importBackup(text)).status,'ok');
 assert.notEqual(doneSeen.at(-2),Accounts.RESTORE_REVERTED);assert.equal(doneSeen.at(-1),null);
 // Borrar Todo that cannot raise the revision clears nothing and is reported as rolled back too.
 const refused=memory({[KEY]:doc([{id:1,refresh:'R0'}]),...APP}),refusedSeen=trace(refused);
 const realSet=refused.setItem;refused.setItem=(k,v)=>{if(k===Accounts.REV_KEY)throw Error('QuotaExceededError');realSet(k,v);};
 assert.equal((await tab(refused).clearAll()).status,'signal-failed');
 assert.equal(refusedSeen.at(-2),Accounts.RESTORE_REVERTED);assert.equal(refusedSeen.at(-1),null);
});

test('IND: Industry reads any record through Accounts.refresh and is wired to every identity and cache event',()=>{
 const sso=read('src/js/auth/eve-sso.js'),industry=read('src/js/services/industry.js');
 // The token capability: frozen, restricted, and the renewal goes through the one serialized refresh of Accounts.
 // REVISION-1-1 P1: read(id, kind) only; the guard of the flow stays private.
 assert.match(sso,/window\.mmIndustryAuth=Object\.freeze\(\{read:\(id,kind\)=>industryAuth\.read\(id,kind\),authorize:industryAuthorize\}\)/);
 assert.match(industry,/accounts\.refresh\(id,m\|\|\{\}\)/);
 assert.doesNotMatch(industry,/window\./,'the data module exposes nothing');
 // Identity change, other tab, permission switch, Olvidar and «Borrar Caché» all reach the epoch.
 assert.match(sso,/const refreshUI=\(\)=>\{const on=!!session;\s*\/\/[^\n]*\n\s*industryCheck\(\);/);
 assert.match(sso,/industryCheck\(\);\s*reconcile\(\);/);
 assert.match(sso,/esiClearCache\(\);industry\.clear\(\)/);
 // The active character is never what a read is for: no mmProductionSkills copy of the active levels survives.
 assert.doesNotMatch(sso,/mmProductionSkills/);
 // REVISION-1-1 P1: the only skillManual left is the legacy map of an old consent draft, read once to bring the manual levels back.
 const ui=read('src/js/ui/production.js');
 assert.doesNotMatch(ui,/mmProductionSkills|pilotSkills|draftSkills/);
 assert.doesNotMatch(ui,/let skillManual|,skillManual\}/,'no skillManual state, never written into a draft');
 assert.match(ui,/const v=draft\.skillManual\?\.\[key\]/);
});
