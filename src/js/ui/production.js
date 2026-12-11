// Native Fuel Blocks workspace. Session-only plan and stock; shared ESI and market settings.
// Persisted locally: the job timer (PRODUCTION_JOBS_KEY) and the plan per character (PRODUCTION_PLAN_KEY).
// FB-PLAN-03: the blueprint is always the chosen fuel's BPO (kind stays 'BPO'); each character is a group {jobs,runs,me,te}.
const ProductionUI=(()=>{
 const fuels=FUEL_RECIPES;
 // FB-CHECKLIST-01: «Paso a paso» is the fourth tab.
 // Planeación · Materiales · Pasos · Resultado · Industria. The ids (and the #produccion/plan route) stay as they were stored;
 // the new tab goes last so no existing route, order or Home-key behavior moves.
 const PRODUCTION_TABS=['plan','materials','steps','result','industry'];
 // «production.industry» already names the Industry skill level of the profile: the tab has its own key.
 const tabLabel=k=>k==='industry'?'indTab':k;
 const state={fuel:4247,jobs:10,chars:[],repeat:1,kind:'BPO',available:200,shipping:0,outbound:0,install:null,acquire:'sell',sale:'order',tab:'plan',owned:{},sent:{},included:{},manual:{},discount:{},fuelPrice:null,facility:'station',security:'high',rigM:0,rigT:0,industry:1,advanced:0,systemId:30000142,index:null,facilityTax:.25,sccTax:4,alphaTax:0,regionTax:0};
 let lang='es',loading=false,priceNotice='',systemNotice='',refreshAll=false,industryRequest=0,installRequest=null,active=false;
 // Effective production system: Settings > Production System, or Jita when empty. systemState is ok | resolving | unresolved | error.
 let systemName='Jita',systemState='ok',appliedPreference=null,systemSync=null,syncSerial=0;
 // Index carried by the consent draft: kept when the first sync lands on the same system, never reused later.
 let restoredIndex=null;
 // Profile selector draft: it only proposes; "Produce here" is what fixes the system. Null means the effective system.
 const siteDraft={system:null,station:null};
 const t=(k,params)=>{const key='production.'+k;return tx(key,params);},num=(v,d=0)=>new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}).format(v);
 const quoteMap=()=>Object.fromEntries(fuels.flatMap(f=>[f,...f.materials]).map(x=>[x.id,S.api[x.name.toLowerCase()]]));
 const rates=()=>({broker:C.broker,instant:rateInst(),order:rateJita()});
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=(n,withUnit=true)=>!Number.isFinite(n)?'—':`<span data-value="${n}" class="fp-money ${n>0?'pos':n<0?'neg':''}">${n<0?'−':''}${num(Math.abs(n),!withUnit&&Number.isInteger(n)?0:2)}${withUnit?' ISK':''}</span>`;
 const quantity=(value,label)=>value==null||typeof value==='number'&&!Number.isFinite(value)?'—':`<span class="fp-value fp-quantity" data-copy="${escape(value)}">${label??num(value)}</span>`;
 const input=(key,label,step=1,show,cls='')=>`<label${cls?` class="${cls}"`:''}>${label}<input data-state="${key}" type="number" min="0" step="${step}" value="${show?show(state[key]):state[key]??''}"></label>`;
 const iskInput=(key,label,cls='')=>`<label${cls?` class="${cls}"`:''}>${label}<span class="fp-isk-input"><input data-state="${key}" data-isk type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value="${formatIskInput(state[key])}"><span aria-hidden="true">ISK</span></span></label>`;
 // Official Standup rig names; one slot per rig, level 0 is "no rig". Bonus shown is the security-adjusted one.
 function rigPick(key,slot){
  const facility=state.facility,levels=PRODUCTION_RIGS.filter(r=>r.facility===facility&&r.slot===slot),chosen=levels.find(r=>r.level===state[key]);
  const bonus=chosen&&productionRigBonus(facility,state.security,state.rigM,state.rigT),pct=n=>cleanDecimal(n*100,2),base=t(slot==='combined'||facility==='station'?'rigCombined':key);
  const label=!bonus?base:slot==='combined'?t('rigBonusCombined',{label:base,material:pct(bonus.material),time:pct(bonus.time)}):t('rigBonus',{label:base,pct:pct(bonus[slot])});
  return `<label class="mm-form-wide"><span>${escape(label)}</span><span class="mm-type-label fp-rig-pick">${chosen?typeIconHtml(chosen.id):'<span class="fp-rig-blank" aria-hidden="true"></span>'}<select data-state="${key}" ${facility==='station'?'disabled':''} title="${escape(chosen?.name||'')}"><button><selectedcontent></selectedcontent></button>${[[0,t('noRig')],...levels.map(r=>[r.level,r.name])].map(([v,l])=>`<option value="${v}" ${state[key]===v?'selected':''}>${escape(l)}</option>`).join('')}</select></span></label>`;
 }
 const securityText=()=>state.security==null?t('securityPending',{system:systemName}):t('securityValue',{system:systemName,security:t(state.security),mult:productionSecurityMultiplier(state.security)});
 // FB-PLAN-03: the characters are the source; the total jobs is derived from them.
 function setChars(chars){
  state.chars=Array.isArray(chars)&&chars.length?chars:productionDefaultPlan();
  state.jobs=state.chars.reduce((a,c)=>a+c.jobs,0);
 }
 // IND-04: a row is linked to a character by NAME (the one the user types); nothing is stored for it. The id is resolved once
 // per flow (render, calculation, start) and everything of that row is read from that id, never from the active character.
 const nameKey=v=>String(v??'').trim().toLowerCase();
 const industryApi=()=>window.mmIndustry||null;
 function linkMap(){
  const map=new Map(),api=industryApi();
  if(api)for(const c of api.chars())if(!map.has(nameKey(c.name)))map.set(nameKey(c.name),c.id);
  return map;
 }
 // One view per row: null when the row is not linked (or its record disappeared): then it is a manual row as always.
 function linkRows(chars=state.chars){
  const api=industryApi(),map=linkMap();
  return chars.map(c=>{const id=c.name?map.get(nameKey(c.name)):undefined;return id==null||!api?null:api.view(id);});
 }
 const rowExtras=(chars,rows)=>chars.map((c,i)=>Industry.rowExtra(c.implante===true,rows[i]));
 // REVISION-2-1 P1: a linked row whose levels are loading or failed is not a manual row: the manual profile is never asked of
 // it. It is estimated with stand-in levels (Industry I, Advanced 0) only so that quantities and costs stand; its time and what
 // derives from it are held (holdTime, pending 'chars') until its own levels arrive.
 const estimateExtra=x=>x.skills==='pending'?{...x.extra,industry:1,advanced:0}:x.extra;
 // The groups the formulas use: an Alt with «Igual» takes Main's runs, ME and TE. A linked row takes its implant and its
 // Industry/Advanced Industry levels from its own character; the saved preference stays as the user left it.
 const groups=(chars=state.chars,rows=linkRows(chars))=>productionResolveGroups(chars,rowExtras(chars,rows).map(x=>x.extra));
 // A linked row still waiting for its character's data never gets a shorter time than the real one: ×1 and the time is a dash.
 const holdTime=r=>r&&r.valid&&!r.pending?{...r,pending:'chars',seconds:null,perJobSeconds:null,blocksPerHour:null,profitPerHour:null}:r;
 const pendingText=m=>m.pending==='chars'?t('indPending'):t('systemPending',{system:escape(systemName)});
 // REVISION-1-1 P1: with a character pending only the time and what derives from it wait; quantities and costs stand.
 const costReady=m=>!!m.valid&&(!m.pending||m.pending==='chars');
 const timeReady=m=>!!m.valid&&!m.pending&&Number.isFinite(m.seconds);
 // REVISION-2-1: a v:1 plan cut to 11 jobs per character stays stored as it was until the user confirms the cut.
 let planCut=null;
 // FB-REP-01: the repeat ×N is stored with the plan and read on its own (none or invalid is 1).
 // CAMBIO-2: nothing stored is a new plan (Main with the implant); a stored plan is read as it was.
 try{const raw=localStorage.getItem(PRODUCTION_PLAN_KEY);planCut=productionPlanCut(raw);setChars(raw==null?productionDefaultPlan():readProductionPlan(raw));state.repeat=readProductionRepeat(raw);}catch(e){setChars(null);}
 // Every field is clamped as it is typed, so what is written is always a valid plan. Nothing is written while a cut is unconfirmed.
 function savePlan(){if(planCut)return;try{localStorage.setItem(PRODUCTION_PLAN_KEY,productionPlanText(state.chars,state.repeat));}catch(e){}}
 // FB-RESULT-01: what the user types in Result lives only in PRODUCTION_RESULT_KEY, read field by field.
 let result=readProductionResult(null);
 try{result=readProductionResult(localStorage.getItem(PRODUCTION_RESULT_KEY));}catch(e){}
 // A refused write keeps the screen working in memory, as savePlan does.
 function saveResult(){try{localStorage.setItem(PRODUCTION_RESULT_KEY,JSON.stringify(result));}catch(e){}}
 const pick=(key,label,options,cls='')=>`<label${cls?` class="${cls}"`:''}>${label}<select data-state="${key}" ${state.facility==='station'&&['rigM','rigT'].includes(key)?'disabled':''}>${options.map(([v,l])=>`<option value="${v}" ${String(state[key])===String(v)?'selected':''}>${l}</option>`).join('')}</select></label>`;
 function calculate(plan=state){
  const fuel=fuels.find(f=>f.id===plan.fuel);
  try{
   const owned=inventory?Object.fromEntries(materialIds.map(id=>[id,inventoryOverrides.has(id)?plan.owned[id]:inventory.stock[id]??0])):plan.owned;
   // Rig bonus depends on security: with a rig and no security yet, never fall back to x1. Cost figures stay pending.
   const rows=linkRows(plan.chars),extras=rowExtras(plan.chars,rows),grouped=productionResolveGroups(plan.chars,extras.map(estimateExtra)),charsPending=extras.some(x=>x.pending);
   if(plan.security==null&&plan.facility!=='station'&&(plan.rigM||plan.rigT)){
    const base=productionEstimate({...plan,owned,groups:grouped,security:'high'},fuel,quoteMap(),ccpAdjusted,rates());
    if(!base.valid)return {...base,fuel};
    return {valid:true,pending:'system',fuel,blocks:base.blocks,volume:base.volume,waves:base.waves,jobs:base.jobs,totalRuns:base.totalRuns,stationTax:null,stationTaxPerJob:null,rows:base.rows.map(r=>({...r,required:null,perJob:null,used:null,missing:null,remaining:null,cost:null,landed:null,units:null,volume:null,shipping:null,shippingUnit:null})),
     shipped:[],allocation:{complete:false},complete:false,priceComplete:false,opportunityComplete:false,purchases:null,opportunity:null,install:null,eiv:null,expenses:null,economic:null,net:null,profit:null,cashProfit:null,even:null,buySaving:null,
     seconds:null,perJobSeconds:null,blocksPerHour:null,profitPerHour:null,profitPerBlock:null,jobLong:false,salePrice:null,materialVolume:null};
   }
   const estimate=productionEstimate({...plan,owned,groups:grouped,security:plan.security??'high'},fuel,quoteMap(),ccpAdjusted,rates());
   if(estimate.rows.some(row=>row.missing>0&&stockUncertain(row.id))){
    const partial={...estimate,fuel,stockComplete:false,priceComplete:false,complete:false,expenses:null,economic:null,profit:null,cashProfit:null,even:null,buySaving:null,profitPerBlock:null,profitPerHour:null};
    return charsPending?holdTime(partial):partial;
   }
   return charsPending?holdTime({...estimate,fuel}):{...estimate,fuel};
  }
  catch(e){return {valid:false,complete:false,priceComplete:false,rows:[],shipped:[],blocks:0,purchases:0,fuel};}
 }
 const calculateManufacturing=(acquire='sell')=>calculate({...state,acquire,outbound:0});
 const purchaseModes=()=>[
  {label:t('compareOrder'),estimate:calculateManufacturing('buy')},
  {label:t('compareInstant'),estimate:calculateManufacturing()},
 ];
 const debit=(value,withUnit=true)=>money(value==null?null:-value,withUnit);
 const pending=()=>`<span class="fp-pending">${t('pending')}</span>`;
 const open=id=>root.querySelector('#'+id)?.open?'open':'';
 let expanded=new Set();
 let importBusy=false,importError='',inventory=null,importSerial=0,resumeImport=false,resumeChar=null,draftOther=false;
 let catalog=null,inventoryQuery=null,inventoryStation=null,importPilot=null,configuredSystem=null,defaultSystem=null;
 const inventoryOverrides=new Set();
 const materialIds=[...new Set(fuels.flatMap(f=>f.materials.map(m=>m.id)))];
 const importAuth=()=>window.mmProductionInventoryAuth;
 const productionPreference=()=>document.getElementById('cProductionSystem').value.trim();
 const stockSystem=()=>inventoryQuery??defaultSystem?.id??'';
 const inventorySystems=()=>[...new Set(Object.values(catalog?.systemIds??{}))].map(id=>({id,name:catalog.systemNames[id]||String(id)}))
  .sort((a,b)=>a.name.localeCompare(b.name,lang));
 const stockUncertain=id=>inventory?.unknown.has(id)&&!inventoryOverrides.has(id);
 const stationsInSystem=id=>[...new Set((catalog?.locations??[]).filter(group=>catalog.systemIds[group.root]===id).map(group=>group.root))];
 function setOwned(id,value){state.owned[id]=value;if(inventory)inventoryOverrides.add(id);}
 function resumeInventory(){
  if(!active||root.hidden||state.tab!=='materials'||!importAuth()?.identity()?.assets)return;
  const preference=productionPreference();
  if(configuredSystem!==preference){
   if(configuredSystem!==null){inventoryQuery=null;inventory=null;inventoryOverrides.clear();}
   configuredSystem=preference;defaultSystem=null;catalog=null;
   importSerial++;importBusy=false;importError='';
  }
  // ESI-ACC-001 (C2, REVISION-1-1 P0): a draft saved for another character restores its plan but never queries or
  // applies stock on its own, nor keeps that character's system: Production waits until the user opens a tab again
  // or the character changes.
  if(resumeImport&&resumeChar!=null&&resumeChar!==importAuth()?.identity()?.id){resumeImport=false;resumeChar=null;inventoryQuery=null;draftOther=true;}
  if(draftOther)return;
  if(resumeImport||!catalog){resumeImport=false;resumeChar=null;fetchInventory();}
  else if(!inventory&&!importBusy&&!importError)applyDefaultInventory();
 }
 // Profile only needs the catalog (systems and stations); it never applies stock. Materials does, on first visit.
 function ensureCatalog(){
  if(!active||root.hidden||catalog||importBusy||importError||!importAuth()?.identity()?.assets)return;
  if(configuredSystem===null)configuredSystem=productionPreference();
  fetchInventory({apply:false});
 }
 function applyDefaultInventory(){
  const requested=inventoryQuery??defaultSystem?.id;
  const system=inventorySystems().find(s=>String(s.id)===String(requested)||s.name.toLowerCase()===String(requested).toLowerCase())
   ??(String(defaultSystem?.id)===String(requested)?defaultSystem:null);
  if(system)applyInventorySystem(system,state.owned);
  else if(requested||configuredSystem||productionPreference())importError='inventorySystemMissing';
  render();
 }
 // Materials never shows a raw ID: the resolved name, else the one Settings resolved, else "name pending",
 // numbered in list order when several places lack a name. Option values keep the IDs.
 function placeLabels(kind,ids){
  const known=id=>kind==='station'?catalog?.names[id]:
   catalog?.systemNames[id]||(defaultSystem?.id===id&&defaultSystem.name!==String(id)?defaultSystem.name:'');
  const missing=ids.filter(id=>!known(id));
  return new Map(ids.map(id=>[id,known(id)||t('namePending')+(missing.length>1?' · '+(missing.indexOf(id)+1):'')]));
 }
 const systemLabel=id=>placeLabels('system',[...new Set([...inventorySystems().map(system=>system.id),id])]).get(id);
 // One maqueta for Materials (stock filter) and the profile (draft): only the data-* attributes and state differ.
 function systemStationParts(scope){
  const site=scope==='site',pilot=importAuth()?.identity(),attr=site?'data-site':'data-import';
  const effective=systemState==='ok'?{id:state.systemId,name:systemName}:null,fallback=site?effective:defaultSystem;
  const systems=inventorySystems();
  if(fallback&&!systems.some(system=>system.id===fallback.id))systems.unshift(fallback);
  const selected=site?String(siteDraft.system??effective?.id??''):String(stockSystem());
  const stations=site?(selected&&catalog?stationsInSystem(Number(selected)):[]):(inventory?stationsInSystem(inventory.system.id):[]);
  const station=site?siteDraft.station:inventoryStation;
  const systemOff=site?importBusy||!catalog:importBusy||!systems.length,stationOff=site?importBusy||!catalog:importBusy||!inventory;
  const placeholder=site?(importBusy?t('loading'):effective?.name||t('chooseInventorySystem'))
   :!pilot?.assets&&productionPreference()?productionPreference():t(importBusy?'loading':systems.length?'chooseInventorySystem':'inventorySystemsEmpty');
  const showPlaceholder=site?systemOff||selected==='':selected==='';
  // Only the Materials filter swaps unresolved names; the profile draft keeps its own labels.
  let options=systems,stationLabels=new Map(stations.map(id=>[id,catalog.names[id]||t('locationId')+' '+id]));
  if(!site){
   const labels=placeLabels('system',systems.map(system=>system.id)),pendingName=system=>labels.get(system.id).startsWith(t('namePending'));
   options=systems.map(({id})=>({id,name:labels.get(id)})).sort((a,b)=>pendingName(a)-pendingName(b));
   stationLabels=placeLabels('station',stations);
  }
  const stationTitle=!site&&station?stationLabels.get(station):'';
  // FB-PLAN-03: in Plan the pair is «Sistema · Instalación»; the detected type follows the installation's name.
  const stationLabel=site?t('indProductionStation'):t('chooseInventoryStation');
  return {system:`<label><span>${site?t('siteSystem'):t('chooseInventorySystem')}</span><select ${attr}-system ${systemOff?'disabled':''} ${site?`aria-busy="${importBusy}"`:''}>
      <option value="" disabled ${showPlaceholder?'selected':''}>${escape(placeholder)}</option>
      ${options.map(({id,name})=>`<option value="${id}" ${!showPlaceholder&&String(id)===selected?'selected':''}>${escape(name)}</option>`).join('')}
     </select></label>`,
   station:`<label><span>${escape(stationLabel)}</span><select ${attr}-station ${stationOff?'disabled':''}${stationTitle?` title="${escape(stationTitle)}"`:''}>
      <button><selectedcontent></selectedcontent></button>
      <option value="">${t(site?'siteNoStation':'inventoryAllStations')}</option>
      ${stations.map(id=>`<option value="${id}" ${id===station?'selected':''}>${escape(stationLabels.get(id))}</option>`).join('')}
     </select></label>`};
 }
 const systemStationSelects=scope=>{const parts=systemStationParts(scope);return parts.system+parts.station;};
 function renderMaterialSources(){
  const unresolved=catalog?.locations.some(group=>!catalog.systemIds[group.root]);
  const status=importError?t(importError):inventory?
   systemLabel(inventory.system.id)+' · '+t(inventory.unknown.size?'inventoryPartial':'inventoryLoaded'):unresolved?t('inventoryPartial'):'';
  return `<div class="fp-source-panels">
   <section class="fp-source-panel" aria-label="${t('inventorySystemHeading')}" aria-busy="${importBusy}">
    <form class="fp-import-system-form" id="fp-import-form" data-import-form>
     ${systemStationSelects('import')}
    </form>
    <p class="fp-source-status ${inventory&&!inventory.unknown.size&&!importBusy&&!importError?'fp-stock-status-quiet':''}" role="status">${escape(status)}</p>
   </section>
  </div>`;
 }
 function inventorySources(id){
  if(!inventory||inventoryOverrides.has(id))return '';
  const stationNames=placeLabels('station',stationsInSystem(inventory.system.id));
  const places=inventory.locations.filter(g=>g.stock[id]>0).map(g=>{
   const root=stationNames.get(g.root)??t('namePending');
   const bin=g.container?(inventory.names[g.container]||t('containerId')+' '+g.container):t('personalHangar');
   return `<li>${escape(root+' · '+bin)} · ${quantity(g.stock[id])}</li>`;
  });
  return places.length?`<details class="fp-stock-sources" id="fp-stock-${id}" ${open('fp-stock-'+id)}><summary>${t('stockLocation')}</summary><ul>${places.join('')}</ul></details>`:'';
 }
 function applyInventorySystem(system,ownedBeforeRequest=state.owned,station=inventoryStation,{keepOverrides=false}={}){
  inventoryStation=stationsInSystem(system.id).includes(station)?station:null;
  inventory=productionInventoryForSystem(catalog,system,inventoryStation);inventoryQuery=String(system.id);
  // keepOverrides: "Produce here" re-points the stock filter without discarding manual quantities.
  if(!keepOverrides){
   inventoryOverrides.clear();
   for(const id of materialIds)if(state.owned[id]!==ownedBeforeRequest[id])inventoryOverrides.add(id);
  }
  updatePrices();
 }
 async function fetchInventory({apply=true}={}){
  if(importBusy)return;
  const serial=++importSerial,pilot=importAuth()?.identity();
  const ownedBeforeRequest={...state.owned};
  const current=()=>serial===importSerial&&pilot?.id===importAuth()?.identity()?.id;
  importBusy=true;importError='';render();
  try{
   const snapshot=await productionInventory(importAuth(),materialIds);
   if(!current())return;
   catalog=snapshot;
   const systems=inventorySystems(),preferred=configuredSystem||productionPreference();
   if(preferred&&!defaultSystem){
    const resolved=systems.find(s=>String(s.id)===preferred||s.name.toLowerCase()===preferred.toLowerCase())
     ??await resolveProductionInventorySystem(preferred);
    if(!current())return;
    defaultSystem=resolved;
   }
   // Started by the profile, but Materials may have become the active view meanwhile: it applies stock as on a first visit.
   if(!apply&&!(active&&!root.hidden&&state.tab==='materials'))return;
   const requested=inventoryQuery??defaultSystem?.id;
   const system=systems.find(s=>String(s.id)===String(requested)||s.name.toLowerCase()===String(requested).toLowerCase())
    ??(String(defaultSystem?.id)===String(requested)?defaultSystem:null);
   if(system)applyInventorySystem(system,ownedBeforeRequest);
   else if(requested||preferred)importError='inventorySystemMissing';
  }catch(e){if(current())importError='inventoryFailed';}
  finally{if(current()){importBusy=false;render();}}
 }
 const inventoryRoot=document.getElementById('production');
 // The one draft kept across a consent redirect: the manual entries in `state`, never the fetched data. REVISION-2-2 P1:
 // Inventario and Industria save it here; `extra` says which flow it is.
 function saveAuthDraft(extra){
  try{sessionStorage.setItem('mm.production.authDraft',JSON.stringify({at:Date.now(),state,...extra}));}catch(e){}
 }
 function authorizeInventory(){
  // Save the request, not the fetched assets, across the consent redirect. REVISION-3-2 P0: the character is fixed
  // once (also an active record «Sin Acceso») and the same one names the draft and the consent.
  const auth=importAuth(),char=auth?.target?.()??null;
  saveAuthDraft({system:stockSystem(),char});
  auth?.authorize(char);
 }
 // REVISION-2-2 P1: «Dar Permiso» of Industria leaves the page for the consent too: the same draft keeps the manual entries
 // (fuel, levels, installation cost) and the tab it left from; only the Inventario draft resumes an import.
 function authorizeIndustry(id,kind){
  const api=industryApi();
  if(!api?.chars().some(c=>c.id===id))return;
  saveAuthDraft({flow:'industry',tab:state.tab});
  api.authorize(id,kind);
 }
 inventoryRoot.addEventListener('click',e=>{
  if(e.target.closest('[data-import-structures]'))authorizeInventory();
 });
 // "Produce here" writes the draft system into Settings through its own input event, so the existing
 // settings listener persists it; syncProductionSystem is then the only place that changes the system.
 function produceHere(checked){
  const field=document.getElementById('cProductionSystem');
  if(checked){
   const system=inventorySystems().concat(systemState==='ok'?[{id:state.systemId,name:systemName}]:[]).find(x=>x.id===(siteDraft.system??state.systemId));
   if(!system)return;
   field.value=system.name;
   field.dispatchEvent(new Event('input',{bubbles:true}));
   // REVISION-2-1: an installation chosen in a draft system waited for this: its bonuses apply together with its system.
   const station=siteDraft.station,kind=siteDraft.system!=null&&siteDraft.system!==state.systemId?siteKind():null;
   syncProductionSystem();
   siteDraft.station=station;
   if(kind&&kind.facility!==state.facility)setFacility(kind.facility);
   // The stock filter already follows this system: Materials must not treat the new preference as a reset.
   if(catalog){configuredSystem=field.value;defaultSystem=system;}
   // Stock filter follows the chosen place, keeping every manual quantity.
   if(catalog&&inventory){importError='';applyInventorySystem(system,state.owned,station,{keepOverrides:true});}
  }else{
   field.value='';
   field.dispatchEvent(new Event('input',{bubbles:true}));
   syncProductionSystem();
   if(catalog){configuredSystem='';defaultSystem=null;}
  }
 }
 inventoryRoot.addEventListener('change',e=>{
  if(e.target.matches('[data-site-system],[data-site-station],[data-produce-here]')){
   e.stopImmediatePropagation();
   if(e.target.matches('[data-site-system]')){siteDraft.system=Number(e.target.value);siteDraft.station=null;}
   else if(e.target.matches('[data-site-station]')){
    siteDraft.station=Number(e.target.value)||null;
    // FB-PLAN-03: the installation's type sets the bonuses the type selector used to set. REVISION-2-1: only in the
    // confirmed system; in a draft system they wait for «Producir aquí», which confirms both together.
    const kind=siteKind(),confirmed=systemState==='ok'&&(siteDraft.system==null||siteDraft.system===state.systemId);
    if(confirmed&&kind&&kind.facility!==state.facility)setFacility(kind.facility);
   }
   else produceHere(e.target.checked);
   render();
   return;
  }
  if(!e.target.matches('[data-import-system],[data-import-station]'))return;
  e.stopImmediatePropagation();
  if(e.target.matches('[data-import-station]')){
   if(inventory){importError='';applyInventorySystem(inventory.system,state.owned,Number(e.target.value)||null);}
   return;
  }
  const id=Number(e.target.value),system=inventorySystems().find(s=>s.id===id)??(defaultSystem?.id===id?defaultSystem:null);
  if(system){importError='';applyInventorySystem(system,state.owned,null);}
 },true);
 inventoryRoot.addEventListener('submit',e=>{
  if(!e.target.matches('[data-import-form]'))return;
  e.preventDefault();
  if(importAuth()?.identity()?.assets)fetchInventory();else authorizeInventory();
 });
 window.addEventListener('mm-eve-identity',()=>{
  const pilot=importAuth()?.identity(),id=pilot?.id??null;
  if(importPilot!==id)draftOther=false;
  if(importPilot!==id||!pilot?.assets){
   importSerial++;importBusy=false;catalog=null;inventory=null;inventoryStation=null;defaultSystem=null;siteDraft.system=null;siteDraft.station=null;inventoryQuery=resumeImport?inventoryQuery:null;
   inventoryOverrides.clear();importError='';importPilot=id;
   if(active)render();
  }
  resumeInventory();
 });
 try{
  const raw=sessionStorage.getItem('mm.production.authDraft');
  sessionStorage.removeItem('mm.production.authDraft');
  if(raw){
   const draft=JSON.parse(raw);
   if(Date.now()-draft.at<600000&&draft.state){
    // The plan is never restored from the draft: the last saved one wins, also if another tab wrote it.
    for(const key of Object.keys(state))if(!['jobs','chars','repeat'].includes(key)&&Object.hasOwn(draft.state,key))state[key]=draft.state[key];
    // A draft of the previous version carries the global runs/ME/TE a v:1 plan migrates with.
    try{const raw=localStorage.getItem(PRODUCTION_PLAN_KEY);setChars(raw==null?productionDefaultPlan(draft.state):readProductionPlan(raw,draft.state));}catch(e){}
    restoredIndex=state.index!=null?{id:state.systemId,index:state.index}:null;
    if(draft.flow==='industry'){
     // REVISION-2-2 P1: back from an Industria consent on the tab it left from, with no import to resume.
     state.tab=PRODUCTION_TABS.includes(draft.tab)?draft.tab:'industry';
     queueMicrotask(()=>selectAppModule('production'));
    }else{
     inventoryQuery=typeof draft.system==='string'&&draft.system?draft.system:null;
     state.tab='materials';resumeImport=true;resumeChar=Number.isSafeInteger(draft.char)?draft.char:null;
     // IND-04: Industry and Advanced Industry of the profile are manual entries now; linked rows read their own character.
     // REVISION-1-1 P1: a draft of the previous version carries in `state` the levels copied from the character active then
     // and, in skillManual, the manual ones they replaced: the manual ones come back and the copied ones are dropped.
     for(const key of ['industry','advanced']){const v=draft.skillManual?.[key];if(Number.isInteger(v)&&v>=0&&v<=5)state[key]=v;}
     queueMicrotask(()=>{selectAppModule('production');resumeInventory();});
    }
   }
  }
 }catch(e){}

 // PLAN-2SEG-01: head of «Producción prevista»: blueprint icon, product name, «N trabajos · M personajes» and the two
 // headline figures (Fuel Blocks, batch duration). The values are the ones the overview used to show.
 function renderOutHead(m){
  const fuel=fuels.find(f=>f.id===state.fuel),ok=m.valid&&!m.pending;
  const jobsN=m.valid?m.jobs:null,charsN=state.chars.length;
  const sub=`${t(jobsN===1?'outJobsOne':'outJobs',{n:jobsN==null?'—':num(jobsN)})} · ${t(charsN===1?'outCharsOne':'outChars',{n:num(charsN)})}`;
  const fig=(key,label,value)=>`<div data-out="${key}"><dt>${label}</dt><dd>${value}</dd></div>`;
  // CAMBIO-2: the name has the size and weight of the two figures, the icon at its height beside it, the line under both.
  return `<article class="fp-out-head no-tr" aria-labelledby="fp-out-name"><div class="fp-out-id"><div class="fp-out-title">
    <span class="fp-root-icon"><img class="ti" data-tid="bp${fuel.bp}" src="https://images.evetech.net/types/${fuel.bp}/bp?size=64" alt="" width="32" height="32" referrerpolicy="no-referrer"></span>
    <h4 id="fp-out-name">${escape(fuel.name)}</h4></div><p class="fp-out-sub">${escape(sub)}</p></div>
    <dl class="fp-out-figs">${fig('blocks',t('blocks'),typeIconHtml(fuel.id)+(m.valid?quantity(m.blocks):'—'))}${fig('duration',t('duration'),ok?quantity(formatDuration(m.seconds),formatDuration(m.seconds)):'—')}</dl></article>`;
 }
 // FB-PLAN-03: Main uses the ESI pilot's name unless it was renamed; Alts are numbered.
 let charRename=null;
 const charName=(c,i)=>c.name||(i===0?importAuth()?.identity()?.name||t('charMain'):t('charAlt',{n:i}));
 // A small field typed directly (digits only, clamped while typing and when leaving). «Igual» shows Main's value, disabled.
 function charField(c,i,key,label,pct,limit=null){
  const off=i>0&&!!c.same&&key!=='jobs',value=off?state.chars[0][key]:c[key];
  // IND-06: past the free slots of its character the box turns amber and the field says so to a screen reader; the typed value is never cut.
  const warn=limit&&key==='jobs',note=warn?`<span class="fp-sr" id="fp-over-${i}">${escape(t('indFree',{free:num(limit.free)}))}</span>`:'';
  return `<label class="fp-cf" data-cf="${key}"><span>${label}</span><span class="fp-cf-box"${warn?' data-over':''}><input data-char-field="${key}" data-char="${i}" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" value="${value}" aria-label="${escape(label+' · '+charName(c,i))}"${warn?` aria-invalid="true" aria-describedby="fp-over-${i}"`:''} ${off?'disabled':''}>${pct?'<span class="fp-cf-pct" aria-hidden="true">%</span>':''}</span>${note}</label>`;
 }
 // «Slots Libres X / Y» of a linked row; the gap stays (hidden) when the row has no data, so Trabajos keeps its column.
 // REVISION-2-1 P1 (IND-03): where Trabajos is not granted (or the record is Sin Acceso) the row offers «Dar Permiso» in the
 // place of the chip, with the same consent by id as the Industria card (Sin Acceso only reconnects).
 const slotsChip=(view,name)=>['denied','noAccess'].includes(view?.jobs?.status)?
  `<button type="button" class="ghost small fp-ind-btn fp-slots-grant" data-ind-grant="${view.id}" data-ind-kind="${view.jobs.status==='denied'?'jobs':''}" aria-label="${escape(t('indGrant')+' · '+name)}">${t('indGrant')}</button>`:
  view?.slots?`<span class="fp-slots" data-slots="${view.slots.manufacturing.free}/${view.slots.manufacturing.max}">${escape(t('indSlotsFree',{free:num(view.slots.manufacturing.free),max:num(view.slots.manufacturing.max)}))}</span>`:
  `<span class="fp-slots" data-slots-gap aria-hidden="true">${escape(t('indSlotsFree',{free:0,max:0}))}</span>`;
 // The implant box by state (IND-02). The saved preference only counts where the box is live; where the data is pending or
 // says «none», the box is off and the factor is ×1 whatever was saved.
 function implantBox(c,i,view,extra){
  const box=(mode,label,checked,disabled)=>`<label class="fp-implant" data-implant-mode="${mode}"><input type="checkbox" data-char-implant="${i}" ${checked?'checked':''} ${disabled?'disabled':''}><span>${escape(label)}</span></label>`;
  if(extra.implant==='code')return box('code',Industry.implantLabel({code:extra.code,time:extra.extra.implantTime}),c.implante===true,false);
  if(extra.implant==='none')return box('none',t('indNoImplant'),false,true);
  if(extra.implant==='pending')return box('pending',view?.implants?.status==='error'?t('indNoData'):'—',false,true);
  return box('manual',t('charImplant'),!!c.implante,false);
 }
 // CAMBIO-2: an Alt's Runs/ME/TE/implant zone is folded while «Igual» is checked and open otherwise; the empty area
 // between «Igual» and Trabajos flips it. The flip lives in memory only and is dropped when «Igual» changes.
 let charFold=new Map();
 const charFolded=(c,i)=>i>0&&(charFold.get(i)??!!c.same);
 // CAMBIO-2: the row line is Nombre · «Igual» · (fold area) · Trabajos · × (CAMBIO-3, Main: only Nombre); below it, the
 // zone Runs · ME · TE · «Implante −4%» (always shown for Main, then its Trabajos on the right). The implant is always the character's own.
 function renderChars(){
  // One link resolution for the whole paint: every row below reads the character it resolved here.
  const linked=linkRows(),extras=rowExtras(state.chars,linked),known=industryApi()?.chars()??[];
  const over=Industry.overLimit(state.chars.map((c,i)=>({id:linked[i]?.id??null,jobs:c.jobs,free:linked[i]?.slots?.manufacturing.free??null})));
  const rows=state.chars.map((c,i)=>{
   const name=charName(c,i),folded=charFolded(c,i),limit=linked[i]&&over.has(linked[i].id)?{free:over.get(linked[i].id)}:null;
   const title=charRename===i?`<input class="fp-char-rename" data-char-rename="${i}" type="text" list="fp-char-names" maxlength="40" autocomplete="off" spellcheck="false" value="${escape(c.name||'')}" placeholder="${escape(name)}" aria-label="${escape(t('charRename')+' · '+name)}">`:
    `<button type="button" class="fp-char-name" data-char-name="${i}" title="${escape(t('charRename'))}">${escape(name)}</button>`;
   const implant=implantBox(c,i,linked[i],extras[i]),chip=slotsChip(linked[i],name);
   const same=i?`<label class="fp-same"><input type="checkbox" data-char-same="${i}" ${c.same?'checked':''}><span>${t('charSame')}</span></label>`:'';
   const gap=i?`<button type="button" class="fp-char-fold" data-char-fold="${i}" aria-expanded="${!folded}" aria-label="${escape(t('charFold',{name}))}"></button>`:'';
   const remove=i?`<button type="button" class="fp-char-remove" data-char-remove="${i}" aria-label="${escape(t('charRemove',{name}))}">×</button>`:'';
   // CAMBIO-3: Main's Trabajos closes its zone (label above, 72 px like Runs), followed by an invisible slot as wide as an Alt's ×, so both line up.
   // The Alt's Trabajos + × share the same .fp-char-end group (never split, anchored right whatever the font or line break).
   const jobs=charField(c,i,'jobs',t('jobs'),false,limit),end=i?'':`<div class="fp-char-end">${jobs}<span class="fp-char-x" aria-hidden="true"></span></div>`;
   const zone=folded?'':`<div class="fp-char-fields">${charField(c,i,'runs','Runs')+charField(c,i,'me','ME',true)+charField(c,i,'te','TE',true)}${implant}${end}</div>`;
   return `<div class="fp-char-row" data-char-row="${i}"${folded?' data-folded':''}><div class="fp-char-head">${title}${same}${gap}${chip}${i?`<div class="fp-char-end">${jobs}${remove}</div>`:''}</div>${zone}</div>`;
  }).join('');
  const cut=planCut?`<div class="fp-plan-cut" role="status"><p>${escape(t('planCut',{from:num(planCut.from),to:num(planCut.to)}))}</p><button type="button" class="ghost small" data-plan-cut-confirm>${t('planCutConfirm')}</button></div>`:'';
  const names=`<datalist id="fp-char-names">${known.map(c=>`<option value="${escape(c.name)}"></option>`).join('')}</datalist>`;
  return `<div class="fp-wide fp-chars-box no-tr"><p class="fp-chars-title">${t('characters')}</p>${cut}<div class="fp-chars-list">${rows}</div>${names}</div>`;
 }
 // FB-PLAN-03: «Sistema · Instalación» from the authorized inventory; the type is detected from the structure.
 // Only when it cannot be told does the small type selector appear.
 const siteKind=()=>{const id=siteDraft.station;return id==null?null:productionFacilityOf(id,catalog?.types?.[id]);};
 function setFacility(facility){
  state.facility=facility;state.facilityTax=facility==='station'?.25:1;
  if(facility==='station')state.rigM=state.rigT=0;
  if(['azbel','sotiyo'].includes(facility))state.rigT=state.rigM;
 }
 // IND-07: three rows on the same two columns (the field and a box of 84×30): the system with an empty box, the hangar
 // station of the Materials filter (read only) with «Cambiar», and the production station with its detected type.
 function renderSite(){
  const parts=systemStationParts('site'),kind=siteKind();
  const hangarId=inventoryStation,hangar=hangarId==null?'—':catalog?.names?.[hangarId]||t('namePending');
  const typeBox=kind?`<span class="fp-site-box fp-site-kind" data-site-kind>${escape(kind.name??t('station'))}</span>`:
   `<span class="fp-site-box fp-site-kind"><select data-state="facility" aria-label="${escape(t('facilityType'))}">${[['station',t('station')],['raitaru','Raitaru'],['azbel','Azbel'],['sotiyo','Sotiyo']].map(([v,l])=>`<option value="${v}" ${state.facility===v?'selected':''}>${l}</option>`).join('')}</select></span>`;
  const rows=`<div class="fp-site-rows fp-wide">
   <div class="fp-site-row" data-site-row="system">${parts.system}<span class="fp-site-box" aria-hidden="true"></span></div>
   <div class="fp-site-row" data-site-row="hangar"><label><span>${t('indHangar')}</span><output class="fp-site-hangar" title="${escape(hangar)}">${escape(hangar)}</output></label><button type="button" class="ghost fp-site-box" data-site-change>${t('indChange')}</button></div>
   <div class="fp-site-row" data-site-row="production">${parts.station}${typeBox}</div></div>`;
  return `<div class="fp-wide fp-site mm-form-scope"><div class="fp-fields mm-form-grid">${rows}${input('facilityTax',t('facilityTax'),'any',cleanDecimal)}${produceHereBox()}${repeatBox()}${catalogLine()}</div></div>`;
 }
 // FB-REP-01 / CAMBIO-3: «Repetir Lote» closes the installation row on the right; clamped to 1–99 while typing and when leaving.
 const repeatBox=()=>`<div class="fp-repeat"><label><span>${t('repeat')}</span><span class="fp-repeat-box"><input data-plan-repeat type="text" inputmode="numeric" autocomplete="off" spellcheck="false" value="${state.repeat}"></span></label></div>`;
 // FB-PLAN-03: blue figures, grey labels. Duration is the slowest character; the station tax per job is an average.
 function renderOverview(m){
  const ok=m.valid&&!m.pending,isk=n=>ok&&Number.isFinite(n)?quantity(Math.round(n),num(Math.round(n))+' ISK'):'—';
  const cell=(key,label,value,cls='')=>`<div data-out="${key}"${cls?` class="${cls}"`:''}><dt>${label}</dt><dd>${value}</dd></div>`;
  // PLAN-2SEG-01: six secondary figures (3×2); Fuel Blocks and duration moved to the head.
  return `<dl class="fp-overview">${cell('runs',t('totalRuns'),m.valid?quantity(m.totalRuns):'—')}${cell('volume',t('volume'),m.valid?quantity(m.volume,num(m.volume)+' m³'):'—')}${cell('perHour',t('blocksHour'),quantity(m.blocksPerHour))}
   ${cell('jobs',t('jobs'),m.valid?quantity(m.jobs):'—')}${cell('taxJob',t('stationTaxJob'),isk(m.stationTaxPerJob))}${cell('taxBatch',t('stationTaxBatch'),isk(m.stationTax))}</dl>`;
 }
 // ME/TE of the characters: one value, or the range when they differ.
 const span=values=>{const lo=Math.min(...values),hi=Math.max(...values);return lo===hi?String(lo):lo+'–'+hi;};
 function renderRootCard(m){
  const fuel=m.fuel,valid=!!m.valid;
  // An invalid plan never leaves a copyable total. Totals come from the same group estimate as everything else.
  const stats=[
   ['jobs',valid?quantity(m.jobs):'—'],
   ['totalRuns',valid?quantity(m.totalRuns):'—'],
   ['produced',m.valid?quantity(m.blocks):'—'],
   ['perJobShort',quantity(m.perJobSeconds==null?null:m.perJobSeconds/3600,formatDuration(m.perJobSeconds))],
   ['waves',m.valid?quantity(m.waves):'—'],
   ['duration',m.valid&&!m.pending?quantity(formatDuration(m.seconds),formatDuration(m.seconds)):'—'],
  ];
  return `<article class="fp-root-card" aria-labelledby="fp-root-name">
    <span class="fp-root-icon">${typeIconHtml(fuel?.id)}</span><h4 id="fp-root-name">${escape(fuel?.name||'')}</h4>
    <p class="fp-root-kind">${t('rootKind',{me:span(groups().map(g=>g.me)),te:span(groups().map(g=>g.te))})}</p>
    <div class="fp-root-stats" data-stats="row">${stats.map(([key,value])=>`<div data-root="${key}"><span class="fp-k">${t(key)}</span><span class="fp-v">${value}</span></div>`).join('')}</div>
   </article>`;
 }
 // One card per material. Buy-order cost and price come from the same row of the order estimate.
 function renderMaterialCard(r,m,order){
  const open=expanded.has(String(r.id)),uncertain=!!(stockUncertain(r.id)&&r.missing);
  const status=productionMaterialStatus(r,uncertain);
  const statusText=status==='unknown'?(m.pending?'—':t('inventoryPartial')):t('status'+status[0].toUpperCase()+status.slice(1));
  const share=status==='unknown'?0:r.required>0?Math.min(r.owned/r.required,1):1;
  const shareText=status==='unknown'?t(m.pending?'pending':'inventoryPartial'):t('haveShare',{pct:Math.floor(share*100)});
  return `<article class="fp-material" data-id="${r.id}" data-status="${status}" data-open="${open}">
   <span class="mm-type-label">${typeIconHtml(r.id)}<button type="button" class="fp-material-toggle" data-material-toggle="${r.id}" aria-expanded="${open}" aria-controls="fp-detail-${r.id}" title="${t('labelPriceAndShipping')}">${escape(r.name)}</button></span>
   <p class="fp-mat-status">${statusText}</p>
   <button type="button" class="fp-complete" data-complete="${r.id}" ${r.owned>=r.required?'disabled':''} title="${t('completeHint')}" aria-label="${t('completeStock')} · ${escape(r.name)}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12h12m-4-4 4 4-4 4M20 5v14"/></svg></button>
   <div class="fp-mat-stats">
    <div data-cell="required"><span class="fp-k">${t('needed')}</span><span class="fp-v">${quantity(r.required)}</span></div>
    <div data-cell="owned"><span class="fp-k">${t('have')}</span><input data-material="owned" data-id="${r.id}" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" value="${stockUncertain(r.id)&&!r.owned?'':num(r.owned)}" placeholder="${stockUncertain(r.id)?'—':''}" aria-label="${t('stock')} · ${escape(r.name)}${stockUncertain(r.id)?' · '+t('inventoryPartial'):''}"></div>
    <div data-cell="missing"><span class="fp-k">${t('lack')}</span><span class="fp-v ${!uncertain&&r.missing>0?'fp-lack':''}">${uncertain?'—':quantity(r.missing)}</span></div>
   </div>
   <div class="fp-mat-bar" role="img" aria-label="${shareText}"><span style="width:${(share*100).toFixed(2)}%"></span></div>
   <p class="fp-cost" data-cell="cost">${t('lackIsk',{amount:uncertain?'—':money(order?.cost)})}</p>
   <p class="fp-unit">${Number.isFinite(order?.price)?t('eachUnit',{price:money(order.price)}):t('quoteMissing')}</p>
   <div class="fp-material-extra" id="fp-detail-${r.id}" ${open?'':'hidden'}><div class="fp-material-detail">
   <div class="fp-detail-field"><span class="fp-detail-label">${t('labelQuantity')}:</span><div class="fp-detail-value">${quantity(r.used)}</div></div>
   <label class="fp-detail-field"><span class="fp-detail-label">${t('labelPrice')}:</span><input data-material="manual" data-id="${r.id}" aria-label="${t('manual')} · ${escape(r.name)}" type="number" min="0" step=".01" value="${state.manual[r.id]??''}" placeholder="—"></label>
   <label class="fp-detail-field"><span class="fp-detail-label">${t('labelUnits')}:</span><input data-material="sent" data-id="${r.id}" aria-label="${t('units')} · ${escape(r.name)}" type="number" min="0" step="1" value="${r.units??''}"></label>
   <label class="fp-detail-field fp-detail-shipping"><span class="fp-detail-label">${t('shipment')}:</span><span class="fp-detail-value"><input data-material="included" data-id="${r.id}" type="checkbox" ${r.included?'checked':''}>${t('labelIncludeMaterial')}</span></label>
   <div class="fp-detail-field"><span class="fp-detail-label">Jita Buy:</span><div class="fp-detail-value">${money(r.buy)}</div></div>
   <div class="fp-detail-field"><span class="fp-detail-label">Jita Sell:</span><div class="fp-detail-value">${money(r.sell)}</div></div>
   <div class="fp-detail-field"><span class="fp-detail-label">${t('shipment')} / ${t('labelUnit')}:</span><div class="fp-detail-value">${money(r.shippingUnit==null?null:-r.shippingUnit)}</div></div>
   <div class="fp-detail-field"><span class="fp-detail-label">${t('labelSource')}:</span><div class="fp-detail-value">${t(r.source==='manual'?'sourceManual':r.queriedAt?'sourceEsi':'quoteMissing')}<button type="button" class="fp-item-refresh" data-production-item="${r.id}" aria-label="${t('update')} · ${escape(r.name)}" ${loading?'disabled':''}>${t('updateShort')}</button></div></div>
   ${state.acquire==='discount'?`<label class="fp-detail-field"><span class="fp-detail-label">${t('discountPercent')}</span><input data-material="discount" data-id="${r.id}" type="number" min="0" max="100" step=".01" value="${state.discount[r.id]??0}"></label>`:''}
   ${open?inventorySources(r.id):''}${r.shipping>0?`<div class="fp-detail-field"><span class="fp-detail-label">${t('shipment')}</span><div class="fp-detail-value">${debit(r.shipping)}</div></div>`:''}</div></div>
  </article>`;
 }
 function renderMaterials(m,modes){
  const dataTime=Math.max(0,...m.rows.map(row=>row.queriedAt||0));
  const quoteHelp=dataTime?t('updated')+' '+new Date(dataTime).toLocaleString(t('labelEnUs')):t('estimate');
  const {estimate}=modes[0];
  const pilot=importAuth()?.identity(),unresolved=catalog?.locations.some(group=>!catalog.systemIds[group.root]);
  return `<section role="tabpanel" id="fp-materials" aria-labelledby="fp-tab-materials" ${state.tab!=='materials'?'hidden':''}><section class="panel fp-material-card">
   <header class="fp-section-head"><h3 class="fp-panel-title">${t('materialsHeading')}</h3>
    <div class="fp-head-actions"><div class="fp-budget fp-budget-order" aria-busy="${loading}"><h4>${t('toBuyOrder')}</h4><strong>${estimate.priceComplete?money(estimate.purchases):pending()}</strong></div>
     <div class="fp-head-buttons">${!pilot?.assets||importError==='inventoryFailed'?`<button type="submit" form="fp-import-form" class="ghost" data-import-fetch ${importBusy?'disabled':''}>${t(pilot?.assets?'inventoryRetry':'inventoryAuthorize')}</button>`:''}
      ${pilot?.assets&&!pilot.structures&&unresolved?`<button type="button" class="ghost" data-import-structures>${tx('sso.authorizeSettings')}</button>`:''}
      <button type="button" class="ghost" data-production-refresh title="${escape(quoteHelp)}" ${loading?'disabled':''}>${t(loading?'loading':'update')}</button></div></div>
    <p class="fp-source-status" role="status">${escape(priceNotice)}</p></header>
   ${renderMaterialSources()}
   ${renderRootCard(m)}
   ${m.rows.length?`<div class="fp-tree-link" aria-hidden="true"></div>
   <div class="fp-material-grid" data-stats="row">${m.rows.map((r,i)=>renderMaterialCard(r,m,estimate.rows[i])).join('')}</div>`:''}
   <details class="fp-disclosure" id="fp-purchase-options" ${open('fp-purchase-options')}><summary>${t('compareOptions')}</summary>
   <div class="fp-material-controls"><label>${t('shipping')}<span class="fp-isk-input"><input data-state="shipping" type="number" min="0" step=".01" value="${state.shipping}" aria-label="${t('shipping')}"><span aria-hidden="true">ISK</span></span></label></div>
   <footer class="fp-material-footer"><p>${m.shipped.length?`<strong>${quantity(m.shipped.length)} ${t('labelShippedMaterials')}</strong> · ${money(-state.shipping/m.shipped.length)} ${t('perLot')}`:t(state.shipping>0?'none':'noShipment')}</p></footer></details>
   </section></section>`;
 }

 // ---------- Result (FB-RESULT-01, brief §5): earnings, where and at what price, real cost per material, verdict. ----------
 // With Jita as the production system there is only one place: selling "in the system" is selling in Jita.
 const resultInJita=()=>systemState==='ok'&&state.systemId===30000142;
 function resultModel(m){
  const valid=costReady(m);
  const where=resultInJita()?'jita':result.where,price=resultInJita()&&result.price==='system'?'jita':result.price;
  const quote=quoteMap()[state.fuel];
  // No public structure market without new scopes: the system price stays pending until "My price" is typed.
  const blockPrice=price==='jita'?(quote?.topSell>0?quote.topSell:null):price==='mine'?result.mine??null:null;
  // FB-INV-01: transport is m³ × the courier rate of Settings (Steps' own; 0 when producing in Jita). What you bought on
  // an order or directly travels from Jita; another player's lot does not. What you had is worth Jita minus that courier.
  const rate=resultInJita()?0:courierM3(),unitVolume=id=>m.fuel?.materials.find(x=>x.id===id)?.volume??0;
  const cards=valid?m.rows.filter(row=>row.required>0).map(row=>{
   const saved=result.materials[row.id]??{},origin=saved.origin??'order',auto=resultAutoPrice(origin,row,C.broker);
   // «Otro jugador» with everything already in stock: the typed lot is what you had (otherwise it was ignored).
   const lot=origin==='player'&&row.missing===0&&Number.isFinite(saved.paid);
   const had=lot?0:row.used,bought=lot?row.required:row.missing,m3=unitVolume(row.id)*rate;
   const courier=origin==='player'?0:bought*m3;
   const cost=stockUncertain(row.id)&&row.missing>0?{total:null,unit:null,paid:null}:
    resultMaterialCost({needed:row.required,had,bought,instant:row.sell,origin,paid:saved.paid,auto,heldCourier:had*m3});
   // Verified only when the authorized ESI inventory supplied the quantity and the purchase was not declared.
   return {row,origin,paid:saved.paid,auto,cost,courier,verified:!!inventory&&!inventoryOverrides.has(row.id)&&!stockUncertain(row.id)&&origin!=='player'};
  }):[];
  const materials=valid&&cards.every(card=>card.cost.total!=null)?cards.reduce((sum,card)=>sum+card.cost.total,0):null;
  const inbound=valid?cards.reduce((sum,card)=>sum+card.courier,0):null,install=valid?m.install:null;
  const earnings=resultEarnings({materials,install,inbound,outbound:state.outbound,where,price:blockPrice,blocks:valid?m.blocks:null,rateJita:rateJita(),seconds:valid?m.seconds:null});
  const sell=resultSellMaterials({rows:cards.map(card=>card.row),inbound,materials,rateInst:rateInst(),rateJita:rateJita()});
  return {valid,where,price,blockPrice,cards,materials,install,earnings,sell,verdict:resultVerdict(earnings.profit,sell.instant.profit)};
 }
 // FB-INV-01: investment against sale price, each bar as wide as its share of the larger one, and the ROI.
 function roiBars(e){
  const most=Math.max(0,...[e.spent,e.revenue].filter(Number.isFinite)),width=n=>Number.isFinite(n)&&most>0?Math.max(0,n)/most*100:0;
  const bar=(key,label,n)=>`<span class="fp-k">${label}</span><span class="fp-roi-track"><span data-roi-bar="${key}" style="width:${width(n).toFixed(2)}%"></span></span><span class="fp-roi-v">${Number.isFinite(n)?num(Math.round(n)):'—'}</span>`;
  const roi=Number.isFinite(e.roi)?`${e.roi<0?'−':''}${num(Math.abs(e.roi*100),1)} %`:'—';
  return `<div class="fp-roi" data-result="roi">${bar('investment',t('resultInvestment'),e.spent)}${bar('sale',t('resultSalePrice'),e.revenue)}
   <p class="fp-roi-value${Number.isFinite(e.roi)&&e.roi<0?' fp-neg':''}">${t('resultRoi')} <b>${roi}</b></p></div>`;
 }
 function renderResultSummary(m){
  const r=resultModel(m),e=r.earnings,jitaOnly=resultInJita(),place=escape(systemName);
  // Blue for what you earn; red only for a real loss. Pending figures are a plain dash, never copyable.
  const fig=(n,{blue=false,unit=false,cents=false}={})=>Number.isFinite(n)?
   `<span class="fp-fig${n<0?' fp-neg':blue?' fp-blue':''}">${money(cents?Math.round(n*100)/100:Math.round(n),false)}${unit?'<small>ISK</small>':''}</span>`:'<span class="fp-fig">—</span>';
  const isk=n=>num(Math.round(Math.abs(n)))+' ISK',signed=n=>Number.isFinite(n)?(n<0?'−':'+')+isk(n):'—';
  const seg=(attr,value,label,on)=>`<button type="button" ${attr}="${value}" aria-pressed="${on}">${label}</button>`;
  const reason=!r.valid?(m.pending?pendingText(m):t('validation')):r.price==='system'?t('resultSystemPriceMissing',{system:place}):
   r.price==='mine'&&r.blockPrice==null?t('resultMineEmpty'):r.blockPrice==null?t('quoteMissing'):t('resultBannerPendingText');
  const status=!r.valid||r.blockPrice==null?reason:
   t('resultStatusLine',{where:r.where==='jita'?'Jita':place,price:formatIskInput(r.blockPrice)+' ISK',source:r.price==='mine'?t('resultMyPrice'):'Jita'})+' · '+
   (r.where==='jita'?t('resultTransport',{amount:num(Math.round(state.outbound||0))+' ISK'}):t('resultNoTransport'));
  const card=c=>{
   const {row,origin,cost}=c,lot=origin==='player',label=t(lot?'resultPaidLot':'resultPaidUnit'),mark=t(c.verified?'resultVerified':'resultDeclared');
   return `<article class="fp-paid-card" data-paid-id="${row.id}" data-origin="${origin}">
    <span class="fp-paid-label">${typeIconHtml(row.id)}<span class="fp-paid-name">${escape(row.name)}<span class="fp-check" role="img" data-verified="${c.verified}" title="${mark}" aria-label="${mark}">${c.verified?'✔':''}</span></span></span>
    <p class="fp-paid-uses">${t('resultUses',{n:num(row.required)})}</p><p class="fp-paid-had">${t('resultHadBought',{had:num(row.used),bought:num(row.missing)})}</p>
    <div class="fp-seg fp-seg-small" role="group" aria-label="${t('resultOrigin')} · ${escape(row.name)}">${[['order','resultOriginOrder'],['direct','resultOriginDirect'],['player','resultOriginPlayer']].map(([v,k])=>seg('data-paid-origin',v,t(k),origin===v)).join('')}</div>
    <label class="fp-paid-field"><span>${label}</span><span class="fp-isk-input"><input data-paid-amount="${row.id}" data-isk type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value="${formatIskInput(c.paid)}" placeholder="${c.auto==null?'—':formatIskInput(c.auto)}" aria-label="${label} · ${escape(row.name)}" ${row.missing>0||lot?'':'disabled'}><span aria-hidden="true">ISK</span></span></label>
    <div class="fp-paid-figs"><div data-paid="unit"><span class="fp-k">${t('resultRealUnit')}</span><span class="fp-v">${fig(cost.unit,{blue:true,cents:true})}</span></div><div data-paid="total"><span class="fp-k">${t('resultTotal')}</span><span class="fp-v">${fig(cost.total)}</span></div></div>
   </article>`;
  };
  const option=(key,label,value,caption,extra='')=>{
   const best=r.verdict.best===key;
   return `<article class="fp-verdict-option" data-option="${key}" ${best?'data-best':''}><p class="fp-verdict-tag">${t(best?'resultBest':'resultOption')}</p><h4>${label}</h4>
    <strong class="fp-verdict-value">${fig(value,{blue:best})}</strong><p class="fp-verdict-caption">${caption}</p>${extra}</article>`;
  };
  const v=r.verdict,banner=v.tone==='pending'?[t('resultBannerPending'),reason]:v.tone==='loss'?[t('resultBannerLoss'),t('resultBannerLossText',{amount:isk(e.profit)})]:
   v.tone==='win'?[t('resultBannerWin'),t('resultBannerWinText',{amount:isk(v.diff)})]:[t('resultBannerLose'),t('resultBannerLoseText',{amount:isk(v.diff)})];
  const verified=r.cards.filter(c=>c.verified).length;
  // FB-CHECKLIST-01: the installation retry moved here from the removed «Resultado de producción» block.
  const retry=r.valid&&r.install==null&&installRequest!==state.systemId?`<button type="button" class="ghost small fp-install-retry" data-install-retry>${t('retryInstall')}</button>`:'';
  return `<div class="fp-summary">
   <section class="panel fp-earn" aria-labelledby="fp-earn-label"><p class="fp-earn-k" id="fp-earn-label">${t('resultEarned')}</p>
    <strong class="fp-earn-v" data-result="profit">${fig(e.profit,{blue:true,unit:true})}</strong>
    <dl class="fp-earn-row"><div data-result="investment"><dt>${t('resultInvestment')}</dt><dd>${fig(e.spent)}</dd></div><div data-result="revenue"><dt>${t('resultSellFor')}</dt><dd>${fig(e.revenue)}</dd></div>
     <div data-result="time"><dt>${t('resultTotalTime')}</dt><dd>${timeReady(m)?quantity(formatDuration(m.seconds),formatDuration(m.seconds)):'—'}</dd></div><div data-result="perHour"><dt>${t('resultPerHour')}</dt><dd>${fig(e.perHour,{blue:true})}</dd></div></dl>
    ${jobsPanel()}${roiBars(e)}</section>
   <section class="panel fp-verdict" aria-labelledby="fp-verdict-heading"><h3 class="fp-panel-title" id="fp-verdict-heading">${t('resultWorthHeading')}</h3>
    <p class="fp-summary-sub">${t('resultWorthSub')}</p>
    <div class="fp-verdict-options">${option('make',t('resultMake'),e.profit,t('resultIskProfit'))}${option('materials',t('resultSellMaterials'),r.sell.instant.profit,t('resultIskProfit')+' · '+t('resultInstant'),`<p class="fp-verdict-order">${t('resultWithOrder',{amount:signed(r.sell.order.profit)})}</p>`)}</div>
    <div class="fp-verdict-banner" data-tone="${v.tone}" role="status"><strong>${banner[0]}</strong><p>${banner[1]}</p></div></section>
   <section class="panel fp-sell" aria-labelledby="fp-sell-heading"><h3 class="fp-panel-title" id="fp-sell-heading">${t('resultWhereHeading')}</h3>
    <div class="fp-sell-groups"><div class="fp-sell-group"><span class="fp-k" id="fp-where-label">${t('resultWhere')}</span><div class="fp-seg" role="group" aria-labelledby="fp-where-label">${(jitaOnly?[]:[['system',place]]).concat([['jita','Jita']]).map(([value,label])=>seg('data-result-where',value,label,r.where===value)).join('')}</div></div>
     <div class="fp-sell-group"><span class="fp-k" id="fp-price-label">${t('resultAtPrice')}</span><div class="fp-seg" role="group" aria-labelledby="fp-price-label">${[['jita','Jita'],...(jitaOnly?[]:[['system',place]]),['mine',t('resultMyPrice')]].map(([value,label])=>seg('data-result-price',value,label,r.price===value)).join('')}</div></div>
     ${r.price==='mine'?`<label class="fp-sell-group fp-mine"><span class="fp-k">${t('resultMyPrice')}</span><span class="fp-isk-input"><input data-result-mine type="text" inputmode="numeric" autocomplete="off" spellcheck="false" value="${result.mine==null?'':num(result.mine)}"><span aria-hidden="true">ISK</span></span></label>`:''}</div>
    <p class="fp-sell-status" role="status">${status}</p></section>
   <section class="panel fp-paid" aria-labelledby="fp-paid-heading"><h3 class="fp-panel-title" id="fp-paid-heading">${t('resultPaidHeading')}</h3>
    <p class="fp-summary-sub">${t('resultPaidSub',{n:verified,total:m.fuel?.materials.length??9})}</p>
    ${r.cards.length?`<div class="fp-paid-grid">${r.cards.map(card).join('')}</div>`:`<p class="fp-validation">${reason}</p>`}
    <dl class="fp-paid-totals"><div data-paid-total="materials"><dt>${t('resultMaterialsTotal')}</dt><dd>${fig(r.materials)}</dd></div><div data-paid-total="install"><dt>${t('resultInstallTotal')}</dt><dd>${fig(r.install)}${retry}</dd></div><div data-paid-total="transport"><dt>${t('resultTransportTotal')}</dt><dd>${fig(e.shipping)}</dd></div></dl></section>
  </div>`;
 }

 // ---------- Step by step (FB-CHECKLIST-01, brief §6/§13; PASOS-HIELO-01/PASOS-FALTA-01): six steps, a recommended option per step and your own prices. ----------
 // Only PRODUCTION_CHECKLIST_KEY is read or written here; confirm, copied, editing and draft stay in memory (checkUi).
 // The key holds one plan per Fuel Block: check is always the plan of state.fuel, read from storage.
 // checkRaw is the last stored text this tab knows; after a refused write it is the copy kept in memory.
 let check=checklistDefaults(),checkRaw=null,checkFuel=null,checkSaved=true;
 const checkUi={confirm:false,editing:null,open:new Set()};
 const checkStored=()=>{try{return localStorage.getItem(PRODUCTION_CHECKLIST_KEY);}catch(e){}};
 function syncCheck(){
  const stored=checkSaved?checkStored():undefined;if(stored!==undefined)checkRaw=stored;
  // Another recipe: its own plan, with nothing half-edited carried over.
  if(checkFuel!==state.fuel){checkUi.confirm=false;checkUi.editing=null;checkUi.open.clear();}
  check=readProductionChecklist(checkRaw,state.fuel);checkFuel=state.fuel;
 }
 // Every change is applied to the plan as stored now (another tab may have changed it), never to the copy on screen.
 // op(plan) returns the next plan or null (reset); while it runs, check is that stored plan so checkModel sees it.
 function checkApply(op){
  syncCheck();
  const out=checklistApply(checkRaw,state.fuel,plan=>{check=plan;return op(plan);});
  checkRaw=out.text;check=out.state;
  try{if(out.text==null)localStorage.removeItem(PRODUCTION_CHECKLIST_KEY);else localStorage.setItem(PRODUCTION_CHECKLIST_KEY,out.text);checkSaved=true;}catch(e){checkSaved=false;}
 }
 const CHECK_PI=[9848,44,3689,9832,3683],CHECK_HW=16272,CHECK_SR=16275,CHECK_LO=16273,CHECK_HELIUM=16274;
 const CHECK_OPTION_KEYS={contract:'checkOptContract',order:'checkOptOrder',instant:'checkOptInstant',local:'checkOptLocal'};
 const CHECK_STEP_KEYS={pi:['stepsPiTitle','stepsPiDesc'],ice:['stepsIceTitle','stepsIceDesc'],haul:['stepsHaulTitle'],stock:['stepsStockTitle','stepsStockDesc'],jobs:['stepsJobsTitle'],sell:['stepsSellTitle']};
 // Settings › General › Production: ice reprocessing % and courier per m³. An invalid value uses the default.
 const settingNumber=(id,fallback,ok)=>{const v=parseFloat(document.getElementById(id)?.value);return Number.isFinite(v)&&ok(v)?v:fallback;};
 const icePct=()=>settingNumber('prodIcePct',90.6,v=>v>0&&v<=100),courierM3=()=>settingNumber('prodCourierM3',150,v=>v>=0);
 // «25.69 B»: short amounts on the option cards; the full figure appears with your own price.
 const shortIsk=n=>{if(!Number.isFinite(n))return '—';const a=Math.abs(Math.round(n));
  for(const [base,unit] of [[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'K']])if(a>=base)return (n<0?'−':'')+num(a/base,2)+' '+unit;
  return (n<0?'−':'')+num(a)+' ISK';};
 const fullIsk=n=>Number.isFinite(n)?(n<0?'−':'')+num(Math.abs(Math.round(n)))+' ISK':'—';
 const optionLabel=(step,key)=>key==='make'?t(step==='pi'?'checkOptMakePi':'checkOptMakeIce'):t(CHECK_OPTION_KEYS[key],{system:systemName});
 const blueprintPrice=fuel=>{const q=S.api[(fuel.name+' Blueprint').toLowerCase()];return check.custom.bp??(q?.topSell>0?Math.round(q.topSell):null);};
 function checkModel(m){
  if(checkFuel!==state.fuel)syncCheck();
  const est=calculateManufacturing(),fuel=fuels.find(f=>f.id===state.fuel),r=resultModel(m);
  const valid=costReady(est)&&costReady(m);
  const unit=id=>fuel.materials.find(x=>x.id===id);
  // Partial ESI inventory: a shortage of a material whose stock is unresolved is not known yet (qty null), as in Materials.
  const row=id=>{const found=est.rows.find(x=>x.id===id),unsure=valid&&found?.missing>0&&stockUncertain(id);
   return {id,name:unit(id).name,qty:unsure?null:valid&&Number.isSafeInteger(found?.missing)?found.missing:0,volume:unit(id).volume};};
  const quotes=Object.fromEntries(est.rows.map(x=>[x.id,{topBuy:x.buy,topSell:x.sell}]));
  const isotope=fuel.materials.find(x=>/Isotopes$/.test(x.name)).id,helium=isotope===CHECK_HELIUM,pct=icePct(),rate=resultInJita()?0:courierM3();
  const options=(id,rows,make)=>CHECKLIST_OPTIONS.map(key=>{
   const o=checklistOptionCost({option:key,rows,quotes,broker:C.broker,courierM3:rate,custom:check.custom[id]?.[key]});
   return key==='make'&&!make?{...o,available:false,total:null}:o;
  });
  // PASOS-HIELO-01: Liquid Ozone is the fourth row of the ice step (same reprocessing, same trip).
  const pi=CHECK_PI.map(row),ice=[isotope,CHECK_HW,CHECK_SR,CHECK_LO].map(row);
  const mine=helium?iceMiningPlan({isotope:ice[0].qty,heavyWater:ice[1].qty,strontium:ice[2].qty,ozone:ice[3].qty},pct):null;
  const steps=[{id:'pi',rows:pi,options:options('pi',pi,true)},{id:'ice',rows:ice,options:options('ice',ice,!!mine)}];
  // base = revenue − installation − block transport, with Result's own place and price; the checklist pays its own courier.
  const base=valid?resultEarnings({materials:0,install:r.install,inbound:0,outbound:state.outbound,where:r.where,price:r.blockPrice,blocks:m.blocks,rateJita:rateJita(),seconds:m.seconds}).profit:null;
  const bpPrice=blueprintPrice(fuel),bp=check.includeBp?bpPrice:0;
  const rec=checklistRecommend({steps,mode:check.mode,done:check.done,over:check.over,base,bp});
  // PASOS-FALTA-01: covered steps are derived from Materials' own «missing» (never stored). Without a valid plan
  // every row reads 0, so nothing is derived then.
  const derived=valid?checklistDerived({steps,chosen:rec.chosen,done:check.done}):[];
  return {valid,fuel,r,steps,rec,base,bpPrice,mine,pct,rate,helium,derived,progress:checklistProgress(check,derived),seconds:timeReady(m)?m.seconds:null,
   verified:r.cards.filter(c=>c.verified).length,checked:r.cards.length};
 }
 const priceKey=(step,key)=>`${step}:${key}`;
 // The price is a sibling of the pick button, never inside it: an input inside a button does not take clicks.
 function priceSlot(step,key,text,editable){
  const id=priceKey(step,key),editing=checkUi.editing&&priceKey(checkUi.editing.step,checkUi.editing.key)===id;
  if(editing){const value=step==='bp'?check.custom.bp:check.custom[step]?.[key];
   return `<input class="fp-opt-input" data-check-input="${id}" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" aria-label="${t('checkYourPrice')} · ${escape(step==='bp'?t('stepsBpTitle'):optionLabel(step,key))}" value="${Number.isFinite(value)?num(value):escape(checkUi.editing.start??'')}">`;}
  return `<span class="fp-opt-price"${editable?` tabindex="0" data-check-price="${id}" title="${t('checkPriceHint')}"`:''}>${text}</span>`;
 }
 function optionCard(c,step,o,readonly=false){
  const {rec}=c,recommended=!readonly&&rec.recommended[step.id]===o.key,chosen=(readonly?check.done[step.id]:rec.chosen[step.id])===o.key,own=chosen&&!recommended&&Object.hasOwn(check.over,step.id);
  const editable=o.key!=='make'&&!readonly,noIce=o.key==='make'&&step.id==='ice'&&!c.helium;
  const pickable=o.available&&!readonly,tag=readonly?chosen?t('checkDoneChoice'):'':recommended?t('checkRecommended'):own?t('checkChosen'):o.custom?t('checkYourPriceTag'):'';
  const caption=noIce?t('checkNoIce'):o.key==='make'?t(step.id==='pi'?'checkCapMakePi':'checkCapMakeIce'):
   o.custom?(o.courier>0?t('checkCapCustomCourier',{amount:shortIsk(o.courier)}):t('checkCapCustom')):
   o.key==='local'?t('checkCapLocal'):!o.available?t('checkCapNoPrice'):o.key==='contract'?t('checkCapContract'):t('checkCapCourier',{amount:shortIsk(o.courier)});
  const text=!o.available?'—':o.custom?fullIsk(o.price):shortIsk(o.total);
  return `<div class="fp-opt" data-opt="${o.key}"${o.available?'':' data-off'}${recommended?' data-recommended':''}${chosen?' data-chosen':''}${o.custom?' data-custom':''}>
   <p class="fp-opt-tag">${tag}</p>
   <button type="button" class="fp-opt-pick" data-check-pick="${priceKey(step.id,o.key)}" aria-pressed="${chosen}" ${pickable?'':'disabled'}>${escape(optionLabel(step.id,o.key))}</button>
   ${priceSlot(step.id,o.key,text,editable)}
   <p class="fp-opt-cap">${caption}</p>${!readonly&&o.custom&&tag!==t('checkYourPriceTag')?`<p class="fp-opt-tag fp-opt-tag-low">${t('checkYourPriceTag')}</p>`:''}
  </div>`;
 }
 const mineQty=n=>`<button type="button" class="fp-mine-qty" data-copy-digits="${n}">${num(n)}</button>`;
 function stationLink(){
  const name=document.getElementById('refName')?.value.trim();
  return `<a href="#" class="fp-link" data-check-settings="refName">${name?escape(name):t('checkStationEmpty')}</a>`;
 }
 // «QUÉ HACER» for the option shown as chosen in the current step: one sentence, no times.
 function whatToDo(c,step,key){
  const rows=step.rows.filter(x=>x.qty>0),place=escape(systemName),pct=`<b>${cleanDecimal(c.pct,2)}%</b>`;
  const and=names=>names.length>1?names.slice(0,-1).join(', ')+' '+t('checkAnd')+' '+names.at(-1):names[0]??'';
  if(!key||(step.id==='ice'&&key==='make'&&!c.mine))return t('checkNoOption');
  if(key==='contract')return t('checkDoContract',{system:place});
  if(key==='order')return t('checkDoOrder',{system:place});
  if(key==='instant')return t('checkDoInstant',{system:place});
  if(key==='local')return t('checkDoLocal',{system:place});
  if(step.id==='pi'){
   return t('checkDoPi',{list:and(rows.map(x=>escape(x.name))),link:`<a class="fp-link fp-soon-link" aria-disabled="true">${t('checkPiLink')}</a>`,soon:`<span class="fp-soon">${t('checkSoon')}</span>`});
  }
  // Ice step mined: Clear Icicle for the isotopes, Krystallos for whatever is still short, the left-over ozone as a gift.
  const p=c.mine,[iso,hw,sr,lo]=step.rows,parts=[];
  if(p.icicle>0)parts.push(t('checkDoIce',{n:mineQty(p.icicle),pct,station:stationLink(),he:num(iso.qty),isotope:escape(iso.name),hw:num(p.heavyWater),lo:num(p.liquidOzone)}));
  if(p.krystallos>0){
   const list=and([[p.strontiumShort,sr],[p.heavyWaterShort,hw],[p.ozoneShort,lo]].filter(([n])=>n>0).map(([n,x])=>`${num(n)} ${escape(x.name)}`));
   parts.push(t(p.icicle>0?'checkDoKry':'checkDoKryOnly',{list,m:mineQty(p.krystallos),pct,station:stationLink()}));
  }
  if(p.ozoneGift>0)parts.push(t('checkDoIceGift',{lo:num(p.ozoneGift)}));
  return parts.join(' ');
 }
 function haulFigures(c){
  let volume=0,courier=0;
  for(const step of c.steps){
   const key=c.rec.chosen[step.id];if(key!=='order'&&key!=='instant')continue;
   const o=step.options.find(x=>x.key===key);
   volume+=step.rows.reduce((sum,x)=>sum+x.qty*x.volume,0);courier+=o?.courier??0;
  }
  return {volume,courier};
 }
 // A derived «have» step opened for consulting: what your inventory already covers, nothing to choose or mark.
 const haveBody=id=>`<div class="fp-step-body" id="fp-step-body-${id}" data-readonly><p class="fp-what">${id==='haul'?t('stepsHaulNone',{system:escape(systemName)}):t('checkHaveAll')}</p><p class="fp-note">${t('checkReadOnlyHave')}</p></div>`;
 // readonly: a done step opened for consulting. It shows the saved choice (check.done) and the current plan data, nothing editable.
 function stepBody(c,id,current,readonly=false){
  const step=c.steps.find(s=>s.id===id),attrs=readonly?` id="fp-step-body-${id}" data-readonly`:'',note=readonly?`<p class="fp-note">${t('checkReadOnly')}</p>`:'';
  if(step){
   const rows=step.rows.filter(x=>x.qty>0),key=readonly?check.done[id]:c.rec.chosen[id];
   if(!current&&!readonly)return '';
   if(step.rows.some(x=>x.qty==null))return `<div class="fp-step-body"${attrs}><p class="fp-what" data-check-pending>${t('checkStockPending')}</p>
    ${readonly?'':`<button type="button" class="ghost small fp-step-esi" data-tab="materials">${t('stepsStockEsi')}</button>`}${note}</div>`;
   if(!rows.length)return `<div class="fp-step-body"${attrs}><p class="fp-what">${t('checkHaveAll')}</p>${note}</div>`;
   const chips=rows.map(x=>`<button type="button" class="fp-chip" data-chip="${x.id}" data-copy-text="${escape(x.name+' '+x.qty)}">${escape(x.name)} · ${num(x.qty)}</button>`).join('')+
    `<button type="button" class="fp-chip fp-chip-all" data-chip="all" data-copy-text="${escape(rows.map(x=>x.name+' '+x.qty).join('\n'))}">${t('checkCopyAll')}</button>`;
   return `<div class="fp-step-body"${attrs}><div class="fp-chips">${chips}</div>
    <div class="fp-what"><p class="fp-k">${t('checkWhatToDo')}</p><p>${whatToDo(c,step,key)}</p></div>
    <div class="fp-opts">${step.options.map(o=>optionCard(c,step,o,readonly)).join('')}</div>
    ${readonly?note:`<p class="fp-note">${t('checkPriceNote')}</p>`}</div>`;
  }
  return readonly?`<div class="fp-step-body"${attrs}><p class="fp-step-desc">${stepText(c,id)}</p>${note}</div>`:'';
 }
 function stepText(c,id){
  const place=escape(systemName);
  if(id==='haul'){const h=haulFigures(c);return h.courier>0||h.volume>0?t('stepsHaulDesc',{m3:num(h.volume,0),system:place,amount:fullIsk(h.courier)}):t('stepsHaulNone',{system:place});}
  if(id==='stock')return t('stepsStockDesc',{n:c.verified,total:c.checked});
  if(id==='jobs'){const g=groups();return t('stepsJobsDesc',{split:state.chars.map((c,i)=>t('stepsJobsItem',{name:escape(charName(c,i)),jobs:num(g[i].jobs),runs:num(g[i].runs)})).join(' · ')});}
  if(id==='sell'){const where=c.r.where==='jita'?'Jita':place;return t('stepsSellDesc',{duration:c.seconds!=null?formatDuration(c.seconds):'—',place:where,price:c.r.price==='mine'?t('resultMyPrice'):c.r.price==='system'?place:'Jita'});}
  return t(CHECK_STEP_KEYS[id][1]);
 }
 function renderStep(c,id,index){
  const status=c.progress.status[id],done=status==='done',have=status==='have',current=status==='current',openable=done||have;
  const last=CHECKLIST_STEPS.filter(s=>Object.hasOwn(check.done,s)).at(-1)===id,buy=CHECKLIST_BUY_STEPS.includes(id);
  const titleKey=CHECK_STEP_KEYS[id][0];
  const title=t(titleKey,{system:escape(systemName),n:num(state.jobs)});
  const step=c.steps.find(s=>s.id===id),open=openable&&checkUi.open.has(id);
  const picked=key=>{const o=step&&step.options.find(x=>x.key===key);return key?`${escape(optionLabel(id,key))} · ${o?.available?shortIsk(o.total):'—'}`:'—';};
  const nothing=step&&!step.rows.some(x=>x.qty==null||x.qty>0);
  let line='';
  if(done&&buy)line=`<p class="fp-step-pick">${t('checkPicked',{choice:nothing?t('checkHaveAll'):picked(check.done[id])})}</p>`;
  else if(current&&buy&&!nothing)line=`<p class="fp-step-pick">${t('checkNow',{choice:picked(c.rec.chosen[id])})}</p>`;
  const desc=openable?'':`<p class="fp-step-desc">${stepText(c,id)}</p>`;
  const extra=current&&id==='stock'?`<button type="button" class="ghost small fp-step-esi" data-tab="materials">${t('stepsStockEsi')}</button>`:'';
  const action=done?(last?`<button type="button" class="ghost" data-check-undo="${id}">${t('checkUndo')}</button>`:''):have?'':
   current?`<button type="button" class="fp-step-done" data-check-done="${id}" ${buy&&!c.rec.chosen[id]&&!nothing?'disabled':''}>${t(buy?'checkGotIt':'checkDone')}</button>`:
   `<button type="button" class="ghost" disabled>${t('checkLocked')}</button>`;
  return `<li class="fp-step" data-step="${id}" data-state="${status}">
   <span class="fp-step-n" aria-hidden="true">${openable?'✔':index+1}</span>
   <div class="fp-step-head"><p class="fp-step-tag">${t(done?'checkTagDone':have?id==='haul'?'checkTagSkip':'checkTagHave':current?'checkTagCurrent':'checkTagLocked')}</p><h4>${openable?`<button type="button" class="fp-step-toggle" data-check-open="${id}" aria-expanded="${open}" aria-controls="fp-step-body-${id}">${title}<span class="fp-step-chevron" aria-hidden="true"></span></button>`:title}</h4>${desc}${line}${extra}</div>
   <div class="fp-step-action">${action}</div>
   ${have?open?haveBody(id):'':done?open?stepBody(c,id,false,true):'':stepBody(c,id,current)}
  </li>`;
 }
 function renderSteps(m){
  const c=checkModel(m),{count,next}=c.progress,n=CHECKLIST_STEPS.length,k=next?CHECKLIST_STEPS.indexOf(next)+1:n;
  // A step that is no longer done or derived cannot stay open.
  for(const id of [...checkUi.open])if(!['done','have'].includes(c.progress.status[id]))checkUi.open.delete(id);
  const seg=(value,label)=>`<button type="button" data-check-mode="${value}" aria-pressed="${check.mode===value}">${label}</button>`;
  const reset=checkUi.confirm?`<span class="fp-steps-confirm" role="group" aria-label="${t('checkResetAsk')}">${t('checkResetAsk')} <button type="button" data-check-reset-yes>${t('checkResetYes')}</button> <button type="button" class="ghost" data-check-reset-no>${t('checkResetNo')}</button></span>`:
   `<button type="button" class="ghost" data-check-reset>${t('checkReset')}</button>`;
  const bpText=c.bpPrice==null&&!checkUi.editing?'—':shortIsk(c.bpPrice);
  const rec=c.rec,neg=rec.profit!=null&&rec.profit<0;
  const banner=rec.loss?['loss',t('checkBannerLoss',{amount:fullIsk(Math.abs(rec.profit))})]:
   rec.cost==null||rec.profit==null&&check.mode==='fast'?['pending',t(c.base==null?'checkBannerNoBase':'checkBannerPending')]:
   rec.extra>0?['own',t('checkBannerMore',{amount:fullIsk(rec.extra)})]:rec.extra<0?['own',t('checkBannerLess',{amount:fullIsk(-rec.extra)})]:
   ['ok',t(check.mode==='fast'?'checkBannerFast':'checkBannerProfit')];
  const fig=(n,cls='')=>`<strong class="fp-steps-fig${cls}">${Number.isFinite(n)?`${n<0?'−':''}${num(Math.abs(Math.round(n)))}<small>ISK</small>`:'—'}</strong>`;
  return `<section role="tabpanel" id="fp-steps" aria-labelledby="fp-tab-steps" ${state.tab!=='steps'?'hidden':''}><section class="panel fp-steps">
   <div class="fp-steps-top"><span class="fp-steps-saved" role="status">${checkSaved?t('checkSaved'):''}</span>${reset}</div>
   <h3 class="fp-panel-title fp-steps-title">${t('stepsHeading')}</h3><p class="fp-steps-sub">${t('stepsSub')}</p>
   <div class="fp-steps-progress"><span class="fp-steps-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${count}" aria-label="${t('stepsProgress',{k,n})}"><span style="width:${(count/n*100).toFixed(2)}%"></span></span><span>${t(next?'stepsProgress':'stepsAllDone',{k,n})}</span></div>
   <section class="fp-steps-sum" aria-labelledby="fp-steps-sum"><p class="fp-k" id="fp-steps-sum">${t('stepsSumHeading')}</p>
    <dl class="fp-steps-sum-row"><div data-check-sum="cost"><dt>${t('stepsSumCost')}</dt><dd>${fig(rec.cost)}</dd><dd class="fp-note">${t('stepsSumCostNote')}</dd></div>
     <div data-check-sum="time"><dt>${t('stepsSumTime')}</dt><dd><strong class="fp-steps-fig fp-blue">${c.seconds!=null?formatDuration(c.seconds):'—'}</strong></dd><dd class="fp-note">${t('stepsSumTimeNote')}</dd></div>
     <div data-check-sum="profit"><dt>${t('stepsSumProfit')}</dt><dd>${fig(rec.profit,neg?' fp-neg':' fp-blue')}</dd><dd class="fp-note">${t('stepsSumProfitNote')}</dd></div></dl>
    <div class="fp-steps-banner" data-tone="${banner[0]}" role="status">${banner[1]}</div></section>
   <p class="fp-note fp-steps-foot">${t('stepsFoot',{rate:num(courierM3())})}</p>
   <div class="fp-steps-controls">
    <div class="fp-steps-box"><p class="fp-k" id="fp-steps-mode">${t('stepsModeHeading')}</p><div class="fp-seg" role="group" aria-labelledby="fp-steps-mode">${seg('profit',t('stepsModeProfit'))}${seg('fast',t('stepsModeFast'))}</div><p class="fp-note">${t(check.mode==='fast'?'stepsModeFastHelp':'stepsModeProfitHelp')}</p></div>
    <div class="fp-steps-box"><p class="fp-k">${t('stepsBpTitle')}</p><label class="fp-steps-bp"><input type="checkbox" data-check-bp ${check.includeBp?'checked':''}>${t('stepsBpInclude')}</label>
     <p class="fp-note">${t('stepsBpHelp',{price:priceSlot('bp','bp',bpText,true)})}</p></div>
   </div>
   ${c.valid?`<ol class="fp-steps-list">${CHECKLIST_STEPS.map((id,i)=>renderStep(c,id,i)).join('')}</ol>`:`<p class="fp-validation">${m.pending?pendingText(m):t('validation')}</p>`}
  </section></section>`;
 }

 const root=document.getElementById('production');root.setAttribute('aria-label','Fuel Blocks');
 // Checked <=> the draft is the saved production system. Needs authorized assets to choose anything else.
 const produceHereBox=()=>{
  const saved=productionPreference()!=='',checked=saved&&(siteDraft.system==null||siteDraft.system===state.systemId);
  return `<label class="fp-produce-here mm-form-solo"><input type="checkbox" data-produce-here ${checked?'checked':''} ${!importAuth()?.identity()?.assets||importBusy?'disabled':''}><span>${t('produceHere')}</span></label>`;
 };
 const catalogLine=()=>{
  const text=!importAuth()?.identity()?.assets?'':importBusy&&!catalog?t('loading'):importError==='inventoryFailed'?t('inventoryFailed'):'';
  return text?`<p class="fp-note fp-wide fp-site-status" role="status">${escape(text)}</p>`:'';
 };
 // ISK drafts whose change Chrome fired while being detached by a repaint: they are confirmed when the field is left.
 let repainting=false;const iskDrafts=new WeakSet();
 const focusTargets=['[data-import-system]','[data-import-station]','[data-site-system]','[data-site-station]','[data-produce-here]','[data-production-system]','[data-production-refresh]','[data-import-fetch]','#fp-industry-profile>summary','.fp-security-output'];
 // ---------- Local job timer (FB-JOBS-01). Only PRODUCTION_JOBS_KEY is read or written; no ESI. ----------
 // unsaved/closedId remember what the browser refused to persist, so a failed write never loses the view.
 const jobs={batch:null,unreadable:false,unsaved:null,closedId:null,replaced:null,note:'',timer:0,finished:false};
 // The real stored value (undefined when it cannot be read) decides writes; jobsSource() only builds the view.
 const jobsStored=()=>{try{return localStorage.getItem(PRODUCTION_JOBS_KEY);}catch(e){}};
 function adoptJobs(batch){if(batch)jobs.finished=false;jobs.batch=batch;}
 function syncJobs(){
  const read=readJobsBatch(jobsSource(jobsStored(),jobs)),next=read.batch??null;
  if(next?.id!==jobs.batch?.id){jobs.unsaved=null;jobs.note='';}
  adoptJobs(next);jobs.unreadable=!!read.unreadable;
 }
 function commitJobs(op){
  const shown=op.expect??jobs.batch?.id??null,stored=jobsStored(),readable=stored!==undefined;
  // Starting looks at storage itself, so a batch this tab failed to delete is adopted, never written over.
  const source=op.start&&readable?stored:jobsSource(stored,jobs),{next,outcome}=mutateJobsBatch(source,shown,op);
  // Another tab got there first: write nothing and show what is stored.
  if(outcome!=='ok'){if(outcome==='adopted')jobs.closedId=null;jobs.unsaved=null;syncJobs();jobs.note='jobsChanged';return;}
  jobs.unreadable=false;jobs.note='';
  if(op.start)jobs.replaced=op.replace??null;
  const storedId=readJobsBatch(stored??null).batch?.id;
  if(next){
   // Write only over nothing, this same batch or the exact value the user agreed to replace. Otherwise stay in memory.
   let saved=false;
   if(readable&&(stored===null||stored===jobs.replaced||storedId===next.id))
    try{localStorage.setItem(PRODUCTION_JOBS_KEY,JSON.stringify(next));saved=true;}catch(e){}
   if(saved){jobs.unsaved=null;jobs.closedId=null;jobs.replaced=null;}
   else{jobs.unsaved=op.start||jobs.unsaved==='new'?'new':'changed';jobs.note='jobsSaveFail';}
  }else if(!readable&&jobs.unsaved!=='new'){jobs.closedId=shown;jobs.note='jobsClearFail';}
  else if(storedId===shown){
   try{localStorage.removeItem(PRODUCTION_JOBS_KEY);jobs.closedId=null;}
   catch(e){jobs.closedId=shown;jobs.note='jobsClearFail';}
  // A batch that never reached storage has nothing to delete (and must not delete what it could not replace).
  }else if(jobs.closedId)jobs.note='jobsClearFail';
  if(!next)jobs.unsaved=null;
  adoptJobs(next);
  if(!next)syncJobs();
 }
 // What other tabs stored while a dialog was open is only readable from the next task on.
 function commitAfterDialog(op){
  const next=new MessageChannel();
  next.port1.onmessage=()=>{next.port1.close();commitJobs(op);paintJobs();};
  next.port2.postMessage(null);
 }
 function startJobs(){
  const estimate=calculate();
  jobs.note='';
  if(!estimate.valid||estimate.pending)return;
  // IND-06: the batch never starts above the free slots of a linked character. A new link resolution and a fresh read of the
  // views, summed per id (two rows of one character add up); unknown slots neither warn nor block.
  const linked=linkRows();
  if(Industry.overLimit(state.chars.map((c,i)=>({id:linked[i]?.id??null,jobs:c.jobs,free:linked[i]?.slots?.manufacturing.free??null}))).size){
   jobs.note='indOver';setTab('plan');root.querySelector('[data-over] input')?.focus();return;
  }
  const stored=jobsStored(),replace=stored!==undefined&&readJobsBatch(stored).unreadable?stored:null;
  if(replace!==null&&!confirm(t('jobsReplaceConfirm')))return;
  const now=Date.now(),id=crypto.randomUUID?.()??now+'-'+Math.random(),g=groups();
  // The v:2 snapshot as before: the jobs per character, Main's runs, and the slowest character's job as the length of all.
  const op={start:jobsBatchFrom({runs:g[0].runs,jobs:estimate.jobs,split:g.map(x=>x.jobs)},estimate,estimate.fuel,now,id),replace};
  if(replace===null)commitJobs(op);else commitAfterDialog(op);
 }
 function closeJobs(){
  const op={close:true,expect:jobs.batch.id};
  if(!jobsView(jobs.batch,Date.now()).hasPending)commitJobs(op);
  else if(confirm(t('jobsCloseConfirm')))commitAfterDialog(op);
 }
 // FB-PLAN-03: the timer is one aggregated strip (FB-JOBS-02: in Result, under the figures with TIEMPO TOTAL): progress, time left and one
 // Start ↔ Stop button. The stored batch (v:1/v:2) is unchanged; a batch with nothing pending closes by itself («Listo ✔»).
 const jobsPanel=()=>`<div class="fp-jobs no-tr" role="group" aria-label="${t('batchRunning')}">
   <div class="fp-jobs-head"><p class="fp-jobs-summary" data-jobs-summary></p><button type="button" class="ghost small" data-jobs-head></button><span class="fp-jobs-track" aria-hidden="true" hidden><span></span></span></div>
   <p class="fp-jobs-status" role="status"></p></div>`;
 // The strip of a started batch; tickJobs() moves it every second.
 function paintBatchStrip(box){
  const summary=box.querySelector('[data-jobs-summary]'),track=box.querySelector('.fp-jobs-track');
  const p=jobs.batch&&jobsBatchProgress(jobs.batch,Date.now());
  // FB-JOBS-02: a repeated batch also says which of its N batches is running.
  const lot=p&&jobsLot(jobs.batch,Date.now()),which=lot&&lot.n>1?escape(t('batchLot',{k:num(lot.k),n:num(lot.n)}))+' · ':'';
  const text=p?`<b>${t('batchRunning')}</b> · ${which}${escape(t('batchProgress',{done:num(p.done),total:num(p.total),left:formatDuration(p.left)}))}`:jobs.finished?`<b>${t('batchDone')}</b>`:'';
  if(summary.innerHTML!==text)summary.innerHTML=text;
  summary.dataset.state=p?'running':jobs.finished?'done':'idle';
  track.hidden=!p;
  track.firstElementChild.style.width=(p&&p.total?p.done/p.total*100:0).toFixed(2)+'%';
 }
 function paintJobs(estimate){
  const box=root.querySelector('.fp-jobs');
  if(!box)return;
  const focused=document.activeElement?.matches?.('[data-jobs-head]');
  // Everything ready (or cancelled in an older version): the batch closes by itself and says so.
  if(jobs.batch&&!jobsView(jobs.batch,Date.now()).hasPending){commitJobs({close:true,expect:jobs.batch.id});if(!jobs.batch)jobs.finished=true;}
  const running=!!jobs.batch,m=running?null:estimate??calculate();
  paintBatchStrip(box);
  const head=box.querySelector('[data-jobs-head]');
  head.textContent=t(running?'jobsStop':'jobsStart');
  head.toggleAttribute('data-jobs-close',running);head.toggleAttribute('data-jobs-start',!running);
  head.disabled=!running&&!(m.valid&&!m.pending);
  const status=[jobs.note&&t(jobs.note),jobs.unreadable&&!running&&t('jobsUnreadable')].filter(Boolean).join(' ');
  const note=box.querySelector('.fp-jobs-status');if(note.textContent!==status)note.textContent=status;
  if(focused&&!head.disabled)head.focus({preventScroll:true});
  scheduleJobs();
 }
 // The tick only runs while the strip is on screen and some job is still queued or running.
 const jobsVisible=()=>!root.hidden&&state.tab==='result'&&document.visibilityState!=='hidden';
 function stopJobsTimer(){clearInterval(jobs.timer);jobs.timer=0;}
 function scheduleJobs(){
  if(!jobsVisible()||!jobs.batch||!jobsView(jobs.batch,Date.now()).hasPending)stopJobsTimer();
  else if(!jobs.timer)jobs.timer=setInterval(tickJobs,1000);
 }
 function tickJobs(){
  if(!jobsVisible()||!jobs.batch){stopJobsTimer();return;}
  if(!jobsView(jobs.batch,Date.now()).hasPending){paintJobs();return;}
  const box=root.querySelector('.fp-jobs');
  if(box)paintBatchStrip(box);
 }
 function refreshJobs(){syncJobs();paintJobs();}
 window.addEventListener('storage',e=>{if(e.key===null||e.key===PRODUCTION_JOBS_KEY)refreshJobs();});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')stopJobsTimer();else if(!root.hidden)refreshJobs();});
 root.addEventListener('click',e=>{
  const button=e.target.closest('.fp-jobs [data-jobs-head]');
  if(!button||button.disabled)return;
  if(button.hasAttribute('data-jobs-start'))startJobs();
  else if(button.hasAttribute('data-jobs-close'))closeJobs();
  paintJobs();
 });
 syncJobs();
 // ---------- Industria tab (IND-01/03/05): one card per record of Accounts, read only. ----------
 // REVISION-1-1 P1: each «Dar Permiso» carries the read it is for (kind); the card of a record Sin Acceso has none.
 const grantButton=(id,kind='')=>`<button type="button" class="ghost small fp-ind-btn" data-ind-grant="${id}" data-ind-kind="${kind}">${t('indGrant')}</button>`;
 const retryButton=id=>`<button type="button" class="ghost small fp-ind-btn" data-ind-retry="${id}">${t('indRetry')}</button>`;
 // What a card shows for a read that is not ok: «Dar Permiso» (no scope), «Sin Datos» + «Reintentar» (error) or a dash (pending).
 function indMissing(id,kind,statuses){
  if(statuses.includes('denied'))return grantButton(id,kind);
  if(statuses.includes('error'))return `<span class="fp-ind-nodata">${t('indNoData')}</span>${retryButton(id)}`;
  return '<span class="fp-ind-busy" aria-busy="true">—</span>';
 }
 function indJobRow(job,now){
  const kind=[1,3,4,5,8,9,11].includes(job.activity)?t('indActivity.'+job.activity):'—',name=industryApi().nameOf(job.type);
  const done=job.status==='ready'||job.end<=now,end=done?t('indReady'):t('indEnds')+' '+formatDuration((job.end-now)/1000);
  return `<li class="fp-ind-job" data-activity="${job.activity}">${typeIconHtml(job.type)}<span class="fp-ind-jname" title="${escape(name??'')}">${name?escape(name):'—'}</span>`+
   `<span class="fp-ind-jkind">${escape(kind)}</span><span class="fp-ind-jruns">×${num(job.runs)}</span><span class="fp-ind-jend">${escape(end)}</span></li>`;
 }
 function indCard(v,now){
  const head=`<header class="fp-ind-head"><span class="fp-ind-face"><img src="https://images.evetech.net/characters/${v.id}/portrait?size=64" alt="" width="32" height="32" referrerpolicy="no-referrer" onerror="this.hidden=true"></span><h4 class="fp-ind-name" title="${escape(v.name)}">${escape(v.name)}</h4></header>`;
  if(v.access==='noAccess')return `<article class="fp-ind-card" data-ind-card="${v.id}" data-access="none">${head}<div class="fp-ind-body">${grantButton(v.id)}</div></article>`;
  const loading=['skills','implants','jobs'].some(k=>['loading','none'].includes(v[k].status));
  let slots;
  if(v.slots){
   const m=v.slots.manufacturing,r=v.slots.research,text=t('indSlotsFree',{free:num(m.free),max:num(m.max)});
   slots=`<div class="fp-ind-gauge" role="img" aria-label="${escape(text)}"><span class="fp-ind-fill" style="width:calc(${m.free}/${m.max}*100%)"></span><span class="fp-ind-gtext">${escape(text)}</span></div>`+
    `<p class="fp-ind-research">${escape(t('indResearch',{free:num(r.free),max:num(r.max)}))}</p>`;
  }else slots=v.skills.status!=='ok'?indMissing(v.id,'skills',[v.skills.status]):'<span class="fp-ind-busy" aria-busy="true">—</span>'; // jobs say their own state below
  const implant=v.implants.status==='ok'?`<span class="fp-ind-implant">${escape(v.implant?Industry.implantLabel(v.implant):t('indNoImplant'))}</span>`:indMissing(v.id,'implants',[v.implants.status]);
  const list=v.jobs.status==='ok'?(v.list.length?`<ul class="fp-ind-jobs">${[...v.list].sort((a,b)=>a.end-b.end).map(j=>indJobRow(j,now)).join('')}</ul>`:`<p class="fp-ind-none">${t('indNoJobs')}</p>`):indMissing(v.id,'jobs',[v.jobs.status]);
  return `<article class="fp-ind-card" data-ind-card="${v.id}" aria-busy="${loading}">${head}<div class="fp-ind-body"><div class="fp-ind-slots">${slots}</div><div class="fp-ind-row">${implant}</div>${list}</div></article>`;
 }
 function renderIndustry(){
  const api=industryApi(),cards=api?api.chars().map(c=>api.view(c.id)).filter(Boolean):[],now=Date.now();
  const body=cards.length?`<div class="fp-ind-grid">${cards.map(v=>indCard(v,now)).join('')}</div>`:
   `<div class="fp-ind-empty"><p>${t('indNoChars')}</p><button type="button" class="ghost" data-ind-add>${t('indAddChar')}</button></div>`;
  return `<section role="tabpanel" id="fp-industry" aria-labelledby="fp-tab-industry" ${state.tab!=='industry'?'hidden':''}><section class="panel fp-ind"><header class="fp-section-head"><h3 class="fp-panel-title">${t('indChars')}</h3></header>${body}</section></section>`;
 }

 function render(){
  renderLater=false;
  lang=S.lang==='en'?'en':'es';
  setChars(state.chars);
  // Read the native disclosure before replacing its DOM; user choice wins.
  const profileOpen=!!root.querySelector('#fp-industry-profile')?.open;
  const active=root.contains(document.activeElement)?document.activeElement:null;
  // FB-PLAN-03: the character controls (name, «Igual», ✕, + Add) get the focus back on the same character.
  const charFocus=active?.matches('[data-char-name],[data-char-same],[data-char-implant],[data-char-fold],[data-char-add]')?['data-char-name','data-char-same','data-char-implant','data-char-fold','data-char-add'].map(a=>active.hasAttribute(a)?`[${a}${a==='data-char-add'?'':`="${active.getAttribute(a)}"`}]`:null).find(Boolean):null;
  // Fields with a typed draft survive the repaint as the same node: text, selection and validity stay as the user left them.
  // IND-05: the Industry actions and the tabs get the focus back by action and id (the same card, the same character).
  const keep=!active?null:active.hasAttribute('data-ind-grant')?`[data-ind-grant="${active.dataset.indGrant}"][data-ind-kind="${active.dataset.indKind??''}"]`:active.hasAttribute('data-ind-retry')?`[data-ind-retry="${active.dataset.indRetry}"]`:
   active.hasAttribute('data-ind-add')?'[data-ind-add]':active.matches('.fp-tabs [data-tab]')?`.fp-tabs [data-tab="${active.dataset.tab}"]`:null;
  const retainedOwned=active?.matches('[data-material=owned],[data-isk],[data-char-field],[data-char-rename],[data-result-mine],[data-check-input],[data-plan-repeat]')?active:null;
  const focus=active?.matches('input:not([type=checkbox]),select')?{key:active.dataset.state,material:active.dataset.material,id:active.dataset.id,charField:active.dataset.charField,char:active.dataset.char,rename:active.dataset.charRename,paid:active.dataset.paidAmount,mine:active.hasAttribute('data-result-mine'),repeat:active.hasAttribute('data-plan-repeat'),checkInput:active.dataset.checkInput,value:active.value}:null;
  const m=calculate(),modes=purchaseModes();
  // Keep the already-loaded material icons across the innerHTML rebuild so they do not flash.
  const icons='.mm-type-label>img.ti,.fp-root-icon>img.ti,.fp-out-figs img.ti';
  // The product icon of the «Producción prevista» head shares its type id with the Materials root card: its own key.
  const iconKey=i=>(i.closest('.fp-out-figs')?'out:':'')+i.dataset.tid;
  const loadedIcons=new Map([...root.querySelectorAll(icons)].filter(i=>i.complete&&i.naturalWidth>0).map(i=>[iconKey(i),i]));
  const html=`<header class="fp-heading"><h2>${t('title')}</h2></header>
   <nav class="fp-tabs" role="tablist" aria-label="${t('title')}">${PRODUCTION_TABS.map(k=>`<button role="tab" type="button" data-tab="${k}" aria-selected="${state.tab===k}" tabindex="${state.tab===k?0:-1}" aria-controls="fp-${k}" id="fp-tab-${k}">${t(tabLabel(k))}</button>`).join('')}</nav>
   <section role="tabpanel" id="fp-plan" aria-labelledby="fp-tab-plan" ${state.tab!=='plan'?'hidden':''}><div class="fp-grid"><section class="panel fp-lote"><header class="fp-card-head"><h3 class="fp-panel-title">${t('batch')}</h3><button type="button" class="ghost small fp-head-btn fp-char-add" data-char-add>${t('charAdd')}</button></header><div class="fp-fields">
   <div class="fp-wide">${pick('fuel',t('fuel'),fuels.map(f=>[f.id,f.name]))}</div>
   ${renderChars()}</div>${m.pending?`<p class="fp-validation">${pendingText(m)}</p>`:m.valid?'':`<p class="fp-validation">${t('validation')}</p>`}${state.industry<1&&rowExtras(state.chars,linkRows()).some(x=>x.skills==='manual')?`<p class="fp-validation">${t('industryWarning')}</p>`:''}${m.jobLong?`<p class="fp-validation">${t('jobLong')}</p>`:''}
   </section>
   <section class="panel fp-out"><header class="fp-card-head"><h3 class="fp-panel-title">${t('output')}</h3><button class="ghost small fp-head-btn fp-next" type="button" data-tab="materials">${t('next')}</button></header><div class="fp-out-top">${renderOutHead(m)}${renderOverview(m)}</div><div class="fp-out-bottom"><div class="fp-fields">${renderSite()}<details id="fp-industry-profile" class="fp-wide fp-rule mm-form-scope" ${profileOpen?'open':''}><summary>${t('advancedGroup')}</summary><div class="fp-fields mm-form-grid">
   ${input('index',t('index'),'any',cleanDecimal)}<label><span>${t('securityBonus')}</span><output class="fp-security-output" tabindex="0" title="${escape(securityText())}">${escape(securityText())}</output></label><button type="button" class="ghost mm-form-action" data-production-system>${t('systemLoad')}</button>
   ${state.facility==='station'?rigPick('rigM','material'):['azbel','sotiyo'].includes(state.facility)?rigPick('rigM','combined'):rigPick('rigM','material')+rigPick('rigT','time')}
   ${input('industry',t('industry'))}${input('advanced',t('advanced'))}${iskInput('install',t('install'))}
   ${input('sccTax',t('sccTax'),'any',cleanDecimal)}${input('alphaTax',t('alphaTax'),'any',cleanDecimal)}${input('regionTax',t('regionTax'),'any',cleanDecimal)}
   ${iskInput('outbound',t('outbound'),'mm-form-wide')}${systemNotice?`<p class="fp-note fp-wide fp-system-notice">${escape(systemNotice)}</p>`:''}</div></details></div></div></section></div></section>
   ${renderMaterials(modes[1].estimate,modes)}
   ${renderSteps(m)}
   <section role="tabpanel" id="fp-result" aria-labelledby="fp-tab-result" ${state.tab!=='result'?'hidden':''}>${renderResultSummary(m)}
   <details class="fp-disclosure fp-sale-analysis" id="fp-sale-analysis" ${open('fp-sale-analysis')}><summary>${t('compareSaleAnalysis')}</summary>
   <section class="panel"><div class="fp-toolbar"><h3 class="fp-panel-title">${t('compareSaleAnalysis')}</h3>${pick('sale',t('sale'),[['order',t('saleOrder')],['instant',t('saleInstant')]])}</div><dl class="fp-kpis fp-real"><div><dt>${t('economic')}</dt><dd>${money(m.profit)}</dd></div><div><dt>${t('cash')}</dt><dd>${money(m.cashProfit)}</dd></div><div><dt>${t('even')}</dt><dd>${money(m.even)}</dd></div></dl>${m.complete?'':`<p class="fp-validation">${m.pending?pendingText(m):t(!m.valid?'validation':!m.allocation?.complete?'none':'partialData')}</p>`}<div class="fp-fields">${input('fuelPrice',t('fuelPrice'),.01)}</div><p class="fp-note">${t('scope')}</p></section>
   <div class="fp-grid" style="margin-top:16px"><section class="panel"><h3 class="fp-panel-title">${t('expenses')}</h3><dl class="fp-lines">${[[t('purchase')+(m.complete?'':` · ${t('partial')}`),m.purchases==null?null:-m.purchases],[t('shipment'),-state.shipping],[t('install'),m.install==null?null:-m.install],[t('outbound'),-state.outbound],[t('cashCost')+(m.priceComplete?'':` · ${t('partial')}`),m.expenses==null?null:-m.expenses],[t('ownedValue'),m.opportunity==null?null:-m.opportunity],[t('econCost')+(m.priceComplete?'':` · ${t('partial')}`),m.economic==null?null:-m.economic],[t('net'),m.net]].map(([l,v])=>`<div><dt>${l}</dt><dd>${money(v)}</dd></div>`).join('')}</dl><p class="fp-note">${t('cashNote')}</p><p class="fp-note">${t('fixture')}</p><dl class="fp-lines fp-real">${[[t('eiv'),m.eiv],[t('marginBlock'),m.profitPerBlock],[t('profitHour'),m.profitPerHour]].map(([l,v])=>`<div><dt>${l}</dt><dd>${money(v)}</dd></div>`).join('')}</dl></section>
   <section class="panel fp-real"><h3 class="fp-panel-title">${t('comparison')}</h3><div class="fp-comparison" style="border:0;margin:0;padding:0"><h4>${t('vsStock')}</h4><strong>${money(m.profit)}</strong><p>${t('vsStockNote')}</p></div><div class="fp-comparison"><h4>${t('vsBuy')}</h4><strong>${money(m.buySaving)}</strong><p>${t('vsBuyNote')}</p></div></section></div></details></section>
   ${renderIndustry()}`;
  // Replacing the DOM detaches the focused field and Chrome then fires its change: that is not a confirmation.
  repainting=true;try{root.innerHTML=html;}finally{repainting=false;}
  root.querySelectorAll(icons).forEach(i=>{const old=loadedIcons.get(iconKey(i));if(old)i.replaceWith(old);});
  root.querySelectorAll('.fp-money').forEach(span=>{const b=copyBtn(Number(span.dataset.value),span.textContent);b.classList.add('fp-copy');b.setAttribute('aria-label',(t('labelCopy'))+span.textContent);span.replaceChildren(b);});
  root.querySelectorAll('.fp-value').forEach(span=>{const b=copyBtn(span.dataset.copy,span.textContent);b.classList.remove('cp-n','isk-pos','isk-neg');b.classList.add('fp-copy');b.setAttribute('aria-label',(t('labelCopy'))+span.textContent);span.replaceChildren(b);});
  root.querySelectorAll('.fp-budget .fp-copy').forEach(copy=>{
   const unit=document.createElement('small');unit.textContent='ISK';
   const amount=copy.textContent.slice(0,-4);
   const displayAmount=copy.closest('.fp-budget')?amount.replace(/\.00$/,''):amount;
   copy.replaceChildren(document.createTextNode(displayAmount),unit);
  });
  const refocus=active&&focusTargets.find(selector=>active.matches(selector));
  if(keep)root.querySelector(keep)?.focus({preventScroll:true});
  else if(refocus)root.querySelector(refocus)?.focus({preventScroll:true});
  else if(charFocus)(root.querySelector(charFocus)??root.querySelector('[data-char-add]'))?.focus({preventScroll:true});
  else if(focus){const selector=focus.material?`[data-material="${focus.material}"][data-id="${focus.id}"]`:focus.charField?`[data-char-field="${focus.charField}"][data-char="${focus.char}"]`:focus.rename!=null?`[data-char-rename="${focus.rename}"]`:focus.paid!=null?`[data-paid-amount="${focus.paid}"]`:focus.mine?'[data-result-mine]':focus.repeat?'[data-plan-repeat]':focus.checkInput?`[data-check-input="${focus.checkInput}"]`:`[data-state="${focus.key}"]`;const next=root.querySelector(selector);if(next){if(retainedOwned){const {selectionStart:a,selectionEnd:b,selectionDirection:d}=retainedOwned;
   // The kept node takes the state attributes of the new one (a limit warning appears or goes while the user types).
   for(const name of ['aria-invalid','aria-describedby','aria-label','disabled'])if(next.hasAttribute(name))retainedOwned.setAttribute(name,next.getAttribute(name));else retainedOwned.removeAttribute(name);
   next.replaceWith(retainedOwned);retainedOwned.focus({preventScroll:true});if(a!=null)retainedOwned.setSelectionRange(a,b,d);}else{next.value=focus.value;next.focus({preventScroll:true});}}}
  paintJobs(m);
  fitMaterialStats();
  // FB-PLAN-03: «Sistema · Instalación» is on Plan itself: it needs the catalog (systems/stations) once assets are authorized.
  if(state.tab==='plan')queueMicrotask(ensureCatalog);

 }
 // Three figures in a row while all of them fit; otherwise every card switches together to label/value rows.
 // Real widths are measured (font, language, typed quantity); nothing is estimated.
 function fitMaterialStats(){
  for(const [selector,fields] of [['.fp-material-grid','.fp-mat-stats>[data-cell]>*'],['.fp-root-stats',':scope>div>*']]){
   const box=root.querySelector(selector);
   if(!box)continue;
   box.dataset.stats='row';
   if([...box.querySelectorAll(fields)].some(el=>el.scrollWidth>el.clientWidth+1))box.dataset.stats='stack';
  }
 }
 let fitFrame=0;
 new ResizeObserver(()=>{if(!fitFrame)fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitMaterialStats();});}).observe(root);
 document.fonts?.ready.then(fitMaterialStats);
 const stockNumber=value=>{
  const text=String(value).trim();
  if(!/^[\d,\s]*$/.test(text))return null;
  const n=Number(text.replace(/[,\s]/g,''));
  return Number.isSafeInteger(n)?n:null;
 };
 // Digits only, with en-US thousands as the user types; the caret stays after the same digit. null: not a whole number.
 // FB-UI-09: with decimals, one point and up to two decimals are kept as typed (the point counts as a digit for the caret).
 function typeDigits(field,{decimals=false}={}){
  // REVISION-2-1: an inner space is not ours to drop (parseIskInput refuses «12 34.50»): the text stays as pasted.
  const parts=decimals?/^([\d,]*)(?:(\.)(\d{0,2}))?$/.exec(field.value.trim()):null;
  const value=decimals?parts&&Number.isSafeInteger(Number(parts[1].replace(/,/g,'')))?Number(parts[1].replace(/,/g,'')+'.'+(parts[3]||'0')):null:stockNumber(field.value);
  if(value==null)return null;
  const token=decimals?/[\d.]/:/\d/,digitsBefore=[...field.value.slice(0,field.selectionStart)].filter(c=>token.test(c)).length;
  const whole=decimals?parts[1].replace(/,/g,''):null;
  field.value=!field.value.trim()?'':decimals?(whole?num(Number(whole)):'')+(parts[2]?'.'+parts[3]:''):num(value);
  let caret=0;
  for(let digits=0;caret<field.value.length&&digits<digitsBefore;caret++){
   if(token.test(field.value[caret]))digits++;
  }
  field.setSelectionRange(caret,caret);
  return value;
 }
 const digitField=field=>field.dataset.material==='owned'||field.hasAttribute?.('data-result-mine')||field.hasAttribute?.('data-check-input')||field.hasAttribute?.('data-paid-amount');
 // REVISION-1-1: a paid amount is regrouped live only when its commas are ours: the text before held well-placed
 // thousands (or none) and the inserted text brings no comma (a paste we cannot read must leave valid text or no comma).
 const paidBefore=new WeakMap(),paidGrouped=/^(\d{1,3}(,\d{3})*|\d*)(\.\d{0,2})?$/;
 function paidRegroup(field,e){
  const before=paidBefore.get(field)??'',value=field.value.trim();paidBefore.delete(field);
  const inserted=e.data??(e.inputType?.startsWith('insertFrom')?null:'');
  return paidGrouped.test(before)&&(inserted==null?!value.includes(',')||paidGrouped.test(value):!inserted.includes(','));
 }
 root.addEventListener('beforeinput',e=>{if(e.target.matches?.('[data-paid-amount]'))paidBefore.set(e.target,e.target.value.trim());});
 root.addEventListener('beforeinput',e=>{
  const field=e.target;
  if(!digitField(field)||e.inputType!=='deleteContentBackward')return;
  const start=field.selectionStart;
  // REVISION-3-1: only a well-placed thousands comma takes its digit along; in an ambiguous 70,50 Backspace deletes one character.
  if(start===field.selectionEnd&&field.value[start-1]===','&&paidGrouped.test(field.value.trim()))field.setSelectionRange(start-2,start);
 });
 // FB-RESULT-01: a repaint while the focus moves or the pointer is pressed would replace the control being reached,
 // so Result's confirmations repaint once that interaction ends and the focus returns to the same control.
 let pointerHeld=false,renderLater=false;
 const focusPath=el=>{const parts=[];for(;el&&el!==root;el=el.parentElement)parts.unshift(`${el.tagName.toLowerCase()}:nth-child(${[...el.parentElement.children].indexOf(el)+1})`);return ':scope>'+parts.join('>');};
 function flushRender(){
  if(!renderLater)return;
  const active=root.contains(document.activeElement)?document.activeElement:null;
  const path=active&&!active.matches('input,select,textarea')?focusPath(active):null;
  render();
  if(path&&!root.contains(document.activeElement))root.querySelector(path)?.focus({preventScroll:true});
 }
 function renderAfterFocus(){renderLater=true;if(!pointerHeld)setTimeout(flushRender);}
 document.addEventListener('pointerdown',()=>{pointerHeld=true;},true);
 // The click follows pointerup in the same task: a click handler that repaints first leaves nothing to flush.
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{pointerHeld=false;if(renderLater)setTimeout(flushRender);},true);
 root.addEventListener('focusout',e=>{
  const field=e.target;
  // Chrome will not fire change again for a draft it already reported during a repaint: confirm it here.
  if(iskDrafts.has(field)&&!repainting){field.dispatchEvent(new Event('change',{bubbles:true}));return;}
  // An empty "My price" goes back to the automatic Jita price once the field is left.
  if(field.hasAttribute('data-result-mine')&&!repainting){
   if(result.mine==null&&result.price==='mine'){result.price='jita';saveResult();renderAfterFocus();}
   else field.value=result.mine==null?'':num(result.mine);
   field.setCustomValidity('');return;
  }
  if(field.dataset.material!=='owned')return;
  const id=Number(field.dataset.id);
  const value=inventory&&!inventoryOverrides.has(id)?inventory.stock[id]??0:state.owned[id]??0;
  field.value=stockUncertain(id)&&!value?'':num(value);
  field.setCustomValidity('');
 });
 // FB-PLAN-03: every keystroke in a character field keeps digits only within its limits and updates every figure;
 // the field keeps its node, focus and caret. An emptied field takes its value back when it is left.
 root.addEventListener('input',e=>{
  const field=e.target;
  if(!field.matches('[data-char-field]'))return;
  const key=field.dataset.charField,i=Number(field.dataset.char),value=productionClampField(key,field.value);
  if(value==null){if(field.value!=='')field.value='';return;}
  if(field.value!==String(value))field.value=String(value);
  if(!state.chars[i]||state.chars[i][key]===value)return;
  state.chars[i]={...state.chars[i],[key]:value};setChars(state.chars);savePlan();render();
 });
 // FB-REP-01: «Repetir lote ×» keeps digits only, clamped to 1–99, and saves the plan; emptied, it takes its value back on leaving.
 root.addEventListener('input',e=>{
  const field=e.target;
  if(!field.matches('[data-plan-repeat]'))return;
  const value=productionClampRepeat(field.value);
  if(value==null){if(field.value!=='')field.value='';return;}
  if(field.value!==String(value))field.value=String(value);
  if(state.repeat===value)return;
  state.repeat=value;savePlan();render();
 });
 root.addEventListener('focusout',e=>{
  const field=e.target;
  if(repainting)return;
  if(field.matches('[data-plan-repeat]')){if(field.value!==String(state.repeat))field.value=String(state.repeat);return;}
  if(field.matches('[data-char-field]')){
   const c=state.chars[Number(field.dataset.char)];
   if(c&&productionClampField(field.dataset.charField,field.value)!==c[field.dataset.charField])field.value=String(c[field.dataset.charField]);
  }else if(field.matches('[data-char-rename]'))renameChar(field,true,true);
 });
 // A click on the name edits it; Enter or leaving saves (empty goes back to the automatic name), Escape cancels.
 function renameChar(field,save,defer=false){
  const i=Number(field.dataset.charRename);
  if(charRename!==i)return;
  charRename=null;
  if(save&&state.chars[i]){
   const name=field.value.trim().slice(0,40),c={...state.chars[i]};
   if(name)c.name=name;else delete c.name;
   state.chars[i]=c;savePlan();
  }
  // IND-09: the typed name may link the row to a character: its data is asked now.
  ensureIndustry();
  if(defer){renderAfterFocus();return;}
  render();root.querySelector(`[data-char-name="${i}"]`)?.focus({preventScroll:true});
 }
 root.addEventListener('keydown',e=>{
  if(!e.target.matches?.('[data-char-rename]')||!['Enter','Escape'].includes(e.key))return;
  e.preventDefault();renameChar(e.target,e.key==='Enter');
 });
 root.addEventListener('click',e=>{
  const at=sel=>e.target.closest(sel);
  let el;
  if((el=at('[data-char-name]'))){
   charRename=Number(el.dataset.charName);render();
   const field=root.querySelector(`[data-char-rename="${charRename}"]`);field?.focus({preventScroll:true});field?.select();return;
  }
  if(at('[data-plan-cut-confirm]')){planCut=null;savePlan();render();root.querySelector('[data-char-add]')?.focus({preventScroll:true});return;}
  if(at('[data-char-add]')){
   // A new Alt starts «Igual» to Main, with the last character's jobs and (CAMBIO-2) the implant checked.
   setChars([...state.chars,productionNewChar(state.chars)]);savePlan();render();
   root.querySelector('[data-char-add]')?.focus({preventScroll:true});return;
  }
  if((el=at('[data-char-fold]'))){
   const i=Number(el.dataset.charFold);
   charFold.set(i,!charFolded(state.chars[i],i));
   render();root.querySelector(`[data-char-fold="${i}"]`)?.focus({preventScroll:true});return;
  }
  if((el=at('[data-char-remove]'))){
   const i=Number(el.dataset.charRemove);
   if(i>0){setChars(state.chars.filter((_,k)=>k!==i));charFold=new Map([...charFold].filter(([k])=>k!==i).map(([k,v])=>[k>i?k-1:k,v]));if(charRename!=null)charRename=null;savePlan();render();}
   root.querySelector('[data-char-add]')?.focus({preventScroll:true});
  }
 });
 // «Igual» copies Main's runs, ME and TE (the formulas read them through productionResolveGroups).
 root.addEventListener('change',e=>{
  const box=e.target;
  if(box.matches('[data-char-implant]')){
   const i=Number(box.dataset.charImplant),c={...state.chars[i]};
   if(box.checked)c.implante=true;else delete c.implante;
   state.chars[i]=c;setChars(state.chars);savePlan();render();return;
  }
  if(!box.matches('[data-char-same]'))return;
  const i=Number(box.dataset.charSame),c={...state.chars[i]};
  // CAMBIO-2: the zone follows «Igual» again: folded when checked, open when unchecked.
  charFold.delete(i);
  if(box.checked)c.same=true;else{delete c.same;Object.assign(c,{runs:state.chars[0].runs,me:state.chars[0].me,te:state.chars[0].te});}
  state.chars[i]=c;setChars(state.chars);savePlan();render();
 });
 root.addEventListener('input',e=>{
  const field=e.target;
  if(field.hasAttribute('data-isk'))field.setCustomValidity('');
  // FB-UI-09: «Pagaste por unidad» / «Precio del lote» show thousands while typing; the number is saved on change.
  // REVISION-1-1: only when the commas are ours (see paidRegroup); an ambiguous 70,50 stays as typed and change refuses it.
  if(field.matches('[data-paid-amount]')&&paidRegroup(field,e))typeDigits(field,{decimals:true});
  if(field.dataset.material!=='owned')return;
  const value=typeDigits(field);
  field.setCustomValidity(value==null?t('wholeQuantity'):'');
  if(value==null)return;
  setOwned(Number(field.dataset.id),value);
  render();
 });
 // Result controls (FB-RESULT-01): every choice is saved at once and keeps the focus on the same control.
 root.addEventListener('click',e=>{
  const where=e.target.closest('[data-result-where]'),price=e.target.closest('[data-result-price]'),origin=e.target.closest('[data-paid-origin]');
  if(!where&&!price&&!origin)return;
  let selector;
  if(where){result.where=where.dataset.resultWhere;selector=`[data-result-where="${result.where}"]`;}
  else if(price){result.price=price.dataset.resultPrice;selector=`[data-result-price="${result.price}"]`;}
  else{
   const id=origin.closest('[data-paid-id]').dataset.paidId,value=origin.dataset.paidOrigin;
   // A unit price and a lot price are not interchangeable: a new source clears what was paid.
   if(result.materials[id]?.origin!==value)result.materials[id]={origin:value};
   selector=`[data-paid-id="${id}"] [data-paid-origin="${value}"]`;
  }
  saveResult();render();
  const mine=price&&result.price==='mine'&&result.mine==null&&root.querySelector('[data-result-mine]');
  (mine||root.querySelector(selector))?.focus({preventScroll:true});
 });
 root.addEventListener('input',e=>{
  const field=e.target;
  if(!field.matches('[data-result-mine]'))return;
  const empty=!field.value.trim(),value=typeDigits(field);
  if(value==null||!empty&&value<1){field.setCustomValidity(t('resultMineInvalid'));return;}
  field.setCustomValidity('');
  if(empty)delete result.mine;else result.mine=value;
  saveResult();render();
 });
 root.addEventListener('change',e=>{
  const field=e.target;
  if(!field.matches('[data-paid-amount]'))return;
  // Same rule as the other ISK fields: a change fired by a repaint is confirmed when the field is left.
  if(repainting){iskDrafts.add(field);return;}
  iskDrafts.delete(field);
  const id=field.dataset.paidAmount,raw=field.value.trim(),amount=raw===''?null:parseIskInput(raw);
  if(raw!==''&&(amount==null||amount>1e15)){field.setCustomValidity(t('iskFormat'));return;}
  field.setCustomValidity('');
  const entry=result.materials[id]??(result.materials[id]={origin:'order'});
  if(amount==null)delete entry.paid;else entry.paid=amount;
  saveResult();renderAfterFocus();
 });
 // FB-CHECKLIST-01 controls. Every choice is saved at once; the focus returns to the same control after the repaint.
 // A done step opens and closes for consulting: a Set in memory, never stored. The focus returns to its toggle after the repaint.
 function checkToggleOpen(id){
  // Only done steps and derived «have» steps open (read only).
  if(!['done','have'].includes(checkModel(calculate()).progress.status[id]))return;
  if(checkUi.open.has(id))checkUi.open.delete(id);else checkUi.open.add(id);
  render();root.querySelector(`[data-check-open="${id}"]`)?.focus({preventScroll:true});
 }
 function checkCommit(op,selector){checkApply(op);render();if(selector)root.querySelector(selector)?.focus({preventScroll:true});}
 // Picking the recommended option is not an own choice: only a different one is kept in over. Runs inside checkApply.
 function checkPick(plan,step,key){
  if(Object.hasOwn(plan.done,step))return plan;
  check=plan;
  const rec=checkModel(calculate()).rec,over={...plan.over};
  if(rec.recommended[step]===key)delete over[step];else over[step]=key;
  return {...plan,over};
 }
 function checkEdit(id){
  const [step,key]=id.split(':'),c=checkModel(calculate());
  if(step!=='bp'){
   const o=c.steps.find(s=>s.id===step).options.find(x=>x.key===key);
   if(!o||key==='make')return;
   // Double click also selects the option (an unavailable one is selected once your price makes it available).
   if(o.available)checkApply(plan=>checkPick(plan,step,key));
   checkUi.editing={step,key,start:Number.isFinite(o.price)&&o.available?num(Math.round(o.price)):''};
  }else checkUi.editing={step,key,start:c.bpPrice==null?'':num(c.bpPrice)};
  render();
  const field=root.querySelector(`[data-check-input="${id}"]`);
  if(field){field.focus({preventScroll:true});field.select();}
 }
 // Enter or leaving the field saves; empty goes back to the automatic price; Escape cancels.
 // defer: the field was left by moving the pointer or focus elsewhere; the repaint waits for that interaction to end.
 function checkSavePrice(field,save,defer=false){
  const editing=checkUi.editing;if(!editing)return;
  const id=priceKey(editing.step,editing.key);
  if(save){
   const raw=field.value.trim(),value=raw===''?null:stockNumber(raw);
   if(raw!==''&&(value==null||value>1e15)){field.setCustomValidity(t('checkPriceInvalid'));return;}
   checkApply(plan=>{
    const custom={...plan.custom};
    if(editing.step==='bp'){if(value==null)delete custom.bp;else custom.bp=value;return {...plan,custom};}
    const entry={...custom[editing.step]};
    if(value==null)delete entry[editing.key];else entry[editing.key]=value;
    if(Object.keys(entry).length)custom[editing.step]=entry;else delete custom[editing.step];
    const next=check={...plan,custom};
    const c=checkModel(calculate()),o=c.steps.find(s=>s.id===editing.step).options.find(x=>x.key===editing.key);
    return o?.available&&c.rec.chosen[editing.step]!==editing.key?checkPick(next,editing.step,editing.key):next;
   });
  }
  checkUi.editing=null;
  if(defer){renderAfterFocus();return;}
  render();
  root.querySelector(`[data-check-price="${id}"]`)?.focus({preventScroll:true});
 }
 function flash(el,cls){el.classList.add(cls);setTimeout(()=>el.classList.remove(cls),1200);}
 // Copy to the clipboard; the confirmation only appears once the browser accepted the text.
 function checkCopy(button,text){
  navigator.clipboard?.writeText(text).then(()=>{
   if(button.classList.contains('fp-mine-qty')){flash(button,'fp-copied');return;}
   const label=button.textContent;button.textContent=t('checkCopied');button.dataset.copied='';
   setTimeout(()=>{if(button.isConnected){button.textContent=label;delete button.dataset.copied;}},1200);
  },()=>{});
 }
 function openSettingsAt(id){
  togglePanel('settings',true);
  const field=document.getElementById(id),panel=field?.closest('[id^="mm-settings-panel-"]'),set=field?.closest('fieldset');
  if(panel)document.getElementById(panel.id.replace('panel','tab'))?.click();
  if(set?.classList.contains('closed'))set.querySelector('legend')?.click();
  field?.focus();
 }
 root.addEventListener('click',e=>{
  const at=sel=>e.target.closest(sel);
  let el;
  if((el=at('[data-check-mode]'))){const mode=el.dataset.checkMode;checkCommit(plan=>checklistSetMode(plan,mode),`[data-check-mode="${mode}"]`);return;}
  if(at('[data-check-reset]')){checkUi.confirm=true;render();root.querySelector('[data-check-reset-yes]')?.focus({preventScroll:true});return;}
  if(at('[data-check-reset-no]')){checkUi.confirm=false;render();root.querySelector('[data-check-reset]')?.focus({preventScroll:true});return;}
  if(at('[data-check-reset-yes]')){
   // Only this recipe's plan is removed (the key goes once no plan is left): plan.v1 and result.v1 stay.
   checkApply(()=>null);checkUi.confirm=false;checkUi.editing=null;checkUi.open.clear();render();
   root.querySelector('[data-check-reset]')?.focus({preventScroll:true});return;
  }
  if((el=at('[data-check-open]'))){checkToggleOpen(el.dataset.checkOpen);return;}
  // The whole row of a done step toggles it, except its body, «Deshacer» and any other link or button.
  if((el=at('.fp-step:is([data-state=done],[data-state=have])'))&&!at('.fp-step-body,a,button')){checkToggleOpen(el.dataset.step);return;}
  if((el=at('[data-check-done]'))){
   const id=el.dataset.checkDone;checkUi.open.delete(id);
   checkCommit(plan=>{const model=checkModel(calculate());return checklistDone(plan,id,model.rec.chosen[id],model.derived);},'[data-check-undo]');return;
  }
  if((el=at('[data-check-undo]'))){
   const id=el.dataset.checkUndo;checkUi.open.delete(id);
   checkCommit(plan=>checklistUndo(plan,id,checkModel(calculate()).rec.recommended[id]),`[data-check-done="${id}"]`);return;
  }
  if((el=at('[data-chip]'))){checkCopy(el,el.dataset.copyText);return;}
  if((el=at('.fp-mine-qty'))){checkCopy(el,el.dataset.copyDigits);return;}
  if((el=at('[data-check-settings]'))){e.preventDefault();openSettingsAt(el.dataset.checkSettings);return;}
  if(at('.fp-soon-link')){e.preventDefault();return;}
  // A click on the card selects it; the price and its editor are left alone (double click edits).
  if(at('.fp-opt-price,.fp-opt-input'))return;
  const card=at('.fp-opt');
  if(card){
   const button=card.querySelector('[data-check-pick]');
   if(!button||button.disabled)return;
   const [step,key]=button.dataset.checkPick.split(':');
   checkCommit(plan=>checkPick(plan,step,key),`[data-check-pick="${step}:${key}"]`);
  }
 });
 root.addEventListener('dblclick',e=>{const price=e.target.closest('[data-check-price]');if(price)checkEdit(price.dataset.checkPrice);});
 root.addEventListener('keydown',e=>{
  const price=e.target.closest?.('[data-check-price]');
  if(price&&e.key==='Enter'){e.preventDefault();checkEdit(price.dataset.checkPrice);return;}
  if(!e.target.matches('[data-check-input]'))return;
  if(e.key==='Enter'){e.preventDefault();checkSavePrice(e.target,true);}
  else if(e.key==='Escape'){e.preventDefault();checkSavePrice(e.target,false);}
 });
 root.addEventListener('input',e=>{
  const field=e.target;
  if(!field.matches('[data-check-input]'))return;
  const value=typeDigits(field);
  field.setCustomValidity(value==null||value>1e15?t('checkPriceInvalid'):'');
 });
 root.addEventListener('focusout',e=>{if(e.target.matches('[data-check-input]')&&!repainting&&checkUi.editing)checkSavePrice(e.target,true,true);});
 root.addEventListener('change',e=>{
  if(!e.target.matches('[data-check-bp]'))return;
  const on=e.target.checked;checkCommit(plan=>({...plan,includeBp:on}),'[data-check-bp]');
 });
 // Another tab changed the checklist: show what is stored (an open price editor is left alone until it closes).
 window.addEventListener('storage',e=>{
  if(e.key!==null&&e.key!==PRODUCTION_CHECKLIST_KEY)return;
  syncCheck();if(!root.hidden&&!checkUi.editing)render();
 });
 function setTab(tab,writeRoute=true){
  if(!Object.hasOwn(productionRoutes,tab))return;
  // A tab the user opens (it writes the route) ends the wait of a draft saved for another character.
  if(writeRoute)draftOther=false;
  state.tab=tab;
  syncJobs();
  syncProductionSystem();
  render();
  resumeInventory();
  ensureIndustry();
  if(writeRoute&&document.body.dataset.mmView==='production')syncAppRoute();
  if(tab==='result'){
   const estimate=calculateManufacturing();
   if(estimate.valid&&estimate.install==null)refreshInstall();
  }
 }
 async function refreshInstall(){
  const id=state.systemId;
  if(installRequest===id)return;
  installRequest=id;
  render();
  try{
   await systemSync;
   await Promise.all([systemState==='ok'&&state.systemId===id&&state.index==null?updateSystem():null,loadCcp(true)]);
  }finally{
   if(installRequest===id){installRequest=null;render();}
  }
 }
 root.addEventListener('keydown',e=>{if(e.target.matches('[data-material=owned],[data-result-mine]')&&e.key==='Enter'){e.target.blur();return;}if(e.target.dataset.material==='owned'&&e.key==='Enter'){e.preventDefault();e.target.blur();}});
 root.addEventListener('click',e=>{const complete=e.target.closest('[data-complete]');if(complete){const row=calculateManufacturing().rows.find(r=>r.id===Number(complete.dataset.complete));if(row&&row.owned<row.required){setOwned(row.id,row.required);render();root.querySelector(`[data-complete="${row.id}"]`)?.focus();}return;}const toggle=e.target.closest('[data-material-toggle]');if(toggle){const id=toggle.dataset.materialToggle;if(expanded.has(id))expanded.delete(id);else expanded.add(id);render();root.querySelector(`[data-material-toggle="${id}"]`)?.focus({preventScroll:true});return;}const b=e.target.closest('[data-tab]');if(!b)return;setTab(b.dataset.tab);root.querySelector(`#fp-tab-${state.tab}`)?.focus();});
 root.addEventListener('keydown',e=>{if(!e.target.matches('.fp-tabs button')||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const tabs=PRODUCTION_TABS;setTab(e.key==='Home'?tabs[0]:e.key==='End'?tabs.at(-1):tabs[(tabs.indexOf(state.tab)+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length]);root.querySelector(`#fp-tab-${state.tab}`).focus();});
 root.addEventListener('change',e=>{if(e.target.matches('[data-char-field],[data-char-same],[data-char-implant],[data-plan-repeat],[data-char-rename],[data-paid-amount],[data-result-mine],[data-check-bp],[data-check-input]'))return;if(repainting&&e.target.hasAttribute('data-isk')){iskDrafts.add(e.target);return;}const key=e.target.dataset.state,id=Number(e.target.dataset.id),material=e.target.dataset.material;if(material==='owned')return;if(material==='sent'&&(!Number.isSafeInteger(Number(e.target.value))||Number(e.target.value)<0)){e.target.setCustomValidity(t('validation'));return;}e.target.setCustomValidity?.('');if(key){if(e.target.hasAttribute('data-isk')){iskDrafts.delete(e.target);const raw=e.target.value.trim(),amount=raw===''?(key==='install'?null:0):parseIskInput(raw);if(amount==null&&raw!==''){e.target.setCustomValidity(t('iskFormat'));return;}e.target.setCustomValidity('');state[key]=amount;e.target.value=formatIskInput(amount);render();return;}state[key]=['kind','acquire','sale','facility'].includes(key)?e.target.value:e.target.value===''&&['install','index','fuelPrice'].includes(key)?null:Number(e.target.value);if(key==='facility')setFacility(state.facility);if(key==='rigM'&&['azbel','sotiyo'].includes(state.facility))state.rigT=state.rigM;}if(material)state[material][id]=material==='included'?e.target.checked:e.target.value===''&&material==='manual'?undefined:Number(e.target.value);if(material&&material!=='owned')expanded.add(String(id));render();if(key==='fuel')updatePrices();});

 async function updatePrices(singleId){
  if(loading){if(!singleId)refreshAll=true;return;}
  loading=true;priceNotice='';render();
  // FB-CHECKLIST-01: the Fuel Block blueprint (Jita Sell) prices the optional PLANOS (BP) cost, same market endpoint.
  const recipe=fuels.find(f=>f.id===state.fuel),all=[recipe,...recipe.materials,{id:recipe.bp,name:recipe.name+' Blueprint',volume:.01}],items=singleId?all.filter(x=>x.id===singleId):all;
  let failed=0;
  await Promise.all([loadCcp(true),pool(items,ESI_POOL,async type=>{try{await productionQuote(type,true);}catch(e){failed++;}})]);
  loading=false;priceNotice=failed?t('partialData'):'';render();
  if(refreshAll||recipe.id!==state.fuel){refreshAll=false;updatePrices();}
 }
 // The only writer of state.systemId. security stays null (pending) until the system answers.
 function setProductionSystem(id,name,security=null){
  state.systemId=id;systemName=name;state.security=security;state.index=null;industryRequest++;systemNotice='';
 }
 // The consent draft's index survives only if the effective system is still the one it belonged to.
 function keepRestoredIndex(){
  const restored=restoredIndex;restoredIndex=null;
  if(!restored||restored.id!==state.systemId)return false;
  state.index=restored.index;return true;
 }
 // Settings > Production System (or Jita when empty) rules every route into Production. Cheap when unchanged.
 function syncProductionSystem(force=false){
  const preference=productionPreference();
  if(!force&&preference===appliedPreference)return systemSync;
  appliedPreference=preference;
  const serial=++syncSerial;
  siteDraft.system=null;siteDraft.station=null;
  if(!preference){
   systemState='ok';
   setProductionSystem(30000142,'Jita','high');
   return systemSync=updateSystem(false,keepRestoredIndex());
  }
  systemState='resolving';systemName=preference;state.security=null;state.index=null;industryRequest++;systemNotice=t('loading');
  return systemSync=(async()=>{
   try{
    const known=inventorySystems().find(system=>String(system.id)===preference||system.name.toLowerCase()===preference.toLowerCase());
    const found=known??await resolveProductionInventorySystem(preference);
    if(serial!==syncSerial)return;
    if(!found){systemState='unresolved';systemNotice=t('systemUnresolved',{name:preference});render();return;}
    systemState='ok';
    setProductionSystem(found.id,found.name);
    await updateSystem(false,keepRestoredIndex());
   }catch(e){if(serial===syncSerial){systemState='error';systemNotice=t('partialData');render();}}
  })();
 }
 async function updateSystem(force=false,keepIndex=false){
  if(systemState!=='ok')return;
  const id=state.systemId,generation=++industryRequest,oldIndex=state.index;
  systemNotice=t('loading');render();
  try{const system=await productionSystem(id,force);if(generation!==industryRequest||id!==state.systemId)return;
   state.security=system.security;
   if(!keepIndex&&state.index===oldIndex)state.index=system.index;
   systemNotice=system.index==null?t('partialData'):system.name+' · '+new Date(system.queriedAt).toLocaleString(t('labelEnUs'));
  }catch(e){if(generation===industryRequest)systemNotice=t('partialData');}
  render();
 }
 root.addEventListener('click',e=>{
  if(e.target.closest('[data-production-refresh]'))updatePrices();
  const item=e.target.closest('[data-production-item]');if(item)updatePrices(Number(item.dataset.productionItem));
  if(e.target.closest('[data-production-system]')){if(systemState==='ok')updateSystem(true);else syncProductionSystem(true);}
  if(e.target.closest('[data-install-retry]'))refreshInstall();
 });
 const cacheNames=()=>active?fuels.flatMap(f=>[f.name,f.name+' Blueprint',...f.materials.map(m=>m.name)]):[];
 window.mmProductionCacheNames=cacheNames;
 window.mmProductionRender=()=>{if(document.body.dataset.mmView==='production')render();};
root.addEventListener('toggle',e=>{if(e.target.id==='fp-industry-profile'&&e.target.open)ensureCatalog();},true);
 // ---------- Loading by character (IND-03/IND-09). ensure() only asks what is absent or expired; one timer wakes the next expiry. ----------
 // The ids a view needs: every record in Industria; in every other tab the characters the plan rows are linked to (the time of
 // Resultado, Pasos and Materiales depends on them as much as Planeación's). Nothing else is asked.
 function industryIds(){
  const api=industryApi();
  if(!api)return [];
  if(state.tab==='industry')return api.chars().map(c=>c.id);
  return [...new Set(linkRows().filter(Boolean).map(v=>v.id))];
 }
 let industryTimer=0;
 function scheduleIndustry(ids=industryIds()){
  clearTimeout(industryTimer);industryTimer=0;
  const api=industryApi(),soon=api&&active&&!root.hidden&&ids.length?api.next(ids):null;
  if(soon==null)return;
  industryTimer=setTimeout(()=>{industryTimer=0;ensureIndustry();},Math.min(2147483000,Math.max(1000,soon-Date.now())));
 }
 function ensureIndustry(options){
  const api=industryApi();
  if(!api||!active||root.hidden)return;
  const ids=industryIds();
  if(ids.length)api.ensure(ids,options);
  scheduleIndustry(ids);
  // REVISION-1-1 P1: jobs already cached (read in Planeación) raise no load event: their names are asked on entering too.
  wantIndustryNames();
 }
 // Product names of the jobs on screen: catalog data, asked once.
 function wantIndustryNames(){
  const api=industryApi();
  if(!api||state.tab!=='industry')return;
  api.names(api.chars().flatMap(c=>api.view(c.id)?.list??[]).map(j=>j.type));
 }
 // Every load, identity, access or cache event repaints the visible view once (coalesced). A new epoch also asks again.
 let industryPaint=0;
 industryApi()?.onChange(reason=>{
  if(!active||root.hidden)return;
  if(reason==='reset')ensureIndustry();else scheduleIndustry();
  if(reason!=='names')wantIndustryNames();
  if(industryPaint)return;
  industryPaint=setTimeout(()=>{industryPaint=0;if(active&&!root.hidden)renderAfterFocus();},30);
 });
 root.addEventListener('click',e=>{
  let el;
  if((el=e.target.closest('[data-ind-grant]'))){authorizeIndustry(Number(el.dataset.indGrant),el.dataset.indKind||undefined);return;}
  if((el=e.target.closest('[data-ind-retry]'))){
   const id=Number(el.dataset.indRetry),view=industryApi()?.view(id);
   if(view)industryApi().ensure([id],{force:true,kinds:Industry.KINDS.filter(k=>view[k].status==='error')});
   render();return;
  }
  if(e.target.closest('[data-ind-add]')){document.getElementById('eveAddCharacter')?.click();return;}
  // «Cambiar»: opens Materiales and puts the focus on the station filter if it is enabled, else on its first enabled control.
  if(e.target.closest('[data-site-change]')){
   setTab('materials');
   (root.querySelector('[data-import-station]:not(:disabled)')||root.querySelector('#fp-materials :is(select,button,input,summary):not(:disabled)'))?.focus();
  }
 });
 window.mmProductionShown=tab=>{active=true;root.hidden=false;setTab(tab??state.tab,false);};
 return {state,calculate,render,cacheNames,updatePrices,updateSystem,setExpanded(ids){expanded=new Set(ids.map(String));render();},setTab};
})();

if(location.hash)applyAppRoute(location.hash);
window.addEventListener('hashchange',()=>applyAppRoute(location.hash));
