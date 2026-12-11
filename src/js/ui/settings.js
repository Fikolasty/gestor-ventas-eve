// ================= Ajustes y Guía de Uso =================
// Pestañas persistentes, conservando la comparativa minera existente.
const appRoutes={ventas:'ventas',jita:'jita',mining:'mineria',skills:'habilidades',production:'produccion'};
const productionRoutes={plan:'plan',materials:'materiales',result:'resultado',steps:'pasos',industry:'industria'};
// REVISION-1-1 P1: the approved link #produccion/planeacion also enters Planeación (#produccion/plan stays its route).
const productionRouteAliases={planeacion:'plan'};
function syncAppRoute(replace=false){
  const view=document.body.dataset.mmView;
  if(!Object.hasOwn(appRoutes,view))return;
  const hash='#'+appRoutes[view]+(view==='production'?'/'+productionRoutes[ProductionUI.state.tab]:'');
  if(location.hash!==hash){
    if(replace)history.replaceState(null,'',hash);
    else history.pushState(null,'',hash);
  }
}
function applyAppRoute(hash){
  const [path,section,...extra]=hash.slice(1).split('/');
  if(extra.length)return;
  const view=Object.keys(appRoutes).find(key=>appRoutes[key]===path);
  if(!view){
    if(!path&&!section)selectAppModule('ventas',false);
    return;
  }
  if(view!=='production'&&section!==undefined)return;
  const tab=view==='production'?(Object.hasOwn(productionRouteAliases,section??'')?productionRouteAliases[section]:Object.keys(productionRoutes).find(key=>productionRoutes[key]===(section||'plan'))):null;
  if(view==='production'&&!tab)return;
  selectAppModule(view,false,tab);
}
function selectAppModule(name,writeRoute=true,productionTab=null){
  // PI EN PAUSA: conservar la implementación completa para reactivarla en una futura versión.
  // Mientras está oculta en la navegación, no permitir activarla mediante accesos antiguos.
  if(name==='pi')name='ventas';
  if(!['ventas','jita','mining','pi','skills','production'].includes(name))return;
  if(name==='ventas'||name==='jita')activateJitaContext(name==='jita');
  // C.5b: navigation changes the visible workspace, never the Sales inventory.
  document.body.dataset.mmView=name;
  setProductionMenu(false);
  syncProductionMenu();
  $('production').hidden=name!=='production';
  if(name==='production')window.mmProductionShown?.(productionTab);
  document.body.classList.toggle('mm-mining',name==='mining');
  document.body.classList.toggle('mm-pi',name==='pi');
  document.body.classList.toggle('mm-skills',name==='skills');
  document.querySelectorAll('#mmTabs [data-mm-module]').forEach(b=>{
    const active=b.dataset.mmModule===(name==='skills'?'mining':name);
    b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;
    b.classList.toggle('on',active);
  });
  if(name==='mining'){
    $('pi').hidden=true;$('skills').hidden=true;$('settings').hidden=true;$('help').hidden=true;
    $('mining').hidden=false;MineUI.mount($('mnRoot'));MineUI.shown();
  }else if(name==='pi'){
    $('mining').hidden=true;$('skills').hidden=true;$('settings').hidden=true;$('help').hidden=true;
    $('pi').hidden=false;
  }else if(name==='skills'){
    $('mining').hidden=true;$('pi').hidden=true;$('settings').hidden=true;$('help').hidden=true;
    $('skills').hidden=false;mountFittingLibrary($('skillRoot'));
  }else{$('mining').hidden=true;$('pi').hidden=true;$('skills').hidden=true;$('settings').hidden=true;$('help').hidden=true;}
  document.querySelectorAll('.side-i[data-panel="mining"]').forEach(b=>b.setAttribute('aria-pressed',String(name==='mining')));
  if(name==='ventas'||name==='jita')refreshNow();
  if(writeRoute)syncAppRoute();
}
const mmTabs=[...document.querySelectorAll('#mmTabs [data-mm-module]')];
mmTabs.forEach((b,i)=>{
  // «Producción ⌄» is a disclosure: its click only shows the products; choosing one navigates.
  b.addEventListener('click',()=>{
    if(b.dataset.mmModule==='production')setProductionMenu($('mmProductionMenu').hidden);
    else selectAppModule(b.dataset.mmModule);
  });
  b.addEventListener('keydown',e=>{
    const n=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:null;if(n==null)return;
    e.preventDefault();const next=mmTabs[(n+mmTabs.length)%mmTabs.length];
    selectAppModule(next.dataset.mmModule);next.focus();
  });
});

