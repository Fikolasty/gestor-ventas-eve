// Pegado «tipo Janice»: cada línea = nombre de item validado en ESI + cantidad.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n');
const parserSource=read('src/js/inventory/parser.js');

const CATALOG=['Tritanium','Pyerite','Mexallon','Navy Cap Booster 400','Damage Control II','Platinum','Kerr Sequencer'];
const plain=x=>JSON.parse(JSON.stringify(x));

// Parser aislado con caché nueva y un /universe/ids/ simulado que solo conoce `names`.
function load(names=CATALOG,extra={}){
  const context=vm.createContext({...extra});
  vm.runInContext(parserSource+'\n;this.api={parsePaste,pasteCandidates,resolvePasteNames,parsePasteSmart,parseLineCached};',context);
  const known=new Map(names.map((name,i)=>[name.toLowerCase(),{id:100+i,name}]));
  const calls=[];
  const post=async chunk=>{
    calls.push(plain(chunk));
    return{inventory_types:chunk.map(n=>known.get(n.toLowerCase())).filter(Boolean)};
  };
  const parse=async text=>{
    const out=await context.api.parsePasteSmart(text,post);
    return{rows:plain(out.rows),unknown:plain(out.unknown),fallback:out.fallback};
  };
  return{api:context.api,context,post,calls,parse};
}
const one=async text=>{
  const out=await load().parse(text);
  assert.equal(out.rows.length,1,text+' → '+JSON.stringify(out));
  assert.deepEqual(out.unknown,[],text);
  return out.rows[0];
};
const nameQty=async(text,name,qty)=>{
  const row=await one(text);
  assert.deepEqual([row.name,row.qty],[name,qty],JSON.stringify(text));
};

test('1. inventario con todas las columnas',async()=>{
  const row=await one('Tritanium\t1.000\tMineral\tMaterial\t\t\t10 m3\t0\t1\t5.000,00 ISK');
  assert.deepEqual(row,{name:'Tritanium',qty:1000,total:5000,m3:10,qtyCol:true,cat:null});
});

test('2. columnas ocultas: sin Quantity, Meta/Tech no son cantidad',async()=>{
  const row=await one('Damage Control II\tDamage Control\tModule\tSmall\tLow\t5 m3\t5\t2\t500,000.00 ISK');
  assert.deepEqual(row,{name:'Damage Control II',qty:1,total:500000,m3:5,qtyCol:false,cat:'Module'});
  const spaced=await one('Damage Control II  Damage Control  Module  5 m3  5  2  500,000.00 ISK');
  assert.deepEqual(spaced,row);
});

test('3. contrato tabulado',async()=>{
  await nameQty('Tritanium\t600\tMineral\tMaterial\t','Tritanium',600);
  await nameQty('Navy Cap Booster 400\t25\tCapacitor Booster Charge\tCharge\t','Navy Cap Booster 400',25);
});

test('4. multibuy',async()=>{
  for(const text of ['Tritanium 600','Tritanium x600','Tritanium 600x','Tritanium x 600','Tritanium 600 x','Tritanium (600)','Tritanium\tx600','Tritanium  600'])
    await nameQty(text,'Tritanium',600);
});

test('5. cantidad antes del nombre',async()=>{
  for(const text of ['600 Tritanium','600 x Tritanium','600x Tritanium','x600 Tritanium','600\tTritanium','600x\tTritanium','600  Tritanium'])
    await nameQty(text,'Tritanium',600);
});

test('6. miles y separadores',async()=>{
  for(const text of ['Tritanium: 1.200','Tritanium 1,200','Tritanium 1 200','1 200 Tritanium','Tritanium\t1 200','Tritanium 1 200','Tritanium:1200'])
    await nameQty(text,'Tritanium',1200);
  await nameQty('Tritanium 1 200 000','Tritanium',1200000);
  await nameQty('Platinum 13,320 Moon Materials Material','Platinum',13320);
  await nameQty('Kerr Sequencer 600','Kerr Sequencer',600);
  const row=await one('Tritanium 600 6 m3 3,000 ISK');
  assert.deepEqual([row.qty,row.m3,row.total],[600,6,3000]);
});

