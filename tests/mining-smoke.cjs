// Regresiones estáticas sin ESI ni dependencias: node tests/mining-smoke.cjs
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const data=fs.readFileSync('src/mining_data.js','utf8');
const source=fs.readFileSync('src/mining.js','utf8');
const sales=require('./source-bundle.cjs').script();
const html=require('./source-bundle.cjs').shell();
new Function(data);new Function(source);new Function(sales);
const ctx={};vm.runInNewContext(data+'\nthis.DATA=MINE;',ctx);
const M=ctx.DATA;
assert.equal(M.plex,44992);
assert.equal(M.rows.length,864,'864 combinaciones originales Pyfa, sin inventar datos');
assert.equal(M.ships.length,6);
assert.equal(new Set(M.ships.map(x=>x.n)).size,6);
assert.equal(M.mats.filter(x=>x.cat==='moon').length,60);
assert.equal(new Set(M.mats.filter(x=>x.cat==='moon').map(x=>x.grp)).size,5);
const wasteAt=M.cols.indexOf('waste'),typeAt=M.cols.indexOf('mat'),valAt=M.cols.indexOf('eff');
assert(wasteAt>=0&&typeAt>=0&&valAt>=0);
assert(M.rows.filter(x=>x[typeAt]==='moon').every(x=>x[wasteAt]===0),'moon ore no puede desperdiciarse');
assert(M.rows.every(x=>Number.isFinite(x[valAt])&&x[valAt]>0),'sin rendimiento negativo o NaN');
for(const value of ["MOON_ORDER=['Exceptional (R64)','Rare (R32)'","freeSP:1000000","max='100'","data-max=\"1000\"","function paintMax()","function paintMonths()","19000001","22615","22623","miningCooldownUntil"]){
 assert(source.includes(value),'falta requisito '+value);
}
assert(sales.includes('function computePlan()'),'se ha perdido el motor del gestor');
// v1.0.81: no permitir la vuelta del popup ni ocultar los paneles principales.
assert(html.includes('id="mmTabs"')&&html.includes('id="mmTabMining"')&&html.includes('id="mmTabPi"'),'faltan pestañas permanentes');
assert(html.includes('id="stepsPanel"')&&html.includes('id="verdict"'),'faltan las secciones reales');
assert(!html.includes('id="startNote"'),'debe quitarse el aviso antiguo');
assert(html.includes('id="missCount"'),'faltan los items sin precio');
assert(sales.includes("cell(colL,'Items',String(its.length))"),'Tasacion debe mostrar solo numero de items');
assert(sales.includes('paintWhereSold(P,none)'),'faltan destinos del ISK en la vista principal');
assert(sales.includes('function selectAppModule(name,'),'no se integraron pestañas');
// PI was deliberately hidden from navigation, while its implementation is preserved.
// Reject old deep links without removing its source or exposing unverified calculations.
assert(html.includes('id="pi" role="tabpanel" aria-label="Industria Planetaria (temporalmente deshabilitada)" hidden'),
  'PI debe permanecer oculto mientras el módulo está en pausa');
assert(html.includes('<!-- PI temporalmente fuera de navegación; conservar para reactivar más adelante.'),
  'la entrada de PI debe seguir comentada para reactivación futura');
assert(sales.includes("if(name==='pi')name='ventas'"),
  'las rutas antiguas a PI deben volver a Ventas sin activar cálculos');



// A financial reconciliation replaces the repeated plan sentence.
const bridgeSource=sales.match(/function verdictFinance\(P,tradeAccounting\)\{[\s\S]*?\n\}/);
assert(bridgeSource);
const verifyBridge=vm.runInNewContext(bridgeSource[0]+'\nverdictFinance;');
const bridgePlan={rows:[{best:'fN',g:{fN:300},prod:0},{best:'fJ',g:{fJ:85},prod:5}],shipCost:20,best:360};
const bridgeValues=verifyBridge(bridgePlan,{buy:205});
assert.equal(bridgeValues.sales,380);
assert.equal(bridgeValues.shipping,20);
assert.equal(bridgeValues.proceeds,360);
assert.equal(bridgeValues.investment,205);
assert.equal(verifyBridge(bridgePlan,null).investment,null);
assert(!sales.includes('function planIntroData('));
assert(sales.includes('cap.append(bridge)'));
assert(!sales.includes("el('div','stp-balance')"));
assert(!html.includes('id="stepHead"'));
assert(html.includes('.v-finance-item'));
assert(sales.includes('itemGroup.append(itemTitle,fQty,fM3,fVol)')&&
       sales.includes('refsGroup.append(refsTitle,fBuy,fRef,fSeen,fBuyOrder)')&&
       sales.includes('strategyGroup.append(strategyTitle,manualEditor,fSk)')&&
       sales.includes('facts.append(itemGroup,refsGroup,strategyGroup)'),
  'Per-item accounting retains all detail fields, including optional Trading budget, across three semantic settings groups');
