'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const esiSource=fs.readFileSync('src/js/services/esi.js','utf8');
const miningSource=fs.readFileSync('src/mining.js','utf8');
const segment=(src,a,b)=>{const start=src.indexOf(a),end=src.indexOf(b,start);assert(start>=0&&end>start);return src.slice(start,end);};
const response=(status,data=[],headers={})=>({status,ok:status===200,headers:{get:key=>headers[key]??null},json:async()=>data});

function sharedApi(responses){
  const waits=[],urls=[];
  const code=segment(esiSource,'const ESI_BASES=', '// v105: hasta 10 items');
  const api=vm.runInNewContext(code+'\n({esiFetch,networkState:()=>[esiNetworkActive,esiNetworkQueue.length]})',{
    fetch:async url=>{urls.push(url);assert(responses.length,'unexpected ESI request');return responses.shift();},
    setTimeout:(callback,ms)=>{waits.push(ms);queueMicrotask(callback);}
  });
  return {api,waits,urls};
}
test('A02 shared ESI honors Retry-After then exponential 420 fallback without actual delay',async()=>{
  const {api,waits,urls}=sharedApi([response(429,[],{'Retry-After':'3'}),response(420),response(200)]);
  assert.equal((await api.esiFetch('/fixture')).status,200);
  assert.deepEqual(waits,[3000,800,4000,1600]);
  assert.equal(urls.length,3);assert.ok(urls.every(u=>u.endsWith('/latest/fixture')));
  assert.deepEqual(Array.from(api.networkState()),[0,0]);
});
test('A02 shared ESI bounds rate-limit retry and does not evade 401/403',async()=>{
  const rate=sharedApi([response(429,[],{'Retry-After':'1000'}),response(429),response(429),response(429)]);
  await assert.rejects(rate.api.esiFetch('/fixture'),/límite de peticiones/);
  assert.equal(rate.urls.length,4);assert.equal(rate.waits[0],60000);
  assert.deepEqual(rate.waits.slice(1),[800,4000,1600,8000,3200,16000]);
  for(const code of [401,403]){
    const denied=sharedApi([response(code)]);
    await assert.rejects(denied.api.esiFetch('/fixture'),/acceso denegado/);
    assert.equal(denied.urls.length,1);assert.equal(denied.waits.length,0);
    assert.deepEqual(Array.from(denied.api.networkState()),[0,0]);
  }
});

function candidate(overrides={}){
  let clock=Date.parse('2026-11-25T12:00:00Z');
  const state={localError:new Set(),emptyLocal:new Set(),historyError:new Set(),jitaRows:[],jitaCalls:[],
    marketCalls:[],historyCalls:[],resolved:[]};
  const maps={PRICE:{},PRICE_ERRORS:new Map(),omegaMarketQuotes:new Map(),omegaResolvedMarkets:new Map(),
    omegaHistoryQuotes:new Map(),omegaJitaQuotes:new Map(),omegaJitaStale:new Set()};
  const manual=new Map();
  const ctx={...maps,manualQuote:(id,side)=>manual.get(id+'|'+side)??null,
    plexISK:()=>null,omegaCandidateHost:()=>true, // local candidate host (D5 guard)
    Date:class extends Date{constructor(...a){super(...(a.length?a:[clock]));}static now(){return clock;}},
    fetch:async url=>{state.jitaCalls.push(url);assert(state.jitaRows.length,'unexpected Jita request');return state.jitaRows.shift();},
    resolveOmegaMarket:async selection=>{state.resolved.push(selection.key);return selection.key==='unknown'?null:{
      region:selection.key==='A'?1:2,station:selection.key==='A'?100:200,name:selection.key};},
    marketBook:async (id,region,station)=>{
      state.marketCalls.push([id,region,station]);
      if(state.localError.has(region+'|'+id))throw Error('synthetic 429');
      const empty=state.emptyLocal.has(region+'|'+id);
      return {eligibleTopBuy:empty?null:region*100+id,buyDepth:10,topSell:empty?null:region*100+id+5,sellDepth:20};
    },
    history30:async (id,region)=>{state.historyCalls.push([id,region]);if(state.historyError.has((region??'Jita')+'|'+id))return null;
      return {avg7:10+id,avg30Calendar:40+id,lastDate:'2026-11-24'};},
    ...overrides
  };
  // Execute precisely the real legacy Jita fetching and candidate adapter
  // code; all private/public ESI responses and clock are local fixtures.
  const fetchPart=segment(miningSource,"const ESI='https://esi.evetech.net/latest'",'const sellOf=');
  const adaptorPart=segment(miningSource,'quote:(id,side,selection=null)=>{','    });\n    max.prepend');
  const api=vm.runInNewContext(fetchPart+'\n({adapter:{'+adaptorPart+'},fetchPrice})',ctx);
  const refresh=(ids=[],selection=null,saleIds=[],historyIds=[])=>new Promise(resolve=>api.adapter.refresh(ids,resolve,historyIds,selection,saleIds));
  return {state,api,maps,manual,refresh,advance:ms=>{clock+=ms;}};
}

