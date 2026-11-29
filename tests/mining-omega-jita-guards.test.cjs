'use strict';
// Step 03 review corrections (Paso 03d). Runs the real mining.js price fetch, batch loader and
// Omega adapter, plus the real omega-product-view.js guard, in a vm. Synthetic ESI only.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const mining=fs.readFileSync('src/mining.js','utf8');
const omegaView=fs.readFileSync('src/js/ui/omega-product-view.js','utf8');
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a+' -> '+b);return s.slice(i,j);};
const JITA=60003760,NOW=Date.parse('2026-11-27T00:00:00Z');
const LM1='Thu, 26 Nov 2026 23:50:00 GMT',LM2='Thu, 26 Nov 2026 23:55:00 GMT';
let nextId=1;
const order=(price,volume_remain,is_buy_order=true,extra={})=>({order_id:nextId++,location_id:JITA,price,volume_remain,is_buy_order,min_volume:1,...extra});
const page=(rows,pages,modified,status=200)=>{
  const h={'X-Pages':pages,'Last-Modified':modified};
  return {ok:status===200,status,headers:{get:k=>h[k]??null},json:async()=>rows};
};

// Real price fetch + wrapper + loadMany + Omega adapter from src/mining.js.
function harness({host='file:///C:/qa/index.html',withView=false}={}){
  let responses=[],adapter=null;const requests=[];
  const ctx={Date:class extends Date{constructor(...a){super(...(a.length?a:[NOW]));}static now(){return NOW;}},
    PRICE:{},PRICE_ERRORS:new Map(),omegaPage:{},omega:{},MINE:{mats:[]},manualQuote:()=>null,plexISK:()=>null,
    location:new URL(host),URL,window:{dispatchEvent(){},addEventListener(){}},Event:class{constructor(t){this.type=t;}},
    fetch:async url=>{const u=new URL(url),id=Number(u.searchParams.get('type_id')),pg=Number(u.searchParams.get('page'));
      requests.push([id,pg]);const r=typeof responses==='function'?await responses(id,pg):responses[pg-1];
      assert.ok(r,'unexpected request '+id+'/'+pg);return r;}};
  if(withView)vm.runInNewContext(omegaView,ctx); // the real D5 guard and hook registration
  else ctx.OmegaProductView={mount:(_p,_l,a)=>{adapter=a;}};
  if(!withView&&!Object.hasOwn(ctx,'omegaCandidateHost'))ctx.omegaCandidateHost=()=>true;
  const code=part(mining,'let omegaCandidateRefresh=null;','  async function resolveOmegaMarket')+
    part(mining,"  const ESI='https://esi.evetech.net/latest'",'  // Diferencia precio pendiente')+
    part(mining,'  let bulkBusy=0;','  const sellOf=')+
    (withView?'':part(mining,"    if(typeof OmegaProductView!=='undefined')",'    max.prepend'))+
    '\n({fetchPrice,loadMany,omegaJitaQuotes,omegaJitaStale})';
  const api=vm.runInNewContext(code,ctx);
  return {...api,ctx,adapter:()=>adapter,requests,set(r){responses=r;}};
}