// ---------- «Producción ⌄» disclosure: native buttons, no ARIA menu roles ----------
function setProductionMenu(open){
  const menu=$('mmProductionMenu'),tab=$('mmTabProduction');
  menu.hidden=!open;
  tab.setAttribute('aria-expanded',String(open));
  if(!open)return;
  // Centred 8px under its tab, kept 16px inside the viewport on narrow screens.
  const host=menu.offsetParent,origin=host.getBoundingClientRect(),anchor=tab.getBoundingClientRect(),width=menu.offsetWidth;
  const left=Math.max(16,Math.min(anchor.left+anchor.width/2-width/2,document.documentElement.clientWidth-16-width));
  menu.style.left=(left-origin.left-host.clientLeft)+'px';
  menu.style.top=(anchor.bottom+8-origin.top-host.clientTop)+'px';
}
function syncProductionMenu(){
  const item=document.querySelector('[data-production-product="fuel-blocks"]'),current=document.body.dataset.mmView==='production';
  if(current)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');
  item.querySelector('.mm-prod-check').hidden=!current;
}
{
  const menu=$('mmProductionMenu'),tab=$('mmTabProduction'),item=menu.querySelector('[data-production-product="fuel-blocks"]');
  const inside=node=>tab.contains(node)||menu.contains(node);
  const dismiss=()=>{setProductionMenu(false);tab.focus();};
  item.addEventListener('click',()=>{selectAppModule('production');tab.focus();});
  tab.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'){e.preventDefault();setProductionMenu(true);item.focus();}
  });
  for(const node of [tab,menu]){
    node.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.preventDefault();dismiss();}});
    node.addEventListener('focusout',e=>{if(!inside(e.relatedTarget))setProductionMenu(false);});
  }
  // Pressing the menu's own padding or disabled entry must not move the focus (and close it).
  menu.addEventListener('mousedown',e=>e.preventDefault());
  document.addEventListener('pointerdown',e=>{if(!inside(e.target))setProductionMenu(false);});
  window.addEventListener('resize',()=>setProductionMenu(false));
}

// The main module tabs and Settings/Guide are mutually exclusive workspaces.
document.body.dataset.mmView='ventas';
function mmSyncWorkspaceTabs(){
  const view=document.body.dataset.mmView;
  document.querySelectorAll('#mmTabs [data-mm-module]').forEach(b=>{
    const active=b.dataset.mmModule===(view==='skills'?'mining':view);
    b.setAttribute('aria-selected',String(active));
    b.tabIndex=active?0:-1;
    b.classList.toggle('on',active);
  });
  syncProductionMenu();
}
// v1.0.53: se abren desde el menú lateral, los botones de Antes de empezar y se cierran con su X.
// force=true abre (o solo desplaza si ya está abierto); force=false cierra; sin force alterna.
function togglePanel(id,force){
  if(id==='mining'){selectAppModule(force===false?'ventas':'mining');return;}
  if(!['settings','help'].includes(id))return;
  if(document.body.dataset.mmView==='production'||document.body.classList.contains('mm-mining')||document.body.classList.contains('mm-pi')||document.body.classList.contains('mm-skills'))selectAppModule('ventas');
  const s=$(id),open=force!=null?force:s.hidden;
  if(open){
    const other=id==='settings'?'help':'settings';
    $(other).hidden=true;
    document.querySelectorAll('.side-i[data-panel="'+other+'"]').forEach(x=>x.setAttribute('aria-pressed','false'));
    // Do not call focusOnly(): it closes Sales drawers and destroys view state.
    if(s.hidden)slide(s,true);
    document.body.dataset.mmView=id;
  }else{
    s.hidden=true;
    if(document.body.dataset.mmView===id)document.body.dataset.mmView=JitaContext.active?'jita':'ventas';
  }
  document.querySelectorAll('.side-i[data-panel="'+id+'"]').forEach(x=>x.setAttribute('aria-pressed',String(open)));
  mmSyncWorkspaceTabs();
  if(open)s.scrollIntoView({behavior:MOTION()?'smooth':'auto',block:'start'});
}
// v1.0.11: menú lateral. Escritorio: se contrae a íconos. Móvil: se abre encima con fondo oscuro. Solo en memoria.
{const mob=()=>innerWidth<=900,b=document.body;
 const setC=c=>{b.classList.toggle('side-c',c);$('sideTg').setAttribute('aria-expanded',String(!c));$('sideTg').title=c?'Expandir menú':'Contraer menú';};
 const setO=o=>{b.classList.toggle('side-open',o);$('sideBd').hidden=!o;};
 setC(true); // v1.0.15: siempre empieza contraído (solo íconos)
 $('sideTg').addEventListener('click',()=>{if(mob())setO(false);else setC(!b.classList.contains('side-c'));});
 $('sideFab').addEventListener('click',()=>setO(true));$('sideBd').addEventListener('click',()=>setO(false));
 document.querySelectorAll('.side-i[data-panel]').forEach(x=>{x.setAttribute('aria-pressed','false');x.setAttribute('aria-controls',x.dataset.panel);
   x.addEventListener('click',()=>{if(x.dataset.panel==='mining')selectAppModule('mining');else togglePanel(x.dataset.panel);if(mob())setO(false);});});}