test('A02 local-market cache refresh failure retains last valid per side, preserves siblings and never substitutes another market',async()=>{
  const f=candidate(),a={key:'A'},b={key:'B'};
  await f.refresh([],a,[1,2],[1]);await f.refresh([],b,[1]);
  assert.equal(f.api.adapter.quote(1,'buy',a).unitISK,101);
  assert.equal(f.api.adapter.quote(1,'buy',b).unitISK,201);
  assert.equal(f.api.adapter.quote(1,'buy',{key:'unknown'}),null);
  const before=f.api.adapter.quote(1,'buy',a).at;
  f.advance(60000);f.state.localError.add('1|1');f.state.historyError.add('1|1');
  await f.refresh([],a,[1,2],[1]);
  const failed=f.api.adapter.quote(1,'buy',a);
  assert.equal(failed.unitISK,101);assert.equal(failed.at,before);assert.equal(failed.stale,true);
  assert.equal(f.api.adapter.quote(1,'sell',a).stale,true);
  assert.equal(f.api.adapter.quote(1,'7d',a).unitISK,11);assert.equal(f.api.adapter.quote(1,'7d',a).stale,true);
  assert.equal(f.api.adapter.quote(2,'buy',a).unitISK,102);assert.equal(f.api.adapter.quote(2,'buy',a).stale,false);
  assert.equal(f.api.adapter.quote(1,'buy',b).stale,false);
  f.state.localError.clear();f.state.historyError.clear();f.state.emptyLocal.add('1|1');
  await f.refresh([],a,[1]);
  assert.equal(f.api.adapter.quote(1,'buy',a),null,'successful empty book is unavailable, not stale or zero');
  assert.equal(f.api.adapter.quote(1,'7d',a).unitISK,11,'unrequested history must survive book refresh');
  assert.equal(f.api.adapter.quote(1,'buy',b).unitISK,201);
});