assert(sales.includes("iSk.removeAttribute('min')"));
assert(!sales.includes("fSk.append(el('small','fact-h'"));
assert(sales.includes("iSk.setAttribute('aria-description',skewHint)"));
assert(sales.includes('amount.title=breakdown;metric.title=breakdown'));

assert(sales.includes("box.append(el('h2','mm-title appr-title',tx(ok&&partial?'appraisal.partialHeading':'appraisal.heading')),g)"),'Tasación debe usar el título de las secciones');
assert(!sales.includes("el('span','appr-tag','Tasación')"),'Tasación no debe aparecer como insignia antigua');
assert(html.includes('.appr .appr-title{font-size:1.2rem!important'),'Tasación debe usar el mismo tamaño de título que el Listado');

// v1.0.82: maquetación v6, controles únicos y limpieza de cachés.
assert(html.indexOf('id="verdict"')<html.indexOf('id="pSum"') &&
       html.indexOf('id="pSum"')<html.indexOf('id="deep"'),'plan y resumen deben ser una sola sección');
for(const name of ['mineTab','undo','undoBtn','resGain','resIsk','pkChange','ovMktW']){
  assert(!html.includes('id="'+name+'"'),'control oculto no utilizado: '+name);
}
assert(!sales.includes('undoStack')&&!sales.includes('clearUndo'),'no se deben retener copias del inventario para Deshacer');
assert(sales.includes("startsWith('blob:'))URL.revokeObjectURL(ICON[id]);"),'solo revocar ObjectURLs de blob');
assert(sales.includes('ORE_MEMO.delete(key)')&&sales.includes('delete idCache[k]'),'liberar caches de items retirados');
assert(source.includes('function pruneMiningPriceCache()'),'los precios mineros requieren limpieza por TTL');
assert(source.includes('chartResize.disconnect()'),'desconectar el ResizeObserver en pagehide');
assert(!sales.includes('paintResGain('),'no calcular componentes de interfaz eliminados');
assert(html.includes('class="mm-plan-area"')||html.includes('class="summary res mm-plan-area"'),'área unificada ausente');

// B.18: selected row and alternatives stay within the shared top drawer.
assert(sales.includes('box.append(row(chosen,true))'),'debe mostrarse el plan elegido');
assert(sales.includes("open:true"),'alternativas inicialmente visibles');
assert(sales.includes('others.hidden=false'),'las alternativas ya no tienen desplegable anidado');
assert(!sales.includes("e.target.closest('[data-pk-toggle]')"),'la fila elegida no debe plegar opciones');
assert(!sales.includes('pkChange'),'el botón Cambia de Plan ya no se usa');
assert(sales.includes('El óptimo también se elige aquí'),'Plan Óptimo debe seguir seleccionable entre alternativas');
assert(!sales.includes("back.dataset.m='auto'"),'no debe reaparecer Volver al óptimo');
assert(sales.includes('/*__MINING__*/'),'falta montaje del módulo');
assert(html.includes('id="mnRoot"')&&html.includes('id="mining" hidden'),'falta UI');

// v1.0.70: el plan debe mostrar Retriever → Mackinaw y aumento IV → V,
// y no dejar la misma rentabilidad constante todos los meses.
const code=source.match(/  function miningRateAt\(day,[\s\S]*?\n  \}/);
assert(code,'falta motor puro de proyección mensual');
const rate=vm.runInNewContext(code[0]+'\nminingRateAt;');
const path={unlock:36,iv:61,max:214,barge:100,exhIV:150,exhV:250};
const calc=d=>rate(d,path.unlock,path.iv,path.max,path.barge,path.exhIV,path.exhV);
assert.equal(calc(20),100,'antes de Exhumers debe minar la barge');
assert.equal(calc(36),100,'no inventar salto instantáneo a Exhumers IV');
assert(calc(49)>100&&calc(49)<150,'subida estimada rumbo a IV');
assert.equal(calc(61),150,'hito IV corresponde al dataset');
assert(calc(130)>150&&calc(130)<250,'subida de IV a V entre meses');
assert.equal(calc(214),250,'hito V corresponde al dataset');
assert.equal(calc(260),250,'la ganancia se estabiliza al completar V');
assert.equal(calc(130)*3,calc(130)*3*1,'escala lineal por cantidad de cuentas');
assert.equal(calc(130)*20,calc(130)*4*5,'escala de flota modular');
assert(source.includes("Procurer:'Skiff',Retriever:'Mackinaw',Covetor:'Hulk'"),'evolución automática de las tres ramas');