// v1.0.8: X dentro de la sección (fija al bajar)
document.querySelectorAll('.x-close').forEach(b=>b.addEventListener('click',()=>togglePanel(b.dataset.close,false)));
// Home and the brand explicitly restart the volatile workspace. Settings remain
// in the original localStorage key and are restored by the normal boot process.
// No confirmation popup: normal tab navigation never invokes this handler.
const navigateHome=()=>{
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  window.location.reload();
};
$('navHome').addEventListener('click',navigateHome);
// Brand and hero title are native anchors: the browser owns modified clicks,
// middle-click and keyboard activation. Do not intercept them with reload().
// Navigation and compact editorial sections. Original input nodes are moved, never cloned.
(function modernizeSections(){
  document.querySelectorAll('[data-side-module]').forEach(btn=>btn.addEventListener('click',()=>{
    selectAppModule(btn.dataset.sideModule);
    focusOnly('home');
    window.scrollTo({top:0,behavior:MOTION()?'smooth':'auto'});
    if(innerWidth<=900){document.body.classList.remove('side-open');$('sideBd').hidden=true;}
    updateModuleSidebar();
  }));
  function updateModuleSidebar(){
    const active=document.body.classList.contains('mm-pi')?'pi':document.body.classList.contains('mm-mining')?'mining':document.body.classList.contains('mm-skills')?'skills':'ventas';
    document.querySelectorAll('[data-side-module]').forEach(btn=>{
      if(btn.dataset.sideModule===active)btn.setAttribute('aria-current','page');
      else btn.removeAttribute('aria-current');
    });
  }
  document.querySelectorAll('#mmTabs [data-mm-module],[data-production-product="fuel-blocks"]').forEach(btn=>btn.addEventListener('click',updateModuleSidebar));
  $('navHome').addEventListener('click',updateModuleSidebar);
  function tabs(host,groups,labels,keys=[]){
    if(!host||host.dataset.modernized)return;
    host.dataset.modernized='true';
    const scope=host.closest('#settings')?'settings':'help';
    const bar=document.createElement('div');
    bar.className='modern-tabs';bar.setAttribute('role','tablist');
    bar.setAttribute('aria-label',scope==='settings'?tx('module.settings'):tx('module.guide'));
    const buttons=[];
    const activate=i=>{
      groups.forEach((panel,j)=>panel.hidden=j!==i);
      buttons.forEach((btn,j)=>{
        const active=j===i;
        btn.setAttribute('aria-selected',String(active));btn.tabIndex=active?0:-1;
      });
    };
    groups.forEach((panel,i)=>{
      panel.classList.add('modern-panel');
      panel.id='mm-'+scope+'-panel-'+i;
      panel.setAttribute('role','tabpanel');
      const btn=document.createElement('button');
      btn.type='button';btn.className='modern-tab';btn.textContent=labels[i];
      btn.id='mm-'+scope+'-tab-'+i;
      btn.setAttribute('role','tab');btn.setAttribute('aria-controls',panel.id);
      panel.setAttribute('aria-labelledby',btn.id);
      if(keys[i])btn.setAttribute('data-i18n',keys[i]);
      btn.addEventListener('click',()=>activate(i));
      btn.addEventListener('keydown',e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();
        const p=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
        buttons[p].focus();activate(p);
      });
      buttons.push(btn);bar.append(btn);
    });
    host.prepend(bar);groups.forEach(panel=>host.append(panel));activate(0);
  }
  const wrap=document.querySelector('#settings .st-wrap');
  if(wrap){
    // All twelve original fieldsets and the language/market controls are MOVED,
    // never cloned. Contract: Market (0), Skills (1), Taxes (2),
    // Prices/Sales (3..8), Freight/Refining (9..11).
    const originals=[...wrap.children];
    const panels=Array.from({length:4},()=>document.createElement('div'));
    const keys=['settings.tabGeneral','settings.tabPilot','settings.tabPricing','settings.tabFreight'];
    const labels=keys.map(key=>tx(key));
    panels[1].classList.add('c5c-pilot-panel');
    let fieldsets=0,target=0;
    originals.forEach(node=>{
      if(node.matches('fieldset.st')){
        target=fieldsets===0?0:fieldsets<=2?1:fieldsets<=8?2:3;
        fieldsets++;
      }else if(node.classList.contains('st-language'))target=0;
      else if(node.classList.contains('st-sec')){
        target=fieldsets===0?0:fieldsets<=2?1:fieldsets<=8?2:3;
      }
      panels[target].append(node);
    });
    if(fieldsets!==12)throw new Error('C.5b: Settings fieldset contract changed: '+fieldsets);
    const groupTax=panels[1].querySelectorAll('.st-sec');
    const taxSection=[...groupTax].find(node=>node.querySelector('.st-sec-t')?.textContent.includes('Impuestos y Precios'));
    if(taxSection){
      const title=taxSection.querySelector('.st-sec-t'),desc=taxSection.querySelector('.st-sec-i');
      title.setAttribute('data-i18n','settings.groupTaxes');title.textContent=tx('settings.groupTaxes');
      if(desc){desc.setAttribute('data-i18n','settings.groupTaxesHelp');desc.textContent=tx('settings.groupTaxesHelp');}
    }
    const priceSection=document.createElement('div');priceSection.className='st-sec c5b-price-section';
    const title=document.createElement('h3');title.className='st-sec-t';title.setAttribute('data-i18n','settings.groupPrices');title.textContent=tx('settings.groupPrices');
    const desc=document.createElement('p');desc.className='st-sec-i';desc.setAttribute('data-i18n','settings.groupPricesHelp');desc.textContent=tx('settings.groupPricesHelp');
    priceSection.append(title,desc);panels[2].prepend(priceSection);
    // General is always visible inside its tab; retain the original select/listeners.
    const general=panels[0],market=general.querySelector('fieldset.st'),language=general.querySelector('.st-language');
    general.querySelector('.st-sec:not(.st-language)')?.remove();
    market.querySelector('.st-i')?.remove();market.classList.add('c5c-fixed','mm-general-market');
    const legend=market.querySelector('legend');
    legend.querySelector('.st-tt').replaceChildren(document.createTextNode(tx('settings.general.home')));
    legend.querySelector('.st-tt').setAttribute('data-i18n','settings.general.home');
    const active=general.querySelector('#nullMarketActive').closest('.st-f');
    active.querySelector('.st-l').setAttribute('data-i18n','settings.general.active');
    active.querySelector('.st-l').textContent=tx('settings.general.active');
    market.querySelector('.st-g').prepend(active);
    language.className='mm-general-language';
    const pair=document.createElement('div');pair.className='mm-general-pair';pair.append(market,language);
    general.append(pair,general.querySelector('.st-production-default'));
    const help=document.createElement('div');help.className='mm-general-help';
    for(const keys of [['modeTitle','modeHelp'],['priceTitle','priceHelp']]){
      const part=document.createElement('div');
      for(const [i,key]of keys.entries()){
        const node=document.createElement(i?'p':'h4');
        if(key==='priceHelp'){node.id='generalPriceReference';node.className='no-tr';}
        else {const messageKey='settings.general.'+key;node.setAttribute('data-i18n',messageKey);node.textContent=tx(messageKey);}
        part.append(node);
      }
      help.append(part);
    }
    const note=general.querySelector('#nullMarketNote');note.classList.add('no-tr');general.append(help);help.firstElementChild.append(note);
    $('settings').classList.add('mm-general-layout');
    tabs(wrap,panels,labels,keys);
  }
  const help=$('help');
  if(help){
    const hp=help.querySelector('.hp');
    const heads=[...help.querySelectorAll(':scope > h3.sub-h')];
    if(hp&&heads.length>=3){
      const groups=[],labels=['guide.gettingStarted','guide.routes','guide.glossary','guide.privacy'].map(key=>tx(key));
      const first=document.createElement('div');first.append(hp);groups.push(first);
      heads.slice(0,3).forEach((heading,i)=>{
        const panel=document.createElement('div');
        let node=heading;
        while(node&&node!==heads[i+1]&&node.tagName!=='SECTION'){
          const next=node.nextElementSibling;panel.append(node);node=next;
        }
        groups.push(panel);
      });
      const anchor=help.querySelector('p.lead');
      const slot=document.createElement('div');anchor.after(slot);tabs(slot,groups,labels);
    }
  }
  updateModuleSidebar();
})();