test('7. nombres que terminan en número',async()=>{
  const bare=await one('Navy Cap Booster 400');
  assert.deepEqual([bare.name,bare.qty,bare.qtyCol],['Navy Cap Booster 400',1,false]);
  for(const text of ['Navy Cap Booster 400 x10','Navy Cap Booster 400\t10','Navy Cap Booster 400 10','10 x Navy Cap Booster 400'])
    await nameQty(text,'Navy Cap Booster 400',10);
  await nameQty('Navy Cap Booster 400 200','Navy Cap Booster 400',200);
});

test('7a. cantidad agrupada pegada a un nombre que termina en número',async()=>{
  await nameQty('Navy Cap Booster 400 1 200 000','Navy Cap Booster 400',1200000);
  await nameQty('1 200 000 Navy Cap Booster 400','Navy Cap Booster 400',1200000);
  const name='X5 Enduring Stasis Webifier';
  for(const text of ['1 200 000 '+name,name+' 1 200 000']){
    const out=await load([name]).parse(text);
    assert.deepEqual(out.rows.map(r=>[r.name,r.qty]),[[name,1200000]],text);
  }
});

test('7c. cantidad de grupos de tres pegada a un nombre que termina en número',async()=>{
  for(const text of ['Navy Cap Booster 400 123 456 789','Navy Cap Booster 400 (123 456 789)',
    'Navy Cap Booster 400 x123 456 789','123 456 789 Navy Cap Booster 400','(123 456 789) Navy Cap Booster 400'])
    await nameQty(text,'Navy Cap Booster 400',123456789);
  const {api}=load();
  for(const line of ['Navy Cap Booster 400 123 456 789','Navy Cap Booster 400 (123 456 789)']){
    const names=plain(api.pasteCandidates(line).variants).map(v=>v.name);
    assert.ok(names.length<=6&&names.includes('Navy Cap Booster 400'),line+': '+names);
  }
});

test('7b. un nombre que empieza como una marca de cantidad se conserva',async()=>{
  const name='X5 Enduring Stasis Webifier';
  for(const [text,qty] of [[name,1],[name+' x10',10],['10 '+name,10],['10 x '+name,10],[name+'\t3',3]]){
    const out=await load([name]).parse(text);
    assert.deepEqual(out.rows.map(r=>[r.name,r.qty]),[[name,qty]],text);
  }
  await nameQty('x1 200 Tritanium','Tritanium',1200);
  await nameQty('Tritanium 1 200x','Tritanium',1200);
});

test('8. nombre canónico de ESI',async()=>{
  await nameQty('  tritanium  600  ','Tritanium',600);
  await nameQty('NAVY CAP BOOSTER 400\t3','Navy Cap Booster 400',3);
  await nameQty('navy  cap booster 400\t2','Navy Cap Booster 400',2);
});

test('9. líneas basura quedan sin reconocer',async()=>{
  const long='z'.repeat(130);
  const out=await load().parse(['Total:','asdf','12345','','---','Fit name: Rifter, PvP',long,'Pyerite 5'].join('\r\n'));
  assert.deepEqual(out.rows.map(r=>r.name),['Pyerite']);
  assert.deepEqual(out.unknown,['Total:','asdf','12345','---','Fit name: Rifter, PvP','z'.repeat(80)]);
  assert.equal(out.fallback,false);
});

test('10. duplicados en formatos distintos se suman',async()=>{
  const out=await load().parse('Tritanium\t100\t1 m3\t500 ISK\ntritanium x50\n25 Tritanium 2 m3 100 ISK');
  assert.deepEqual(out.rows,[{name:'Tritanium',qty:175,total:600,m3:3,qtyCol:true,cat:null}]);
  const mixed=await load().parse('Tritanium x50\nTritanium');
  assert.deepEqual([mixed.rows[0].qty,mixed.rows[0].qtyCol],[51,false]);
});