const T=M.train,st=T.stages.moon;
const withoutBonus=T.ends.moon.base[st.exhumer-1]/24;
const bonus=1_000_000/(30*60*24);
const unlock=withoutBonus-bonus;
const targetV=T.targets['5|moon|T1|Mackinaw'].base/24-bonus;
assert(unlock>34&&unlock<38,'Mackinaw se desbloquea alrededor del día 36 con 1M SP estimado');
assert(targetV>209&&targetV<217,'V se aproxima a mes 8 según datos históricos');
assert(source.includes("28+(month-2)*30"),'mes 2 debe empezar al terminar día 28, sin hueco de días');
assert(source.includes('S.acc'), 'ingresos escalables por cuentas');

// The approved editorial guide replaced the mining toolbar with five compact
// controls in the shell. Exercise the real bridge, including visibility and
// accessible selected state; do not require the deprecated toolbar markup.
assert(!source.includes('class="mn-toolbar"'),'la barra anterior no debería montarse'); // main (unión paso 03)
const guideNav=html.match(/<nav class="guide-tools"[^>]*>[\s\S]*?<\/nav>/);
assert(guideNav,'falta barra permanente de navegación minera');
const guideTabs=[...guideNav[0].matchAll(/<button type="button" data-guide-view="([^"]+)" aria-pressed="(true|false)"/g)];
assert.deepEqual(guideTabs.map(m=>m[1]),['guide','scenario','compare','fits','omega']);
assert.deepEqual(guideTabs.map(m=>m[2]),['true','false','false','false','false']);
assert(html.includes('#mining .guide-tools{display:grid;grid-template-columns:repeat(5,minmax(0,1fr))'),
  'las cinco secciones conservan una barra compacta');
const guideButtons=guideTabs.map(m=>({
  dataset:{guideView:m[1]},pressed:m[2],
  setAttribute(name,value){assert.equal(name,'aria-pressed');this.pressed=value;}
}));
const guide={hidden:false},toolsRoot={hidden:true,dataset:{},querySelector:()=>null};
let onGuideClick,viewPaints=0;
const nav={
  querySelectorAll(selector){assert.equal(selector,'button');return guideButtons;},
  addEventListener(type,listener){assert.equal(type,'click');onGuideClick=listener;}
};
const bridge=fs.readFileSync('src/js/ui/mining-bridge.js','utf8');
vm.runInNewContext(bridge,{
  document:{querySelector(selector){return selector==='#mining .lunar-guide'?guide:nav;}},
  $:id=>id==='mnRoot'?toolsRoot:{addEventListener(){}},
  MineUI:{showView(){viewPaints++;}}
});
assert.equal(typeof onGuideClick,'function');
for(const button of guideButtons){
  onGuideClick({target:{closest(selector){assert.equal(selector,'[data-guide-view]');return button;}}});
  assert.equal(toolsRoot.dataset.guideView,button.dataset.guideView);
  assert.equal(toolsRoot.hidden,button.dataset.guideView==='guide');
  assert.equal(guide.hidden,button.dataset.guideView!=='guide');
  assert.deepEqual(guideButtons.filter(b=>b.pressed==='true'),[button]);
}
assert.equal(viewPaints,4,'las cuatro herramientas deben activar la vista y repintar');
assert(source.includes('id="mnFreeSpSwitch"'),'falta checkbox SP accesible');
assert(source.includes("bonusSwitch.addEventListener('change'"),'el switch no esta conectado al estado');
assert(source.includes('S.freeSP=bonusSwitch.checked?1000000:0'),'toggle debe conservar exactamente los valores de SP');
assert(source.includes('omegaPage.append(omegaHeading,omega)')&&
  source.includes("omegaOptions.append(localized('summary','lunar.omegaOptions'),$q('.mn-omega-tools'),setup)")&&
  html.includes('#mining #mnRoot :is(.mn-comparison-page,.mn-fitting-page,.mn-omega-page){display:none}')&&
  html.includes('#mining #mnRoot[data-guide-view=omega].mn-editorial .mn-omega-page'),
  'el switch SP pertenece solo a Plan Omega; la sección es inaccesible en otras vistas');