// The market selector enhances the ORIGINAL #nullMarketMode select.
// It never creates a second setting or bypasses the legacy change handler.
const MARKET_OPTION_I18N=Object.freeze({
  auto:'market.auto','HY-RWO':'market.hyrwo','UALX-3':'market.ualx','C-J6MT':'market.cj6mt'
});
function syncMarketPicker(){
  const picker=$('marketPicker'),select=$('nullMarketMode'),current=$('marketCurrent');
  if(!picker||!select||!current)return;
  const value=Object.hasOwn(MARKET_OPTION_I18N,select.value)?select.value:'auto';
  const key=MARKET_OPTION_I18N[value];
  if(current.getAttribute('data-i18n')!==key)current.setAttribute('data-i18n',key);
  const label=tx(key);
  if(current.textContent!==label)current.textContent=label;
  picker.querySelectorAll('[data-market-option]').forEach(option=>{
    const selected=option.dataset.marketOption===value;
    option.setAttribute('aria-selected',String(selected));
    option.classList.toggle('is-selected',selected);
  });
}
function initMarketPicker(){
  const picker=$('marketPicker'),select=$('nullMarketMode'),
        trigger=$('marketTrigger'),menu=$('marketOptions');
  if(!picker||!select||!trigger||!menu||picker.dataset.ready)return;
  // Native fallback on browsers without the top layer. A larger z-index cannot
  // escape a clipped Settings drawer or a filter-created stacking context.
  if(typeof menu.showPopover!=='function')return;
  menu.popover='manual';
  picker.dataset.ready='true';
  const options=[...menu.querySelectorAll('[data-market-option]')];
  const close=(restoreFocus=false)=>{
    if(menu.matches(':popover-open'))menu.hidePopover();
    menu.hidden=true;trigger.setAttribute('aria-expanded','false');
    picker.classList.remove('is-open');
    if(restoreFocus)trigger.focus({preventScroll:true});
  };
  const place=()=>{
    const a=trigger.getBoundingClientRect(),v=window.visualViewport;
    const left=v?.offsetLeft||0,top=v?.offsetTop||0,w=v?.width||innerWidth,h=v?.height||innerHeight,pad=8,gap=5;
    if(a.bottom<=top||a.top>=top+h||!trigger.getClientRects().length){close(false);return;}
    const width=Math.min(a.width,w-pad*2);
    Object.assign(menu.style,{position:'fixed',inset:'auto',margin:'0',minWidth:'0',width:width+'px',maxHeight:'290px'});
    const wanted=Math.min(menu.scrollHeight,290),below=Math.max(0,top+h-pad-a.bottom-gap),above=Math.max(0,a.top-top-pad-gap);
    const up=below<wanted&&above>below,available=up?above:below;
    menu.style.maxHeight=Math.min(290,available)+'px';
    const height=menu.getBoundingClientRect().height;
    menu.style.left=Math.max(left+pad,Math.min(a.left,left+w-pad-width))+'px';
    menu.style.top=(up?a.top-gap-height:a.bottom+gap)+'px';
  };
  const open=(focusSelected=false)=>{
    menu.hidden=false;trigger.setAttribute('aria-expanded','true');
    picker.classList.add('is-open');
    menu.showPopover();place();
    if(focusSelected){
      const selected=options.find(x=>x.dataset.marketOption===select.value)||options[0];
      selected.focus();
    }
  };
  const choose=option=>{
    if(!option)return;
    const value=option.dataset.marketOption;
    if(!Object.hasOwn(MARKET_OPTION_I18N,value))return;
    close(true);
    if(select.value!==value){
      select.value=value;
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }else syncMarketPicker();
  };
  // Native fallback is kept if script fails before this exact point.
  syncMarketPicker();
  select.hidden=true;select.tabIndex=-1;trigger.hidden=false;
  trigger.addEventListener('click',()=>menu.hidden?open(false):close(false));
  trigger.addEventListener('keydown',event=>{
    if(['ArrowDown','ArrowUp','Enter',' '].includes(event.key)){
      event.preventDefault();open(true);
      if(event.key==='ArrowUp')options.at(-1).focus();
    }else if(event.key==='Escape'&&!menu.hidden){event.preventDefault();close(true);}
  });
  menu.addEventListener('click',event=>{
    choose(event.target.closest('[data-market-option]'));
  });
  menu.addEventListener('keydown',event=>{
    const pos=options.indexOf(document.activeElement);
    const next=(index)=>options[(index+options.length)%options.length].focus();
    if(event.key==='ArrowDown'){event.preventDefault();next(pos+1);}
    else if(event.key==='ArrowUp'){event.preventDefault();next(pos-1);}
    else if(event.key==='Home'){event.preventDefault();next(0);}
    else if(event.key==='End'){event.preventDefault();next(options.length-1);}
    else if(event.key==='Enter'||event.key===' '){
      event.preventDefault();choose(document.activeElement.closest('[data-market-option]'));
    }else if(event.key==='Escape'){event.preventDefault();close(true);}
    else if(event.key==='Tab')close(false);
  });
  document.addEventListener('pointerdown',event=>{
    if(!menu.hidden&&!picker.contains(event.target))close(false);
  });
  select.addEventListener('change',syncMarketPicker);
  // Keep the popup attached to its trigger when modal scrolling changes layout.
  window.addEventListener('resize',()=>{if(!menu.hidden)close(false);});
  window.visualViewport?.addEventListener('resize',()=>{if(!menu.hidden)close(false);});
  window.addEventListener('scroll',event=>{if(!menu.hidden&&!menu.contains(event.target))place();},true);
  const visibility=new MutationObserver(()=>{if(!menu.hidden&&!trigger.getClientRects().length)close(false);});
  visibility.observe($('settings'),{subtree:true,attributes:true,attributeFilter:['hidden','class']});
  window.addEventListener('pagehide',()=>visibility.disconnect(),{once:true});
}
initMarketPicker();
window.mmSyncMarketPicker=syncMarketPicker;