test('finding 1 (D12): Omega Jita quotes and collateral require order_id, Last-Modified and unique orders',async()=>{
  const r=order(31,17),{order_id,...anonymous}=order(31,17);
  const invalid=[
    ['no order_id',[page([anonymous],'1',LM1)]],
    ['no Last-Modified',[page([r],'1',null)]],
    ['blank Last-Modified',[page([r],'1','  ')]],
    ['secondary page without Last-Modified',[page([r],'2',LM1),page([order(30,5)],'2',null)]],
    ['different snapshots',[page([r],'2',LM1),page([order(30,5)],'2',LM2)]],
    ['duplicate order, same snapshot',[page([r],'2',LM1),page([r],'2',LM1)]],
    ['duplicate order, mixed snapshots',[page([r],'2',LM1),page([r],'2',LM2)]]];
  for(const [name,responses] of invalid){
    // Without an earlier valid book, Omega shows nothing (never 34 units or a fresh quote).
    const fresh=harness();fresh.set(responses);
    const book=await fresh.fetchPrice(40,true);
    assert.equal(book.complete,false,name);
    assert.equal(fresh.adapter().quote(40,'buy'),null,name);
    assert.equal(fresh.adapter().collateral(40),null,name);
    // With an earlier valid book, the last eligible quote survives as stale with its real depth.
    const kept=harness();
    kept.set([page([order(31,17),order(50,9,false)],'1',LM1)]);await kept.fetchPrice(41,true);
    assert.equal(kept.adapter().quote(41,'buy').stale,false);
    kept.set(responses);await kept.fetchPrice(41,true);
    const q=kept.adapter().quote(41,'buy'),c=kept.adapter().collateral(41);
    assert.equal(q.unitISK,31,name);assert.equal(q.quotedUnits,17,name);assert.equal(q.stale,true,name);
    assert.equal(c.unitISK,50,name);assert.equal(c.stale,true,name);
  }
  const ok=harness();
  ok.set([page([order(31,17),order(50,9,false)],'2',LM1),page([order(31,4)],'2',LM1)]);
  await ok.fetchPrice(42,true);
  const q=ok.adapter().quote(42,'buy');
  assert.equal(q.quotedUnits,21);assert.equal(q.stale,false);
  assert.equal(ok.adapter().collateral(42).unitISK,50);
});

test('finding 3: a cache read never clears Omega stale; only a new valid request for that Item does',async()=>{
  const h=harness();
  h.set([page([order(31,17)],'1',LM1)]);await h.fetchPrice(620,true);
  h.set([page([],'1',LM1,503)]);await assert.rejects(h.fetchPrice(620,true),/503/);
  assert.equal(h.adapter().quote(620,'buy').stale,true);
  const before=h.requests.length;
  h.set([]);await h.fetchPrice(620,false); // TTL cache read: no request
  assert.equal(h.requests.length,before);
  assert.equal(h.adapter().quote(620,'buy').stale,true,'cache read must not revive the quote');
  h.set([page([order(32,3)],'1',LM1)]);await h.fetchPrice(620,true);
  assert.equal(h.requests.length,before+1);
  assert.equal(h.adapter().quote(620,'buy').stale,false);assert.equal(h.adapter().quote(620,'buy').unitISK,32);
});

test('finding 3: 503 seen by a forced batch keeps the queued ordinary batch from clearing stale',async()=>{
  const h=harness();let release,status=200;const hold=new Promise(r=>{release=r;});const seen=[];
  h.set(async(id)=>{seen.push(id);if(id!==63)await hold;return page([order(31,17)],'1',LM1,id===63?status:200);});
  const queued=h.loadMany([61,62,63],()=>{});
  await h.loadMany([63],()=>{},true);
  status=503;await h.loadMany([63],()=>{},true);
  assert.equal(h.adapter().quote(63,'buy').stale,true);
  release();await queued;
  assert.deepEqual(seen,[61,62,63,63],'the ordinary batch read 63 from cache, without a request');
  assert.equal(h.adapter().quote(63,'buy').stale,true,'no new request for 63, so it stays stale');
  status=200;await h.loadMany([63],()=>{},true);
  assert.deepEqual(seen,[61,62,63,63,63]);
  assert.equal(h.adapter().quote(63,'buy').stale,false);
});

const NON_LOCAL=['https://localhost.example.test','https://sub.localhost.test','https://sub.localhost',
  'https://localhost.example.test/?x=localhost','https://example.test/#localhost','https://fikolasty.github.io/gestor-ventas-eve/',
  'https://127.0.0.1.example.test/','http://example.test/localhost','https://localhost@other.test/'];