assert(source.includes('href="https://www.eveonline.com/recruit"'),'falta enlace al sitio oficial');
assert(source.includes('rel="noopener noreferrer"'),'enlace externo no esta protegido');
assert(!source.includes('plan.prepend(bonusButton)'),'sigue el antiguo boton ancho de SP');

// Precios manuales no deben alterar las cotizaciones ESI ni la matemática del motor de venta.
assert(source.includes('const MANUAL_PRICE=Object.create(null)'),'faltan overrides aislados');
assert(source.includes('const quote=(id,side)=>manualQuote(id,side)'),'la cotización manual no tiene prioridad');
assert(source.includes('const iskPerM3=m=>')&&source.includes('quote(matPriceId(m),S.base)'),'rentabilidad no usa precios manuales');
assert(source.includes("const sellOf=id=>quote(id,'sell')"),'el cálculo de inversión no usa override del fit');
assert(source.includes("e.target.matches('.mn-edit-material')"),'material no se puede elegir desde editor');
assert(source.includes('setManual(id,side,price);paint()'),'precios no recalculan vista');
assert(source.includes("setManual(id,mat?S.base:'sell',null);paint()"),'no se puede volver a ESI');
const matchPrice=source.match(/  function parseCustomPrice\(input\)\{[\s\S]*?\n  \}/);
assert(matchPrice,'falta parseo robusto de ISK');
const parseCustom=vm.runInNewContext(matchPrice[0]+'\nparseCustomPrice;');
assert.equal(parseCustom('2500000'),2500000);
assert.equal(parseCustom('2.500.000'),2500000);
assert.equal(parseCustom('2,500,000'),2500000);
assert.equal(parseCustom('2.5m'),2500000);
assert.equal(parseCustom('2,5m'),2500000);
assert.equal(parseCustom('2.500,50'),2500.5);
assert(Number.isNaN(parseCustom('0')),'no aceptar precio cero');
assert(Number.isNaN(parseCustom('-123')),'no aceptar precios negativos');
assert(Number.isNaN(parseCustom('something')),'no aceptar valores mal formados');
console.log('OK — minerías, edición de cotizaciones y recuperación ESI sin cambios en motor de ventas.');


// v1.0.74: tiempo muerto y ganador calculados, sin alterar 864 filas Pyfa.
assert(source.includes('unloadSec:65')&&source.includes('id="mnUnloadSec"'));
assert(source.includes('function paintAllShips()')&&source.includes('function bonusParts(ship,mat)'));
assert(source.includes('calcRow(S.boost2,lv,implanted,mat,S.ptier,ship)'));
assert(source.includes('rebaseHistoricalEff(prior,base?.hold,S.unloadSec)'));
const effSnippet=source.slice(source.indexOf("  const compression=r=>"),source.indexOf("  // Guristas / norte Nullsec:"));
assert(effSnippet.includes('function effectiveRow(r)'));
const simState={unloadSec:65};
const f=vm.runInNewContext(effSnippet+'\n({effectiveRow,rebaseHistoricalEff});',{S:simState,idx:new Map()});
const ix=Object.fromEntries(M.cols.map((k,i)=>[k,i]));
function getRow(ship,mat='moon',boost=''){
  const record=M.rows.find(r=>r[ix.ship]===ship&&r[ix.mat]===mat&&r[ix.boost]===boost&&r[ix.lv]===4&&r[ix.imp]===1&&r[ix.tier]==='T1');
  assert(record,'falta escenario '+ship+' '+mat+' '+boost);
  return Object.fromEntries(M.cols.map((k,i)=>[k,record[i]]));
}
const r65=f.effectiveRow(getRow('Retriever')),c65=f.effectiveRow(getRow('Covetor'));
assert(c65.eff>r65.eff,'65s: Covetor gana con moon ore sin boost');
assert(Math.abs(c65.eff-66617)<50&&Math.abs(r65.eff-63544)<50,'benchmark 65 s');
simState.unloadSec=120;
const r120=f.effectiveRow(getRow('Retriever')),c120=f.effectiveRow(getRow('Covetor'));
assert(r120.eff>c120.eff,'120s: Retriever supera Covetor (escenario anterior)');
assert(Math.abs(r120.eff-getRow('Retriever').eff)<20,'compatibilidad con 120s');
simState.unloadSec=0;
assert.equal(f.effectiveRow(getRow('Covetor')).eff,getRow('Covetor').tot,'0s = bruto');
simState.unloadSec=900;
assert(f.effectiveRow(getRow('Covetor')).eff<c65.eff,'más tiempo perdido => menos producción');
simState.unloadSec=65;
for(const [boost,mat] of [['Orca','moon'],['Rorqual','ice'],['Porpoise','gas']]){
  const r=f.effectiveRow(getRow('Covetor',mat,boost));
  assert.equal(r.eff,r.tot,'compresión en sitio no penaliza: '+boost+'/'+mat);
  assert.equal(r.tripsHour,0);
}
const po=f.effectiveRow(getRow('Covetor','ice','Porpoise'));
assert(po.eff<po.tot,'Porpoise no comprime hielo en el sitio');
const prev=getRow('Covetor');
assert.equal(f.rebaseHistoricalEff(prev.eff,prev.hold,120),prev.eff);
assert(f.rebaseHistoricalEff(prev.eff,prev.hold,65)>prev.eff);