// C.5b.2: explanatory Settings copy follows the ORIGINAL native skill and tax
// inputs (including ESI updates). These are display-only readings; all existing
// tax/broker/reprocessing calculations and persistence remain in their owners.
function mmUpdateSettingsSkillNotes(){
  const level=id=>Math.min(5,Math.max(0,Number($(id)?.value)||0));
  const rate=id=>{const n=Number($(id)?.value);return Number.isFinite(n)?n.toLocaleString(S.lang==='en'?'en-US':'es-ES',{maximumFractionDigits:3}):'—';};
  const notes={
    skAcc:tx('settings.skillAccNote',{level:level('skAcc'),rate:rate('cTax')}),
    skBR:tx('settings.skillBRNote',{level:level('skBR'),rate:rate('cBroker')}),
    cAbr:tx('settings.skillAbrNote',{level:level('cAbr')}),
    skRep:tx('settings.skillRepNote',{level:level('skRep'),bonus:level('skRep')*3}),
    skRepE:tx('settings.skillRepENote',{level:level('skRepE'),bonus:level('skRepE')*2}),
    skOre:tx(esiProcessingSkills?'settings.skillOreEsiNote':'settings.skillOreNote',{level:level('skOre'),bonus:level('skOre')*2,skill:ORE_SKILL[resolveOre($('rOre')?.value||'Monazite')?.base]||'Ice Processing'})
  };
  if($('skAcc').value==='x')notes.skAcc=tx('settings.skillCustomNote');
  for(const [id,value] of Object.entries(notes)){
    const el=document.querySelector('#settings [data-skill-note="'+id+'"]');
    if(el&&el.textContent!==value){
      const parts=value.split(/([+−-]?\d+(?:[.,]\d+)*%)/g);
      el.replaceChildren(...parts.map((part,i)=>{
        if(i%2===0)return document.createTextNode(part);
        const strong=document.createElement('strong');strong.className='mm-skill-value';strong.textContent=part;return strong;
      }));
    }
  }
  for(const id of ['cStdFac','cStdCorp','refImp']){
    const native=$(id),help=native?.closest('.st-f')?.querySelector('small');if(!help)continue;
    let badge=help.querySelector('.mm-setting-source');
    if(!badge){badge=document.createElement('span');badge.className='mm-setting-source';help.append(badge);}
    badge.textContent=' · '+tx(native.dataset.mmSettingSource==='esi'?'settings.sourceEsi':'settings.sourceManual');
  }
}
window.mmUpdateSettingsSkillNotes=mmUpdateSettingsSkillNotes;
$('settings').addEventListener('input',event=>{
  if(event.target.matches('.c5c-skills select,#cTax,#cBroker,#cStdFac,#cStdCorp,#refImp'))queueMicrotask(mmUpdateSettingsSkillNotes);
});
$('settings').addEventListener('change',event=>{
  if(event.target.matches('.c5c-skills select,#cTax,#cBroker,#cStdFac,#cStdCorp,#refImp'))queueMicrotask(mmUpdateSettingsSkillNotes);
});
// Initial render runs before the Skills bridge is assembled; defer its first
// read until all shared skill state has been initialized.
queueMicrotask(mmUpdateSettingsSkillNotes);

