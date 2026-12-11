'use strict';
// Minería · sistema y tiempo de hielo (mineria-sistema-hielo). Sin red: módulo puro y JSON SDE versionados.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const root=path.resolve(__dirname,'..');
const read=(...p)=>fs.readFileSync(path.join(root,...p),'utf8');
const json=(...p)=>JSON.parse(read(...p));
const yields=json('src','data','sde','ice_yields.json');
const types=json('src','data','sde','types.json').types;
const systems=json('src','data','sde','systems.json');
const CAT={r:systems.regions,s:systems.systems};
const ICE={ices:yields.ices,names:Object.fromEntries(Object.entries(types).map(([id,t])=>[id,{es:t.es,en:t.en}]))};
const M=vm.runInNewContext(read('src','js','domain','ice-mining.js')+
  '\n({iceUnitsFor,iceVolumeFor,iceMiningHours,formatIceDuration,iceYieldProducts,iceTypeList,findSystems,resolveSystem,expandSystemCatalog});');

test('volumen y unidades: redondeo hacia arriba e ida y vuelta al cambiar de unidad',()=>{
  assert.equal(M.iceUnitsFor(100000,1000),100);
  assert.equal(M.iceUnitsFor(100500,1000),101);
  assert.equal(M.iceVolumeFor(M.iceUnitsFor(100500,1000),1000),101000);
  assert.equal(M.iceVolumeFor(7,1000),7000);
  for(const bad of [0,-5,NaN,Infinity,'100',null])assert.equal(M.iceUnitsFor(bad,1000),null,String(bad));
  for(const bad of [0,-1,1.5,NaN,'7',null])assert.equal(M.iceVolumeFor(bad,1000),null,String(bad));
  assert.equal(M.iceUnitsFor(1000,0),null);
});

test('tiempo: u·vol/(N·R) y datos inválidos devuelven null',()=>{
  assert.equal(M.iceMiningHours(100,1000,1,50000),2);
  assert.equal(M.iceMiningHours(100,1000,4,50000),.5);
  for(const args of [[100,1000,2.5,50000],[1.5,1000,1,50000],[0,1000,1,50000],[100,1000,0,50000],
    [100,1000,1,0],[100,1000,1,-1],[100,1000,1,NaN],[100,1000,1001,50000],[100,0,1,50000]])
    assert.equal(M.iceMiningHours(...args),null,args.join(','));
  // Fila real de MINE: Hulk, Facción, Skills V, sin boost ni implantes (eff efectivo con descarga).
  const ctx={};vm.runInNewContext(read('src','mining_data.js')+'\nthis.M=MINE',ctx);
  const ix=Object.fromEntries(ctx.M.cols.map((k,i)=>[k,i]));
  const row=ctx.M.rows.find(r=>r[ix.mat]==='ice'&&r[ix.ship]==='Hulk'&&r[ix.tier]==='Faction'&&r[ix.lv]===5&&r[ix.boost]===''&&r[ix.imp]===0);
  const eff=row[ix.eff];
  assert.ok(eff>0);
  for(const N of [1,4,25])assert.equal(M.iceMiningHours(101,1000,N,eff),101*1000/(N*eff));
});

test('formato de duración: segundos por debajo de un minuto, nunca «0 min»',()=>{
  assert.equal(M.formatIceDuration(null),'—');
  const s=sec=>M.formatIceDuration(sec/3600);
  assert.equal(s(.2),'1 s');
  assert.equal(s(25.4),'26 s');
  assert.equal(s(59),'59 s');
  assert.equal(s(60),'1 min');
  assert.equal(s(59.5*60),'1 h 0 min');
  assert.equal(s(60*60),'1 h 0 min');
  assert.equal(s(59*60+20),'59 min');
  assert.equal(M.formatIceDuration(2),'2 h 0 min');
  assert.equal(M.formatIceDuration(.5),'30 min');
  assert.equal(M.formatIceDuration(26.25),'26 h 15 min');
  // Hulk Facción V, 1 u: segundos positivos y nunca «0 min».
  const one=M.formatIceDuration(M.iceMiningHours(1,1000,1,118858));
  assert.match(one,/^\d+ s$/);
  assert.notEqual(one,'0 s');
});

test('productos de Clear Icicle IV-Grade × 100 u, antes de skills',()=>{
  const ice=yields.ices.find(i=>i.typeId===17978);
  const out=Object.fromEntries(M.iceYieldProducts(ice,100).map(p=>[types[p.id].en,p.qty]));
  assert.deepEqual(out,{'Heavy Water':10400,'Liquid Ozone':5500,'Helium Isotopes':48300,'Strontium Clathrates':100});
  // Literales del build 3798390 (ice_yields.json): 104/55/483/1 por unidad.
  assert.equal(yields.sde.buildNumber,3798390);
  for(const bad of [-1,1.5,NaN])assert.equal(M.iceYieldProducts(ice,bad),null);
  assert.deepEqual(M.iceYieldProducts(ice,0).map(p=>p.qty),[0,0,0,0]);
});