// v1.0.75 — coherencia del comparador, niveles e inversión del fit.
for(const str of [
  "SEG('shipClass'", "['3','III · estimado']", "['0','Sin'],['4','4%'],['5','5%']",
  'function estimateIII(', 'function calcRow(', 'const selectedShips=()=>',
  'function fitRows(ship)', 'function paintDetail()', 'mn-fit-budget',
  'function paintTraining()', 'mn-tr-stage', "ESI+'/universe/ids/'",
  'function loadSkillBooks(force=false)', 'function refreshEditorEsi()',
  'priceInflight=new Map()', 'marketMoves.miningPlan.v1',
  'function restoreMiningPlan()', 'window.addEventListener'
])assert(source.includes(str),'falta feature del comparador: '+str);
assert(!source.includes('Producción por Nave y Escalón'),'tabla redundante sigue visible');
assert(!source.includes('Autonomía: Minutos hasta Llenar la Bodega'),'gráfica redundante sigue visible');
assert(!source.includes('function paintPivot()')&&!source.includes('function paintHold()'),'lógica visual sin uso');
const labels=source.indexOf("['0','Sin'],['4','4%'],['5','5%']");
assert(labels>=0,'selector de implantes no está en orden ascendente');
const paintShipStart=source.indexOf('  function paintAllShips(){');
const paintShipEnd=source.indexOf('\n  function ',paintShipStart+1);
assert(paintShipStart>=0&&paintShipEnd>paintShipStart,'falta montaje de tarjetas de naves');
const paintShipCards=source.slice(paintShipStart,paintShipEnd);
assert(paintShipCards.includes("S.shipClass==='exhumer'")&&paintShipCards.includes('const ships=selectedShips();')&&
  paintShipCards.includes('for(const ship of ships)')&&paintShipCards.includes('card.dataset.ship=ship')&&paintShipCards.includes('host.append(card)'),
  'las tarjetas no siguen Barges / Exhumers');
assert(source.includes('S.costShip')&&source.includes('MINE.fits[k]||[]'),
  'el presupuesto no depende de nave/material/tier/skills');
const sampleFit=M.fits['5|moon|Faction|Covetor'];
assert(sampleFit.some(([id,q])=>id===17476&&q===1),'el fit incluye casco');
assert(sampleFit.some(([id,q])=>q>1),'el fit incluye cantidades reales');
const ROWS=M.rows.map(r=>Object.fromEntries(M.cols.map((k,i)=>[k,r[i]])));
const exships=new Set(M.ships.filter(x=>x.ex).map(x=>x.n));
const state={unloadSec:65,boost:'',lv:4,imp:0,mat:'moon',tier:'T1',shipClass:'barge'};
const from=source.indexOf('  const idx=new Map('),to=source.indexOf('  // Guristas / norte Nullsec:',from);
assert(from>0&&to>from,'motor de minería no extraíble para pruebas');
const engine=vm.runInNewContext(source.slice(from,to)+'\n({calcRow,selectedShips});',
  {ROWS,S:state,EX:exships,SHIPS:M.ships.map(x=>x.n)});