// The two read-only-layout skill/tax grids are always open; the remaining
// Settings groups keep their original drawer behavior.
// v1.0.8: cada grupo de Ajustes es desplegable (empiezan cerrados); se abren con clic o Enter en su título
document.querySelectorAll('#settings fieldset.st').forEach(f=>{const l=f.querySelector('legend');if(!l)return;if(f.classList.contains('c5c-fixed')){f.classList.remove('closed');l.removeAttribute('role');l.removeAttribute('tabindex');l.removeAttribute('aria-expanded');return;}f.classList.add('closed');
  l.tabIndex=0;l.setAttribute('role','button');l.setAttribute('aria-expanded','false');
  const t=()=>{const c=f.classList.toggle('closed');l.setAttribute('aria-expanded',String(!c));};
  l.addEventListener('click',t);l.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();t();}});});
const stAll=open=>document.querySelectorAll('#settings fieldset.st:not(.c5c-fixed)').forEach(f=>{f.classList.toggle('closed',!open);const l=f.querySelector('legend');if(l)l.setAttribute('aria-expanded',String(open));});
$('stOpenAll').addEventListener('click',()=>stAll(true));$('stCloseAll').addEventListener('click',()=>stAll(false));
[['cTax','tax'],['cBroker','broker'],['cBrokerNull','brokerNull'],['cScc','scc'],['cMargin','margin'],['cProd','prod']].forEach(([id,k])=>
  $(id).addEventListener('input',e=>{C[k]=(parseFloat(e.target.value)||0)/100;refresh();}));
[['cSkInst','inst'],['cSkOrd','ord'],['cSkNul','nul']].forEach(([id,k])=>$(id).addEventListener('input',e=>{C.skew[k]=(parseFloat(e.target.value)||0)/100;refresh();}));
[['cRelists','relists'],['cAbr','abr'],['cUmbral','umbral'],['cStdFac','stdFac'],['cStdCorp','stdCorp']].forEach(([id,k])=>
  $(id).addEventListener('input',e=>{C[k]=parseFloat(e.target.value)||0;if(k.startsWith('std')){C[k]=Math.max(-10,Math.min(10,C[k]));brokerFromBR();stFlash('cBroker');}refresh();}));
$('cTick').addEventListener('change',e=>{C.tick=e.target.checked;refresh();});
$('cRelistOn').addEventListener('change',e=>{C.relistOn=e.target.checked;refresh();});
$('cNonMod').addEventListener('input',e=>{const v=parseFloat(e.target.value);C.nullNonMod=isNaN(v)?.9:Math.max(0,v)/100;refresh();});
$('cBulkNull').addEventListener('input',e=>{
  const v=parseFloat(e.target.value);C.nullBulk=Number.isFinite(v)?Math.max(0,Math.min(2,v/100)):.45;refresh();
});
$('qdOn').addEventListener('change',e=>{C.qd.on=e.target.checked;refresh();});
[['cDayMin',0],['cDayMax',1]].forEach(([id,i])=>$(id).addEventListener('input',e=>{C.cDays[i]=Math.max(0,parseFloat(e.target.value)||0);if(C.cDays[1]<C.cDays[0]){if(i===0){C.cDays[1]=C.cDays[0];$('cDayMax').value=C.cDays[1];}else{C.cDays[0]=C.cDays[1];$('cDayMin').value=C.cDays[0];}}refresh();}));
$('cFast').addEventListener('input',e=>{C.fast=Math.max(0,(parseFloat(e.target.value)||0)/100);refresh();});
$('qdMax').addEventListener('input',e=>{C.qd.max=Math.max(0,(parseFloat(e.target.value)||0)/100);refresh();});
$('iceOn').addEventListener('change',e=>{C.ice.on=e.target.checked;refresh();});
$('compressOn').addEventListener('change',e=>{C.compress.on=e.target.checked;refresh();});
$('compressCost').addEventListener('input',e=>{const v=Number(e.target.value);C.compress.cost=Number.isFinite(v)?Math.max(0,v):0;refresh();});
$('refName').addEventListener('input',e=>{C.ref.name=e.target.value.trim();refresh();});
[['refStruct','struct'],['refRig','rig'],['refSec','sec']].forEach(([id,k])=>$(id).addEventListener('change',e=>{C.ref[k]=e.target.value;refresh();}));
$('refImp').addEventListener('change',e=>{C.ref.imp=parseFloat(e.target.value)||0;refresh();});
$('discOn').addEventListener('change',e=>{C.disc.on=e.target.checked;refresh();});
$('discBase').addEventListener('change',e=>{C.disc.base=e.target.value;refresh();});
$('discPct').addEventListener('input',e=>{C.disc.pct=(parseFloat(e.target.value)||0)/100;refresh();});
$('discDays').addEventListener('input',e=>{C.disc.days=parseFloat(e.target.value)||0;refresh();});
$('discLoc').addEventListener('input',refresh);
$('iceNull').addEventListener('change',e=>{C.ice.nullMode=e.target.value;refresh();});
$('iceJita').addEventListener('change',e=>{C.ice.jitaMode=e.target.value;refresh();});
$('iceDisc').addEventListener('input',e=>{C.ice.nullDisc=(parseFloat(e.target.value)||0)/100;refresh();});
$('iceDays').addEventListener('input',e=>{C.ice.nullDays=parseFloat(e.target.value)||0;refresh();});
$('iceRefLoss').addEventListener('input',e=>{C.ice.refLoss=Math.max(0,Math.min(1,(parseFloat(e.target.value)||0)/100));refresh();});
$('cUnder').addEventListener('input',e=>{C.under=(parseFloat(e.target.value)||0)/100;refresh();});
// v1.0.17: ticks
$('cUnderTk').addEventListener('input',e=>{C.underTk=Math.max(0,Math.round(parseFloat(e.target.value)||0));refresh();});
$('cSpreadTk').addEventListener('input',e=>{C.spreadTk=Math.max(0,parseFloat(e.target.value)||0);refresh();});
$('cBaitTk').addEventListener('input',e=>{C.baitTk=Math.max(0,parseFloat(e.target.value)||0);
  Object.values(S.api).forEach(applyBait);S.items.forEach(o=>{if(o.jita){verify(o,false);derive(o);}});refresh();});