test('11. lotes de 500 y caché de sesión, incluidos los no encontrados',async()=>{
  const letters=i=>String.fromCharCode(97+Math.floor(i/26/26),97+Math.floor(i/26)%26,97+i%26);
  const names=Array.from({length:600},(_,i)=>'Item '+letters(i));
  const {parse,calls}=load(names.slice(0,300));
  const text=names.map(n=>n+'\t2').join('\n');
  const first=await parse(text);
  assert.deepEqual([first.rows.length,first.unknown.length],[300,300]);
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>c.length<=500));
  const sent=calls.flat().map(n=>n.toLowerCase());
  assert.equal(new Set(sent).size,sent.length);
  const second=await parse(text);
  assert.equal(calls.length,2,'segundo pegado sin llamadas');
  assert.deepEqual(second,first);
});

test('11b. solo se aceptan nombres pedidos y se siembra idCache',async()=>{
  const idCache={};
  const {api,context}=load(CATALOG,{idCache});
  const found=await api.resolvePasteNames([' tritanium ','Tritanium','asdf'],async chunk=>{
    assert.deepEqual(plain(chunk),['tritanium','asdf']);
    return{inventory_types:[{id:34,name:'Tritanium'},{id:35,name:'Pyerite'}]};
  });
  assert.deepEqual(plain([...found]),[['tritanium',{id:34,name:'Tritanium'}],['asdf',null]]);
  assert.deepEqual(plain(context.idCache),{tritanium:34});
});

test('11c. no envía a ESI nombres que no puede tener un item (más de 100 caracteres)',async()=>{
  const {parse,calls}=load();
  await parse('a'.repeat(101)+'\nTritanium');
  assert.deepEqual(calls,[['Tritanium']]);
});

test('12. máximo 6 variantes por línea, de la más larga a la más corta',()=>{
  const {api}=load();
  for(const line of ['10 20 Foo Bar 30 40','1 200 000 Foo 5 Bar 1 200 000','Navy Cap Booster 400 10']){
    const names=plain(api.pasteCandidates(line).variants).map(v=>v.name);
    assert.ok(names.length>0&&names.length<=6,line+': '+names);
    assert.equal(new Set(names.map(n=>n.toLowerCase())).size,names.length);
    assert.deepEqual(names,[...names].sort((a,b)=>b.length-a.length));
  }
  assert.equal(api.pasteCandidates('   '),null);
  assert.deepEqual(plain(api.pasteCandidates('12345').variants),[]);
});

test('13. ESI caído: respaldo idéntico al lector clásico',async()=>{
  const text='Tritanium\t100\t1 m3\nPyerite x5\nKerr Sequencer 600\n???';
  const {api}=load();
  const out=await api.parsePasteSmart(text,async()=>{throw new Error('respondió 503');});
  assert.equal(out.fallback,true);
  assert.deepEqual(plain(out.unknown),[]);
  assert.deepEqual(plain(out.rows),plain(api.parsePaste(text)));
  assert.equal(out.rows.ignored,api.parsePaste(text).ignored);
});

// postTypeNames real de esi.js con fetch simulado.
function loadPost(fetch,timers){
  const source=read('src/js/services/esi.js');
  const context=vm.createContext({fetch,AbortController,clearTimeout,
    setTimeout:(fn,ms)=>{timers.push(ms);return setTimeout(fn,timers.fire?0:ms);}});
  vm.runInContext(source.slice(0,source.indexOf('async function resolveIds'))+'\n;this.post=postTypeNames;',context);
  return context.post;
}
const reply=(status,body={})=>({ok:status>=200&&status<300,status,json:async()=>body});

