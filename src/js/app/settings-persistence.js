// ================= Seguridad: el inventario no persiste (los Ajustes sí, ver v1.0.16) =================
try{['gestorVentasEVE.v35','gestorVentasEVE.esi'].forEach(k=>localStorage.removeItem(k));}catch(e){} // restos de v35–v38
document.querySelectorAll('input,textarea,select').forEach(e=>e.setAttribute('autocomplete','off'));
window.addEventListener('pagehide',()=>{if(i18nObs)i18nObs.disconnect();$('paste').value='';$('dLink').value='';$('dTrade').value='';LINKS.sigmaTrade='';});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});


// ================= v1.0.16: los Ajustes se guardan en este navegador =================
// Solo se guarda lo del panel Ajustes + tema (localStorage, en esta PC). El inventario pegado,
// los precios, la ruta y el switch de envío NO se guardan: cada visita empieza limpia.
const ST_KEY='gestorVentas.ajustes.v1';let stBusy=false,stT=0;
// ESI-ACC-001 (C7): «Permisos Y Respaldo» controls are never saved or restored with Settings.
const stFields=()=>[...document.querySelectorAll('#settings input,#settings select,#settings textarea')].filter(e=>e.id&&!e.closest('#eveAccessPanel'));
// C3: a field whose value came from ESI is saved with the manual value it replaced, never the character's value.
const stEsiField=e=>e.dataset.mmSkillSource==='esi'||e.dataset.mmSettingSource==='esi';
// REVISION-1-1 P0: a rate driven by an ESI field is saved as its manual counterpart, never the character's.
// Sales Tax and the Jita broker keep the value they had before the first ESI write of a field that drives them
// (a custom tax, or a typed broker such as 4 % that no level gives: REVISION-1-2 P1). Without that value (the user
// changed a driving field by hand), Broker is the one the saved manual Broker Relations and standings give.
const ST_LINKED=Object.freeze({cTax:['skAcc'],cBroker:['skBR','cStdFac','cStdCorp']});
const stManual=e=>stEsiField(e)&&e.dataset.mmManual!==undefined?e.dataset.mmManual:e.value;
// Manual values of the fields driving a linked rate; the rate's own manual value holds only while they are unchanged.
const stLinkedFrom=rate=>JSON.stringify(ST_LINKED[rate].map(id=>stManual($(id))));
const stLinkedManual=rate=>{const e=$(rate);return e.dataset.mmManual!==undefined&&e.dataset.mmManualFrom===stLinkedFrom(rate)?e.dataset.mmManual:undefined;};
function stSavedValue(e){
  const linked=ST_LINKED[e.id]?.some(id=>stEsiField($(id)))?stLinkedManual(e.id):undefined;
  if(linked!==undefined)return linked;
  if(e.id==='cBroker'&&['skBR','cStdFac','cStdCorp'].some(id=>stEsiField($(id)))){
    const br=parseInt(stManual($('skBR')),10),std=id=>Math.max(-10,Math.min(10,parseFloat(stManual($(id)))||0));
    if(!isNaN(br))return String(+(brkOf(br,std('cStdFac'),std('cStdCorp'))*100).toFixed(3));
  }
  return stManual(e);
}
function stSaveNow(){if(stBusy)return;const o={v:1,f:{},ui:{light:!$('themeLight').checked}};
  stFields().forEach(e=>{o.f[e.id]=e.type==='checkbox'?e.checked:stSavedValue(e);});
  try{localStorage.setItem(ST_KEY,JSON.stringify(o));}catch(e){}}
// REVISION-4-1 P1: a save that ran is no longer pending (stFreeze would otherwise hold and rewrite it on thaw).
function stSave(){clearTimeout(stT);stT=setTimeout(()=>{stT=0;stSaveNow();},250);}
// C5: before an import or «Borrar Todo» reloads the page, no pending or pagehide save may write Settings again,
// and neither may Mining's (REVISION-1-1 P1): it listens to mm-storage-freeze / mm-storage-thaw.
// REVISION-2-2 P1: a refused operation (storage full) thaws them again, and an edit still pending is saved then.
let stHeld=false;
function stFreeze(){stHeld=stHeld||!!stT;clearTimeout(stT);stT=0;stBusy=true;window.dispatchEvent(new Event('mm-storage-freeze'));}
function stThaw(){stBusy=false;if(stHeld){stHeld=false;stSave();}window.dispatchEvent(new Event('mm-storage-thaw'));}
function stRestore(){let o=null;try{o=JSON.parse(localStorage.getItem(ST_KEY)||'null');}catch(e){}
  if(!o||!o.f)return;stBusy=true;
  try{stFields().forEach(e=>{if(!(e.id in o.f))return;const v=o.f[e.id];
    if(e.type==='checkbox'){if(e.checked===!!v)return;e.checked=!!v;e.dispatchEvent(new Event('change',{bubbles:true}));}
    else{if(e.value===String(v))return;e.value=String(v);if(e.tagName==='SELECT'&&e.value!==String(v))return;
      e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));}});}
  finally{stBusy=false;}}
$('settings').addEventListener('input',stSave);$('settings').addEventListener('change',stSave);
$('themeLight').addEventListener('change',stSave);
$('stReset').addEventListener('click',()=>{if(!confirm(tx('settings.resetConfirm')))return;
  try{localStorage.removeItem(ST_KEY);}catch(e){}stBusy=true;location.reload();});
addEventListener('pagehide',()=>{if(stT){clearTimeout(stT);stSaveNow();}});

// arranque
stRestore();syncDeps();brokerNote();buildOreSelect();readBB();syncLots();refresh();