$('cNullDays').addEventListener('input',e=>{C.nullDays=parseFloat(e.target.value)||0;refresh();});
function readBB(){
  C.bb.on=$('bbOn').checked;C.bb.tax=(parseFloat($('bbTax').value)||0)/100;C.bb.base=$('bbBase').value;C.bb.special={};
  $('bbSpecial').value.split('\n').forEach(l=>{const m=l.match(/^\s*(.+?)\s*[=:]\s*(no|\d[\d.,]*)\s*%?\s*$/i);if(m)C.bb.special[m[1].toLowerCase()]=/no/i.test(m[2])?'no':(num(m[2])||0)/100;});
}
['bbOn','bbTax','bbBase','bbSpecial','bbAvail','bbLoc','bbExp','bbDesc','bbName'].forEach(id=>$(id).addEventListener(id==='bbOn'||id==='bbBase'?'change':'input',()=>{readBB();refresh();}));

// C.5b.2: one skill-rank UI owner in the Settings module, not a second
// footer script. Native controls stay authoritative for ESI/persistence.
/* Skill ranks: preserve native controls as the source of truth for all existing calculations. */
(()=>{
'use strict';
const ids=['skAcc','skBR','cAbr','skRep','skRepE','skOre'];
const store='marketmoves.skillbooks.v1';
let books={};try{books=JSON.parse(localStorage.getItem(store)||'{}')}catch(_){}
function enhance(native,id,get,set,min){
 if(native.dataset.eveDone)return;
 native.dataset.eveDone='1';native.classList.add('eve-sk-native');
 const group=document.createElement('div');group.className='eve-sk';group.setAttribute('role','group');group.setAttribute('aria-label',id==='mn-rank'?'Skills de Minería':native.closest('label')?.textContent?.split('\n')[0]||id);
 const p=document.createElement('div');p.className='eve-sk-pips';
 const rank=document.createElement('span');rank.className='eve-sk-rank';
 const add=document.createElement('button');add.type='button';add.className='eve-sk-add';
 const minus=document.createElement('button');minus.type='button';minus.className='eve-sk-minus';minus.textContent='−';minus.setAttribute('aria-label','Bajar un nivel');minus.title='Bajar un nivel';
 const marks=[];
 function draw(){const lv=get();const locked=min===0&&books[id]===false&&lv===0;marks.forEach((b,i)=>{const v=i+1;b.className='eve-sk-pip'+(locked?' locked':v<=lv?' trained':'');b.disabled=v<min;b.setAttribute('aria-pressed',String(lv===v));b.title='Nivel '+v});rank.textContent=locked||native.value==='x'?'—':lv+'/5';add.className='eve-sk-add'+(locked?' book':'');add.textContent=locked?'▣':'+';add.title=locked?'Adquirir skillbook':lv===5?'Nivel máximo':'Subir habilidad';add.disabled=lv===5&&!locked;minus.disabled=lv<=min;minus.title=lv<=min?'Nivel mínimo':'Bajar a nivel '+(lv-1);if(id!=='mn-rank'){const card=native.closest('.c5c-skill-card');if(card){card.dataset.skillSource=native.dataset.mmSkillSource||'manual';const badge=card.querySelector('.c5c-skill-source');if(badge)badge.textContent=typeof tx==='function'?tx(native.dataset.mmSkillSource==='esi'?'settings.sourceEsi':'settings.sourceManual'):(native.dataset.mmSkillSource==='esi'?'ESI':'Manual');}}}
 for(let i=1;i<=5;i++){const b=document.createElement('button');b.type='button';b.title='Elegir nivel '+i;b.setAttribute('aria-label','Nivel '+i);b.addEventListener('click',()=>{books[id]=true;set(i);draw()});marks.push(b);p.append(b)}
 add.addEventListener('click',()=>{books[id]=true;localStorage.setItem(store,JSON.stringify(books));set(Math.min(5,Math.max(min,get()+1)));draw()});
 minus.addEventListener('click',()=>{if(get()<=min)return;set(Math.max(min,get()-1));draw()});
 group.addEventListener('contextmenu',e=>{if(min>0)return;e.preventDefault();books[id]=books[id]===false;localStorage.setItem(store,JSON.stringify(books));if(!books[id])set(0);draw()});
 group.append(minus,p,rank,add);
 native.after(group);
 if(id!=='mn-rank'){
  const badge=document.createElement('span');
  badge.className='c5c-skill-source';
  native.closest('.c5c-skill-card')?.append(badge);
 }
 native.addEventListener('change',draw);native.addEventListener('input',draw);
 draw();
 }
function enhanceSettings(){ids.forEach(id=>{const n=document.getElementById(id);if(!n||n.dataset.eveDone)return;enhance(n,id,()=>Number(n.value)||0,v=>{n.dataset.mmSkillSource='manual';n.value=String(v);n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}))},0)})}
function enhanceMining(){
 const root=document.getElementById('mining');if(!root)return;
 const head=[...root.querySelectorAll('.mn-field-title')].find(n=>n.textContent.trim().startsWith('Skills'));if(!head)return;
 const field=head.closest('.mn-config-field');if(!field)return;
 const groups=[...field.querySelectorAll('button')].filter(b=>/^(III|IV|V)(\s|$|\s·)/.test(b.textContent.trim()));
 if(groups.length!==3)return;
 const old=groups[0].parentElement;if(old.dataset.eveDone)return;
 const buttons={3:groups.find(b=>/^III/.test(b.textContent.trim())),4:groups.find(b=>/^IV/.test(b.textContent.trim())),5:groups.find(b=>/^V/.test(b.textContent.trim()))};
 const get=()=>{const x=[3,4,5].find(n=>buttons[n]?.getAttribute('aria-pressed')==='true'||buttons[n]?.classList.contains('active')||buttons[n]?.classList.contains('on'));return x||4};
 enhance(old,'mn-rank',get,v=>buttons[Math.max(3,v)]?.click(),3);
}
let pending=false;function check(){if(pending)return;pending=true;queueMicrotask(()=>{pending=false;enhanceSettings();enhanceMining()})}
// The embedded script may execute after DOMContentLoaded in a distributable;
// initialize immediately when the DOM is already interactive/complete.
const mountSkillLevels=()=>{check();const root=document.getElementById('mining');if(root){const observer=new MutationObserver(check);observer.observe(root,{subtree:true,childList:true});window.addEventListener('pagehide',()=>observer.disconnect(),{once:true})}};
enhanceSettings(); // The original Settings controls already exist before the bundled script.
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountSkillLevels,{once:true});
else mountSkillLevels();
})();

