'use strict';
// Integration step 03 numeric regressions (owner decisions D4 and D2). The reference
// functions below are verbatim copies of origin/main 47204b5 (v1.0.235); the code under
// test is the real current source executed in a vm. Synthetic fixtures only, no network.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const mining=fs.readFileSync('src/mining.js','utf8');
const refining=fs.readFileSync('src/js/domain/refining.js','utf8');
const JITA=60003760;

// Deterministic PRNG so failures are reproducible.
function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}

function mockFetch(pages){
  return async url=>{
    const page=Number(new URL(url).searchParams.get('page'));
    const p=pages[page-1]||{rows:[],headers:{}};
    return {ok:true,status:200,headers:{get:key=>p.headers[key]??null},json:async()=>p.rows};
  };
}
// main 47204b5 src/mining.js fetchPriceCore order-book walk, verbatim (only fetch/get wiring added).
async function mainBook(fetch,id){
  const get=async pg=>fetch('https://esi.evetech.net/latest/markets/10000002/orders/?order_type=all&type_id='+id+'&page='+pg);
  const JITA44=JITA;
  const r1=await get(1);
  let buy=null,sell=null;
  const take=a=>{if(Array.isArray(a))a.forEach(o=>{if(o.location_id!==JITA44||!(o.volume_remain>0))return;
    if(o.is_buy_order){if((o.min_volume||1)<=1&&(buy==null||o.price>buy))buy=o.price;}else if(sell==null||o.price<sell)sell=o.price;});};
  take(await r1.json());const pages=Math.min(5,parseInt(r1.headers.get('X-Pages')||'1',10)||1);
  for(let pg=2;pg<=pages;pg++)take(await (await get(pg)).json());
  return {buy,sell};
}
function currentCore(fetch){
  const start=mining.indexOf("  const ESI='https://esi.evetech.net/latest'");
  const end=mining.indexOf('  // Deduplica solicitudes simultáneas');
  assert.ok(start>=0&&end>start,'fetchPriceCore segment');
  const PRICE={};
  return vm.runInNewContext(mining.slice(start,end)+'\nfetchPriceCore;',{fetch,PRICE,Date,Number,Math,Array,Object});
}
function randomBook(r){
  const pageCount=1+Math.floor(r()*7); // up to 7 pages: main reads at most 5
  const header=r()<.85?String(pageCount):null; // sometimes ESI omits X-Pages
  const pages=[];
  for(let p=0;p<pageCount;p++){
    const rows=[];
    for(let i=0,n=Math.floor(r()*40);i<n;i++){
      const price=Math.round((1+r()*99)*(r()<.3?1:100))/100; // frequent ties
      rows.push({order_id:p*1000+i+1,location_id:r()<.8?JITA:60008494,price,volume_remain:r()<.1?0:1+Math.floor(r()*500),
        is_buy_order:r()<.5,...(r()<.25?{min_volume:1+Math.floor(r()*3)}:{})});
    }
    pages.push({rows,headers:header==null?{}:{'X-Pages':header}});
  }
  return pages;
}

test('D4: Jita buy/sell from the local depth-aware walk equal main for 600 synthetic books',async()=>{
  const r=rng(20261126);
  for(let n=0;n<600;n++){
    const pages=randomBook(r),fetch=mockFetch(pages);
    const reference=await mainBook(fetch,34);
    const book=await currentCore(fetch)(34,true);
    assert.deepEqual({buy:book.buy,sell:book.sell},reference,'fixture '+n);
    // Depth is the total remaining volume at exactly the best eligible price.
    const readPages=pages[0].headers['X-Pages']==null?1:Math.min(5,pages.length);
    const read=pages.slice(0,readPages).flatMap(p=>p.rows).filter(o=>o.location_id===JITA&&o.volume_remain>0);
    const buys=read.filter(o=>o.is_buy_order&&(o.min_volume||1)<=1),sells=read.filter(o=>!o.is_buy_order);
    assert.equal(book.buyDepth,buys.filter(o=>o.price===book.buy).reduce((s,o)=>s+o.volume_remain,0),'buyDepth '+n);
    assert.equal(book.sellDepth,sells.filter(o=>o.price===book.sell).reduce((s,o)=>s+o.volume_remain,0),'sellDepth '+n);
    const total=pages[0].headers['X-Pages']==null?1:pages.length;
    if(total>5)assert.equal(book.complete,false,'more than five pages is never a complete book '+n);
  }
});

