// Candidate product route; never mount on the published host before OQS certification.
// D5: one guard for every Omega side effect (hook, mount and Omega cache writes in mining.js).
// Exact allow-list on the parsed URL, never text matching: file: without host (file:///...) or
// http: on hostname localhost/127.0.0.1 with any port and no credentials. Everything else is blocked
// (https/ws/ftp/custom schemes, file://server, [::1], subdomains, "localhost" in path/query/hash).
function omegaCandidateHost(){
  let url;
  try{url=new URL(location.href);}catch(e){return false;}
  if(url.protocol==='file:')return url.host==='';
  return url.protocol==='http:'&&(url.hostname==='localhost'||url.hostname==='127.0.0.1')&&url.username===''&&url.password==='';
}
let omegaPilotSkills=null;
if(omegaCandidateHost())window.mmOmegaSkills=record=>{
  omegaPilotSkills=record&&Array.isArray(record.skills)?{
    id:record.id,name:record.name,levels:Object.fromEntries(record.skills.map(s=>[s.skill_id,s.active_skill_level])),
    points:Object.fromEntries(record.skills.filter(s=>Number.isSafeInteger(s.skillpoints_in_skill)&&s.skillpoints_in_skill>=0).map(s=>[s.skill_id,s.skillpoints_in_skill])),
    completeSP:record.skills.every(s=>Number.isSafeInteger(s.skillpoints_in_skill)&&s.skillpoints_in_skill>=0&&s.trained_skill_level===s.active_skill_level)}:null;
  window.dispatchEvent(new Event('omega-pilot-skills'));
};
const OmegaProductView = Object.freeze({
  mount(page, legacy, market) {
    if (!omegaCandidateHost()) return;
    const keysByText=new Map();
    const translationKey = en=>'omega.product.'+en.toLowerCase().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'');
    const node = (tag, cls = '', label = '') => {
      const el = document.createElement(tag);
      el.className = cls;
      if (label) el.textContent = label;
      if(keysByText.has(label))el.dataset.i18n=keysByText.get(label);
      return el;
    };
    const t = (es, en) => {
      const key=translationKey(en),value=tx(key);
      const label=value===key?(document.documentElement.lang==='en'?en:es):value;
      if(value!==key)keysByText.set(label,key);
      return label;
    };
    const number = n => Number.isFinite(n) ? new Intl.NumberFormat(document.documentElement.lang || 'es', {maximumFractionDigits: 2}).format(Object.is(n,-0)?0:n) : '—';
    const moneyCell=value=>{const cell=node('td');cell.append(node('span',Number.isFinite(value)?value>0?'isk-pos':value<0?'isk-neg':'':'',number(value)),document.createTextNode(' '),node('small','omega-product-unit','ISK'));return cell;};
    const duration=n=>{
      if(!Number.isFinite(n))return '—';const mins=Math.ceil(Math.abs(n));
      return (n<0?'−':'')+Math.floor(mins/1440)+'D '+Math.floor(mins%1440/60)+'H '+mins%60+'M';
    };
    const section = node('section', 'omega-product');
    section.dataset.omegaProduct = 'candidate';
    const heading=page.querySelector('.mn-scenario-hero h2');
    if(heading){
      heading.removeAttribute('data-i18n');heading.classList.add('omega-candidate-heading');
      const first=node('span','guide-title-text',t('PLAN','OMEGA')),second=node('span','omega-candidate-accent',t('OMEGA','PLAN'));
      heading.replaceChildren(first,document.createTextNode(' '),second);
    }
    const note = node('p', '', t('Candidata local · validación pendiente. Configura una operación y revisa sus resultados sin alterar tu plan anterior.', 'Local candidate · validation pending. Configure an operation without changing your previous plan.'));
    const nav = node('div', 'omega-product-tabs');
    const panels = Object.fromEntries(OmegaNavigation.tabs.map(key => [key, node('section', 'omega-product-panel')]));
    section.append(note, nav, ...Object.values(panels));
    page.insertBefore(section, legacy);
    const fields = {};
    const stored = (() => { try { return OmegaPersistence.load(localStorage); } catch { return {status:'read-failed'}; } })();
    const draft = stored.library?.draft || {};
    // Version 1 backups predating staged training/refinery profiles can still
    // load under the exact old semantics. No stored record is rewritten.
    const compatibilityDefaults=settings=>({
      security:'nullsec',starter:false,upgradeInvestment:null,refineryProfileMode:'shared',refineryR:0,refineryRe:0,refineryOp:0,
      refineryRig:'none',refinerySec:'high',refineryStruct:'athanor',refineryImplant:0,...settings
    });
    let library=stored.status==='ok'?stored.library:OmegaPersistence.empty();
    const scenarioBar=node('div','omega-product-grid');
    const scenarioActions=node('div','omega-product-actions');
    const scenarioList=node('select');scenarioList.setAttribute('aria-label',t('Escenarios guardados','Saved scenarios'));
    const scenarioName=node('input');scenarioName.type='text';scenarioName.maxLength=120;
    scenarioName.placeholder=t('Nombre del escenario','Scenario name');
    scenarioName.setAttribute('aria-label',scenarioName.placeholder);
    scenarioName.dataset.i18nPlaceholder=translationKey('Scenario name');
    scenarioName.dataset.i18nAriaLabel=translationKey('Scenario name');
    scenarioList.dataset.i18nAriaLabel=translationKey('Saved scenarios');
    // D13: explicit saves keep ESI ID, levels and SP locally and in backups; say so where saving happens.
    const esiRetentionNote=()=>node('p','omega-product-note omega-esi-retention',t('Guardar un perfil o escenario ESI conserva el ID del personaje, sus niveles de habilidad y SP en este navegador y en el respaldo exportado.','Saving an ESI profile or scenario keeps the character ID, skill levels and SP in this browser and in exported backups.'));
    scenarioBar.append(scenarioList,scenarioName);panels.scenario.append(scenarioBar,scenarioActions,esiRetentionNote());
    const storageNotice = node('p','omega-product-note');storageNotice.setAttribute('role','status');
    const group = (parent, es, en) => {
      parent.append(node('h3','',t(es,en)));
      const descriptions={
        'Mining Operation':t('Elige el fitting y el recurso compatible. Las horas y los días determinan el volumen de cada período.','Choose the fitting and compatible resource. Hours and days determine each period’s volume.'),
        'Fleet Composition':t('Cada cuenta minera usa el perfil seleccionado. Una cuenta de apoyo no aporta extracción propia.','Each mining account uses the selected profile. A support account does not contribute its own extraction.'),
        'Training simulation':t('Los requisitos se desbloquean según la cola simulada; no se aplica una mejora antes de entrenarla.','Requirements unlock using the simulated queue; upgrades are not applied before training.'),
        'Commercial settings':t('Usa las cotizaciones disponibles o un precio manual explícito. Sin datos completos no se calcula un saldo.','Use available quotes or an explicit manual price. A balance is unavailable when data is incomplete.')
      };
      if(descriptions[en])parent.append(node('p','omega-product-note',descriptions[en]));
      const grid = node('div','omega-product-grid'); parent.append(grid); return grid;
    };
    const field = (parent,key,es,en,options,initial,limits={}) => {
      const wrapper = node('label','omega-product-field');
      wrapper.append(node('span','',t(es,en)));
      const input = node(options ? 'select' : 'input');
      input.dataset.omegaCandidateField = key;
      if(options) for (const [value,name] of options) {
        const opt = node('option','',name); opt.value = value; input.append(opt);
      } else {
        input.type = limits.type||'number';
        if(input.type==='text')input.maxLength=160;
        input.min = limits.min ?? '0'; input.step = limits.step ?? 'any';
        if (limits.max != null) input.max = limits.max;
      }
      input.value = draft[key] ?? initial ?? '';
      wrapper.append(input); parent.append(wrapper); fields[key]=input;
      return input;
    };
    const activityOf=key=>String(key||'').split('-')[0];
    const canRefine=key=>['ice','moon'].includes(activityOf(key));
    const compatibleMaterials=category=>market.materials.filter(m=>m.cat===category).sort((a,b)=>{
      const rarity=m=>Number(m.grp?.match(/R(64|32|16|8|4)/)?.[1]||0);
      return (category==='moon'?rarity(b)-rarity(a):0)||a.n.localeCompare(b.n,'en');
    });
    const variantLabel=key=>{
      const entry=OmegaCatalog.variants[key];
      if(!entry)return key;
      const tier=key.endsWith('-t1')||key.endsWith('basic')?'T1':key.endsWith('-t2')||key.includes('tech-ii')?'T2':t('Facción','Faction');
      const activity={ice:'Ice',gas:'Gas',moon:'Moon'}[key.split('-')[0]]||key.split('-')[0];
      return entry.hullName+' · '+activity+' '+tier+
        (entry.legacyPerformance?' · '+t('Parcial histórico','Historical partial'):'');
    };
    const scenario = panels.scenario;
    const operation = group(scenario,'Operación minera','Mining Operation');
    field(operation,'variant','Fitting','Fitting',Object.keys(OmegaCatalog.variants).map(k=>[k,variantLabel(k)]),'gas-tech-ii');
    const material = field(operation,'materialId','Material','Material',market.materials.map(m=>[String(m.id),m.n]),'');
    field(operation,'format','Formato','Format',[['raw',t('Sin comprimir','Uncompressed')],['compressed',t('Comprimido','Compressed')]],'compressed');
    field(operation,'hours','Horas al día','Hours per day',null,3,{max:24});
    field(operation,'days','Días al mes','Days per month',null,30,{max:30,step:1});
    field(operation,'uptime','Fracción activa (0–1)','Active fraction (0–1)',null,1,{max:1,step:.01});
    field(operation,'horizon','Horizonte (meses)','Horizon (months)',[1,3,6,12].map(x=>[String(x),String(x)]),'1');
    field(operation,'security','Zona','Security',[['highsec','Highsec'],['lowsec','Lowsec'],['nullsec','Nullsec'],['wormhole','Wormhole']],'nullsec');
    field(operation,'operationSystem','Sistema de operación','Operation system',null,'',{type:'text'});
    field(operation,'operationStructure','Estructura de operación','Operation structure',null,'',{type:'text'});
    const mandatoryImplants=node('p','omega-product-note');operation.after(mandatoryImplants);
    const historicalNotice=node('p','omega-product-note');mandatoryImplants.after(historicalNotice);
    const compressionNote=node('p','omega-product-note',t('La valoración comprimida supone acceso a compresión en la operación o después de ella.','Compressed valuation assumes access to compression during or after the operation.'));
    mandatoryImplants.after(compressionNote);
    const fleet = group(scenario,'Composición de flota','Fleet Composition');
    field(fleet,'accounts','Cuentas Omega','Omega Accounts',null,1,{min:1,max:100,step:1});
    field(fleet,'profile','Habilidad del minero','Miner Skills',[['All 5','All V'],['All 4','All IV'],['All 0','All 0'],['minimum',t('Gas T2 · mínimo','Gas T2 · minimum')],['mixed','Barge IV / Exhumers IV'],['custom',t('Personalizado','Custom')],['esi',t('Personaje ESI actual','Current ESI character')]],'All 5');
    field(fleet,'support','Apoyo','Fleet Support',[['',t('Sin apoyo','No support')],['porpoise-r2','Porpoise'],['orca','Orca'],['rorqual-r2','Rorqual']],'');
    field(fleet,'boosterProfile','Habilidad del booster','Booster Skills',[['All 5','All V'],['All 4','All IV'],['All 0','All 0'],['custom',t('Personalizado','Custom')],['esi',t('Personaje ESI actual','Current ESI character')]],'All 5');
    field(fleet,'core','Industrial Core','Industrial Core',[['false','Off'],['true','On']],'false');
    field(fleet,'coverage','Cobertura del boost (0–1)','Boost coverage (0–1)',null,1,{max:1,step:.01});
    field(fleet,'coreUptime','Fracción activa del Core (0–1)','Core active fraction (0–1)',null,1,{max:1,step:.01});
    field(fleet,'mindlink','Mindlink','Mindlink',[['','—'],...Object.keys(OmegaCatalog.mindlinks).map(x=>[x,x])],'');
    field(fleet,'implant','Implante','Implant',[['','—'],...Object.keys(OmegaCatalog.implants).map(x=>[x,x])],'');
    field(fleet,'deploy','Drone','Drone',[['false','Off'],['true','On']],'false');
    field(fleet,'charges','Cargas','Charges',[['range','Optimization · Efficiency · Field Enhancement'],['preservation','Optimization · Efficiency · Equipment Preservation']],'range');
    const groupDetails=node('details','omega-product-skill-details');
    groupDetails.append(node('summary','',t('Grupos mineros adicionales','Additional mining groups')));
    groupDetails.append(node('p','omega-product-note',t('Distribuye parte de las cuentas totales entre otros fittings y perfiles. El grupo principal conserva las cuentas restantes.','Allocate some of the total accounts to other fittings and profiles. The primary group retains the remaining accounts.')));
    const otherContainer=node('div');groupDetails.append(otherContainer);scenario.append(groupDetails);
    let otherGroups=Array.isArray(draft.otherGroups)?structuredClone(draft.otherGroups):[];
    const drawGroups=()=>{
      otherContainer.replaceChildren();
      for(const [index,group] of otherGroups.entries()){
        const row=node('div','omega-product-grid');
        const groupField=(label,key,items)=>{
          const wrap=node('label','omega-product-field');wrap.append(node('span','',label));
          const control=node(items?'select':'input');
          if(items)for(const [value,name] of items){const option=node('option','',name);option.value=value;control.append(option);}
          else{control.type='number';control.min=key==='referredSP'?'0':'1';control.max=key==='referredSP'?'1000000':'99';control.step='1';}
          control.value=group[key]??'';
          control.onchange=()=>{
            group[key]=key==='count'?Number(control.value):key==='deploy'?control.value==='true':control.value;
            if(key==='train')group[key]=control.value==='true';
            if(key==='referredSP')group[key]=Number(control.value);
            if(key==='profile'||key==='variant')delete sellerRates['miner-'+(index+2)];
            if(key==='profile'){
              if(group.profile==='custom')group.customSkills??={};
              drawGroups();
            }
            render(true);
          };
          wrap.append(control);row.append(wrap);
        };
        groupField(t('Fitting','Fitting'),'variant',Object.keys(OmegaCatalog.variants).map(k=>[k,variantLabel(k)]));
        groupField(t('Perfil','Profile'),'profile',[['All 5','All V'],['All 4','All IV'],['All 0','All 0'],['minimum',t('Gas T2 · mínimo','Gas T2 · minimum')],['mixed','Barge IV / Exhumers IV'],['custom',t('Perfil guardado','Saved profile')]]);
        groupField(t('Cuentas','Accounts'),'count',null);
        groupField(t('Implante','Implant'),'implant',[['','—'],...Object.keys(OmegaCatalog.implants).map(k=>[k,k])]);
        groupField('Drone','deploy',[['false','Off'],['true','On']]);
        if(group.profile==='custom'){
          const label=node('label','omega-product-field'),select=node('select');
          label.append(node('span','',t('Copiar habilidades guardadas','Copy saved skills')));
          const initial=node('option','',t('Perfil actual del grupo','Current group profile'));initial.value='';select.append(initial);
          for(const p of library.profiles){const option=node('option','',p.name);option.value=p.id;select.append(option);}
          select.onchange=()=>{const profile=library.profiles.find(p=>p.id===select.value);if(profile){group.customSkills={...profile.skills};group.customSP={...profile.points};group.attributes={...profile.attributes};delete sellerRates['miner-'+(index+2)];render(true);}};
          label.append(select);row.append(label);
          group.train??=false;group.referredSP??=0;
          groupField(t('Entrenar requisitos','Train requirements'),'train',[['false',t('No','No')],['true',t('Sí','Yes')]]);
          groupField(t('SP referidos','Referral SP'),'referredSP',null);
        }
        const remove=node('button','omega-product-button',t('Quitar grupo','Remove group'));remove.type='button';
        remove.onclick=()=>{
          otherGroups.splice(index,1);
          for(const key of Object.keys(sellerRates))if(/^miner-\d+$/.test(key)&&Number(key.split('-')[1])>=index+2)delete sellerRates[key];
          drawGroups();render(true);
        };row.append(remove);otherContainer.append(row);
      }
    };
    const addGroupControl=node('button','omega-product-button',t('Añadir grupo','Add group'));addGroupControl.type='button';
    addGroupControl.onclick=()=>{if(otherGroups.length>=99)return;otherGroups.push({variant:fields.variant.value,profile:'All 5',count:1,implant:'',deploy:false});drawGroups();render(true);};
    groupDetails.append(addGroupControl);drawGroups();
    const customFields={};
    for(const [key,label] of [['customMinerSkills',t('Habilidades individuales del minero','Individual miner skills')],['customBoosterSkills',t('Habilidades individuales del booster','Individual booster skills')]]){
      const details=node('details','omega-product-skill-details');details.append(node('summary','',label));
      details.append(node('p','omega-product-note',t('Nivel 0 indica habilidad no entrenada en este perfil hipotético.','Level 0 indicates an untrained skill in this hypothetical profile.')));
      const grid=node('div','omega-product-grid'),inputs={},spInputs={};
      const spKey=key==='customMinerSkills'?'customMinerSP':'customBoosterSP';
      for(const [skill,meta] of Object.entries(OmegaCatalog.skills)){
        const wrapper=node('label','omega-product-field'),select=node('select');
        wrapper.append(node('span','',skill));
        for(let level=0;level<=5;level++){const option=node('option','',String(level));option.value=String(level);select.append(option);}
        select.value=String(draft[key]?.[meta.id]??0);wrapper.append(select);grid.append(wrapper);inputs[meta.id]=select;
        const spWrapper=node('label','omega-product-field'),sp=node('input');sp.type='number';sp.min='0';sp.step='1';
        sp.value=draft[spKey]?.[meta.id]??'';spWrapper.append(node('span','',skill+' · SP'),sp);grid.append(spWrapper);spInputs[meta.id]=sp;
      }
      details.append(grid);scenario.append(details);customFields[key]={details,inputs,spInputs,spKey};
    }
    const training = group(scenario,'Entrenamiento simulado','Training simulation');
    field(training,'train','Entrenar requisitos del fitting','Train fitting requirements',[['false',t('No','No')],['true',t('Sí','Yes')]],'false');
    field(training,'starter','Empezar con barcaza de transición','Start with bridge barge',[['false',t('No','No')],['true',t('Sí','Yes')]],'false');
    field(training,'upgradeInvestment','Inversión incremental por mejora (ISK/minero)','Incremental upgrade investment (ISK/miner)',null,'');
    const starterNotice=node('p','omega-product-note');training.after(starterNotice);
    field(training,'attributeValue','Atributos uniformes (simulación)','Uniform attributes (simulation)',null,20,{min:1,max:50});
    field(training,'referredSP','SP referidos por minero','Referral SP per miner',null,0,{max:1000000,step:1});
    field(training,'boosterTrain','Entrenar booster','Train booster',[['false',t('No','No')],['true',t('Sí','Yes')]],'false');
    field(training,'boosterReferredSP','SP referidos del booster','Booster referral SP',null,0,{max:1000000,step:1});
    const attributesDetails=node('details','omega-product-skill-details');attributesDetails.append(node('summary','',t('Atributos individuales','Individual attributes')));
    attributesDetails.append(node('p','omega-product-note',t('Si dejas un atributo vacío, se usa el valor uniforme de simulación.','Leave an attribute blank to use the uniform simulation value.')));
    const attributesGrid=node('div','omega-product-grid'),attributeInputs={};
    const boosterAttributesGrid=node('div','omega-product-grid'),boosterAttributeInputs={};
    attributesDetails.append(node('h3','',t('Atributos del minero','Miner attributes')));
    for(const key of ['memory','intelligence','perception','willpower','charisma']){
      const label=node('label','omega-product-field'),input=node('input');input.type='number';input.min='1';input.max='50';input.step='.1';
      input.value=draft.trainingAttributes?.[key]??'';label.append(node('span','',key),input);attributesGrid.append(label);attributeInputs[key]=input;
      const boosterLabel=node('label','omega-product-field'),boosterInput=node('input');boosterInput.type='number';boosterInput.min='1';boosterInput.max='50';boosterInput.step='.1';
      boosterInput.value=draft.boosterTrainingAttributes?.[key]??'';boosterLabel.append(node('span','',key),boosterInput);boosterAttributesGrid.append(boosterLabel);boosterAttributeInputs[key]=boosterInput;
    }
    const boosterAttributesHeading=node('h3','',t('Atributos del booster','Booster attributes'));
    attributesDetails.append(attributesGrid,boosterAttributesHeading,boosterAttributesGrid);scenario.append(attributesDetails);
    const profileDetails=node('details','omega-product-skill-details');profileDetails.append(node('summary','',t('Mis personajes','My Characters')));
    const profileGrid=node('div','omega-product-grid');
    const savedProfile=node('select');savedProfile.setAttribute('aria-label',t('Perfil guardado','Saved profile'));
    const savedProfileName=node('input');savedProfileName.type='text';savedProfileName.maxLength=120;
    savedProfileName.placeholder=t('Nombre del personaje','Character name');savedProfileName.setAttribute('aria-label',savedProfileName.placeholder);
    const profileRole=node('select');
    for(const [key,label] of [['miner',t('Minero','Miner')],['booster','Booster']]){
      const option=node('option','',label);option.value=key;profileRole.append(option);
    }
    profileRole.setAttribute('aria-label',t('Rol del perfil','Profile role'));
    profileGrid.append(savedProfile,savedProfileName,profileRole);
    profileDetails.append(esiRetentionNote(),profileGrid);scenario.append(profileDetails);
    const fittingDetails=node('details','omega-product-skill-details');fittingDetails.append(node('summary','',t('Mis fittings','My Fittings')));
    fittingDetails.append(node('p','omega-product-note',t('Los EFT personalizados se conservan como referencia. No se aplican al cálculo hasta validar sus módulos y requisitos.','Custom EFTs are kept as references. They are not used in calculations until modules and requirements are validated.')));
    const fittingGrid=node('div','omega-product-grid');
    const savedFit=node('select');savedFit.setAttribute('aria-label',t('Fitting guardado','Saved fitting'));
    const fitTitle=node('input');fitTitle.type='text';fitTitle.maxLength=120;fitTitle.placeholder=t('Nombre del fitting','Fitting name');fitTitle.setAttribute('aria-label',fitTitle.placeholder);
    const eftText=node('textarea','omega-product-plan');eftText.maxLength=50000;eftText.rows=10;eftText.setAttribute('aria-label','EFT');
    fittingGrid.append(savedFit,fitTitle);fittingDetails.append(fittingGrid,eftText);scenario.append(fittingDetails);
    const commerce = group(scenario,'Comercialización','Commercial settings');
    field(commerce,'market','Mercado de referencia','Reference market',[['Jita','Jita 4-4'],['Amarr','Amarr'],['Dodixie','Dodixie'],['Rens','Rens'],['Hek','Hek'],['origin',t('Sistema de origen','Origin system')],['refinery',t('Sistema de reproceso','Refinery system')]],'Jita');
    field(commerce,'saleSystem','Destino de venta','Sale destination',null,'',{type:'text'});
    field(commerce,'saleStructure','Estación de referencia (nombre exacto)','Reference station (exact name)',null,'',{type:'text'});
    field(commerce,'refinerySystem','Sistema de reproceso','Refinery system',null,'',{type:'text'});
    field(commerce,'refineryStructure','Estructura de reproceso','Refinery structure',null,'',{type:'text'});
    field(commerce,'refineryAtOrigin','Ubicación del reproceso','Reprocessing location',[['true',t('En el origen','At origin')],['false',t('Traslado adicional','Additional transport')]],'true');
    field(commerce,'priceMode','Precio','Price',[['buy','Jita Buy'],['sell','Jita Sell'],['7d',t('Promedio regional 7D','Regional average 7D')],['30d',t('Promedio regional 30D','Regional average 30D')],['buyback','Buyback'],['manual',t('Manual','Manual')]],'buy');
    field(commerce,'saleMode','Modalidad de venta','Sale method',[['buy',t('Venta a Buy Orders','Sell to Buy Orders')],['sell',t('Publicar Sell Order','Place Sell Order')],['direct',t('Venta directa','Direct sale')]],'buy');
    field(commerce,'sellerMode','Vendedor','Seller',[['manual',t('Tasas manuales','Manual rates')],['auto',t('Menor coste entre perfiles','Lowest cost among profiles')]],'manual');
    field(commerce,'buybackBasis','Base Buyback','Buyback basis',[['buy','Buy'],['sell','Sell']],'buy');
    field(commerce,'buybackPct','Porcentaje Buyback (%)','Buyback percentage (%)',null,'',{max:100});
    field(commerce,'manualPrice','Precio manual por unidad','Manual price per unit',null,'');
    field(commerce,'plexPrice','Precio PLEX manual','Manual PLEX price',null,'');
    field(commerce,'plexPerAccount','PLEX por cuenta','PLEX per account',null,500,{step:1});
    field(commerce,'investment','Inversión inicial manual de flota (ISK)','Manual initial fleet investment (ISK)',null,'');
    const investmentNotice=node('p','omega-product-note',t('Incluye el fitting inicial de cada cuenta, los libros que falten y los consumibles iniciales; no incluyas mejoras posteriores dos veces. Los costes desconocidos requieren un importe manual explícito.','Include each account’s initial fitting, missing skillbooks and initial consumables; do not count later upgrades twice. Unknown costs require an explicit manual amount.'));
    commerce.after(investmentNotice);
    field(commerce,'taxPct','Sales Tax (%)','Sales Tax (%)',null,'',{max:100});
    field(commerce,'brokerPct','Broker Fee (%)','Broker Fee (%)',null,'',{max:100});
    field(commerce,'relistPct','Relist Fee (%)','Relist Fee (%)',null,0,{max:100});
    field(commerce,'courier','Transporte','Transport',[['false',t('Sin transporte','No transport')],['true','Courier · SIGMA']],'false');
    field(commerce,'refineryYieldPct','Rendimiento manual de refinería (%)','Manual refinery yield (%)',null,'',{max:100});
    field(commerce,'refineryFeePct','Tarifa de refinería (%)','Refinery fee rate (%)',null,.5,{max:100});
    field(commerce,'refineryProfileMode','Origen del perfil de refinería','Refinery profile source',[
      ['shared',t('Ajustes compartidos','Shared settings')],['manual-profile',t('Perfil explícito','Explicit profile')]],'shared');
    const refineryProfileDetails=node('details','omega-product-skill-details');
    refineryProfileDetails.append(node('summary','',t('Perfil de reprocesamiento','Reprocessing profile')));
    refineryProfileDetails.append(node('p','omega-product-note',t('Si introduces un rendimiento manual, tiene prioridad sobre el perfil seleccionado. Déjalo vacío para usar las habilidades, estructura, rig, seguridad e implante.','A manual yield overrides the selected profile. Leave it blank to use skills, structure, rig, security and implant.')));
    const refineryProfileGrid=node('div','omega-product-grid');refineryProfileDetails.append(refineryProfileGrid);scenario.append(refineryProfileDetails);
    const refineryLevels=[0,1,2,3,4,5].map(l=>[String(l),['0','I','II','III','IV','V'][l]]);
    field(refineryProfileGrid,'refineryR','Reprocessing (habilidad)','Reprocessing skill',refineryLevels,'0');
    field(refineryProfileGrid,'refineryRe','Reprocessing Efficiency','Reprocessing Efficiency',refineryLevels,'0');
    field(refineryProfileGrid,'refineryOp','Habilidad del material','Material processing skill',refineryLevels,'0');
    field(refineryProfileGrid,'refineryRig','Rig de reproceso','Reprocessing rig',[['none',t('Sin rig','No rig')],['t1','T1'],['t2','T2']],'none');
    field(refineryProfileGrid,'refinerySec','Seguridad de refinería','Refinery security',[['high','Highsec'],['low','Lowsec'],['null','Nullsec']],'high');
    field(refineryProfileGrid,'refineryStruct','Tipo de refinería','Refinery type',[['athanor','Athanor'],['tatara','Tatara']],'athanor');
    field(refineryProfileGrid,'refineryImplant','Implante de reproceso','Reprocessing implant',[[0,'0%'],[.01,'1%'],[.02,'2%'],[.04,'4%']],'0');
    const sellerDetails=node('details','omega-product-skill-details');
    sellerDetails.append(node('summary','',t('Tasas por vendedor','Rates by seller')));
    sellerDetails.append(node('p','omega-product-note',t('Introduce las tasas vigentes de cada perfil. Si faltan datos de un vendedor, no se recomendará automáticamente otro.','Enter each profile’s current rates. If data for any seller is missing, another will not be automatically recommended.')));
    const sellerGrid=node('div','omega-product-grid');sellerDetails.append(sellerGrid);scenario.append(sellerDetails);
    let sellerRates=draft.sellerRates?structuredClone(draft.sellerRates):{};
    const drawSellers=()=>{
      sellerGrid.replaceChildren();
      const ids=['miner',...otherGroups.flatMap((g,i)=>g.virtual?[]:['miner-'+(i+2)]),...(fields.support.value?['booster']:[])];
      for(const id of ids){
        sellerRates[id]??={tax:null,broker:null,relist:null};
        sellerGrid.append(node('strong','',id));
        for(const [key,label] of [['tax','Sales Tax (%)'],['broker','Broker Fee (%)'],['relist','Relist Fee (%)']]){
          const wrapper=node('label','omega-product-field'),input=node('input');input.type='number';input.min='0';input.max='100';input.step='any';
          input.value=sellerRates[id][key]??'';
          input.onchange=()=>{sellerRates[id][key]=input.value===''?null:Number(input.value);render(true);};
          wrapper.append(node('span','',label),input);sellerGrid.append(wrapper);
        }
      }
    };
    drawSellers();
    scenario.append(node('p','omega-product-note',t('El reproceso usa Sell para estimar la base de tarifa. Elige si requiere un traslado adicional.','Reprocessing uses Sell to estimate the fee basis. Choose whether additional transport is required.')));
    const update = node('button','omega-product-button',t('Actualizar cotización','Refresh quote'));
    update.type='button'; scenario.append(update,storageNotice);
    const go = node('button','omega-product-button',t('Ver resultados →','View results →'));go.type='button';scenario.append(go);
    const read = () => {
      const result={};
      for(const [key,input] of Object.entries(fields)){
        result[key] = input.type==='number' || ['accounts','hours','days','horizon','materialId','refineryR','refineryRe','refineryOp','refineryImplant'].includes(key) ? (input.value===''?null:Number(input.value)) : ['core','deploy','train','starter','boosterTrain','courier','refineryAtOrigin'].includes(key)?input.value==='true':input.value;
      }
      for(const [key,entry] of Object.entries(customFields)){
        result[key]=Object.fromEntries(Object.entries(entry.inputs).map(([id,input])=>[id,Number(input.value)]));
        result[entry.spKey]=Object.fromEntries(Object.entries(entry.spInputs).filter(([,input])=>input.value!=='').map(([id,input])=>[id,Number(input.value)]));
      }
      result.trainingAttributes=Object.fromEntries(Object.entries(attributeInputs).filter(([,input])=>input.value!=='').map(([id,input])=>[id,Number(input.value)]));
      result.boosterTrainingAttributes=Object.fromEntries(Object.entries(boosterAttributeInputs).filter(([,input])=>input.value!=='').map(([id,input])=>[id,Number(input.value)]));
      result.otherGroups=structuredClone(otherGroups);
      result.sellerRates=structuredClone(sellerRates);
      return result;
    };
    const syncLibrary=()=>{
      const previous=scenarioList.value;scenarioList.replaceChildren(node('option','',t('Borrador actual','Current draft')));
      scenarioList.options[0].value='';
      for(const entry of library.scenarios){const opt=node('option','',entry.name);opt.value=entry.id;scenarioList.append(opt);}
      scenarioList.value=library.scenarios.some(e=>e.id===previous)?previous:'';
      const previousProfile=savedProfile.value;savedProfile.replaceChildren(node('option','',t('Escoge perfil inicial','Choose starting profile')));
      savedProfile.options[0].value='';
      for(const p of library.profiles){const opt=node('option','',p.name+' · '+p.source);opt.value=p.id;savedProfile.append(opt);}
      savedProfile.value=library.profiles.some(p=>p.id===previousProfile)?previousProfile:'';
      const previousFit=savedFit.value;savedFit.replaceChildren(node('option','',t('Escoge fitting','Choose fitting')));
      savedFit.options[0].value='';
      for(const f of library.fittings){const option=node('option','',f.name);option.value=f.id;savedFit.append(option);}
      savedFit.value=library.fittings.some(f=>f.id===previousFit)?previousFit:'';
    };
    const showStorage=status=>{
      const key=keysByText.get(status);
      if(key)storageNotice.dataset.i18n=key;
      else delete storageNotice.dataset.i18n;
      storageNotice.textContent=status;
    };
    const pilotOverrides=()=>Object.fromEntries(Object.entries(OmegaCatalog.skills).map(([key,meta])=>[key,omegaPilotSkills?.levels[meta.id]??0]));
    const saveScenario=(override=null,explicitName=null)=>{
      let s=structuredClone(override||read());
      const name=(explicitName||scenarioName.value).trim(),fit=OmegaCatalog.fittings[s.variant];
      const esiRoles={miner:s.profile==='esi',booster:!!s.support&&s.boosterProfile==='esi'};
      if(!name||!fit||!OmegaPersistence.cleanSettings(s)||s.accounts<1+(s.support?1:0)||
        ((esiRoles.miner||esiRoles.booster)&&!omegaPilotSkills)||(esiRoles.miner&&esiRoles.booster)||
        ((esiRoles.miner&&s.train||esiRoles.booster&&s.boosterTrain)&&!omegaPilotSkills?.completeSP)){
        showStorage(t('Completa nombre y escenario válido','Complete a valid scenario and name'));return;
      }
      if(esiRoles.miner){
        s.profile='custom';s.customMinerSkills={...omegaPilotSkills.levels};
        s.customMinerSP=omegaPilotSkills.completeSP?{...omegaPilotSkills.points}:{};
      }
      if(esiRoles.booster){
        s.boosterProfile='custom';s.customBoosterSkills={...omegaPilotSkills.levels};
        s.customBoosterSP=omegaPilotSkills.completeSP?{...omegaPilotSkills.points}:{};
      }
      const loaded=OmegaPersistence.load(localStorage);
      if(!['ok','empty'].includes(loaded.status)){showStorage(loaded.status);return;}
      const next=loaded.library||OmegaPersistence.empty(),id='scenario:'+crypto.randomUUID();
      const addGroup=(key,role,variant,profile,count,extra=null)=>{
        const source=OmegaCatalog.fittings[variant],profileId=id+':'+key+'-profile',fittingId=id+':'+key+'-fit';
        const overrides=profile==='minimum'?OmegaCatalog.variants['gas-tech-ii'].requirements:profile==='mixed'?{'Mining Barge':4,Exhumers:4}:profile==='custom'?Object.fromEntries(Object.entries(OmegaCatalog.skills).map(([name,meta])=>[name,(extra?.customSkills||s[role==='miner'?'customMinerSkills':'customBoosterSkills'])[meta.id]??0])):{};
        const level=profile==='minimum'||profile==='custom'?0:profile==='mixed'?5:Number(profile.split(' ')[1]);
        const skills=Object.fromEntries(Object.entries(OmegaCatalog.skills).map(([n,meta])=>[meta.id,overrides[n]??level]));
        const profileRecord={id:profileId,name:esiRoles[key]?(omegaPilotSkills.name||key):key,source:esiRoles[key]?'esi':'manual',skills,
          attributes:Object.fromEntries(['memory','intelligence','perception','willpower','charisma'].map(k=>[k,extra?.attributes?.[k]??(role==='booster'?s.boosterTrainingAttributes:s.trainingAttributes)?.[k]??s.attributeValue]))};
        if(profile==='custom')profileRecord.points=Object.fromEntries(Object.entries(extra?.customSP||s[role==='miner'?'customMinerSP':'customBoosterSP']||{}).filter(([id])=>Object.hasOwn(skills,id)));
        if(esiRoles[key]){profileRecord.characterId=omegaPilotSkills.id;profileRecord.observedAt=new Date().toISOString();}
        next.profiles.push(profileRecord);
        next.fittings.push({...source,id:fittingId});
        return {id:key,role,count,profileId,fittingId};
      };
      const otherCount=s.otherGroups.reduce((n,g)=>n+g.count,0);
      if(s.accounts-(s.support?1:0)-otherCount<1||s.otherGroups.some(g=>!OmegaCatalog.variants[g.variant])){
        showStorage(t('Distribución de cuentas inválida','Invalid account allocation'));return;
      }
      const groups=[addGroup('miner','miner',s.variant,s.profile,s.accounts-(s.support?1:0)-otherCount)];
      for(const [index,g] of s.otherGroups.entries())groups.push(addGroup('miner-'+(index+2),'miner',g.variant,g.profile,g.count,g));
      if(s.support)groups.push(addGroup('booster','booster',s.support,s.boosterProfile,1));
      const evaluated=evaluate(s),commercial=evaluated.input?.commercial;
      if(s.starter&&(!Number.isFinite(evaluated.investment)||!evaluated.result.groups?.length||!evaluated.result.periods?.length||
          evaluated.result.periods?.some(period=>period.upgradeInvestmentISK===null))){
        showStorage(t('Completa la inversión inicial y el coste incremental de las mejoras dentro del horizonte. El borrador se conserva.','Complete initial investment and incremental costs for upgrades within the horizon. Your draft is retained.'));
        return;
      }
      const summary={...evaluated.summary,metrics:Object.fromEntries(Object.entries(evaluated.summary?.metrics||{}).map(([key,value])=>[key,Number.isFinite(value)?value:null]))};
      const evidence={version:1,status:evaluated.result.status,at:new Date().toISOString(),summary,dogmaBuild:OmegaCatalog.build,materialBuild:OmegaMaterialCatalog.build};
      if(commercial&&Object.keys(commercial.snapshot.quotes).every(id=>/^[1-9]\d*$/.test(id))){
        evidence.snapshot={...commercial.snapshot,collateralQuotes:commercial.freight?.collateralQuotes};
        evidence.costs={plexUnitISK:commercial.plexUnitISK,plexPerAccount:commercial.plexPerAccount,salesTaxPct:commercial.salesTaxPct,
          brokerPct:commercial.brokerPct,relistPct:commercial.relistPct,refineryYieldPct:commercial.refinery?.yieldPercent,
          refineryFeePct:commercial.refinery?.feePercent,investmentISK:evaluated.investment,maxVol:commercial.freight?.maxVol,
          base:commercial.freight?.base,perM3:commercial.freight?.perM3,collPct:commercial.freight?.collPct};
      }
      next.scenarios.push({id,name,materialId:s.materialId,groups,settings:s,evidence});
      const saved=OmegaPersistence.save(localStorage,next);
      if(saved.status==='ok'){library=saved.library;syncLibrary();scenarioList.value=id;}
      showStorage(saved.status);
    };
    const makeButton=(label,run)=>{const b=node('button','omega-product-button',label);b.type='button';b.onclick=run;return b;};
    profileGrid.append(makeButton(t('Guardar perfil actual','Save current profile'),()=>{
      const s=read(),role=profileRole.value,profile=role==='miner'?s.profile:s.boosterProfile;
      const name=savedProfileName.value.trim();
      if(!name||profile==='esi'&&!omegaPilotSkills){showStorage(t('Completa nombre y perfil válido','Complete a valid profile and name'));return;}
      const map=role==='miner'?s.customMinerSkills:s.customBoosterSkills,points=role==='miner'?s.customMinerSP:s.customBoosterSP;
      const defaultLevel=['minimum','custom','esi'].includes(profile)?0:profile==='mixed'?5:Number(profile.split(' ')[1]);
      const overrides=profile==='minimum'?OmegaCatalog.variants['gas-tech-ii'].requirements:profile==='mixed'?{'Mining Barge':4,Exhumers:4}:{};
      const skills=Object.fromEntries(Object.entries(OmegaCatalog.skills).map(([key,meta])=>[meta.id,
        profile==='esi'?omegaPilotSkills.levels[meta.id]??0:profile==='custom'?map[meta.id]??0:overrides[key]??defaultLevel]));
      const record={id:'profile:'+crypto.randomUUID(),name,source:profile==='esi'?'esi':'manual',skills,
        attributes:Object.fromEntries(['memory','intelligence','perception','willpower','charisma'].map(k=>[k,(role==='booster'?s.boosterTrainingAttributes:s.trainingAttributes)[k]??s.attributeValue]))};
      if(profile==='custom')record.points=points;
      if(profile==='esi'){
        record.characterId=omegaPilotSkills.id;record.observedAt=new Date().toISOString();
        if(omegaPilotSkills.completeSP)record.points=Object.fromEntries(Object.entries(omegaPilotSkills.points).filter(([id])=>Object.hasOwn(skills,id)));
      }
      const loaded=OmegaPersistence.load(localStorage);if(!['ok','empty'].includes(loaded.status)){showStorage(loaded.status);return;}
      const response=OmegaPersistence.upsert(localStorage,loaded.library||OmegaPersistence.empty(),'profiles',record);
      if(response.status==='ok'){library=response.library;syncLibrary();savedProfile.value=record.id;drawGroups();}
      showStorage(response.status);
    }));
    profileGrid.append(makeButton(t('Usar perfil seleccionado','Use selected profile'),()=>{
      const profile=library.profiles.find(x=>x.id===savedProfile.value);if(!profile)return;
      const role=profileRole.value,key=role==='miner'?'customMinerSkills':'customBoosterSkills';
      fields[role==='miner'?'profile':'boosterProfile'].value='custom';
      for(const [id,input] of Object.entries(customFields[key].inputs))input.value=String(profile.skills[id]??0);
      for(const [id,input] of Object.entries(customFields[key].spInputs))input.value=profile.points?.[id]??'';
      for(const [attr,input] of Object.entries(role==='booster'?boosterAttributeInputs:attributeInputs))input.value=profile.attributes?.[attr]??'';
      delete sellerRates[role];render(true);
    }));
    profileGrid.append(makeButton(t('Eliminar perfil','Delete profile'),()=>{
      const id=savedProfile.value;if(!id||!confirm(t('¿Eliminar el perfil seleccionado?','Delete the selected profile?')))return;
      const loaded=OmegaPersistence.load(localStorage);if(loaded.status!=='ok'){showStorage(loaded.status);return;}
      const response=OmegaPersistence.remove(localStorage,loaded.library,'profiles',id,{confirmed:true});
      if(response.status==='ok'){library=response.library;syncLibrary();drawGroups();}
      showStorage(response.status);
    }));
    savedFit.onchange=()=>{
      const fit=library.fittings.find(x=>x.id===savedFit.value);
      if(fit){fitTitle.value=fit.name;eftText.value=fit.eft;}
    };
    fittingGrid.append(makeButton(t('Guardar EFT como referencia','Save EFT as reference'),async()=>{
      const original=eftText.value,name=fitTitle.value.trim(),match=/^\s*\[([^,\]\r\n]+),[^\]\r\n]+\]/.exec(original);
      if(!name||!match){showStorage(t('Formato EFT inválido','Invalid EFT format'));return;}
      let hullId;try{hullId=await market.resolveHull(match[1].trim());}catch{hullId=null;}
      if(!hullId){showStorage(t('Casco no verificado','Hull not verified'));return;}
      const loaded=OmegaPersistence.load(localStorage);if(!['ok','empty'].includes(loaded.status)){showStorage(loaded.status);return;}
      const record={id:'fit:'+crypto.randomUUID(),name,hullId,eft:original};
      const response=OmegaPersistence.upsert(localStorage,loaded.library||OmegaPersistence.empty(),'fittings',record);
      if(response.status==='ok'){library=response.library;syncLibrary();savedFit.value=record.id;}
      showStorage(response.status);
    }));
    fittingGrid.append(makeButton(t('Copiar fitting','Copy fitting'),async()=>{
      try{await navigator.clipboard.writeText(eftText.value);}catch{eftText.focus();eftText.select();}
    }));
    fittingGrid.append(makeButton(t('Eliminar fitting','Delete fitting'),()=>{
      const id=savedFit.value;if(!id||!confirm(t('¿Eliminar el fitting seleccionado?','Delete the selected fitting?')))return;
      const loaded=OmegaPersistence.load(localStorage);if(loaded.status!=='ok'){showStorage(loaded.status);return;}
      const result=OmegaPersistence.remove(localStorage,loaded.library,'fittings',id,{confirmed:true});
      if(result.status==='ok'){library=result.library;syncLibrary();}showStorage(result.status);
    }));
    scenarioActions.append(makeButton(t('Guardar nuevo','Save new'),()=>saveScenario()));
    scenarioActions.append(makeButton(t('Copiar supuestos anteriores','Copy previous assumptions'),()=>{
      const result=OmegaPersistence.legacyDraft(localStorage);
      if(result.status==='ok'){
        for(const [key,value] of Object.entries(result.draft))if(fields[key])fields[key].value=value;
        render(true);
      }else showStorage(result.status);
    }));
    scenarioActions.append(makeButton(t('Renombrar escenario','Rename scenario'),()=>{
      const entry=library.scenarios.find(x=>x.id===scenarioList.value),name=scenarioName.value.trim();
      if(!entry||!name)return;
      const loaded=OmegaPersistence.load(localStorage);
      if(loaded.status!=='ok'){showStorage(loaded.status);return;}
      const result=OmegaPersistence.upsert(localStorage,loaded.library,'scenarios',{...entry,name});
      if(result.status==='ok'){library=result.library;syncLibrary();}
      showStorage(result.status);
    }));
    scenarioActions.append(makeButton(t('Eliminar escenario','Delete scenario'),()=>{
      const id=scenarioList.value;
      if(!id||!confirm(t('¿Eliminar el escenario seleccionado?','Delete the selected scenario?')))return;
      const loaded=OmegaPersistence.load(localStorage);
      if(loaded.status!=='ok'){showStorage(loaded.status);return;}
      const response=OmegaPersistence.remove(localStorage,loaded.library,'scenarios',id,{confirmed:true});
      if(response.status==='ok'){library=response.library;syncLibrary();}
      showStorage(response.status);
    }));
    scenarioActions.append(makeButton(t('Exportar respaldo','Export backup'),()=>{
      const loaded=OmegaPersistence.load(localStorage);if(loaded.status!=='ok'){showStorage(loaded.status);return;}
      const exported=OmegaPersistence.export(loaded.library);if(exported.status!=='ok'){showStorage(exported.status);return;}
      const url=URL.createObjectURL(new Blob([exported.raw],{type:'application/json'}));
      const a=node('a');a.href=url;a.download='market-moves-omega.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }));
    const file=node('input');file.type='file';file.accept='.json,application/json';file.hidden=true;scenarioBar.append(file);
    scenarioActions.append(makeButton(t('Importar respaldo','Import backup'),()=>file.click()));
    file.onchange=async()=>{
      const selected=file.files[0];if(!selected)return;
      if(selected.size>1000000){showStorage('invalid-size');return;}
      const raw=await selected.text();let result=OmegaPersistence.import(localStorage,raw,{collision:'reject'});
      if(result.status==='collision'&&confirm(t('Hay IDs repetidos. ¿Importar como copias?','Duplicate IDs. Import as copies?')))result=OmegaPersistence.import(localStorage,raw,{collision:'rename'});
      if(result.status==='ok'){library=result.library;syncLibrary();}showStorage(result.status);file.value='';
    };
    scenarioList.onchange=()=>{
      const selected=library.scenarios.find(x=>x.id===scenarioList.value);
      if(!selected?.settings)return;
      const selectedSettings=compatibilityDefaults(selected.settings);
      if(Object.keys(read()).some(key=>!Object.hasOwn(selectedSettings,key))||
          typeof selectedSettings.profile!=='string'||typeof selectedSettings.charges!=='string'){
        showStorage(t('Este escenario requiere completar los datos de la versión actual.','This scenario requires completing the current version’s data.'));
        return;
      }
      scenarioName.value=selected.name;
      for(const [key,value] of Object.entries(selectedSettings))if(fields[key]&&key!=='materialId')fields[key].value=value??'';
      for(const [key,entry] of Object.entries(customFields)){
        for(const [id,input] of Object.entries(entry.inputs))input.value=String(selected.settings[key]?.[id]??0);
        for(const [id,input] of Object.entries(entry.spInputs))input.value=selected.settings[entry.spKey]?.[id]??'';
      }
      for(const [id,input] of Object.entries(attributeInputs))input.value=selected.settings.trainingAttributes?.[id]??'';
      for(const [id,input] of Object.entries(boosterAttributeInputs))input.value=selected.settings.boosterTrainingAttributes?.[id]??'';
      otherGroups=Array.isArray(selected.settings.otherGroups)?structuredClone(selected.settings.otherGroups):[];drawGroups();
      sellerRates=selected.settings.sellerRates?structuredClone(selected.settings.sellerRates):{};drawSellers();
      refitMaterials();material.value=String(selected.materialId);render(true);
    };
    syncLibrary();
    const refitMaterials = () => {
      const prev=material.value;
      const category=activityOf(fields.variant.value);
      material.replaceChildren();
      for(const m of compatibleMaterials(category)){
        const opt=node('option','',m.n);opt.value=String(m.id);material.append(opt);
      }
      if([...material.options].some(o=>o.value===prev))material.value=prev;
    };
    refitMaterials();
    const marketSelection=s=>{
      const stationName=s.market==='origin'?s.operationStructure:s.market==='refinery'?s.refineryStructure:s.saleStructure;
      return {market:s.market,operationSystem:s.operationSystem,refinerySystem:s.refinerySystem,stationName,
        key:s.market==='Jita'?'Jita':JSON.stringify([s.market,s.operationSystem,s.refinerySystem,stationName])};
    };
    const refineryProfile=s=>s.refineryProfileMode==='manual-profile'?{R:s.refineryR,Re:s.refineryRe,
      op:s.refineryOp,rig:s.refineryRig,sec:s.refinerySec,struct:s.refineryStruct,imp:s.refineryImplant}:undefined;
    let baseline=null,projectAccounts=null,additionalInvestment=null,compareA='',compareB='',comparisonBasis='saved',projectReference='miner',
      advancedEnabled=false,advancedCounts={},projectionTraining='replicate',projectionProfile='',projectionReferral=0,rankingOpen=false,
      breakdownOpen=false,openTraining=new Set(),projectionError=false;
    const metrics = (parent, items) => {
      const grid=node('div','omega-product-metrics');
      for(const [label,value,unit] of items){
        const card=node('div','omega-product-metric');
        const valueNode=node('strong',unit.startsWith('ISK')&&Number.isFinite(value)?(value>0?'isk-pos':value<0?'isk-neg':''):'',unit==='duration'?duration(value):number(value));
        card.append(node('span','',label),valueNode,node('small','',unit==='duration'?'':unit));
        grid.append(card);
      }
      parent.append(grid);
    };
    function evaluate(s,frozen=null,quoteOnly=false){
      if(!s||!OmegaPersistence.cleanSettings(s)||!OmegaCatalog.variants[s.variant]||typeof s.profile!=='string'||
          (s.support&&(!OmegaCatalog.support[s.support]||typeof s.boosterProfile!=='string'))){
        return {result:{status:'unavailable',reason:'unsupported-scenario'},
          summary:{id:'current',metrics:{}},input:null,groups:[],miners:0,investment:null,minerInvestment:null};
      }
      const m=market.materials.find(x=>x.id===s.materialId);
      const hasBooster=!!s.support, miners=s.accounts-(hasBooster?1:0);
      const extraGroups=s.otherGroups||[],primaryCount=miners-extraGroups.reduce((n,g)=>n+g.count,0);
      const customOverrides=key=>Object.fromEntries(Object.entries(OmegaCatalog.skills).map(([name,meta])=>[name,s[key]?.[meta.id]??0]));
      const fit={variant:s.variant,profile:['minimum','esi','custom'].includes(s.profile)?'All 0':s.profile==='mixed'?'All 5':s.profile,
        skill_overrides:s.profile==='minimum'?OmegaCatalog.variants['gas-tech-ii'].requirements:s.profile==='mixed'?{'Mining Barge':4,Exhumers:4}:s.profile==='esi'?pilotOverrides():s.profile==='custom'?customOverrides('customMinerSkills'):{},implant:s.implant||null,deploy:s.deploy,uptime:s.uptime};
      const support={variant:s.support,profile:['esi','custom'].includes(s.boosterProfile)?'All 0':s.boosterProfile,skill_overrides:s.boosterProfile==='esi'?pilotOverrides():s.boosterProfile==='custom'?customOverrides('customBoosterSkills'):{},mindlink:s.mindlink||null,
        charges:['Mining Laser Optimization Charge','Mining Laser Efficiency Charge',s.charges==='preservation'?'Mining Equipment Preservation Charge':'Mining Laser Field Enhancement Charge'],core_active:s.core,coverage:s.coverage,core_uptime:s.core?s.coreUptime:0};
      const periods=[],windows=[];
      if(Number.isInteger(s.horizon)&&[1,3,6,12].includes(s.horizon)&&Number.isInteger(s.days)&&s.days>=1&&s.days<=30&&s.hours>0&&s.hours<=24){
        let start=0;
        for(let month=0;month<s.horizon;month++){
          const days=month===0?28:30;
          periods.push({startMinute:start,endMinute:start+days*1440});
          for(let d=0;d<Math.min(days,s.days);d++)windows.push({startMinute:start+d*1440,endMinute:start+d*1440+s.hours*60});
          start+=days*1440;
        }
      }
      const makeTraining=(f,targets,enabled,referral,partial={},groupAttributes=s.trainingAttributes||{})=>{
        if(!enabled)return undefined;
        const level=Number(f.profile.split(' ')[1]),catalog=OmegaCatalog.skills,progress={};
        for(const [key,meta] of Object.entries(catalog)){
          const current=f.skill_overrides[key]??level;
          progress[key]={level:current,sp:partial[meta.id]??OmegaTraining.threshold(meta.rank,current)};
        }
        return {catalog,targets,progress,attributes:Object.fromEntries(['memory','intelligence','perception','willpower','charisma'].map(k=>[k,groupAttributes[k]??s.attributeValue])),referredSP:referral};
      };
      if(s.starter&&(!s.train||!OmegaCatalog.legacyProgression?.[s.variant])){
        return {result:{status:'unavailable',reason:'unsupported-starter'},summary:{id:'current',metrics:{}},
          input:null,groups:[],miners,investment:null,minerInvestment:null};
      }
      const target={...OmegaCatalog.variants[s.variant]?.requirements};
      for(const [key,value] of Object.entries(OmegaCatalog.implants[s.implant]?.requirements||{}))target[key]=Math.max(target[key]||0,value);
      const groups=[{id:'miner',role:'miner',count:primaryCount,fit,windows,training:makeTraining(fit,target,s.train,s.referredSP,s.profile==='custom'?s.customMinerSP:s.profile==='esi'?omegaPilotSkills?.points:{})}];
      const starterVariant=s.starter?OmegaCatalog.legacyProgression[s.variant]:null;
      if(starterVariant){
        groups[0].startFit={variant:starterVariant,implant:null,
          deploy:!!(s.deploy&&OmegaCatalog.variants[starterVariant].droneName),uptime:s.uptime};
        groups[0].upgradeInvestmentISK=s.upgradeInvestment??null;
        groups[0].training.starterTargets={...OmegaCatalog.variants[starterVariant].requirements};
      }
      for(const [index,g] of extraGroups.entries()){
        const otherFit={variant:g.variant,profile:['minimum','custom'].includes(g.profile)?'All 0':g.profile==='mixed'?'All 5':g.profile,
          skill_overrides:g.profile==='minimum'?OmegaCatalog.variants['gas-tech-ii'].requirements:g.profile==='mixed'?{'Mining Barge':4,Exhumers:4}:g.profile==='custom'?Object.fromEntries(Object.entries(OmegaCatalog.skills).map(([name,meta])=>[name,g.customSkills?.[meta.id]??0])):{},
          implant:g.implant||null,deploy:g.deploy,uptime:s.uptime};
        const groupTarget={...OmegaCatalog.variants[g.variant]?.requirements};
        for(const [key,value] of Object.entries(OmegaCatalog.implants[g.implant]?.requirements||{}))groupTarget[key]=Math.max(groupTarget[key]||0,value);
        for(const [key,meta] of Object.entries(OmegaCatalog.skills))if(g.targetSkills?.[meta.id]!=null)groupTarget[key]=Math.max(groupTarget[key]||0,g.targetSkills[meta.id]);
        groups.push({id:'miner-'+(index+2),role:'miner',count:g.count,virtual:!!g.virtual,fit:otherFit,windows,
          training:makeTraining(otherFit,groupTarget,g.train,g.referredSP??0,g.customSP||{},g.attributes||{})});
      }
      if(hasBooster){
        const targets={...OmegaCatalog.support[s.support]?.requirements};
        for(const [key,value] of Object.entries(OmegaCatalog.mindlinks[s.mindlink]?.requirements||{}))targets[key]=Math.max(targets[key]||0,value);
        groups.push({id:'booster',role:'booster',count:1,fit:support,training:makeTraining(support,targets,s.boosterTrain,s.boosterReferredSP,s.boosterProfile==='custom'?s.customBoosterSP:s.boosterProfile==='esi'?omegaPilotSkills?.points:{},s.boosterTrainingAttributes||{})});
      }
      const investmentFor=(variant,extra)=>{
        // A historical performance-only fit does not contain the complete
        // operational loadout or all costs. Never call its item subtotal a full fit.
        if(OmegaCatalog.variants[variant]?.legacyPerformance)return null;
        const items=OmegaCatalog.fittings[variant]?.items;
        if(!items)return null;
        const all=[...items];for(const id of extra?.ids||(extra?.id?[extra.id]:[]))all.push([id,1]);
        let total=0;
        for(const [id,qty] of all){const quote=market.quote(id,'sell');if(!Number.isFinite(quote?.unitISK))return null;total+=quote.unitISK*qty;}
        return total;
      };
      // Training may require skillbooks not owned; require explicit investment until those costs are known.
      const minerInvestment=investmentFor(s.variant,OmegaCatalog.implants[s.implant]);
      const boosterInvestment=hasBooster?investmentFor(s.support,OmegaCatalog.mindlinks[s.mindlink]):0;
      const extraInvestment=extraGroups.map(g=>({unit:g.unitInvestment??(g.train?null:investmentFor(g.variant,OmegaCatalog.implants[g.implant])),count:g.count}));
      groups[0].unitInvestmentISK=s.train?null:minerInvestment;
      extraInvestment.forEach((row,index)=>{groups[index+1].unitInvestmentISK=row.unit;});
      const autoInvestment=!s.train&&!s.boosterTrain&&minerInvestment!==null&&boosterInvestment!==null&&extraInvestment.every(x=>x.unit!==null)?
        minerInvestment*primaryCount+boosterInvestment+extraInvestment.reduce((total,x)=>total+x.unit*x.count,0):null;
      let investment=s.investment??autoInvestment;
      const priceId=s.format==='compressed'?m?.cid:m?.id;
      const selection=marketSelection(s),basis=s.priceMode==='buyback'?s.buybackBasis:s.priceMode;
      const observed=priceId?market.quote(priceId,basis,selection):null;
      const unit=s.priceMode==='manual'?s.manualPrice:observed?.unitISK;
      const source=s.priceMode==='manual'?'manual':observed?.source;
      const quotes={[priceId]:{[basis]:{...observed,unitISK:unit,source,at:observed?.at}}};
      const sell=market.quote(priceId,'sell',selection);if(sell)quotes[priceId].sell=sell;
      if(basis==='sell')quotes[priceId].sell={...observed,unitISK:unit,source,at:observed?.at};
      const refinery=m&&['ice','moon'].includes(m.cat)?market.refinery(m,s.format==='compressed',refineryProfile(s)):null;
      if(refinery)for(const id of Object.values(refinery.productIds)){
        const q=market.quote(Number(id),basis,selection),sell=market.quote(Number(id),'sell',selection);
        quotes[id]={[basis]:q||{},sell:sell||{}};
      }
      const sources=new Set(Object.values(quotes).flatMap(o=>Object.values(o).map(q=>q.source)).filter(Boolean));
      const snapshotSource=sources.size>1?'mixed':source;
      const collateralQuotes=Object.fromEntries([priceId,...Object.values(refinery?.productIds||{}).map(Number)].filter(Boolean).map(id=>[id,market.collateral(id)]));
      const freight={enabled:s.courier,...market.courier(),collateralQuotes,unitVolume:OmegaMaterialCatalog.cargoVolumes[priceId],materialName:m?.n};
      let tax=s.saleMode==='direct'?0:s.taxPct,broker=s.saleMode==='sell'?s.brokerPct:0,relist=s.saleMode==='sell'?s.relistPct:0,seller=null,sellerTies=[];
      if(s.sellerMode==='auto'){
        const candidate=OmegaEconomy.selectSeller(groups.filter(g=>!g.virtual).map(g=>{
          const rates=s.sellerRates?.[g.id]||{};
          const values=[s.saleMode==='direct'?0:rates.tax,s.saleMode==='sell'?rates.broker:0,s.saleMode==='sell'?rates.relist:0];
          return values.every(Number.isFinite)?{id:g.id,status:'ok',salesTaxISK:values[0],brokerISK:values[1],relistISK:values[2]}:{id:g.id,status:'unavailable'};
        }));
        seller=candidate.seller?.id||null;
        sellerTies=candidate.tiedIds||[];
        tax=candidate.seller?.salesTaxISK??null;broker=candidate.seller?.brokerISK??null;relist=candidate.seller?.relistISK??null;
      }
      const commercial={materialId:String(priceId||''),unitM3:OmegaMaterialCatalog.cargoVolumes[m?.id],mode:s.priceMode,
        snapshot:{id:JSON.stringify([selection.key,priceId,s.priceMode,quotes,s.courier?collateralQuotes:null]),market:selection.market==='Jita'?'Jita 4-4':(selection.stationName||selection.market),source:snapshotSource,at:source==='manual'?new Date().toISOString():observed?.at,quotes},
        salesTaxPct:tax,brokerPct:broker,relistPct:relist,refineryISK:0,
        buyback:s.priceMode==='buyback'?{basis:s.buybackBasis,percent:s.buybackPct}:undefined,
        freight,plexPerAccount:s.plexPerAccount,plexUnitISK:s.plexPrice??market.plex()};
      if(refinery)commercial.refinery={...refinery,yieldPercent:s.refineryYieldPct??refinery.yieldPercent,
        feePercent:s.refineryFeePct,feeBasisForLot:({recovery,snapshot})=>{
          let base=0;for(const [name,count] of Object.entries(recovery.output)){
            if(!count)continue;const value=snapshot.quotes[refinery.productIds[name]]?.sell?.unitISK;
            if(!Number.isFinite(value))return null;base+=value*count;
          }return base;
        },freight:{before:s.refineryAtOrigin?{enabled:false}:freight,after:{...freight,
          productVolumes:Object.fromEntries(Object.entries(refinery.productIds).map(([name,id])=>[name,OmegaMaterialCatalog.cargoVolumes[id]]))}}};
      if(frozen){
        const saved=frozen.snapshot,costs=frozen.costs;
        if(!saved||!costs)return {result:{status:'unavailable',reason:'missing-saved-evidence'},summary:{id:'current',metrics:{}},groups:[],miners,investment:null,minerInvestment:null};
        commercial.snapshot={...saved,id:JSON.stringify([saved.market,s.priceMode,saved.quotes,saved.collateralQuotes])};
        commercial.plexUnitISK=costs.plexUnitISK??null;
        if(!quoteOnly){
          for(const key of ['plexPerAccount','salesTaxPct','brokerPct','relistPct'])commercial[key]=costs[key]??null;
          for(const key of ['maxVol','base','perM3','collPct'])freight[key]=costs[key]??null;
        }
        freight.collateralQuotes=saved.collateralQuotes||{};
        if(commercial.refinery){
          if(!quoteOnly){commercial.refinery.yieldPercent=costs.refineryYieldPct??null;commercial.refinery.feePercent=costs.refineryFeePct??null;}
          if(commercial.refinery.freight.after)Object.assign(commercial.refinery.freight.after,freight,
            {productVolumes:commercial.refinery.freight.after.productVolumes});
        }
        if(!quoteOnly)investment=costs.investmentISK??null;
      }
      const input={groups,periods,initialInvestmentISK:investment,commercial,security:s.security};
      const needsESI=s.profile==='esi'||(hasBooster&&s.boosterProfile==='esi');
      const result=!m||m.cat!==activityOf(s.variant)||extraGroups.some(g=>m.cat!==activityOf(g.variant))?
        {status:'unavailable',reason:'material-incompatible'}:
        needsESI&&(!omegaPilotSkills||((s.profile==='esi'&&s.train||s.boosterProfile==='esi'&&s.boosterTrain)&&!omegaPilotSkills.completeSP)||(hasBooster&&s.profile==='esi'&&s.boosterProfile==='esi'))?
        {status:'unavailable',reason:'esi-profile-unavailable'}:!hasBooster&&(s.core||s.mindlink)?{status:'invalid-support'}:OmegaPlanner.run(input);
      const minerResults=result.groups?.filter(x=>x.role==='miner')||[];
      const combinedRate=minerResults.length&&minerResults.every(g=>g.milestones?.[0]?.rate)?{
        receivedPerHour:minerResults.reduce((n,g)=>n+g.count*g.milestones[0].rate.receivedPerHour,0),
        residuePerHour:minerResults.reduce((n,g)=>n+g.count*g.milestones[0].rate.residuePerHour,0)}:null;
      const timeline=result.timeline,periodRows=result.periods||[],firstPeriod=periodRows[0];
      const complete=timeline?.status==='ok',hours=Math.min(28,s.days)*s.hours;
      const summary={id:'current',snapshotId:JSON.stringify([commercial.snapshot.id,commercial.plexUnitISK]),horizonMinutes:periods.at(-1)?.endMinute,
        assumptionsId:JSON.stringify(s),
        metrics:{accounts:s.accounts,miners,boosters:hasBooster?1:0,investmentISK:investment,
          receivedPerHour:combinedRate?.receivedPerHour,residuePerHour:combinedRate?.residuePerHour,
          proceedsISK:complete?periodRows.reduce((n,p)=>n+p.valuation.proceedsISK,0):null,
          commercialNetISK:complete?timeline.periods.reduce((n,p)=>n+p.netCommercialISK,0):null,
          netISKPerHour:complete&&hours>0?firstPeriod.valuation.netCommercialISK/hours:null,
          omegaISK:complete?timeline.periods.reduce((n,p)=>n+p.omegaISK,0):null,
          upgradeInvestmentISK:complete?timeline.periods.reduce((n,p)=>n+(p.upgradeInvestmentISK??0),0):null,
          paybackMinutes:timeline?.paybackDay==null?null:timeline.paybackDay*1440,
          horizonProfitISK:timeline?.balanceISK}};
      return {result,summary,input,groups,miners,investment,minerInvestment,combinedRate,seller,sellerTies};
    }
    function render(save=false){
      drawSellers();
      const s=read(), {result,summary,input,groups,miners,investment,minerInvestment,combinedRate,seller,sellerTies=[]}=evaluate(s);
      const mandatory=OmegaCatalog.fittings[s.variant]?.mandatoryImplants||[];
      mandatoryImplants.hidden=!mandatory.length;
      compressionNote.hidden=s.format!=='compressed';
      if(s.format==='compressed'){
        const onFit=activityOf(s.variant)==='moon'&&['orca','rorqual-r2'].includes(s.support)&&s.core&&s.coreUptime>0;
        compressionNote.textContent=onFit?t('El fitting de apoyo incluye compresor lunar; requiere core activo y estar dentro de alcance. Fuera de cobertura se supone acceso externo.','The support fit includes a moon compressor; an active core and range are required. External access is assumed outside coverage.'):t('La valoración comprimida supone acceso a compresión externa: el fitting seleccionado no garantiza compresión del material en el sitio.','Compressed valuation assumes external compression access: the selected fit does not guarantee on-grid compression for this material.');
      }
      mandatoryImplants.textContent=mandatory.length?t('Implante obligatorio incluido en el coste','Mandatory implant included in cost')+' · '+mandatory.map(x=>x.name).join(', '):'';
      const hide=(key,condition)=>{fields[key].parentElement.hidden=condition;};
      for(const key of ['boosterProfile','coverage','core','mindlink','charges','boosterTrain','boosterReferredSP'])hide(key,!s.support);
      hide('coreUptime',!s.support||!s.core);
      hide('deploy',!OmegaCatalog.variants[s.variant]?.droneName);
      hide('manualPrice',s.priceMode!=='manual');
      for(const key of ['buybackBasis','buybackPct'])hide(key,s.priceMode!=='buyback');
      for(const key of ['refinerySystem','refineryStructure','refineryAtOrigin','refineryYieldPct','refineryFeePct'])hide(key,!canRefine(s.variant));
      hide('refineryProfileMode',!canRefine(s.variant));
      refineryProfileDetails.hidden=!canRefine(s.variant)||s.refineryProfileMode!=='manual-profile';
      hide('attributeValue',!s.train&&!s.boosterTrain);
      const canStart=!!(s.train&&OmegaCatalog.legacyProgression?.[s.variant]);
      hide('starter',!canStart);
      hide('upgradeInvestment',!canStart||!s.starter);
      starterNotice.hidden=!canStart||!s.starter;
      starterNotice.textContent=canStart?t('Transición prevista','Planned transition')+' · '+variantLabel(OmegaCatalog.legacyProgression[s.variant])+' → '+variantLabel(s.variant)+'. '+t('Entrena primero los requisitos de la barcaza. La mejora se descuenta una sola vez, al desbloquear el fitting destino, y solo dentro del horizonte. Introduce su coste incremental por minero, descontando equipo reutilizado; cero significa que no hay coste adicional.','Train the barge requirements first. The upgrade is charged once when the destination fitting unlocks, only within the horizon. Enter its incremental cost per miner, excluding reused equipment; zero means no additional cost.'):'';
      const partialLoadout=OmegaCatalog.variants[s.variant]?.legacyPerformance||s.starter||s.otherGroups.some(g=>OmegaCatalog.variants[g.variant]?.legacyPerformance);
      historicalNotice.hidden=!partialLoadout;
      historicalNotice.textContent=t('Los fittings históricos parciales modelan extracción, no una configuración operativa completa ni su precio total. Indica la inversión inicial manual.','Historical partial fits model extraction, not a complete operational loadout or its total price. Enter a manual initial investment.');
      attributesDetails.hidden=!s.train&&!s.boosterTrain;
      boosterAttributesGrid.hidden=boosterAttributesHeading.hidden=!s.support||!s.boosterTrain;
      hide('referredSP',!s.train);
      hide('boosterReferredSP',!s.support||!s.boosterTrain);
      hide('saleStructure',s.market==='Jita'||s.market==='origin'||s.market==='refinery');
      sellerDetails.hidden=s.sellerMode!=='auto';
      customFields.customMinerSkills.details.hidden=s.profile!=='custom';
      customFields.customBoosterSkills.details.hidden=!s.support||s.boosterProfile!=='custom';
      const resultPanel=panels.results, action=panels.action, compare=panels.compare;
      resultPanel.replaceChildren();action.replaceChildren();compare.replaceChildren();
      delete compare.dataset.deltaBalance;delete compare.dataset.snapshotRelation;
      resultPanel.dataset.status=result.status;
      delete resultPanel.dataset.receivedPerHour;
      delete resultPanel.dataset.residuePerHour;
      delete resultPanel.dataset.balance;
      delete resultPanel.dataset.projectedBalance;
      delete resultPanel.dataset.projectedAccounts;
      if(combinedRate){resultPanel.dataset.receivedPerHour=String(combinedRate.receivedPerHour);resultPanel.dataset.residuePerHour=String(combinedRate.residuePerHour);}
      if(Number.isFinite(result.timeline?.balanceISK))resultPanel.dataset.balance=String(result.timeline.balanceISK);
      resultPanel.append(node('h3','',t('Resultado de la operación','Operation results')));
      resultPanel.append(node('p','omega-product-note','Dogma SDE '+OmegaCatalog.build+' · '+t('Materiales SDE','Materials SDE')+' '+OmegaMaterialCatalog.build));
      const reason=result.reason||result.status;
      resultPanel.dataset.reason=reason;
      const reasonCopy={
        'support-security':t('La Rorqual no puede operar en Highsec. Escoge otra nave de apoyo o zona.','The Rorqual cannot operate in Highsec. Select another support ship or security area.'),
        'material-incompatible':t('El material debe ser compatible con todos los fittings mineros.','The material must be compatible with every miner fitting.'),
        'esi-profile-unavailable':t('No hay un perfil ESI válido para esta configuración. Usa un perfil manual o actualiza el personaje.','No valid ESI profile is available for this configuration. Use a manual profile or refresh the character.'),
        'skill-required':t('Faltan habilidades del minero para utilizar el fitting. Revisa su perfil o activa el entrenamiento.','The miner lacks fitting skills. Review the profile or enable training.'),
        'booster-skill-required':t('Faltan habilidades del booster. Revisa su perfil o activa su entrenamiento.','The booster lacks skills. Review its profile or enable training.'),
        'unsupported-implant':t('El implante no es compatible con la actividad seleccionada.','The implant is not compatible with the selected activity.'),
        'unsupported-charges':t('Las cargas seleccionadas no son compatibles con los módulos de apoyo.','Selected charges are incompatible with the support modules.'),
        'unsupported-starter':t('No hay una transición validada para este fitting.','There is no validated transition for this fitting.'),
        'account-count':t('La flota necesita al menos una cuenta minera y no puede superar 100 cuentas.','The fleet needs at least one miner and cannot exceed 100 accounts.'),
        'unsupported-fit':t('No hay datos comprobados para este fitting.','No verified data is available for this fitting.')};
      const statusText=result.status==='ok'?t('Cálculo local disponible. Certificación pendiente.','Local calculation available. Certification pending.'):
        ['valuation-unavailable','invalid-timeline'].includes(result.status)?t('Extracción disponible. Faltan datos económicos para estimar el saldo.','Extraction available. Economic data is missing for the balance.'):
        reasonCopy[reason]||t('Configuración no disponible. Revisa las selecciones y requisitos del escenario.','Configuration unavailable. Review scenario selections and requirements.');
      resultPanel.append(node('p','omega-product-note',statusText));
      if(s.starter){
        const primary=result.groups?.find(group=>group.id==='miner');
        if(primary?.initialVariant)resultPanel.append(node('p','omega-product-note',t('Fitting inicial financiado','Initial fitting financed')+' · '+variantLabel(primary.initialVariant)));
        if(result.periods?.some(period=>period.upgradeInvestmentISK===null))
          resultPanel.append(node('p','omega-product-note',t('Falta el coste incremental de la transición. No se calcula el saldo.','The incremental transition cost is missing. Balance is not calculated.')));
      }
      if(s.sellerMode==='auto')resultPanel.append(node('p','omega-product-note',seller?t('Vendedor seleccionado','Selected seller')+' · '+seller:t('Faltan tasas para seleccionar vendedor','Seller rates are missing')));
      if(s.sellerMode==='auto'&&sellerTies.length>1)resultPanel.append(node('p','omega-product-note',t('Empate de coste entre perfiles','Equal seller costs')+' · '+sellerTies.join(', ')));
      const first=result.periods?.[0], timeline=result.timeline;
      const commercialEvidence=first?.valuation?.quote;
      if(commercialEvidence){
        resultPanel.append(node('p','omega-product-note',
          t('Cotización de referencia, no garantiza ejecución ni profundidad de órdenes.','Reference quote; execution and order depth are not guaranteed.')));
        resultPanel.append(node('p','omega-product-note',
          [commercialEvidence.market,commercialEvidence.source,commercialEvidence.at].filter(Boolean).join(' · ')));
        if(commercialEvidence.valued?.some(x=>x.depthShortfall>0))resultPanel.append(node('p','omega-product-note',
          t('La cantidad supera la profundidad observada al precio de referencia.','Quantity exceeds observed order depth at the reference price.')));
        if(Object.values(input?.commercial?.snapshot?.quotes||{}).some(o=>Object.values(o).some(q=>q.stale)))resultPanel.append(node('p','omega-product-note',
          t('Hay cotizaciones antiguas; actualiza antes de tomar una decisión.','Some quotes are stale; refresh before making a decision.')));
      }
      metrics(resultPanel,[[t('Volumen del primer período','First period volume'),first?.received,'m³'],[t('Residuo','Residue'),first?.residue,'m³'],[t('Saldo acumulado','Cumulative balance'),timeline?.balanceISK,'ISK'],
        [t('Inversión inicial','Initial investment'),Number.isFinite(investment)?-investment:null,'ISK'],[t('Omega del primer período','First period Omega'),Number.isFinite(timeline?.periods?.[0]?.omegaISK)?-timeline.periods[0].omegaISK:null,'ISK'],[t('Extracción por hora','Extraction per hour'),combinedRate?.receivedPerHour,'m³/h']]);
      if(timeline?.status==='ok'){
        const hours=Math.min(28,s.days)*s.hours;
        metrics(resultPanel,[[t('Neto comercial por hora','Commercial net per hour'),hours>0?first.valuation.netCommercialISK/hours:null,'ISK/h'],
          [t('Recuperación de inversión','Investment payback'),timeline.paybackDay==null?null:timeline.paybackDay*1440,'duration'],
          [t('Neto después de Omega','Net after Omega'),timeline.periods[0]?.netAfterOmegaISK,'ISK']]);
        if(s.starter)metrics(resultPanel,[[t('Inversión en mejoras','Upgrade investment'),-timeline.upgradeInvestmentISK,'ISK'],
          [t('Neto después de mejoras','Net after upgrades'),timeline.periods[0]?.netAfterUpgradeISK,'ISK']]);
      }
      const breakdown=node('details','omega-product-skill-details');breakdown.open=breakdownOpen;
      breakdown.ontoggle=()=>{breakdownOpen=breakdown.open;};
      breakdown.append(node('summary','',t('Desglose por grupo y costes','Group and cost breakdown')));
      if(first?.period){
        const table=node('table','omega-product-table');
        for(const group of result.groups||[]){
          const row=node('tr');
          const production=group.role==='miner'?OmegaQualification.production({period:first.period,windows:group.windows,milestones:group.milestones}):null;
          for(const value of [group.id,String(group.count),production?.status==='ok'?number(production.received*group.count)+' m³':'—',
            production?.status==='ok'?number(production.residue*group.count)+' m³':'—'])row.append(node('td','',value));
          table.append(row);
        }
        breakdown.append(node('p','omega-product-note',t('Grupo · Cuentas · Material · Residuo','Group · Accounts · Material · Residue')),table);
        if(first.valuation?.status==='ok'){
          const v=first.valuation;
          metrics(breakdown,[[t('Valor bruto','Gross value'),v.proceedsISK,'ISK'],['Sales Tax',-v.salesTaxISK,'ISK'],['Broker Fee',-v.brokerISK,'ISK'],
            ['Relist Fee',-v.relistISK,'ISK'],[t('Tarifa de refinería','Refinery fee'),-v.refineryISK,'ISK'],['Courier',-v.freightISK,'ISK']]);
        }
      }
      resultPanel.append(breakdown);
      if(canRefine(s.variant)&&!input?.commercial?.refinery)resultPanel.append(node('p','omega-product-note',t('No hay receta de reproceso verificada para el material seleccionado. La venta directa puede calcularse por separado.','No verified reprocessing recipe is available for the selected material. Direct sale can be evaluated separately.')));
      if(result.alternatives?.refined){
        resultPanel.append(node('h3','',t('Comparación comercial','Commercial comparison')));
        metrics(resultPanel,[[t('Venta directa','Direct sale'),timeline?.balanceISK,'ISK'],[t('Reproceso','Reprocessing'),result.alternatives.refined.timeline?.balanceISK,'ISK'],[t('Diferencia','Difference'),result.routeComparison?.differenceISK,'ISK']]);
      }
      const ranking=node('details','omega-product-skill-details');ranking.open=rankingOpen;
      ranking.append(node('summary','',t('Ranking de materiales compatibles','Compatible material ranking')));
      ranking.ontoggle=()=>{if(ranking.open!==rankingOpen){rankingOpen=ranking.open;render();}};
      if(rankingOpen){
        const compatible=compatibleMaterials(activityOf(s.variant));
        if(s.priceMode==='manual')ranking.append(node('p','omega-product-note',t('Los precios manuales de un material no se aplican a otros.','Manual prices for one material do not apply to others.')));
        else{
          const entries=compatible.map(m=>{
            const evaluation=evaluate({...s,materialId:m.id}),value=evaluation.result;
            const stale=Object.values(evaluation.input?.commercial?.snapshot?.quotes||{}).some(o=>Object.values(o).some(q=>q.stale));
            const depthShort=value.periods?.some(p=>p.valuation?.quote?.valued?.some(q=>q.depthShortfall>0));
            return {m,balance:value.timeline?.balanceISK,qualifies:!stale&&!depthShort};
          });
          const priced=entries.filter(x=>Number.isFinite(x.balance)).sort((a,b)=>b.balance-a.balance);
          const winner=priced.length===entries.length&&priced.length>1&&priced.every(x=>x.qualifies)&&priced[0].balance>priced[1].balance?priced[0].m.id:null;
          ranking.append(node('p','omega-product-note',t('Venta directa · cobertura','Direct sale · coverage')+' '+priced.length+'/'+entries.length));
          if(winner===null)ranking.append(node('p','omega-product-note',t('Sin ganador: datos incompletos o empate.','No winner: incomplete data or tie.')));
          const table=node('table','omega-product-table');
          for(const entry of [...priced,...entries.filter(x=>!Number.isFinite(x.balance))]){
            const row=node('tr');row.append(node('td',entry.m.id===winner?'omega-product-winner':'',(entry.m.id===winner?'★ ':'')+entry.m.n),moneyCell(entry.balance));table.append(row);
          }
          ranking.append(table);
          ranking.append(makeButton(t('Actualizar materiales compatibles','Refresh compatible materials'),()=>{
            const selection=marketSelection(s),ids=compatible.map(m=>s.format==='compressed'?m.cid:m.id).filter(Boolean),
              history=['7d','30d'].includes(s.priceMode)?ids:[];
            market.refresh(selection.key==='Jita'||s.courier?ids:[],()=>render(),history,selection,ids);
          }));
        }
      }
      resultPanel.append(ranking);
      if(timeline?.periods?.length){
        const table=node('table','omega-product-table');
        for(const [i,row] of timeline.periods.entries()){
          const tr=node('tr'); for(const value of [String(i+1),number(row.netCommercialISK),number(row.omegaISK),...(s.starter?[number(row.upgradeInvestmentISK)]:[]),number(row.balanceISK)])tr.append(node('td','',value));table.append(tr);
        }
        resultPanel.append(node('p','',s.starter?t('Período · Neto comercial · Omega · Mejoras · Saldo (ISK)','Period · Commercial net · Omega · Upgrades · Balance (ISK)'):t('Período · Neto comercial · Omega · Saldo (ISK)','Period · Commercial net · Omega · Balance (ISK)')),table);
      }
      const snapshot=node('button','omega-product-button',t('Conservar como referencia A','Keep as reference A'));snapshot.type='button';
      snapshot.onclick=()=>{baseline=structuredClone({...summary,id:'reference'});compareA='reference';render();};resultPanel.append(snapshot);
      resultPanel.append(node('h3','',t('Escala la operación','Scale the operation')));
      const project=node('input');project.type='range';project.dataset.omegaProjection='slider';project.min=String(s.accounts);project.max='100';project.step='1';
      project.value=String(Math.min(100,Math.max(s.accounts,projectAccounts??s.accounts)));
      const count=node('input');count.type='number';count.dataset.omegaProjection='count';count.min=project.min;count.max='100';count.value=project.value;
      const cost=node('input');cost.type='number';cost.dataset.omegaProjection='cost';cost.min='0';cost.placeholder=t('Inversión adicional por minero (ISK)','Additional investment per miner (ISK)');cost.value=additionalInvestment??'';
      const reference=node('select'),miningGroups=groups.filter(g=>g.role==='miner');
      for(const g of miningGroups){const option=node('option','',g.id+' · '+g.fit.variant);option.value=g.id;reference.append(option);}
      reference.value=miningGroups.some(g=>g.id===projectReference)?projectReference:'miner';
      reference.onchange=()=>{projectReference=reference.value;render();};
      const projectionMode=node('select');
      for(const [value,label] of [['replicate',t('Replicar habilidades actuales','Replicate current skills')],['new',t('Entrenar desde un perfil guardado','Train from a saved profile')]]){
        const option=node('option','',label);option.value=value;projectionMode.append(option);
      }
      projectionMode.value=projectionTraining;projectionMode.onchange=()=>{projectionTraining=projectionMode.value;render();};
      const startProfile=node('select'),blank=node('option','',t('Escoge perfil inicial','Choose starting profile'));blank.value='';startProfile.append(blank);
      for(const p of library.profiles){const option=node('option','',p.name+' · '+p.source);option.value=p.id;startProfile.append(option);}
      startProfile.value=projectionProfile;startProfile.onchange=()=>{projectionProfile=startProfile.value;render();};
      const referral=node('input');referral.type='number';referral.min='0';referral.max='1000000';referral.step='1';referral.value=projectionReferral;
      referral.onchange=()=>{projectionReferral=Number(referral.value);render();};
      const pg=node('div','omega-product-grid');
      const wrap=(label,input)=>{const l=node('label','omega-product-field');l.append(node('span','',label),input);return l;};
      pg.append(wrap(t('Cuentas proyectadas','Projected accounts'),project),wrap(t('Cuentas','Accounts'),count),wrap(t('Perfil de referencia','Reference profile'),reference),wrap(t('Inversión adicional por minero (ISK)','Additional investment per miner (ISK)'),cost),
        wrap(t('Entrenamiento de cuentas adicionales','Additional account training'),projectionMode));
      if(projectionTraining==='new')pg.append(wrap(t('Perfil inicial explícito','Explicit starting profile'),startProfile),wrap(t('SP referidos por cuenta nueva','Referral SP per new account'),referral));
      resultPanel.append(pg);
      const setProjection=()=>{
        const next=Number(count.value),investmentValue=cost.value===''?null:Number(cost.value);
        projectionError=!Number.isSafeInteger(next)||next<s.accounts||next>100||
          (investmentValue!==null&&(!Number.isFinite(investmentValue)||investmentValue<0));
        if(!projectionError){projectAccounts=next;additionalInvestment=investmentValue;}
        render();
      };
      project.onchange=()=>{count.value=project.value;setProjection();};count.onchange=setProjection;cost.onchange=setProjection;
      const extra=Number(project.value)-s.accounts;
      if(projectionError)resultPanel.append(node('p','omega-product-note',t('La proyección requiere cuentas enteras entre el total actual y 100.','Projection requires whole account counts between the current total and 100.')));
      const advanced=node('details','omega-product-skill-details');advanced.open=advancedEnabled;
      advanced.append(node('summary','',t('Distribución avanzada','Advanced distribution')));
      const advancedGrid=node('div','omega-product-grid');
      for(const group of miningGroups){
        const n=node('input');n.type='number';n.min='0';n.max='99';n.step='1';n.value=String(advancedCounts[group.id]??0);
        n.onchange=()=>{advancedCounts[group.id]=Number(n.value);render();};
        advancedGrid.append(wrap(group.id,n));
      }
      advanced.append(advancedGrid);advanced.ontoggle=()=>{if(advanced.open!==advancedEnabled){advancedEnabled=advanced.open;render();}};
      resultPanel.append(advanced);
      if(extra>0&&Number.isSafeInteger(extra)&&groups.length){
        const selected=miningGroups.find(g=>g.id===reference.value);
        if(selected&&additionalInvestment!==null)selected.unitInvestmentISK=additionalInvestment;
        const additions=advancedEnabled?miningGroups.map(g=>({referenceId:g.id,count:advancedCounts[g.id]??0,training:'replicate'})).filter(g=>g.count!==0):
          [{referenceId:reference.value,count:extra,training:projectionTraining}];
        const valid=additions.every(g=>Number.isSafeInteger(g.count)&&g.count>0)&&additions.reduce((n,g)=>n+g.count,0)===extra;
        let newProfiles;
        if(!advancedEnabled&&projectionTraining==='new'&&selected){
          const base=library.profiles.find(p=>p.id===projectionProfile);
          if(base){
            const skill_overrides=Object.fromEntries(Object.entries(OmegaCatalog.skills).map(([name,meta])=>[name,base.skills[meta.id]??0]));
            const fit={...selected.fit,profile:'All 0',skill_overrides};
            const targets={...OmegaCatalog.variants[fit.variant]?.requirements};
            for(const [key,value] of Object.entries(OmegaCatalog.implants[fit.implant]?.requirements||{}))targets[key]=Math.max(targets[key]||0,value);
            const targetSkills=new Set([...Object.keys(targets),'Mining','Mining Barge','Exhumers',
              ...(activityOf(fit.variant)==='gas'?['Gas Cloud Harvesting']:activityOf(fit.variant)==='moon'?['Mining','Astrogeology','Mining Precision','Mining Exploitation']:['Ice Harvesting','Mining Precision','Mining Exploitation']),
              ...(fit.deploy?['Ice Harvesting Drone Operation','Ice Harvesting Drone Specialization']:[])]);
            const targetLevel=Number(selected.fit.profile.split(' ')[1]);
            for(const key of targetSkills)if(OmegaCatalog.skills[key])targets[key]=Math.max(targets[key]||0,selected.fit.skill_overrides?.[key]??targetLevel);
            const progress=Object.fromEntries(Object.entries(OmegaCatalog.skills).map(([name,meta])=>[name,{level:skill_overrides[name],sp:base.points?.[meta.id]??OmegaTraining.threshold(meta.rank,skill_overrides[name])}]));
            const attributes=Object.fromEntries(['memory','intelligence','perception','willpower','charisma'].map(k=>[k,base.attributes?.[k]??s.trainingAttributes?.[k]??s.attributeValue]));
            newProfiles={[selected.id]:{fit,training:{catalog:OmegaCatalog.skills,targets,progress,attributes,referredSP:projectionReferral},unitInvestmentISK:additionalInvestment}};
          }
        }
        // New-account progression requires a separate fully specified initial
        // fitting and staged costs. Do not silently reuse the primary queue in
        // a hypothetical new profile; replication can preserve the same stage.
        const stagedNew=!!(s.starter&&additions.some(a=>a.referenceId==='miner'&&a.training==='new'));
        const projection=valid&&!stagedNew?OmegaPlanner.run({...input,projection:{additions,newProfiles}}):
          {status:stagedNew?'unavailable':'invalid-allocation',reason:stagedNew?'staged-new-profile':undefined};
        if(projection.status==='ok'){
          resultPanel.dataset.projectedBalance=String(projection.timeline.balanceISK);
          resultPanel.dataset.projectedAccounts=String(projection.accounts);
        }
        metrics(resultPanel,[[t('Saldo proyectado','Projected balance'),projection.timeline?.balanceISK,'ISK'],[t('Cuentas adicionales','Additional accounts'),extra,'']]);
        if(projection.status!=='ok')resultPanel.append(node('p','omega-product-note',stagedNew?
          t('La progresión de una cuenta nueva requiere costes y entrenamiento iniciales independientes. Replica el grupo existente o desactiva la transición para este escenario.','New-account progression requires independent initial costs and training. Replicate the existing group or turn off the transition for this scenario.'):
          t('Proyección incompleta','Projection incomplete')+' · '+(projection.reason||projection.status)));
        else {
          const projectedSettings={...structuredClone(s),accounts:s.accounts+extra,investment:projection.initialInvestmentISK};
          for(const addition of additions){
            if(addition.training==='new'){
              const base=library.profiles.find(p=>p.id===projectionProfile),config=newProfiles[addition.referenceId];
              projectedSettings.otherGroups.push({variant:config.fit.variant,profile:'custom',count:addition.count,
                implant:config.fit.implant,deploy:config.fit.deploy,customSkills:{...base.skills},train:true,
                customSP:{...base.points},targetSkills:Object.fromEntries(Object.entries(config.training.targets).map(([name,level])=>[OmegaCatalog.skills[name].id,level])),
                referredSP:projectionReferral,attributes:config.training.attributes,unitInvestment:config.unitInvestmentISK,virtual:true});
            }else if(addition.referenceId!=='miner'){
              const index=Number(addition.referenceId.split('-')[1])-2;
              projectedSettings.otherGroups[index].count+=addition.count;
            }
          }
          resultPanel.append(makeButton(t('Guardar proyección como escenario','Save projection as scenario'),()=>{
            const name=(scenarioName.value.trim()||t('Escenario','Scenario'))+' · '+projectedSettings.accounts;
            saveScenario(projectedSettings,name);render();
          }));
        }
        if(projection.status==='ok'&&!advancedEnabled&&result.timeline?.status==='ok'){
          const points=[...new Set([0,Math.ceil(extra/4),Math.ceil(extra/2),Math.ceil(extra*3/4),extra])].sort((a,b)=>a-b);
          const samples=points.map(count=>{
            const output=count===0?result:count===extra?projection:OmegaPlanner.run({...input,projection:{additions:[{referenceId:reference.value,count,training:projectionTraining}],newProfiles}});
            if(output.status!=='ok')return null;
            return {accounts:s.accounts+count,net:output.timeline.balanceISK,
              commercial:output.timeline.periods.reduce((n,p)=>n+p.netCommercialISK,0),
              omega:output.timeline.periods.reduce((n,p)=>n+p.omegaISK,0)};
          });
          if(samples.every(Boolean)){
            const chart=document.createElementNS('http://www.w3.org/2000/svg','svg');
            chart.classList.add('omega-product-chart');chart.setAttribute('viewBox','0 0 600 180');
            chart.setAttribute('role','img');chart.setAttribute('aria-label',t('Saldo por cuentas proyectadas','Balance by projected accounts'));
            const min=Math.min(0,...samples.map(p=>p.net)),max=Math.max(0,...samples.map(p=>p.net)),range=max-min||1;
            const line=document.createElementNS(chart.namespaceURI,'polyline');
            line.setAttribute('points',samples.map(p=>[(16+568*(p.accounts-s.accounts)/extra),(164-148*(p.net-min)/range)].join(',')).join(' '));
            line.setAttribute('stroke','var(--clay)');line.setAttribute('stroke-width','3');line.setAttribute('fill','none');chart.append(line);
            resultPanel.append(chart);
            const table=node('table','omega-product-table');
            for(const sample of samples){const row=node('tr');for(const value of [sample.accounts,sample.commercial,-sample.omega,sample.net])row.append(node('td','',number(value)));table.append(row);}
            resultPanel.append(node('p','omega-product-note',t('Cuentas · Neto comercial · Omega · Saldo (ISK)','Accounts · Commercial net · Omega · Balance (ISK)')),table);
          }
        }
      }
      action.append(node('h3','',t('Hitos de entrenamiento','Training milestones')));
      for(const g of result.groups||[]){
        const detail=node('details');detail.open=openTraining.has(g.id);
        detail.ontoggle=()=>{if(detail.open)openTraining.add(g.id);else openTraining.delete(g.id);};
        detail.append(node('summary','',g.id));
        if(g.initialVariant)detail.append(node('p','',t('Fitting inicial financiado','Initial fitting financed')+' · '+variantLabel(g.initialVariant)));
        if(g.transition)detail.append(node('p','',t('Mejora al desbloquear fitting','Upgrade when fitting unlocks')+' · '+variantLabel(g.transition.fromVariant)+' → '+variantLabel(g.transition.toVariant)+' · '+duration(g.transition.elapsedMinutes)+' · '+number(g.transition.unitInvestmentISK)+' ISK '+t('por minero','per miner')));
        for(const step of g.training?.steps||[]){
            detail.append(node('p','',step.skill+' '+step.level+' · '+duration(step.elapsedMinutes)));
        }
        const steps=g.training?.steps||[];
        if(steps.length){
          const plan=node('pre','omega-product-plan',steps.map(x=>x.skill+' '+['','I','II','III','IV','V'][x.level]).join('\n'));
          detail.append(plan,makeButton(t('Copiar plan','Copy plan'),async()=>{
            try{await navigator.clipboard.writeText(plan.textContent);}
            catch{const range=document.createRange();range.selectNodeContents(plan);window.getSelection()?.removeAllRanges();window.getSelection()?.addRange(range);}
          }));
        }
        action.append(detail);
      }
      if(timeline?.periods?.length){
        action.append(node('h3','',t('Flujo acumulado','Cumulative cash flow')));
        const values=[-timeline.initialInvestmentISK,...timeline.periods.map(x=>x.balanceISK)];
        const low=Math.min(0,...values),high=Math.max(0,...values),span=high-low||1;
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 600 180');svg.setAttribute('role','img');
        svg.setAttribute('aria-label',t('Flujo de caja por período','Cash flow by period'));
        svg.classList.add('omega-product-chart');
        const line=document.createElementNS(svg.namespaceURI,'polyline');
        line.setAttribute('points',values.map((v,i)=>[(16+568*i/(values.length-1)),(164-148*(v-low)/span)].join(',')).join(' '));
        line.setAttribute('stroke','var(--clay)');line.setAttribute('stroke-width','3');line.setAttribute('fill','none');svg.append(line);action.append(svg);
        const rows=node('table','omega-product-table');
        for(const [i,value] of values.entries()){const row=node('tr');row.append(node('th','',String(i)),moneyCell(value));rows.append(row);}
        action.append(rows);
      }
      compare.append(node('h3','',t('Comparar escenarios','Compare scenarios')));
      const picker=(label,selected,set)=>{
        const select=node('select');
        for(const [id,name] of [['',t('Borrador actual','Current draft')],...(baseline?[['reference',t('Referencia A','Reference A')]]:[]),...library.scenarios.map(x=>[x.id,x.name])]){
          const option=node('option','',name);option.value=id;select.append(option);
        }
        select.value=selected;select.onchange=()=>{set(select.value);render();};
        return wrap(label,select);
      };
      const cg=node('div','omega-product-grid');
      cg.append(picker('A',compareA,value=>compareA=value),picker('B',compareB,value=>compareB=value));compare.append(cg);
      const basis=node('select');
      for(const [value,label] of [['saved',t('Cotizaciones guardadas','Saved quotes')],['current',t('Cotizaciones actuales','Current quotes')],['common',t('Usar cotización de A','Use A quote snapshot')]]){
        const option=node('option','',label);option.value=value;basis.append(option);
      }
      basis.value=comparisonBasis;basis.onchange=()=>{comparisonBasis=basis.value;render();};
      compare.append(wrap(t('Base de comparación','Comparison basis'),basis));
      if(s.support){
        compare.append(makeButton(t('Comparar sin apoyo (replicar minero)','Compare without support (replicate miner)'),()=>{
          const alternate={...s,support:'',core:false,mindlink:'',boosterTrain:false,boosterReferredSP:0,investment:null};
          baseline={...evaluate(alternate).summary,id:'reference'};
          compareA='reference';compareB='';render();
        }));
      }
      const compatibleEvidence=e=>e&&(!e.dogmaBuild||e.dogmaBuild===OmegaCatalog.build)&&(!e.materialBuild||e.materialBuild===OmegaMaterialCatalog.build);
      const summaryFor=id=>{
        if(comparisonBasis==='common'){
          const origin=library.scenarios.find(x=>x.id===compareA);
          const record=id?library.scenarios.find(x=>x.id===id):null,mapped=id&&record?.settings?compatibilityDefaults(record.settings):id?null:s;
          if(!origin?.evidence?.snapshot||!compatibleEvidence(origin.evidence)||!mapped||!origin.settings)return null;
          if(['materialId','format','market','priceMode','buybackBasis'].some(key=>mapped[key]!==origin.settings[key]))return null;
          return {...evaluate(mapped,origin.evidence,true).summary,id:id||'current'};
        }
        if(!id)return summary;
        if(id==='reference')return baseline;
        const record=library.scenarios.find(x=>x.id===id);
        if(comparisonBasis==='saved'){
          if(!record?.evidence?.snapshot||!compatibleEvidence(record.evidence)||!record.settings)return null;
          return {...evaluate(compatibilityDefaults(record.settings),record.evidence).summary,id};
        }
        if(!record?.settings)return null;
        const settings=compatibilityDefaults(record.settings);
        if(Object.keys(s).some(key=>!Object.hasOwn(settings,key)))return null;
        return {...evaluate(settings).summary,id};
      };
      const left=summaryFor(compareA),right=summaryFor(compareB);
      if(left&&right){
        const comparison=OmegaComparison.compare(left,right);
        if(Number.isFinite(comparison.metrics?.horizonProfitISK.delta))compare.dataset.deltaBalance=String(comparison.metrics.horizonProfitISK.delta);
        compare.dataset.snapshotRelation=comparison.snapshot;
        metrics(compare,[[t('Referencia A','Reference A'),comparison.metrics?.horizonProfitISK.a,'ISK'],[t('Escenario actual B','Current Scenario B'),comparison.metrics?.horizonProfitISK.b,'ISK'],[t('Diferencia','Difference'),comparison.metrics?.horizonProfitISK.delta,'ISK']]);
        const table=node('table','omega-product-table');
        const heading=node('tr');for(const label of [t('Métrica','Metric'),'A','B',t('Diferencia','Difference')])heading.append(node('th','',label));table.append(heading);
        const labels={accounts:t('Cuentas','Accounts'),miners:t('Mineros','Miners'),boosters:t('Naves de apoyo','Support ships'),
          receivedPerHour:t('Extracción por hora','Extraction per hour')+' (m³/h)',residuePerHour:t('Residuo por hora','Residue per hour')+' (m³/h)',
          proceedsISK:t('Valor bruto','Gross value')+' (ISK)',commercialNetISK:t('Neto comercial','Commercial net')+' (ISK)',netISKPerHour:t('Neto comercial por hora','Commercial net per hour')+' (ISK/h)',
          omegaISK:'Omega (ISK)',investmentISK:t('Inversión inicial','Initial investment')+' (ISK)',paybackMinutes:t('Recuperación','Payback'),
          horizonProfitISK:t('Saldo acumulado','Cumulative balance')+' (ISK)'};
        for(const [key,value] of Object.entries(comparison.metrics||{})){
          const row=node('tr');row.append(node('th','',labels[key]||key));
          for(const n of [value.a,value.b,value.delta]){
            const minutes=Number.isFinite(n)?Math.ceil(Math.abs(n)):null;
            const formatted=key==='paybackMinutes'&&minutes!==null?(n<0?'−':'')+Math.floor(minutes/1440)+'D '+Math.floor(minutes%1440/60)+'H '+minutes%60+'M':number(n);
            row.append(node('td','',formatted));
          }
          table.append(row);
        }
        compare.append(table);
        if(comparison.snapshot!=='same')compare.append(node('p','omega-product-note',t('Las cotizaciones difieren; no se recomienda un ganador.','Quotes differ; no winner is recommended.')));
        if(comparison.horizon!=='same')compare.append(node('p','omega-product-note',t('Los horizontes no coinciden.','Time horizons differ.')));
      }
      else compare.append(node('p','',comparisonBasis==='common'?
        t('Selecciona un escenario A guardado y una configuración con el mismo material, formato y método de cotización.','Select a saved scenario A and a configuration with the same material, format and quote method.'):
        t('Conserva una referencia desde Resultados.','Keep a reference from Results.')));
      if(comparisonBasis==='saved')compare.append(node('p','omega-product-note',
        t('Los resultados guardados se recalculan con sus datos históricos; no constituyen una certificación independiente.','Saved results are recalculated from their historical inputs; they are not independent certification.')));
      if(save){
        const saved=OmegaPersistence.saveDraft(localStorage,s);
        showStorage(saved.status==='ok'?t('Borrador guardado','Draft saved'):saved.status);
      }
    }
    const navigation=OmegaNavigation.mount({list:nav,panels,labels:{scenario:t('Escenario','Scenario'),results:t('Resultados','Results'),action:t('Plan de acción','Action Plan'),compare:t('Comparar','Compare')},label:t('Plan Omega','Omega Plan'),idPrefix:'omega-product'});
    for(const button of nav.children)if(keysByText.has(button.textContent))button.dataset.i18n=keysByText.get(button.textContent);
    go.onclick=()=>navigation?.select('results',true);
    scenario.addEventListener('change',event=>{
      if(event.target===fields.variant){
        refitMaterials();
        if(!OmegaCatalog.variants[fields.variant.value]?.droneName)fields.deploy.value='false';
      }
      if(event.target===fields.support&&!fields.support.value){
        fields.core.value='false';fields.mindlink.value='';fields.boosterTrain.value='false';
      }
      if(event.target===fields.variant||event.target===fields.train){
        if(fields.train.value!=='true'||!OmegaCatalog.legacyProgression?.[fields.variant.value])fields.starter.value='false';
        if(event.target===fields.variant)fields.upgradeInvestment.value='';
      }
      if([fields.variant,fields.profile].includes(event.target))delete sellerRates.miner;
      if([fields.support,fields.boosterProfile].includes(event.target))delete sellerRates.booster;
      render(true);
    });
    update.onclick=()=>{const s=read(),m=market.materials.find(x=>x.id===s.materialId);
      const refinery=m&&['ice','moon'].includes(m.cat)?market.refinery(m,s.format==='compressed',refineryProfile(s)):null;
      const selection=marketSelection(s);
      const saleIds=[s.format==='compressed'?m?.cid:m?.id,...Object.values(refinery?.productIds||{}).map(Number)].filter(Boolean);
      const ids=selection.key==='Jita'||s.courier?[...saleIds]:[];
      for(const variant of [s.variant,s.support,...(s.starter?[OmegaCatalog.legacyProgression?.[s.variant]]:[]),...s.otherGroups.map(g=>g.variant)])ids.push(...(OmegaCatalog.fittings[variant]?.items||[]).map(([id])=>id));
      for(const name of [s.implant,...s.otherGroups.map(g=>g.implant)]){const item=OmegaCatalog.implants[name];if(item)ids.push(...(item.ids||[item.id]));}
      ids.push(OmegaCatalog.mindlinks[s.mindlink]?.id);
      const historical=['7d','30d'].includes(s.priceMode)?[s.format==='compressed'?m?.cid:m?.id,...Object.values(refinery?.productIds||{}).map(Number)].filter(Boolean):[];
      market.refresh(ids.filter(Boolean),()=>render(),historical,selection,saleIds);};
    const previous=node('button','omega-product-button',t('Herramienta anterior','Previous tool'));previous.type='button';
    legacy.hidden=true;
    previous.setAttribute('aria-expanded','false');previous.onclick=()=>{legacy.hidden=!legacy.hidden;previous.setAttribute('aria-expanded',String(!legacy.hidden));};
    section.append(previous);
    new MutationObserver(()=>{render();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    window.addEventListener('omega-pilot-skills',()=>render());
    render();
    return ()=>render();
  },
});