assert.equal(engine.selectedShips().length,3,'solo tres barges');
state.shipClass='exhumer';
assert(engine.selectedShips().includes('Hulk')&&!engine.selectedShips().includes('Covetor'));
for(const ship of ['Retriever','Covetor','Hulk']){
  const a=engine.calcRow('',4,0,'moon','T1',ship).eff;
  const b=engine.calcRow('',4,4,'moon','T1',ship).eff;
  const c=engine.calcRow('',4,5,'moon','T1',ship).eff;
  assert(a<=b&&b<=c,'yield 4% no está entre Sin y 5% para '+ship);
  const third=engine.calcRow('',3,0,'moon','T1',ship);
  assert(third.estimated&&third.eff>0,'Skills III no estimadas para '+ship);
}
assert(source.includes("savedKeys=['mat'")&&!source.includes("savedKeys=['items'"),
  'persistencia debe limitarse a Minería, nunca inventario');
assert(source.includes('function miningSaveNow()')&&source.includes("pagehide',miningSaveNow"),
  'el plan minero debe guardarse al cambiar y salir');
console.log('OK — comparador dinámico, 3 clases por vista, IV/V, III estimado, implantes 0/4/5, fit y persistencia.');


// v1.0.76 — la guía usa los mismos bindings del cálculo, sin duplicar controles.
const stageStart=source.indexOf('<section class="mn-controls-unified"');
const stageEnd=source.indexOf('<section class="mn-results-header"');
assert(stageStart>=0&&stageEnd>stageStart,'Configuración y Resultados deben estar separados y ordenados');
const stage=source.slice(stageStart,stageEnd);
// The original bindings remain mounted once, while the editorial view uses
// translated semantic labels for the corresponding native select fields.
for(const title of ['mnScenarioTitle',"tx('lunar.session')",'Tipo de nave','Skills','Apoyo y valoración'])
  assert(stage.includes(title),'falta el grupo de configuración '+title);
const ui=JSON.parse(fs.readFileSync('src/i18n/ui.json','utf8'));
for(const key of ['lunar.session','lunar.scenarioConfigure',...['mat','shipClass','tier','lv','imp','boost','met'].map(k=>'lunar.field.'+k)]){
  assert(ui[key]?.es?.trim()&&ui[key]?.en?.trim(),'falta texto bilingüe '+key);
}
assert(source.includes("for(const key of ['mat','shipClass','tier','lv','imp','boost','met'])")&&
  source.includes('select.dataset.scenarioKey=key')&&
  source.includes('[...original.querySelectorAll(\'button\')].find(button=>button.dataset.v===select.value)?.click();')&&
  source.includes('field.hidden=true;')&&source.includes('groups.hidden=true;'),
  'los selectores editoriales deben compartir los bindings y ocultar los antiguos');
for(const binding of ["SEG('shipClass'","SEG('mat'","SEG('tier'","SEG('lv'","SEG('imp'","SEG('boost'","SEG('met'"]){
  assert.equal(stage.split(binding).length-1,1,'filtro duplicado o ausente: '+binding);
}
assert(source.includes('id="mnResultsTitle"'),'falta el encabezado de resultados');
assert(source.includes('class="mn-results-recap"'),'resumen sin bloque de lectura rápida');
assert(source.includes('class="mn-guidance"'),'estimaciones sin aviso contextual');
// The approved guide has its own visual hierarchy and exactly one active area.
assert(html.includes('<nav class="guide-areas"')&&html.includes('href="#mineria" aria-current="page"')&&
  html.includes('<h1 class="lunar-guide-title">')&&html.includes('#mining .lunar-guide-header h1,#mining #mnRoot .mn-scenario-hero h2'),
  'Minería debe conservar la cabecera editorial y la navegación entre áreas');
// The Mining section owns the same heading component as Sales in the shell (main, unión paso 03).
assert(html.includes('class="guide-areas"') && html.includes('class="lunar-guide"'),'Guías debe mostrar la introducción lunar');
assert(!source.includes('class="mn-module-intro"'),'No se debe renderizar una segunda cabecera antigua dentro de Minería');
assert(source.includes("if(root.dataset.guideView==='omega'){paintPlan();paintMonths();omegaCandidateRefresh?.();}"),'Plan Omega debe repintar su proyección y meses en su propia vista, y actualizar la candidata si está montada');
assert(source.includes("if(root.dataset.guideView==='compare'&&toolsOpen())paintMax();"),'Nave Maxeada solo se calcula al abrir las herramientas de comparación');
assert(source.includes("tools.append(max,refinery,shared)"),'no modificar Nave Maxiada'); // main (unión paso 03)
assert(source.includes("e.target.closest('.pk-fb')"),'los filtros de la guía deben conservar delegación de eventos');
console.log('OK — guía visual sin duplicar filtros ni alterar rutas de cálculo.');