test('D4: complete flag only marks a fully read, well-formed book; legacy buy/sell stay identical either way',async()=>{
  const good=[{order_id:1,location_id:JITA,price:10,volume_remain:5,is_buy_order:true},{order_id:2,location_id:JITA,price:12,volume_remain:7,is_buy_order:false}];
  const cases=[
    // Paso 03d (D12): a complete book also needs Last-Modified; without it the flag is false.
    [[{rows:good,headers:{'X-Pages':'1','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'}}],true],
    [[{rows:good,headers:{'Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'}}],true],
    // Independent negative: the only defect is the missing Last-Modified.
    [[{rows:good,headers:{'X-Pages':'1'}}],false],
    // Paso 03e: every other negative carries a valid snapshot so it fails only for its own defect
    // (non-array second page, shifting second-page count, page cap, invalid row).
    [[{rows:good,headers:{'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'}},{rows:{invalid:true},headers:{'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'}}],false],
    [[{rows:good,headers:{'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'}},{rows:[{...good[0],order_id:3}],headers:{'X-Pages':'3','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'}}],false],
    [[{rows:good,headers:{'X-Pages':'6','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'}}],false],
    [[{rows:[...good,{order_id:4,location_id:JITA,price:0,volume_remain:1,is_buy_order:true}],headers:{'X-Pages':'1','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'}}],false]
  ];
  for(const [pages,complete] of cases){
    const fetch=mockFetch(pages),book=await currentCore(fetch)(34,true);
    assert.equal(book.complete,complete,JSON.stringify(pages[0].headers));
    assert.deepEqual({buy:book.buy,sell:book.sell},await mainBook(fetch,34));
  }
});

// Review of step 03, finding 2: historical Mining must equal main for any min_volume, even when
// the book is incomplete (complete=false). Case of the reviewer: 18 ISK and 999 ISK with "bad".
const MIN_VOLUMES=[undefined,null,0,-1,-0.5,0.5,1,1.5,2,25,'1','2','0','bad','',true,false,{},[],[1],[2],NaN,Infinity,-Infinity];
function minVolumeBook(r){
  const pageCount=1+Math.floor(r()*6),header=r()<.8?String(pageCount):null,pages=[];
  for(let p=0;p<pageCount;p++){
    const rows=[];
    for(let i=0,n=Math.floor(r()*12);i<n;i++){
      const row={order_id:p*100+i+1,location_id:r()<.85?JITA:60008494,price:1+Math.floor(r()*1000),
        volume_remain:r()<.1?0:1+Math.floor(r()*50),is_buy_order:r()<.7};
      const k=Math.floor(r()*(MIN_VOLUMES.length+1));
      if(k<MIN_VOLUMES.length)row.min_volume=MIN_VOLUMES[k]; // k==length: min_volume absent
      rows.push(row);
    }
    pages.push({rows,headers:header==null?{}:{'X-Pages':header}});
  }
  return pages;
}
function recordingFetch(pages){
  const seen=[];
  return {seen,fetch:async url=>{seen.push(Number(new URL(url).searchParams.get('page')));
    const p=pages[Number(new URL(url).searchParams.get('page'))-1]||{rows:[],headers:{}};
    return {ok:true,status:200,headers:{get:key=>p.headers[key]??null},json:async()=>p.rows};}};
}
test('finding 2: historical Mining buy/sell and requests equal main for every min_volume shape (zero differences)',async()=>{
  const mixed=[{rows:[{order_id:1,location_id:JITA,price:18,volume_remain:10,is_buy_order:true,min_volume:1},
    {order_id:2,location_id:JITA,price:999,volume_remain:10,is_buy_order:true,min_volume:'bad'}],headers:{'X-Pages':'1'}}];
  const a=recordingFetch(mixed),b=recordingFetch(mixed);
  const reference=await mainBook(a.fetch,453),book=await currentCore(b.fetch)(453,true);
  assert.equal(reference.buy,18);assert.equal(book.buy,18,'reviewer case: main returns 18');
  assert.equal(book.complete,false);assert.equal(book.buyDepth,10);
  const r=rng(20261127);let differences=0,cases=0;
  for(let n=0;n<1500;n++){
    const pages=minVolumeBook(r),x=recordingFetch(pages),y=recordingFetch(pages);
    const before=await mainBook(x.fetch,35),now=await currentCore(y.fetch)(35,true);cases++;
    if(!Object.is(before.buy,now.buy)||!Object.is(before.sell,now.sell)||x.seen.join()!==y.seen.join())differences++;
    // Depth only counts orders main would also accept as the best buy/sell.
    const read=pages.slice(0,pages[0].headers['X-Pages']==null?1:Math.min(5,pages.length)).flatMap(p=>p.rows)
      .filter(o=>o.location_id===JITA&&o.volume_remain>0);
    assert.equal(now.buyDepth,read.filter(o=>o.is_buy_order&&(o.min_volume||1)<=1&&o.price===now.buy).reduce((s,o)=>s+o.volume_remain,0));
  }
  assert.equal(differences,0,differences+' of '+cases+' books differ from main');
});