// r5: the approved compact Settings composition. Reparent the existing controls;
// never clone native nodes, listeners or calculation state.
const MM_PRICING_FIELDS=["cSkInst", "cSkOrd", "cSkNul", "cUnderTk", "cBaitTk", "cSpreadTk", "cUnder", "cRelists", "qdOn", "qdMax", "cTick", "cNonMod", "cBulkNull", "cMargin", "cNullDays", "cProd", "iceOn", "iceNull", "iceDisc", "iceJita", "iceDays", "iceRefLoss", "bbOn", "bbTax", "bbBase", "bbAvail", "bbLoc", "bbExp", "bbDesc", "bbSpecial", "discOn", "discBase", "discPct", "discDays", "discLoc"];
function mmUpdatePricingCopy(){
  const host=$('mm-settings-panel-2');if(!host)return;
  const args={market:nullSystem()};
  host.querySelectorAll('fieldset.st').forEach((f,i)=>{
    const key='settings.pricing.group'+i+'.',title=f.querySelector('.st-tt'),sub=f.querySelector('.st-sum');
    title.replaceChildren(document.createTextNode(tx(key+'title',args)),sub);
    sub.textContent=tx(key+'subtitle',args);f.querySelector(':scope>.st-i').textContent=tx(key+'intro',args);
  });
  MM_PRICING_FIELDS.forEach(id=>{
    const field=$(id)?.closest('label'),label=field?.querySelector('.st-l');if(!label)return;
    const key='settings.pricing.'+id+'.',check=label.querySelector('input[type=checkbox]');
    if(check)label.replaceChildren(check,document.createTextNode(' '+tx(key+'label',args)));
    else label.textContent=tx(key+'label',args);
    const help=field.querySelector('small');if(help)help.textContent=tx(key+'help',args);
  });
}
function mmMountCompactSettings(){
  document.body.classList.add('mm-settings-compact');
  for(const [id,split]of [['mm-settings-panel-2',3],['mm-settings-panel-3',2]]){
    const host=$(id),groups=[...host.querySelectorAll('fieldset.st')];
    for(const nodes of [groups.slice(0,split),groups.slice(split)]){
      const lane=document.createElement('div');lane.className='mm-settings-lane';nodes.forEach(n=>lane.append(n));host.append(lane);
    }
    host.querySelectorAll('select,input[type=text]').forEach(n=>n.closest('label')?.classList.add('mm-settings-wide-field'));
  }
  $('bbSpecial').closest('label').classList.add('mm-settings-special');
  // Removing these actions applies to Settings only; Reset remains independent.
  $('stOpenAll').closest('.st-tools-group').hidden=true;
  mmUpdatePricingCopy();
}
mmMountCompactSettings();

// Presentation only: all pilot cards use the largest intrinsic content height.
// No cloned inputs, financial calculations, storage writes or network requests.
(function mountPilotCardSizing(){
  const host=$('mm-settings-panel-1'),settings=$('settings');
  if(!host||!settings)return;
  let pending=0;
  function measure(){
    pending=0;
    if(settings.hidden||host.hidden)return;
    const cards=[...host.querySelectorAll('.c5c-skill-card,.c5c-taxes .st-f')];
    host.classList.add('mm-measure-pilot-cards');
    let height=0;
    try{height=Math.ceil(Math.max(...cards.map(card=>card.getBoundingClientRect().height)));}
    finally{host.classList.remove('mm-measure-pilot-cards');}
    if(height>0&&host.style.getPropertyValue('--mm-pilot-card-height')!==height+'px')host.style.setProperty('--mm-pilot-card-height',height+'px');
  }
  const schedule=()=>{if(!pending)pending=requestAnimationFrame(measure);};
  const widths=new WeakMap();
  const resize=new ResizeObserver(entries=>{let changed=false;for(const entry of entries){const w=entry.contentRect.width;changed=changed||widths.get(entry.target)!==w;widths.set(entry.target,w);}if(changed)schedule();});
  host.querySelectorAll('.c5c-fixed>.st-g').forEach(grid=>resize.observe(grid));
  const changes=new MutationObserver(schedule);
  changes.observe(settings,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden']});
  document.fonts?.ready.then(schedule);
  schedule();
})();