test('finding 4 (D5): on nine non-local hosts no Omega hook is registered and the Omega Jita cache is untouched',async()=>{
  for(const host of NON_LOCAL){
    const h=harness({host,withView:true});
    assert.equal(h.ctx.window.mmOmegaSkills,undefined,host+': hook registered');
    h.set([page([order(31,17)],'1',LM1)]);await h.fetchPrice(70,true);
    h.set([page([],'1',LM1,503)]);await assert.rejects(h.fetchPrice(70,true),/503/);
    assert.equal(h.omegaJitaQuotes.size,0,host);assert.equal(h.omegaJitaStale.size,0,host);
    assert.equal(h.ctx.PRICE[70].buy,31,host+': legacy Mining keeps its own cache');
  }
  for(const host of ['file:///C:/qa/index.html','http://localhost/index.html','http://127.0.0.1:8080/index.html']){
    const h=harness({host,withView:true});
    assert.equal(typeof h.ctx.window.mmOmegaSkills,'function',host);
    h.set([page([order(31,17)],'1',LM1)]);await h.fetchPrice(71,true);
    assert.equal(h.omegaJitaQuotes.size,1,host);
  }
});

// Paso 03e (second review, finding 1): exact allow-list parsed with URL. Only file: without host and
// http: on hostname localhost/127.0.0.1 (any port, no credentials). Matrix of the reviewer + owner list.
// The guard reads the browser location, which is already WHATWG-canonical: "LOCALHOST", "127.1",
// "2130706433" and "file://localhost/" reach the page as http://localhost, http://127.0.0.1 and
// file:/// respectively, so they are the same origin as an allowed URL and cannot be told apart.
const D5_MATRIX=[
  ['file:///C:/qa/index.html',true],['file://localhost/C:/qa/index.html',true],
  ['file://some-server/share/app.html',false],['file://127.0.0.1/share/app.html',false],
  ['http://localhost/',true],['http://localhost:8080/anything',true],['http://127.0.0.1/',true],['http://127.0.0.1:8080/',true],
  ['http://LOCALHOST:81/path',true],['http://127.1/',true],['http://2130706433/',true],
  ['https://localhost/',false],['https://127.0.0.1/',false],['ftp://localhost/',false],['ws://localhost/',false],
  ['wss://127.0.0.1/',false],['custom://localhost/',false],['blob:http://localhost/id',false],
  ['data:text/html,localhost',false],['about:blank',false],
  ['http://localhost./',false],['http://[::1]:8080/',false],['http://[::1]/',false],
  ['http://localhost.evil.com/',false],['http://evil-localhost.com/',false],['https://localhost.example.test',false],
  ['https://sub.localhost.test',false],['https://sub.localhost',false],['http://sub.localhost/',false],
  ['https://127.0.0.1.example.test/',false],['http://example.test:8080/',false],
  ['https://localhost.example.test/?x=localhost',false],['https://example.test/#localhost',false],
  ['http://example.test/localhost',false],['http://example.test/?h=127.0.0.1',false],
  ['http://localhost@evil.com/',false],['https://localhost@other.test/',false],
  ['http://user@localhost/',false],['http://user:secret@127.0.0.1:8080/',false],
  ['https://fikolasty.github.io/gestor-ventas-eve/',false]];
test('Paso 03e D5: one exact allow-list decides the guard, the hook and the Omega cache writes',async()=>{
  for(const [href,allowed] of D5_MATRIX){
    const ctx={location:new URL(href),URL,window:{dispatchEvent(){},addEventListener(){}},Event:class{}};
    const guard=vm.runInNewContext(omegaView+'\nomegaCandidateHost;',ctx);
    assert.equal(guard(),allowed,href);
    assert.equal(typeof ctx.window.mmOmegaSkills==='function',allowed,href+': hook');
    const h=harness({host:href,withView:true});
    h.set([page([order(31,17)],'1',LM1)]);await h.fetchPrice(80,true);
    assert.equal(h.omegaJitaQuotes.size,allowed?1:0,href+': cache');
    assert.equal(h.ctx.PRICE[80].buy,31,href+': legacy Mining cache always works');
  }
});
