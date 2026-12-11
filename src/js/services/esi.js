// ================= API de EVE (ESI) =================
const ESI_BASES=['https://esi.evetech.net/latest','https://esi.evetech.net'];
let esiBase=null;
let esiLoadFailure=null;
const idCache={},volCache={},volAlt={},grpOf={},catCache={};
// ESI-ACC-001: single scope catalog. Base = what already works (no behavior change); optional scopes
// are requested per character and incrementally, only when the user turns them on.
const ESI_SCOPES=Object.freeze({
  base:Object.freeze(['esi-skills.read_skills.v1','esi-characters.read_standings.v1','esi-assets.read_assets.v1','esi-universe.read_structures.v1']),
  optional:Object.freeze({implants:'esi-clones.read_implants.v1',blueprints:'esi-characters.read_blueprints.v1',
    jobs:'esi-industry.read_character_jobs.v1',wallet:'esi-wallet.read_character_wallet.v1',
    contracts:'esi-contracts.read_character_contracts.v1',mining:'esi-industry.read_character_mining.v1'})
});
const ESI_SCOPE_CATALOG=Object.freeze([...ESI_SCOPES.base,...Object.values(ESI_SCOPES.optional)]);
// base ∪ every list given, in catalog order.
function esiScopeUnion(...lists){const set=new Set([...ESI_SCOPES.base,...lists.flat()]);return ESI_SCOPE_CATALOG.filter(s=>set.has(s));}
// v1.0.46: reintentos. Firefox muestra NetworkError cuando ESI corta o responde sin cabeceras CORS
// (p. ej. límite de peticiones o un error pasajero). Se reintenta con espera (0,8 s → 1,6 s → 3,2 s) antes de rendirse.
// Sin cache:'no-store' (no añade cabeceras extra; ESI ya cachea 5 min).
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Limit simultaneous network requests, not concurrent Items. One Item can
// start up to nine extra order pages; ESI_POOL alone does not bound that burst.
// This is a conservative client-side ceiling, NOT a substitute for ESI's
// endpoint token buckets, Retry-After or the global error budget.
const ESI_NETWORK_LIMIT=12;
let esiNetworkActive=0;
const esiNetworkQueue=[];
// `ready` (optional): checked once the turn is given, right before the request leaves. A caller whose permission may
// change while it waits (industry by character) says no there and nothing is sent; the permit passes on as usual.
async function esiNetworkFetch(url,opt,ready){
  const signal=opt&&opt.signal;
  if(esiNetworkActive>=ESI_NETWORK_LIMIT)
    await new Promise((resolve,reject)=>{
      // An abort while waiting withdraws the turn: no permit is taken, so none is released.
      const fail=()=>reject(signal.reason||new Error('aborted'));
      if(signal&&signal.aborted)return fail();
      const turn=()=>{if(signal)signal.removeEventListener('abort',drop);resolve();};
      const drop=()=>{const i=esiNetworkQueue.indexOf(turn);if(i>=0)esiNetworkQueue.splice(i,1);fail();};
      esiNetworkQueue.push(turn);
      if(signal)signal.addEventListener('abort',drop,{once:true});
    });
  else esiNetworkActive++;
  try{
    if(typeof ready==='function'&&!ready()){const e=new Error('aborted');e.name='AbortError';throw e;}
    return await fetch(url,opt);
  }
  finally{
    // Pass the existing permit to the next waiter. Do not drop it until the
    // queue is empty: otherwise a new caller could exceed the ceiling.
    const next=esiNetworkQueue.shift();
    if(next)next();else esiNetworkActive--;
  }
}
async function esiFetch(path,opt){
  let last=null;
  for(let tryN=0;tryN<4;tryN++){
    if(tryN)await sleep(800*Math.pow(2,tryN-1));
    for(const b of (esiBase?[esiBase]:ESI_BASES)){
      try{
        const r=await esiNetworkFetch(b+path,Object.assign({credentials:'omit',referrerPolicy:'no-referrer'},opt||{}));
        if(r.ok){esiBase=b;return r;}
        if(r.status===401||r.status===403)throw new Error('acceso denegado ('+r.status+')');
        if(r.status===420||r.status===429){const h=Number(r.headers.get('Retry-After'));const wait=Number.isFinite(h)&&h>0?Math.min(h*1000,60000):Math.min(2000*Math.pow(2,tryN),16000);last=new Error('la API pidió esperar (límite de peticiones)');await sleep(wait);break;}
        last=new Error('respondió '+r.status);last.httpStatus=r.status;
        if(r.status===404||r.status===400)continue; // otra base
      }catch(e){if(/denegado/.test(e.message))throw e;last=e;}
    }
    if(last&&/respondió 40[04]/.test(last.message)&&!esiBase)break; // ruta inexistente en todas las bases: no insistir
  }
  throw last||new Error('sin respuesta');
}
// v105: hasta 10 items a la vez (cada uno pide libro, tipo e historial en paralelo). ESI usa HTTP/2,
// así que muchas peticiones comparten una sola conexión; si ESI pide esperar (420/429) se avisa igual que antes.
const ESI_POOL=4; // Evitar ráfagas excesivas: cada ítem puede consultar órdenes paginadas, volumen e historial.
async function pool(list,n,fn){let i=0;await Promise.all(Array.from({length:Math.min(n,list.length)},async()=>{while(i<list.length){const k=i++;await fn(list[k],k);}}));}
// Pegado: un solo intento con límite de 6 s (sin los reintentos de esiFetch) para caer enseguida al lector clásico.
async function postTypeNames(chunk){
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),6000);
  try{
    const r=await esiNetworkFetch((esiBase||ESI_BASES[0])+'/universe/ids/',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(chunk),signal:abort.signal});
    if(r.status===404)return{}; // ningún nombre coincide: no es una caída
    if(!r.ok)throw new Error('respondió '+r.status);
    return await r.json();
  }finally{clearTimeout(timer);}
}
async function resolveIds(names){
  const miss=names.filter(n=>idCache[n.toLowerCase()]===undefined);
  for(let i=0;i<miss.length;i+=500){
    const chunk=miss.slice(i,i+500);
    const j=await (await esiFetch('/universe/ids/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(chunk)})).json();
    chunk.forEach(n=>idCache[n.toLowerCase()]=null);
    (j.inventory_types||[]).forEach(t=>{if(Number.isInteger(t.id))idCache[String(t.name).toLowerCase()]=t.id;});
  }
  const out={};names.forEach(n=>out[n.toLowerCase()]=idCache[n.toLowerCase()]);return out;
}
async function typeVolume(id){
  if(volCache[id]!==undefined)return volCache[id];
  const t=await (await esiFetch('/universe/types/'+id+'/')).json();
  const v=typeof t.packaged_volume==='number'?t.packaged_volume:(typeof t.volume==='number'?t.volume:null);
  volAlt[id]=typeof t.volume==='number'?t.volume:v; // armado (naves)
  if(typeof t.group_id==='number')grpOf[id]=t.group_id;
  return volCache[id]=v;
}
// Categoría del item (7 = Module). Un pedido por grupo, en caché de la sesión.
// v105: se guarda la PROMESA, así varios items del mismo grupo pedidos a la vez comparten una sola petición
const catWait={};
function groupCat(gid){
  if(catCache[gid]!==undefined)return Promise.resolve(catCache[gid]);
  return catWait[gid]||(catWait[gid]=esiFetch('/universe/groups/'+gid+'/').then(r=>r.json())
    .then(g=>catCache[gid]=typeof g.category_id==='number'?g.category_id:null,()=>catCache[gid]=null).finally(()=>{delete catWait[gid];}));
}
// Percentil 5%: promedio ponderado del 5% del volumen más barato/caro (idea de Janice) → detecta órdenes trampa
function pctPrice(list,frac){
  const tot=list.reduce((a,o)=>a+o.v,0);if(!tot)return null;
  const need=Math.max(1,tot*frac);let acc=0,val=0;
  for(const o of list){const t=Math.min(o.v,need-acc);acc+=t;val+=t*o.p;if(acc>=need)break;}
  return val/acc;
}
async function jitaBook(id){
  return marketBook(id,FORGE,JITA44,false);
}
async function marketBook(id,region,station,requireComplete=true){
  const buys=[],sells=[],regionalBuys=[],regionalSells=[],seenOrders=new Set();
  const take=arr=>{if(!Array.isArray(arr))return;arr.forEach(o=>{
      if(requireComplete&&(!o||typeof o!=='object'||!Number.isFinite(o.price)||o.price<=0||
          !Number.isSafeInteger(o.location_id)||o.location_id<=0||!Number.isSafeInteger(o.volume_remain)||o.volume_remain<0||
          typeof o.is_buy_order!=='boolean'||(Object.hasOwn(o,'min_volume')&&(!Number.isSafeInteger(o.min_volume)||o.min_volume<1))||
          !Number.isSafeInteger(o.order_id)||o.order_id<=0))throw Error('Invalid order book row');
      // Strict books (owner decision D12): every row must carry a positive order_id. A cache
      // expiring between pages can repeat an order and inflate depth, so a repeat fails the book.
      if(requireComplete){if(seenOrders.has(o.order_id))throw Error('Duplicate order in order book');seenOrders.add(o.order_id);}
      if(typeof o.price!=='number'||!(o.volume_remain>0))return;
      const item={p:o.price,v:o.volume_remain,min:o.min_volume||1};
      (o.is_buy_order?regionalBuys:regionalSells).push(item);
      if(o.location_id===station)(o.is_buy_order?buys:sells).push(item);
    });};
  const url=pg=>'/markets/'+region+'/orders/?order_type=all&type_id='+id+'&page='+pg;
  // v105: la 1ª página dice cuántas hay (X-Pages); las demás (máx. 10) se piden en paralelo
  const r1=await esiFetch(url(1)),rawPages=r1.headers.get('X-Pages'),snapshot=r1.headers.get('Last-Modified');
  if(requireComplete&&rawPages!=null&&!/^[1-9]\d*$/.test(rawPages))throw Error('Invalid order book page count');
  // D12: a strict book must identify its snapshot; without Last-Modified the pages cannot be proven coherent.
  const snapshotKnown=v=>typeof v==='string'&&v.trim()!=='';
  if(requireComplete&&!snapshotKnown(snapshot))throw Error('Order book snapshot unavailable');
  let pages=parseInt(rawPages||'1',10)||1;
  const a1=await r1.json();take(a1);
  if(requireComplete&&(!Array.isArray(a1)||(!r1.headers.get('X-Pages')&&a1.length>=1000)))throw Error('Order book coverage unavailable');
  // Legacy heuristic only: a strict book trusts the validated explicit X-Pages count.
  if(!requireComplete&&pages===1&&Array.isArray(a1)&&a1.length>=1000)pages=2;
  if(requireComplete&&pages>10)throw Error('Order book exceeds validated page limit');
  if(pages>1){
    const rest=[];
    for(let pg=2;pg<=Math.min(pages,10);pg++)rest.push(esiFetch(url(pg)).then(async r=>{
      const data=await r.json();
      if(requireComplete){
        const count=r.headers.get('X-Pages');
        if(!Array.isArray(data))throw Error('Invalid order book page');
        if(count!=null&&(!/^[1-9]\d*$/.test(count)||Number(count)!==pages))throw Error('Order book page count changed');
        const modified=r.headers.get('Last-Modified');
        if(!snapshotKnown(modified))throw Error('Order book snapshot unavailable');
        if(modified!==snapshot)throw Error('Order book pages from different snapshots');
      }
      take(data);
    }));
    // A failed secondary page must not silently turn an incomplete order book
    // into a valid-looking quote. Wait for every in-flight page, then report it.
    const settled=await Promise.allSettled(rest);
    const rejected=settled.find(result=>result.status==='rejected');
    if(rejected)throw rejected.reason;
  }
  buys.sort((a,b)=>b.p-a.p);sells.sort((a,b)=>a.p-b.p);
  const sellP5=pctPrice(sells,.05),buyP5=pctPrice(buys,.05),flags=[];
  const open=buys.filter(o=>o.min<=1); // Jita Buy = mejor compra que acepta cualquier cantidad
  let sell=sells.length?sells[0].p:null,buy=open.length?open[0].p:null,buyCap=Infinity;
  if(buys.length&&buys[0].min>1&&(buy==null||buys[0].p>buy))flags.push({k:'minBuy',p:buys[0].p,min:buys[0].min});
  if(sell!=null&&sellP5&&sell<.5*sellP5){flags.push({k:'outSell',p:sell});sell=sellP5;}
  if(buy!=null&&buyP5&&buy>2*buyP5){flags.push({k:'outBuy',p:buy});buyCap=2*buyP5;buy=buyP5;}
  // v1.0.45: topBuy/topSell = mejor compra y venta más barata de Jita 4-4 tal cual (como Janice), solo para la Tasación.
  return{buy,sell,buys:buys.slice(0,400),buyCap,flags,top:sells.slice(0,20).map(o=>({p:o.p,v:o.v})),topBuy:buys.length?buys[0].p:null,topSell:sells.length?sells[0].p:null,
    eligibleTopBuy:open.length?open[0].p:null,buyDepth:open[0]?open.filter(o=>o.p===open[0].p).reduce((n,o)=>n+o.v,0):null,
    sellDepth:sells[0]?sells.filter(o=>o.p===sells[0].p).reduce((n,o)=>n+o.v,0):null,
    regionBuy:regionalBuys.length?Math.max(...regionalBuys.map(o=>o.p)):null,
    regionSell:regionalSells.length?Math.min(...regionalSells.map(o=>o.p)):null};
}
async function history30(id,region=FORGE){
  let arr,legacy;
  try{
    arr=await (await esiFetch('/markets/'+region+'/history/?type_id='+id)).json();
    // P3: an empty history keeps daily 0 and exposes every average/date field as null, never undefined.
    if(!Array.isArray(arr)||!arr.length)return{daily:0,avg30:null,avg7:null,avg30Calendar:null,lastDate:null};
    // D10 P2-01: daily/avg30 are main's contract (47204b5), computed with the same code and failing the
    // same way; the calendar fields below can never change them (tests/history30-legacy-equivalence).
    const last=arr.slice(-30),vol=last.reduce((a,d)=>a+(d.volume||0),0);
    legacy={daily:vol/30,avg30:vol>0?last.reduce((a,d)=>a+d.average*d.volume,0)/vol:null};
  }catch(e){return null;}
  return{...legacy,...historyCalendar(arr)};
}
function historyCalendar(arr){
  // Plan Omega calendar windows: anomalous rows are skipped and any failure leaves these fields null.
  try{
    const valid=arr.filter(d=>d&&typeof d==='object'&&typeof d.date==='string'&&Number.isFinite(Date.parse(d.date))&&
      Number.isFinite(d.average)&&Number.isFinite(d.volume)&&d.volume>0);
    const cutoff=days=>Date.now()-days*86400e3;
    const weighted=days=>{const rows=valid.filter(d=>Date.parse(d.date)>=cutoff(days));const quantity=rows.reduce((n,d)=>n+d.volume,0);
      const value=quantity>0?rows.reduce((n,d)=>n+d.average*d.volume,0)/quantity:null;return Number.isFinite(value)?value:null;};
    return{avg7:weighted(7),avg30Calendar:weighted(30),lastDate:valid.map(d=>d.date).sort().at(-1)||null};
  }catch(e){return{avg7:null,avg30Calendar:null,lastDate:null};}
}
let ccp=null; // average_price remains the parser's reference, never adjusted_price.
let ccpAdjusted={},ccpQueriedAt=null,ccpWait=null;
async function loadCcp(force=false){
  if(ccpWait)return ccpWait;
  if(ccp&&!force)return;
  ccpWait=(async()=>{try{
    const arr=await (await esiFetch('/markets/prices/')).json();
    if(!Array.isArray(arr))throw new Error('Invalid CCP price response');
    const averages={},adjusted={};
    arr.forEach(x=>{if(Number.isFinite(x.average_price))averages[x.type_id]=x.average_price;
      if(Number.isFinite(x.adjusted_price)&&x.adjusted_price>=0)adjusted[x.type_id]=x.adjusted_price;});
    ccp=averages;ccpAdjusted=adjusted;ccpQueriedAt=Date.now();
  }catch(e){if(!ccp)ccp={};}finally{ccpWait=null;}})();
  return ccpWait;
}
// «Borrar Caché»: reusable catalog and CCP price caches in memory. Tokens, plans and the quotes of the
// Items on screen are untouched; the next lookup goes back to ESI.
function esiClearCache(){
  for(const cache of [idCache,volCache,volAlt,grpOf,catCache])for(const k of Object.keys(cache))delete cache[k];
  ccp=null;ccpAdjusted={};ccpQueriedAt=null;
}
// Vender al instante: recorre las compras de Jita con tu cantidad, respetando el mínimo de cada orden
function walkBuys(a,qty){
  let rem=qty,val=0;
  for(const o of (a.buys||[])){if(rem<=0)break;if(o.p>a.buyCap||rem<o.min)continue;const t=Math.min(o.v,rem);val+=t*o.p;rem-=t;}
  return{filled:qty-rem,value:val};
}
async function fetchTypes(names,withHist){
  const[ids]=await Promise.all([resolveIds(names),loadCcp()]);
  const known=names.filter(n=>ids[n.toLowerCase()]),failures=[];let done=0;
  await pool(known,ESI_POOL,async n=>{
    try{
    const id=ids[n.toLowerCase()];
    const[b,v,h]=await Promise.all([jitaBook(id).then(book=>({...book,queriedAt:Date.now()})),typeVolume(id),withHist(n)?history30(id):Promise.resolve(null)]);
    const cat=grpOf[id]!=null?await groupCat(grpOf[id]):null;
    S.api[n.toLowerCase()]={...b,vol:v,alt:volAlt[id],hist:h,ccp:ccp?ccp[id]:null,id,cat};applyBait(S.api[n.toLowerCase()]);
    ++done;status('esiStatus','Consultando Jita: '+done+' de '+known.length+'…');
    if(S.loading)setLoading(true,'Consultando Jita: '+done+' de '+known.length+' items…',done/known.length,document.body.classList.contains('is-updating'));
    }catch(error){failures.push({name:n,error});}
  });
  if(failures.length){
    const error=new Error(failures[0].error.message);
    error.httpStatus=failures[0].error.httpStatus;error.failedNames=failures.map(f=>f.name);
    throw error; // Every worker has settled; successful quotes remain usable.
  }
  return names.filter(n=>!ids[n.toLowerCase()]);
}
let esiBusy=false;
let esiAgain=false;
async function esiItems(all){
  if(esiBusy){esiAgain=true;return;}esiBusy=true;$('bEsi').disabled=true;
  esiLoadFailure=null;
  if(all&&S.items.length)setLoading(true,'Actualizando precios de Jita…',0,true);
  try{
    const names=new Set();
    S.items.forEach(o=>{if(all||!o.jita)names.add(o.name);});
    S.items.forEach(o=>{const r=resolveOre(o.name);if(r)Object.keys(r.d.out).forEach(m=>{if(all||!S.api[m.toLowerCase()])names.add(m);});});
    // Quote the actual compressed ice item as a separate executable market route.
    // One ice block becomes one compressed block; volume is read from ESI types.
    S.items.forEach(o=>{const r=resolveOre(o.name);if(r?.d.cat==='ice'&&!/^compressed\s/i.test(o.name)){
      const compressed='Compressed '+r.base;
      if(all||!S.api[compressed.toLowerCase()])names.add(compressed);
    }});
    if(!names.size){status('esiStatus','Precios al día.','ok');return;}
    status('esiStatus','Buscando '+names.size+' item(s) en la API de EVE…');
    if(S.loading)setLoading(true,'Buscando '+names.size+' item(s) en la API de EVE…',.05,document.body.classList.contains('is-updating'));
    const unknown=(await fetchTypes([...names],n=>!!itemByName(n))).filter(n=>itemByName(n));
    S.items.forEach(o=>{o.notFound=unknown.includes(o.name);});
    ledgerCta(); // v1.0.51: Ver los N items (los avisos se ven en cada item)
  }catch(e){esiLoadFailure={code:e.httpStatus||null,names:e.failedNames||[]};status('esiStatus','No se pudo conectar con la API de EVE ('+e.message+').','err');}
  finally{
    // A failed Item must not discard the other Items that finished correctly.
    S.items.forEach(o=>{const a=S.api[o.name.toLowerCase()];if(a)o.jita=a;verify(o,true);derive(o);});
    syncLots();
    esiBusy=false;$('bEsi').disabled=false;
    if(esiAgain&&S.items.length&&needsFetch()){esiAgain=false;esiItems(false);return;}
    esiAgain=false;
    // todo listo: un solo pintado y luego, si venía de pegar, bajar al plan
    setLoading(false);refreshNow();
    if(scrollAfter&&S.items.length){scrollAfter=false;requestAnimationFrame(()=>$('pSum').scrollIntoView({behavior:'smooth',block:'start'}));}
  }
}
$('bEsi').addEventListener('click',()=>esiItems(true));