// D12: strict books require a positive order_id on every row and Last-Modified on every page.
let nextOrderId=1;
const order=(price,is_buy_order=false)=>({order_id:nextOrderId++,location_id:60003760,price,is_buy_order,volume_remain:12,min_volume:1});
const LM='Wed, 25 Nov 2026 12:00:00 GMT';
test('A02 Jita cache survives incomplete page and retry cooldown; collateral ignores manual prices',async()=>{
  const f=candidate();
  f.state.jitaRows.push(response(200,[order(100),order(90,true)],{'X-Pages':'1','Last-Modified':LM}));
  await f.api.fetchPrice(42,true);
  assert.equal(f.api.adapter.quote(42,'sell').unitISK,100);
  f.manual.set('42|sell',999);
  assert.equal(f.api.adapter.quote(42,'sell').unitISK,999);
  assert.equal(f.api.adapter.collateral(42).unitISK,100);
  f.manual.clear();f.advance(1000);
  // First page only and wrong secondary response shape must not overwrite the
  // previously eligible quote or make a missing side into a zero value.
  // Paso 03e: the second page has a valid snapshot so only its non-array body makes the book incomplete.
  f.state.jitaRows.push(response(200,[order(200)],{'X-Pages':'2','Last-Modified':LM}),response(200,{invalid:true},{'X-Pages':'2','Last-Modified':LM}));
  await f.api.fetchPrice(42,true);
  assert.equal(f.maps.PRICE[42].complete,false);
  assert.equal(f.api.adapter.quote(42,'sell').unitISK,100);
  assert.equal(f.api.adapter.quote(42,'buy').unitISK,90);
  assert.equal(f.api.adapter.quote(42,'sell').stale,true);
  f.state.jitaRows.push(response(429,[],{'Retry-After':'45'}));
  await assert.rejects(f.api.fetchPrice(42,true),/limitó/);
  assert.equal(f.api.adapter.collateral(42).unitISK,100);
  assert.equal(f.api.adapter.collateral(42).stale,true);
  await assert.rejects(f.api.fetchPrice(42,true),/esperar/);
  assert.equal(f.state.jitaCalls.length,4);
  f.advance(45001);f.state.jitaRows.push(response(200,[],{'X-Pages':'1','Last-Modified':LM}));
  await f.api.fetchPrice(42,true);
  assert.equal(f.api.adapter.quote(42,'sell'),null);
  assert.equal(f.api.adapter.collateral(42),null);
});

test('A02 Jita region history survives transport failure and is explicitly stale',async()=>{
  const f=candidate();
  await f.refresh([],null,[],[1,2]);
  const initial=f.api.adapter.quote(1,'7d');
  assert.equal(initial.unitISK,11);assert.equal(initial.stale,false);
  f.advance(1000);f.state.historyError.add('Jita|1');
  await f.refresh([],null,[],[1,2]);
  const cached=f.api.adapter.quote(1,'7d');
  assert.equal(cached.unitISK,initial.unitISK);assert.equal(cached.at,initial.at);assert.equal(cached.stale,true);
  assert.equal(f.api.adapter.quote(2,'7d').stale,false);
  f.state.historyError.clear();await f.refresh([],null,[],[1]);
  assert.equal(f.api.adapter.quote(1,'7d').stale,false);
});

test('A02 strict marketBook rejects HTTP 200 malformed secondary pages and invalid or shifting page counts; legacy mode unchanged',async()=>{
  const product=segment(esiSource,'function pctPrice(', 'async function history30');
  const build=rows=>vm.runInNewContext(product+'\n({marketBook,jitaBook})',{
    esiFetch:async path=>rows[Number(new URLSearchParams(path.split('?')[1]).get('page'))-1],
    FORGE:10000002,JITA44:60003760});
  const valid=response(200,[order(90,true)],{'X-Pages':'2','Last-Modified':LM});
  const malformed=response(200,{invalid:true},{'X-Pages':'2','Last-Modified':LM});
  const badHeader=response(200,[order(90,true)],{'X-Pages':'abc','Last-Modified':LM});
  const shifting=response(200,[order(110)],{'X-Pages':'3','Last-Modified':LM});
  await assert.rejects(build([valid,malformed]).marketBook(42,10000002,60003760),/Invalid order book page/);
  await assert.rejects(build([badHeader]).marketBook(42,10000002,60003760),/Invalid order book page count/);
  await assert.rejects(build([valid,shifting]).marketBook(42,10000002,60003760),/page count changed/);
  for (const invalid of [{price:0}, {min_volume:0}, {is_buy_order:'true'}]) {
    const page=response(200,[{...order(110),...invalid}],{'X-Pages':'2','Last-Modified':LM});
    await assert.rejects(build([valid,page]).marketBook(42,10000002,60003760),/Invalid order book row/);
  }
  const legacy=await build([valid,malformed]).jitaBook(42);
  assert.equal(legacy.eligibleTopBuy,90);
  const good=await build([valid,response(200,[order(110)],{'X-Pages':'2','Last-Modified':LM})]).marketBook(42,10000002,60003760);
  assert.equal(good.eligibleTopBuy,90);assert.equal(good.topSell,110);
});

