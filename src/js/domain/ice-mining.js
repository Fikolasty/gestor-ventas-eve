// ================= Minería · tiempo de hielo y sistema (puro, sin DOM) =================
// Nombres con prefijo ice/System para no chocar con los globals del bundle.
// Datos: SDE_ICE (ice_yields.json + nombres es/en de types.json) y SDE_SYSTEMS
// ({r:[regiones],s:[[id,nombre,índiceRegión,'h'|'l'|'n']]}), los inserta build.py.
const ICE_MAX_MINERS=1000,ICE_MAX_AMOUNT=1e9;
const iceIsCount=n=>Number.isSafeInteger(n)&&n>=1;
const icePositive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
// m³ → unidades enteras de hielo (hacia arriba: no se mina media unidad).
function iceUnitsFor(m3,vol){
  if(!icePositive(m3)||!icePositive(vol))return null;
  return Math.ceil(Math.round(m3/vol*1e9)/1e9);
}
function iceVolumeFor(units,vol){
  if(!iceIsCount(units)||!icePositive(vol))return null;
  return units*vol;
}
// Promedio del modelo (R = eff, m³/h con la descarga prorrateada); no simula ciclos completos.
function iceMiningHours(units,vol,miners,rate){
  if(!iceIsCount(units)||!icePositive(vol)||!iceIsCount(miners)||miners>ICE_MAX_MINERS||!icePositive(rate))return null;
  return units*vol/(miners*rate);
}
function formatIceDuration(hours){
  if(typeof hours!=='number'||!Number.isFinite(hours)||hours<0)return '—';
  const seconds=hours*3600,whole=Math.ceil(seconds-1e-9);
  // Una duración positiva nunca se muestra como «0 min».
  if(whole<60)return Math.max(1,whole)+' s';
  const minutes=Math.round(seconds/60);
  return minutes<60?minutes+' min':Math.floor(minutes/60)+' h '+minutes%60+' min';
}
// Productos de reprocesar `units` unidades antes de skills (cantidades del SDE por portionSize).
function iceYieldProducts(ice,units){
  if(!ice||!Number.isSafeInteger(units)||units<0||!iceIsCount(ice.portionSize))return null;
  const portions=Math.floor(units/ice.portionSize);
  return (ice.materials||[]).map(m=>({id:m.typeId,qty:portions*m.quantity}));
}
// Hielos reprocesables sin comprimir, con nombre es/en, ordenados por nombre en inglés.
function iceTypeList(data){
  const names=data?.names||{};
  return (data?.ices||[]).filter(ice=>ice.materials?.length&&names[ice.typeId]?.en&&!/^Compressed /.test(names[ice.typeId].en))
    .map(ice=>({id:ice.typeId,volume:ice.volume,portionSize:ice.portionSize,materials:ice.materials,
      es:names[ice.typeId].es||names[ice.typeId].en,en:names[ice.typeId].en}))
    .sort((a,b)=>a.en.localeCompare(b.en,'en'));
}
// El build guarda los IDs como diferencias ({r,d}); el catálogo de trabajo usa IDs absolutos ({r,s}).
function expandSystemCatalog(data){
  if(!data||!Array.isArray(data.r))return null;
  if(Array.isArray(data.s))return data;
  if(!Array.isArray(data.d))return null;
  let id=0;
  return {r:data.r,s:data.d.map(row=>[id+=row[0],row[1],row[2],row[3]])};
}
const iceSystemEntry=(cat,row)=>row?{id:row[0],name:row[1],region:cat.r[row[2]]??null,sec:row[3]}:null;
// Hasta `limit` sistemas: primero los que empiezan por el texto, luego los que lo contienen.
function findSystems(cat,text,limit=12){
  const q=typeof text==='string'?text.trim().toLowerCase():'';
  if(!q||!cat?.s)return [];
  const starts=[],contains=[];
  for(const row of cat.s){
    const at=row[1].toLowerCase().indexOf(q);
    if(at===0)starts.push(row);else if(at>0)contains.push(row);
    if(starts.length>=limit)break;
  }
  return [...starts,...contains].slice(0,limit).map(row=>iceSystemEntry(cat,row));
}
// Nombre (sin distinguir mayúsculas) o ID numérico, como resolveProductionInventorySystem.
function resolveSystem(cat,value){
  if(typeof value!=='string'||!cat?.s)return null;
  const text=value.trim();
  if(!text)return null;
  if(/^\d+$/.test(text)){
    const id=Number(text);
    return Number.isSafeInteger(id)&&id>0?iceSystemEntry(cat,cat.s.find(row=>row[0]===id)):null;
  }
  const q=text.toLowerCase();
  return iceSystemEntry(cat,cat.s.find(row=>row[1].toLowerCase()===q));
}