test('13b. un solo intento: 5xx/420 fallan, 404 es «sin coincidencias»',async()=>{
  for(const status of [500,503,420,429]){
    let count=0;
    const post=loadPost(async()=>{count++;return reply(status);},[]);
    const {api}=load();
    const out=await api.parsePasteSmart('Tritanium 5',post);
    assert.deepEqual([out.fallback,count],[true,1],String(status));
  }
  assert.deepEqual(plain(await loadPost(async()=>reply(404),[])(['asdf'])),{});
  let seen;
  const ok=loadPost(async(url,opt)=>{seen={url,opt};return reply(200,{inventory_types:[]});},[]);
  await ok(['Tritanium']);
  assert.equal(seen.url,'https://esi.evetech.net/latest/universe/ids/');
  assert.deepEqual([seen.opt.method,seen.opt.credentials,seen.opt.body],['POST','omit','["Tritanium"]']);
});

test('13c. sin respuesta en 6 s: se aborta y cae al respaldo',async()=>{
  const timers=[];timers.fire=true;
  const post=loadPost((url,opt)=>new Promise((_,reject)=>opt.signal.addEventListener('abort',()=>reject(new Error('aborted')))),timers);
  await assert.rejects(post(['Tritanium']),/aborted/);
  assert.deepEqual([...timers],[6000]);
});

test('13d. con las 12 plazas ESI ocupadas todo el timeout, el pegado cae al respaldo sin esperar turno',async()=>{
  const timers=[];timers.fire=true;
  let started=0;
  const held=[];
  const fetch=(url,opt)=>{started++;return new Promise(resolve=>held.push(resolve));};
  const source=read('src/js/services/esi.js');
  const context=vm.createContext({fetch,AbortController,clearTimeout,
    setTimeout:(fn,ms)=>{timers.push(ms);return setTimeout(fn,timers.fire?0:ms);}});
  vm.runInContext(source.slice(0,source.indexOf('async function resolveIds'))+
    '\n;this.post=postTypeNames;this.net=esiNetworkFetch;this.state=()=>[esiNetworkActive,esiNetworkQueue.length];',context);
  const busy=Array.from({length:12},()=>context.net('/busy'));
  assert.equal(started,12);
  const {api}=load();
  let stuck;
  const out=await Promise.race([api.parsePasteSmart('Tritanium 5',context.post),
    new Promise((_,reject)=>{stuck=setTimeout(()=>reject(new Error('sigue esperando turno tras el timeout')),2000);})]);
  clearTimeout(stuck);
  assert.equal(out.fallback,true);
  assert.equal(started,12,'el turno cancelado no llega a iniciar un fetch');
  assert.deepEqual(plain(context.state()),[12,0]);
  held.forEach(resolve=>resolve(reply(200)));
  await Promise.all(busy);
  assert.equal(started,12);
  assert.deepEqual(plain(context.state()),[0,0]);
});

test('quitar un item usa el nombre reconocido y, sin caché, el lector clásico',async()=>{
  const {api,parse}=load();
  assert.equal(api.parseLineCached('600 x tritanium').name,'tritanium');
  await parse('600 x tritanium\nNavy Cap Booster 400');
  assert.equal(api.parseLineCached('600 x tritanium').name,'Tritanium');
  assert.equal(api.parseLineCached('Navy Cap Booster 400').name,'Navy Cap Booster 400');
  assert.equal(api.parseLineCached(''),null);
});