test('D12 strict marketBook requires order_id on every row and Last-Modified on every page; legacy jitaBook unchanged',async()=>{
  const product=segment(esiSource,'function pctPrice(', 'async function history30');
  const build=rows=>vm.runInNewContext(product+'\n({marketBook,jitaBook})',{
    esiFetch:async path=>rows[Number(new URLSearchParams(path.split('?')[1]).get('page'))-1],
    FORGE:10000002,JITA44:60003760});
  const strict=rows=>build(rows).marketBook(42,10000002,60003760);
  const one={'X-Pages':'1','Last-Modified':LM},two={'X-Pages':'2','Last-Modified':LM};
  const {order_id,...anonymous}=order(90,true);
  await assert.rejects(strict([response(200,[anonymous],one)]),/Invalid order book row/,'row without order_id');
  for(const bad of [0,-1,1.5,'7',null,2**53])
    await assert.rejects(strict([response(200,[{...anonymous,order_id:bad}],one)]),/Invalid order book row/,'order_id '+bad);
  for(const headers of [{'X-Pages':'1'},{'X-Pages':'1','Last-Modified':''},{'X-Pages':'1','Last-Modified':'  '}])
    await assert.rejects(strict([response(200,[order(90,true)],headers)]),/snapshot unavailable/,'first page without Last-Modified');
  await assert.rejects(strict([response(200,[order(90,true)],two),response(200,[order(110)],{'X-Pages':'2'})]),
    /snapshot unavailable/,'secondary page without Last-Modified');
  await assert.rejects(strict([response(200,[order(90,true)],two),response(200,[order(110)],{'X-Pages':'2','Last-Modified':'Wed, 25 Nov 2026 12:05:00 GMT'})]),
    /different snapshots/);
  const ok=await strict([response(200,[order(90,true)],two),response(200,[order(110)],two)]);
  assert.equal(ok.eligibleTopBuy,90);assert.equal(ok.topSell,110);assert.equal(ok.buyDepth,12);
  // Sales keeps main behaviour: no order_id and no Last-Modified still produce a legacy quote.
  const legacy=await build([response(200,[anonymous,{...anonymous,price:110,is_buy_order:false}],{'X-Pages':'1'})]).jitaBook(42);
  assert.equal(legacy.topBuy,90);assert.equal(legacy.topSell,110);
});

test('P3 consumers: an empty history (real history30 output) yields no 7D/30D quote for Jita or a local market',async()=>{
  const real=vm.runInNewContext(segment(esiSource,'function pctPrice(','let ccp=null')+'\n({history30})',{
    esiFetch:async()=>({json:async()=>[]}),FORGE:10000002,JITA44:60003760});
  const empty=await real.history30(7);
  assert.deepEqual({...empty},{daily:0,avg30:null,avg7:null,avg30Calendar:null,lastDate:null});
  const f=candidate({history30:real.history30});
  await f.refresh([],null,[],[1]);
  assert.equal(f.api.adapter.quote(1,'7d'),null);assert.equal(f.api.adapter.quote(1,'30d'),null);
  const a={key:'A'};
  await f.refresh([],a,[1],[1]);
  assert.equal(f.api.adapter.quote(1,'7d',a),null);assert.equal(f.api.adapter.quote(1,'30d',a),null);
  assert.equal(f.maps.omegaMarketQuotes.get('A|1')['7d'].lastDate,null,'lastDate is an explicit null, never undefined');
  assert.equal(f.api.adapter.quote(1,'buy',a).unitISK,101,'an empty history does not erase the book quote');
});