test('lista de 12 hielos reprocesables, sin comprimidos, con nombre es y en',()=>{
  const list=M.iceTypeList(ICE);
  assert.equal(list.length,12);
  assert.equal(new Set(list.map(x=>x.id)).size,12);
  for(const ice of list){
    assert.ok(ice.materials.length>0,ice.en);
    assert.ok(!/^Compressed /.test(ice.en),ice.en);
    assert.ok(ice.es&&ice.en,String(ice.id));
    assert.equal(ice.volume,1000);
  }
  assert.ok(list.some(x=>x.id===17978&&x.en==='Clear Icicle IV-Grade'));
  assert.ok(!list.some(x=>[28627,28628].includes(x.id)),'Azure Ice y Crystalline Icicle no tienen materiales');
});

test('sistemas: nombre o ID, región y seguridad del SDE',()=>{
  const jita={id:30000142,name:'Jita',region:'The Forge',sec:'h'};
  assert.deepEqual({...M.resolveSystem(CAT,'jita')},jita);
  assert.deepEqual({...M.resolveSystem(CAT,' 30000142 ')},jita);
  const hy=M.resolveSystem(CAT,'hy-rwo');
  assert.equal(hy.name,'HY-RWO');assert.equal(hy.sec,'n');
  assert.equal(hy.region,systems.regions[systems.systems.find(s=>s[1]==='HY-RWO')[2]]);
  assert.equal(M.resolveSystem(CAT,'Tama').sec,'l');
  const found=M.findSystems(CAT,'ualx',12).map(s=>s.name);
  assert.ok(found.includes('UALX-3'));
  assert.ok(found.length<=12);
  const pre=M.findSystems(CAT,'ji',12).map(s=>s.name);
  assert.ok(pre.length===12&&pre.every((n,i)=>i===0||!n.toLowerCase().startsWith('ji')||pre[i-1].toLowerCase().startsWith('ji')),'primero las que empiezan por el texto');
  for(const bad of ['XYZ','0','',' ',null,undefined,12])assert.equal(M.resolveSystem(CAT,bad),null,String(bad));
  assert.deepEqual([...M.findSystems(CAT,'',12)],[]);
});

test('el catálogo del build (IDs como diferencias) se expande al catálogo del SDE',()=>{
  let previous=0;
  const d=systems.systems.map(([id,...rest])=>{const row=[id-previous,...rest];previous=id;return row;});
  const expanded=M.expandSystemCatalog({r:systems.regions,d});
  assert.equal(JSON.stringify(expanded.s),JSON.stringify(systems.systems));
  assert.equal(M.expandSystemCatalog(CAT),CAT);
  assert.equal(M.expandSystemCatalog(null),null);
  assert.equal(M.resolveSystem(expanded,'UALX-3').id,30004807);
});

test('el código no fija ninguna región: la región sale del catálogo SDE',()=>{
  const sources=[read('src','js','domain','ice-mining.js'),read('src','mining.js')].join('\n');
  for(const region of ['Catch','Tenerifis','The Forge','Delve','Querious'])
    assert.ok(!new RegExp("['\"]"+region+"['\"]").test(sources),region);
});