// syncFromPaste real de script.js con DOM mínimo.
function loadSync(){
  const source=read('src/script.js');
  const start=source.indexOf('let pasteSeq');
  const end=source.indexOf('// v1.0.8: limpieza en segundo plano');
  assert.ok(start>0&&end>start,'bloque syncFromPaste');
  const node=()=>({textContent:'',className:'',hidden:false,children:[],append(child){this.children.push(child);}});
  const nodes={paste:{value:''},pasteMiss:node(),pSum:{scrollIntoView(){}}};
  const status={text:'',cls:''};
  const pending=[];
  const context=vm.createContext({
    $:id=>nodes[id],S:{items:[],api:{}},
    status:(id,text,cls)=>{status.text=text;status.cls=cls||'';},
    tx:(key,params={})=>key+JSON.stringify(params),
    document:{createElement:node,documentElement:{}},
    MutationObserver:class{observe(){}},
    derive(){},r2:v=>v,syncLots(){},autoRepro(){},schedulePrune(){},needsFetch:()=>false,refreshNow(){},
    postTypeNames:async()=>({}),
    parsePasteSmart:(text,post)=>new Promise(resolve=>pending.push({text,post,resolve}))
  });
  vm.runInContext(source.slice(start,end)+'\n;this.sync=syncFromPaste;',context);
  return{context,nodes,status,pending};
}
const row=name=>({name,qty:2,total:null,m3:null,qtyCol:true,cat:null});

test('un pegado viejo no pisa al nuevo y los avisos usan el tono correcto',async()=>{
  const {context,nodes,status,pending}=loadSync();
  nodes.paste.value='old';const old=context.sync(true);
  nodes.paste.value='new';const next=context.sync(true);
  pending[1].post(['x']);
  assert.equal(status.text,'inventory.pasteReading{}');
  pending[1].resolve({rows:[row('Pyerite')],unknown:Array.from({length:7},(_,i)=>'junk '+i),fallback:false});
  await next;
  pending[0].resolve({rows:[row('Tritanium')],unknown:[],fallback:false});
  await old;
  assert.deepEqual(context.S.items.map(o=>o.name),['Pyerite']);
  assert.deepEqual([status.text,status.cls],['inventory.pasteReadWithUnknown{"count":1,"unknown":7}','info']);
  const [title,list]=nodes.pasteMiss.children.slice(-2);
  assert.equal(nodes.pasteMiss.hidden,false);
  assert.equal(title.textContent,'inventory.pasteUnknownTitle{"count":7}');
  assert.deepEqual(list.children.map(li=>li.textContent),['junk 0','junk 1','junk 2','junk 3','junk 4','inventory.pasteUnknownMore{"count":2}']);
  assert.equal(list.children[5].className,'more');

  const run=async result=>{const done=context.sync(false);pending.at(-1).resolve(result);await done;};
  await run({rows:[row('Pyerite')],unknown:[],fallback:false});
  assert.deepEqual([status.text,status.cls,nodes.pasteMiss.hidden],['inventory.pasteRead{"count":1,"unknown":0}','ok',true]);
  await run({rows:[row('Pyerite')],unknown:[],fallback:true});
  assert.deepEqual([status.text,status.cls,nodes.pasteMiss.hidden],['inventory.pasteFallback{}','info',true]);
  await run({rows:[],unknown:['asdf'],fallback:false});
  assert.equal(status.cls,'err');
  assert.match(status.text,/^No reconocí ningún item\./);
  assert.equal(nodes.pasteMiss.hidden,false);
  nodes.paste.value='';
  await run({rows:[],unknown:[],fallback:false});
  assert.equal(nodes.pasteMiss.hidden,true);
});

test('el aviso global de la columna Quantity desaparece y las claves existen en ES/EN',()=>{
  const script=read('src/script.js');
  assert.doesNotMatch(script,/sin columna Quantity|rows\.noQty/);
  assert.doesNotMatch(read('src/i18n/en.json'),/sin columna Quantity/);
  const ui=JSON.parse(read('src/i18n/ui.json'));
  for(const key of ['pasteReading','pasteRead','pasteReadWithUnknown','pasteFallback','pasteUnknownTitle','pasteUnknownMore']){
    const entry=ui['inventory.'+key];
    assert.ok(entry?.es&&entry?.en,key);
  }
  assert.match(read('src/shell.html'),/<\/textarea>\s*<div class="paste-miss no-tr" id="pasteMiss" hidden aria-live="polite"><\/div>/);
});