// main 47204b5 src/js/domain/refining.js yieldOf, verbatim.
const mainYieldSource=`function yieldOf(r){
  const R=skLv('Reprocessing',5),Re=skLv('Reprocessing Efficiency',5),op=opLevel(r),F=C.ref;
  const Rm=RIG[F.rig],Sec=SEC[F.sec],Sm=STRUCT[F.struct];
  return{y:(50+Rm)*(1+Sec)*(1+Sm)*(1+.03*R)*(1+.02*Re)*(1+.02*op)*(1+F.imp),R,Re,op,Rm,Sec,Sm};
}`;
test('D2: Sales yield without a profile is bit-identical to main for every configuration',()=>{
  const tables=refining.slice(refining.indexOf('const RIG='),refining.indexOf('function yieldOf('));
  const current=refining.slice(refining.indexOf('function yieldOf('),refining.indexOf('const refName='));
  const ore={base:'Veldspar'};
  let checked=0;
  for(const rig of ['none','t1','t2','bogus'])for(const sec of ['high','low','null'])for(const struct of ['tatara','athanor'])
    for(const imp of [0,.01,.02,.04])for(const lv of [0,1,2,3,4,5]){
      const ctx=()=>({C:{ref:{rig,sec,struct,imp}},skLv:(name,d)=>name==='Reprocessing'?lv:5-lv,opLevel:()=>lv});
      const now=vm.runInNewContext(tables+current+'\nyieldOf;',ctx())(ore);
      const before=vm.runInNewContext(tables+mainYieldSource+'\nyieldOf;',ctx())(ore);
      assert.deepEqual({...now},{...before});checked++; // spread: vm realms have distinct prototypes
    }
  assert.equal(checked,4*3*2*4*6);
});

test('D2/R5: every Sales/Mining caller still uses the one-argument yieldOf path; only the Omega adapter passes a profile',()=>{
  const files=['src/js/app/refresh.js','src/js/domain/refining.js','src/js/ui/refining-view.js','src/mining.js'];
  const calls=files.flatMap(f=>[...fs.readFileSync(f,'utf8').matchAll(/yieldOf\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].map(m=>[f,m[1]]))
    .filter(([,args])=>!args.startsWith('r,profile'));
  const withProfile=calls.filter(([,args])=>args.includes(','));
  assert.deepEqual(withProfile,[['src/mining.js','ore,profile']]);
  assert.ok(mining.includes('yieldPercent:yieldOf(ore,profile)?.y??null'),'the adapter must tolerate a rejected profile (null)');
  assert.ok(calls.length>=6);
});