// ---------- persistencia: restoreMiningPlan / miningSaveNow reales de mining.js ----------
function planScope(stored){
  const source=read('src','mining.js');
  const start=source.indexOf('  // Solo la configuración del plan minero se persiste');
  const end=source.indexOf('  let esSaved=null;');
  assert.ok(start>0&&end>start,'segmento de persistencia');
  const prelude=source.slice(source.indexOf('  const TIERS='),source.indexOf('  // Solo la configuración del plan minero se persiste'));
  const store=new Map(stored==null?[]:[['marketMoves.miningPlan.v1',stored]]);
  const ctx={
    MINE:{ships:[{n:'Procurer'},{n:'Retriever'},{n:'Covetor'},{n:'Skiff',ex:1},{n:'Mackinaw',ex:1},{n:'Hulk',ex:1}]},
    SDE_ICE:ICE,SDE_SYSTEMS:CAT,
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v))},
    setTimeout,clearTimeout,
    window:{addEventListener(){}}, // cuenta-base-esi: freeze/thaw listeners of the persistence segment
  };
  vm.runInNewContext(read('src','js','domain','ice-mining.js'),ctx);
  const api=vm.runInNewContext(prelude.replace(/^  const (COLS|SHIPS)=.*$/mg,'')+
    "\nconst SHIPS=MINE.ships.map(s=>s.n),EX=new Set(MINE.ships.filter(s=>s.ex).map(s=>s.n));"+
    "\nconst selectedShips=()=>SHIPS.filter(ship=>EX.has(ship)===(S.shipClass==='exhumer'));"+
    source.slice(start,end)+'\nrestoreMiningPlan();({S,miningSaveNow});',ctx);
  return {S:api.S,save(){api.miningSaveNow();return JSON.parse(store.get('marketMoves.miningPlan.v1'));}};
}
const OLD={mat:'ice',lv:4,imp:5,boost:'Orca',met:'isk',tier:'T2',shipClass:'exhumer',costShip:'Hulk',att:'remap',
  patt:'base',acc:3,hrs:4,daysAfter:12,barge:'Covetor',ptier:'T1',plexManual:null,esPlex:15,omegaPlex:500,cmp:false,
  base:'sell',boost2:'',pimp:'1',dmat:'ice',freeSP:0,iceLoc:'refine',unloadSec:90,item:{moon:'Cobaltite',ice:'Glare Crust',gas:'Golden Cytoserocin'}};

test('migración: un guardado v1 antiguo restaura todo y el sistema sigue a Ajustes',()=>{
  const plan=planScope(JSON.stringify({version:1,values:OLD}));
  for(const [key,value] of Object.entries(OLD))assert.deepEqual(JSON.parse(JSON.stringify(plan.S[key]??null)),value,key);
  assert.equal(plan.S.miningSystem,null);
  assert.equal(plan.S.iceType,null);
  assert.equal(plan.S.iceMiners,1);
  assert.equal(plan.S.iceAmount,100000);
  assert.equal(plan.S.iceUnit,'m3');
  assert.equal(plan.S.iceShip,'');
  const saved=plan.save();
  assert.equal(saved.version,1);
  for(const [key,value] of Object.entries(OLD))assert.deepEqual(saved.values[key],value,'se conserva '+key);
  for(const key of ['miningSystem','iceType','iceMiners','iceAmount','iceUnit','iceShip'])
    assert.ok(Object.prototype.hasOwnProperty.call(saved.values,key),key);
});

test('migración: valores nuevos válidos se restauran',()=>{
  const plan=planScope(JSON.stringify({version:1,values:{...OLD,miningSystem:'ualx-3',iceType:17978,iceMiners:4,iceAmount:101,iceUnit:'u',iceShip:'Hulk'}}));
  assert.equal(plan.S.miningSystem,'UALX-3');
  assert.equal(plan.S.iceType,17978);
  assert.equal(plan.S.iceMiners,4);
  assert.equal(plan.S.iceAmount,101);
  assert.equal(plan.S.iceUnit,'u');
  assert.equal(plan.S.iceShip,'Hulk');
  const saved=plan.save().values;
  assert.equal(saved.miningSystem,'UALX-3');
  assert.equal(saved.iceAmount,101);
});

test('migración: valores nuevos inválidos vuelven a sus valores por defecto',()=>{
  const cases=[
    [{miningSystem:30000142},'miningSystem',null],
    [{miningSystem:'x'.repeat(81)},'miningSystem',null],
    [{miningSystem:'No Existe'},'miningSystem',null],
    [{iceType:28434},'iceType',null],
    [{iceType:'17978'},'iceType',null],
    [{iceMiners:2.5},'iceMiners',1],
    [{iceMiners:0},'iceMiners',1],
    [{iceMiners:1001},'iceMiners',1],
    [{iceUnit:'kg'},'iceUnit','m3'],
    [{iceAmount:1.5,iceUnit:'u'},'iceAmount',100000],
    // REVISION-5-1 P1: units without their own valid amount never turn the default volume into units.
    [{iceUnit:'u'},'iceAmount',100000],
    [{iceAmount:'101',iceUnit:'u'},'iceAmount',100000],
    [{iceAmount:-3},'iceAmount',100000],
    [{iceAmount:2e9},'iceAmount',100000],
    [{iceShip:'Orca'},'iceShip',''],
  ];
  for(const [values,key,expected] of cases){
    const plan=planScope(JSON.stringify({version:1,values:{...OLD,...values}}));
    assert.deepEqual(plan.S[key],expected,JSON.stringify(values));
    if(key==='iceAmount')assert.equal(plan.S.iceUnit,'m3','el volumen por defecto va en m³');
  }
  assert.equal(planScope('{no json').S.miningSystem,null);
  assert.equal(planScope(null).S.iceAmount,100000);
});
