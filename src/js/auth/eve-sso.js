/* EVE SSO v2: PKCE public client; no client secret or persistent access tokens.
   ESI-ACC-001: several characters, one refresh token each, stored and serialized by Accounts. */
(function eveLogin(){
  const $e=id=>document.getElementById(id), button=$e('eveIdentityButton'), menu=$e('eveIdentityMenu');
  // Pages serves both / and /index.html. CCP requires an exact registered
  // callback: never derive two production redirect URIs from those aliases.
  const pagesHost=location.hostname==='fikolasty.github.io'&&/^\/gestor-ventas-eve\/(?:index\.html)?$/.test(location.pathname);
  const base=location.origin+(pagesHost?'/gestor-ventas-eve/':location.pathname), key='mm.eve.pkce';
  // Configurar una sola vez tras registrar Market Moves+ en EVE Developers. Es público, nunca un Client Secret.
  const EVE_CLIENT_ID='114bbd2659384151ac3b0096f183dd3b';
  const skillScope='esi-skills.read_skills.v1',standingsScope='esi-characters.read_standings.v1',implantsScope=ESI_SCOPES.optional.implants;
  const assetsScope='esi-assets.read_assets.v1';
  const structureScope='esi-universe.read_structures.v1';
  const PERMS=Object.entries(ESI_SCOPES.optional);
  const PERM_LABEL={implants:'sso.accounts.perm.implants',blueprints:'sso.accounts.perm.blueprints',jobs:'sso.accounts.perm.jobs',
    wallet:'sso.accounts.perm.wallet',contracts:'sso.accounts.perm.contracts',mining:'sso.accounts.perm.mining'};
  const BASE_STATE={noAccess:'sso.accounts.noAccess',baseOk:'sso.accounts.baseOk',basePartial:'sso.accounts.basePartial'};
  const syncButton=$e('eveSync');
  const scopesOf=token=>Accounts.scopesOf(Accounts.decodeJwt(token)?.payload);
  const jsonPart=x=>JSON.parse(atob(x.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(x.length/4)*4,'=')));
  // JWKS is cached in memory for this tab only.
  // REVISION-4-1 P1: a caller's signal (the renewal deadline) aborts a lookup still in flight and frees jwksWait,
  // so a stalled lookup is never reused by the next renewal of this tab.
  let jwksWait=null;
  function jwks(signal){
    if(!jwksWait){
      const ctrl=typeof AbortController==='function'?new AbortController():null,opt=ctrl?{signal:ctrl.signal}:{};
      let settled=false;
      const wait=(async()=>{
        const metadata=await fetch('https://login.eveonline.com/.well-known/oauth-authorization-server',opt).then(r=>{if(!r.ok)throw Error('Metadatos SSO HTTP '+r.status);return r.json()});
        const jwksUrl=new URL(metadata.jwks_uri);if(jwksUrl.protocol!=='https:'||jwksUrl.hostname!=='login.eveonline.com')throw Error('JWKS inesperado.');
        return fetch(jwksUrl.href,opt).then(r=>{if(!r.ok)throw Error('JWKS HTTP '+r.status);return r.json()});
      })().then(keys=>{settled=true;return keys;},err=>{settled=true;if(jwksWait===wait)jwksWait=null;throw err;});
      wait.stop=()=>{if(settled)return;if(jwksWait===wait)jwksWait=null;try{ctrl?.abort();}catch(e){}};
      jwksWait=wait;
    }
    const wait=jwksWait;
    if(signal){if(signal.aborted)wait.stop();else signal.addEventListener('abort',()=>wait.stop(),{once:true});}
    return wait;
  }
  // Shared by the login callback and the first refresh of an imported record.
  async function verifyJwt(token,{signature=true,signal=null}={}){
    const parts=String(token).split('.');if(parts.length!==3)throw Error('Token JWT inválido.');
    const header=jsonPart(parts[0]),pilot=jsonPart(parts[1]);
    if(header.alg!=='RS256'||!header.kid)throw Error('Algoritmo JWT no permitido.');
    if(signature){
      const keys=await jwks(signal);
      const jwk=keys.keys.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)throw Error('No se encontró la clave de firma.');
      const publicKey=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
      const sig=Uint8Array.from(atob(parts[2].replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(parts[2].length/4)*4,'=')),c=>c.charCodeAt(0));
      if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',publicKey,sig,new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error('Firma JWT inválida.');
    }
    const audience=Array.isArray(pilot.aud)?pilot.aud:[pilot.aud];
    // CCP puede emitir el issuer con o sin barra final; ambos identifican el mismo emisor.
    const issuerOK=['https://login.eveonline.com','https://login.eveonline.com/','login.eveonline.com'].includes(pilot.iss);
    if(!issuerOK)throw Error('Emisor del token de EVE no reconocido.');
    if(!(audience.includes(EVE_CLIENT_ID)&&audience.includes('EVE Online')))throw Error('Token emitido para otra aplicación.');
    if(!Number.isFinite(pilot.exp)||pilot.exp*1000<=Date.now())throw Error('Token de EVE expirado.');
    return pilot;
  }
  let storage=null;try{storage=window.localStorage;}catch(e){}
  if(!storage){const m=new Map();storage={getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
  // Backup validators reuse each module's reader; resolved lazily (those modules load after this one).
  const validators=Accounts.validatorsFrom({
    readProductionPlan:raw=>readProductionPlan(raw),readProductionResult:raw=>readProductionResult(raw),
    readChecklistPlan:raw=>readChecklistPlan(raw),checklistV1Valid:plan=>checklistV1Valid(plan),readJobsBatch:raw=>readJobsBatch(raw),
    productionPlanText:(chars,repeat)=>productionPlanText(chars,repeat),readProductionRepeat:raw=>readProductionRepeat(raw),
    miningPlanExact:raw=>MineUI.planExact(raw),
    nullMarkets:NULL_MARKETS
  });
  // Plan keys of modules that only some builds assemble register here with their reader (the Plan Omega library of
  // the local build, D5); read on use, so this build never names them.
  const extraPlans=()=>Array.isArray(window.mmBackupPlans)?window.mmBackupPlans:[];
  const accounts=Accounts.create({storage,locks:navigator.locks||null,fetch:(url,opt)=>fetch(url,opt),client:EVE_CLIENT_ID,
    base:ESI_SCOPES.base,catalog:ESI_SCOPE_CATALOG,verifyJwt:(token,opt)=>verifyJwt(token,opt),validators,extraPlans});
  let session=null,refreshPending=null,pendingFor=null,sessionEpoch=0,syncSerial=0,applyingESI=false;
  // IND-03/IND-04: industry per character. The token of any record (not only the active one) lives in this closure;
  // the screens only see get/ensure/view and the events, never a token.
  // REVISION-1-1 P1: the limiter checks the flow again when it gives the turn (ready); a renewal of a character that is
  // not active tells the cache to look at the records again (industryCheck), as an identity event does.
  const industryAuth=Industry.createAuth({accounts,session:()=>session,renew:()=>renew(),fetch:(url,opt,ready)=>esiNetworkFetch(url,opt,ready),
    changed:()=>industryCheck()});
  const industry=Industry.create({accounts,auth:industryAuth,
    names:ids=>esiFetch('/universe/names/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(ids)}).then(r=>r.json())});
  // What decides whether a character read before is still trusted: who is active and each record's generation, access and scopes
  // (a refresh rotation or a renewed session changes none of it, so it does not discard loads in flight).
  function industryCheck(){industry.sync();}
  const revisions=new Map();
  const trackEdit=e=>{if(!applyingESI&&e.target.id&&(e.target.dataset.mmSkillSource!=='esi'||e.isTrusted)){revisions.set(e.target.id,(revisions.get(e.target.id)||0)+1);if(e.isTrusted)delete e.target.dataset.mmSettingSource;}};
  $e('settings').addEventListener('input',trackEdit);$e('settings').addEventListener('change',trackEdit);
  async function renew(){
    const want=session?.id??accounts.read().active;
    // A renewal for another character is still in flight: wait for it, then renew the one wanted now.
    if(refreshPending)return pendingFor===want?refreshPending:refreshPending.then(()=>renew(),()=>renew());
    pendingFor=want;
    refreshPending=(async()=>{
      const epoch=sessionEpoch,id=want;
      if(id==null)return false;
      const memo=session?.id===id?{refresh:session.refresh,gen:session.gen,expires:session.expires}:{};
      let r;
      try{r=await accounts.refresh(id,memo);}
      catch(err){if(err.httpStatus===403&&epoch===sessionEpoch)window.mmOmegaSkills?.(null);throw err;}
      if(epoch!==sessionEpoch)return false; // Logout or switch happened during token renewal.
      if(r.status==='current'){if(session?.id===id){session.refresh=r.refresh;return true;}r={status:'stale'};}
      if(r.status!=='ok'){
        if(r.status!=='stale')dropSession();
        throw Error('EVE token refresh '+(r.httpStatus?'HTTP '+r.httpStatus:r.status));
      }
      // REVISION-1-1 P0: install the token only if this record is still the active one, with the same
      // generation and access; otherwise the storage listener (or the caller) activates the current one.
      const doc=accounts.read(),rec=doc.chars[id];
      if(doc.active!==id||!rec||rec.gen!==r.gen||rec.refresh==null)return false;
      session={id,name:r.name,token:r.token,scopes:r.scopes,expires:r.expires,refresh:r.refresh,gen:r.gen};
      if(!session.scopes.includes(skillScope))window.mmOmegaSkills?.(null);
      refreshUI();return true;
    })().finally(()=>{refreshPending=null;pendingFor=null;});
    return refreshPending;
  }
  const status=msg=>{const e=$e('eveLoginStatus'),key=Object.keys(UI_TEXT).find(k=>k.startsWith('sso.')&&(UI_TEXT[k].es===msg||UI_TEXT[k].en===msg));if(key)e.dataset.i18n=key;else e.removeAttribute('data-i18n');e.textContent=msg;e.hidden=!msg;};
  const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const rand=n=>b64(crypto.getRandomValues(new Uint8Array(n)));
  async function challenge(v){return b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));}
  function closeMenu(focus=false){if(menu.hidePopover&&menu.matches(':popover-open'))menu.hidePopover();menu.hidden=true;button.setAttribute('aria-expanded','false');if(focus)button.focus();}
  function openProfile(){closeMenu();togglePanel('settings',true);$e('mm-settings-tab-1').click();$e('eveAccessTitle').focus({preventScroll:true});$e('eveAccessPanel').scrollIntoView({block:'start',behavior:'auto'});}
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  // «Permisos Y Respaldo»: characters × permissions. Switch state = scopes of the stored token.
  function renderAccounts(){
    const host=$e('eveAccountsTable'),doc=accounts.read(),chars=Object.values(doc.chars);
    const focused=host.contains(document.activeElement)?document.activeElement:null;
    const focusKey=focused?.dataset.char?[focused.dataset.char,focused.dataset.perm||'',focused.dataset.act||'']:null;
    host.hidden=!chars.length;
    if(!chars.length){host.replaceChildren();return;}
    const ghost=chars.some(c=>c.refresh==null);
    const cell=(cls,inner,role='cell')=>`<span role="${role}" class="${cls}">${inner}</span>`;
    const head=`<div role="row" class="eve-acc-row eve-acc-head">${cell('eve-acc-who',esc(tx('sso.accounts.character')),'columnheader')}${cell('eve-acc-c',esc(tx('sso.accounts.base')),'columnheader')}${
      PERMS.map(([k])=>cell('eve-acc-c',esc(tx(PERM_LABEL[k])),'columnheader')).join('')}${cell('eve-acc-acts','','columnheader')}</div>`;
    const rows=chars.map(c=>{
      const access=c.refresh!=null,baseOk=access&&ESI_SCOPES.base.every(s=>c.scopes.includes(s));
      const state=!access?'noAccess':baseOk?'baseOk':'basePartial';
      const chip=`<span class="eve-acc-lbl" aria-hidden="true">${esc(tx('sso.accounts.base'))}</span><span class="eve-chip" data-base-state="${state}">${esc(tx(BASE_STATE[state]))}</span>`;
      const perms=PERMS.map(([k,scope])=>{const on=access&&c.scopes.includes(scope),label=tx(PERM_LABEL[k]);
        return cell('eve-acc-c',`<span class="eve-acc-lbl" aria-hidden="true">${esc(label)}</span><button type="button" role="switch" class="eve-switch" data-char="${c.id}" data-perm="${k}" aria-checked="${on}" aria-label="${esc(tx('sso.accounts.switchLabel',{permission:label,name:c.name}))}"${access?'':' disabled'}></button>`);}).join('');
      const act=(name,keyName)=>`<button type="button" class="ghost" data-char="${c.id}" data-act="${name}">${esc(tx(keyName))}</button>`;
      const actions=(doc.active===c.id?`<span class="eve-chip eve-chip-active">${esc(tx('sso.accounts.active'))}</span>`:act('use','sso.accounts.use'))+
        (!access?act('reconnect','sso.accounts.reconnect'):ghost?`<span class="eve-acc-ghost" aria-hidden="true">${esc(tx('sso.accounts.reconnect'))}</span>`:'')+
        act('forget','sso.accounts.forget');
      return `<div role="row" class="eve-acc-row" data-row="${c.id}" data-access="${access}">${cell('eve-acc-who',`<span class="eve-acc-face"><img src="https://images.evetech.net/characters/${c.id}/portrait?size=64" alt="" width="32" height="32" referrerpolicy="no-referrer" onerror="this.hidden=true"></span><b title="${esc(c.name)}">${esc(c.name)}</b>`)}${cell('eve-acc-c',chip)}${perms}${cell('eve-acc-acts',actions)}</div>`;
    }).join('');
    host.innerHTML=head+rows;
    if(focusKey){
      const [char,perm,act]=focusKey;
      const sel=`[data-char="${char}"]`+(perm?`[data-perm="${perm}"]`:'')+(act?`[data-act="${act}"]`:'');
      (host.querySelector(sel+':not(:disabled)')||host.querySelector(`button[data-char="${char}"]:not(:disabled)`))?.focus({preventScroll:true});
    }
  }
  const refreshUI=()=>{const on=!!session;
    // A new identity, access or permission invalidates everything read by character (a new epoch for the flows in flight).
    industryCheck();
    if(on){$e('evePilotName').removeAttribute('data-i18n');$e('evePilotName').classList.add('no-tr');$e('evePilotName').textContent=session.name;}
    else{$e('evePilotName').classList.remove('no-tr');$e('evePilotName').dataset.i18n='sso.connect';$e('evePilotName').textContent=tx('sso.connect');}
    $e('eveProfile').hidden=$e('eveLogout').hidden=syncButton.hidden=!on;
    $e('eveConnect').hidden=$e('eveProfileConnect').hidden=on;
    // REVISION-3-1 P1: also with the active record «Sin Acceso», a new character can be added.
    $e('eveAddCharacter').hidden=!on&&!Object.keys(accounts.read().chars).length;
    $e('eveAuthorizeSettings').hidden=!on||ESI_SCOPES.base.every(scope=>session.scopes.includes(scope));
    $e('eveInventoryAccess').hidden=!on;
    $e('eveAccessPilot').textContent=on?session.name:tx('sso.access.offline');
    renderAccounts();
    button.setAttribute('aria-label',tx(on?'sso.characterOptions':'sso.connect'));
    $e('evePortrait').hidden=!on;if(on)$e('evePortrait').src='https://images.evetech.net/characters/'+session.id+'/portrait?size=64';else $e('evePortrait').removeAttribute('src');window.dispatchEvent(new Event('mm-eve-identity'));};
  window.mmEveRefreshUI=refreshUI;
  button.addEventListener('click',()=>{
    if(!menu.hidden){closeMenu();return;}
    const r=button.getBoundingClientRect(),width=Math.min(180,innerWidth-32);
    menu.style.width=width+'px';menu.style.left=Math.max(16,Math.min(r.right-width,innerWidth-width-16))+'px';menu.style.top=(r.bottom+6)+'px';
    menu.hidden=false;menu.showPopover?.();button.setAttribute('aria-expanded','true');menu.querySelector('button:not([hidden])')?.focus();
  });
  menu.addEventListener('toggle',e=>{if(e.newState==='closed'){menu.hidden=true;button.setAttribute('aria-expanded','false');}});
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu(true);return;}if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();const buttons=[...menu.querySelectorAll('button:not([hidden])')],index=buttons.indexOf(document.activeElement);buttons[(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}});
  document.addEventListener('click',e=>{if(!e.target.closest('#eveIdentity'))closeMenu();});
  window.addEventListener('resize',()=>closeMenu());
  $e('eveProfile').addEventListener('click',openProfile);
  // «Conectar»: aimed at the active record with base ∪ its granted scopes (C8); with no record, an open consent.
  // REVISION-3-1 P1: the permissions of one record are never asked for another character.
  [$e('eveConnect'),$e('eveProfileConnect')].forEach(b=>b.addEventListener('click',()=>{closeMenu();const active=accounts.read().active;startLogin({char:active,scopes:accounts.scopesFor(active)});}));
  $e('eveAddCharacter').addEventListener('click',()=>startLogin({char:null,scopes:accounts.scopesFor(null)}));
  // intent.char: the character this consent is for (null = any). Every request is base ∪ granted ∪ new.
  // intent.rev: revision of the records when it started; a newer change discards it on return (OQ-032).
  async function startLogin(intent={}){
    const client=EVE_CLIENT_ID;
    if(!client){alert(tx('sso.missingClient'));return;}
    const char=Number.isSafeInteger(intent?.char)?intent.char:null;
    // An open consent (no character) asks only for the base (REVISION-3-1 P1).
    const scopes=char!=null&&Array.isArray(intent?.scopes)&&intent.scopes.length?esiScopeUnion(intent.scopes):accounts.scopesFor(char);
    try{const verifier=rand(48),state=rand(24);sessionStorage.setItem(key,JSON.stringify({verifier,state,client,redirect:base,route:location.hash,at:Date.now(),intent:{char,scopes,rev:accounts.revision()}}));
      const u=new URL('https://login.eveonline.com/v2/oauth/authorize');u.searchParams.set('response_type','code');u.searchParams.set('client_id',client);u.searchParams.set('redirect_uri',base);u.searchParams.set('scope',scopes.join(' '));u.searchParams.set('state',state);u.searchParams.set('code_challenge',await challenge(verifier));u.searchParams.set('code_challenge_method','S256');location.assign(u.href);
    }catch(err){const message=tx('sso.loginOpenFailed',{error:err?.message||String(err)});openProfile();status(message);console.error('EVE SSO redirect failed',err);}
  }
  // C3: the first time ESI overwrites a field that was not ESI, its manual value is kept in data-mm-manual,
  // and so is the manual value of the rate it drives (REVISION-1-1 P0: a custom Sales Tax survives the switch).
  const esiSourced=e=>e.dataset.mmSkillSource==='esi'||e.dataset.mmSettingSource==='esi';
  function keepLinked(id){
    for(const [rate,sources] of Object.entries(ST_LINKED))
      if(sources.includes(id)&&!sources.some(s=>esiSourced($e(s)))){$e(rate).dataset.mmManual=$e(rate).value;$e(rate).dataset.mmManualFrom=stLinkedFrom(rate);}
  }
  function saveSkill(id,level){const e=$e(id);if(!e)return false;const v=String(level);if(![...e.options].some(o=>o.value===v))return false;if(e.dataset.mmSkillSource!=='esi'){keepLinked(id);e.dataset.mmManual=e.value;}e.dataset.mmSkillSource='esi';e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}));return true;}
  const processingNames=[...new Set(Object.values(ORE_SKILL))];
  const mapping=[['Accounting','skAcc'],['Broker Relations','skBR'],['Advanced Broker Relations','cAbr'],['Reprocessing','skRep'],['Reprocessing Efficiency','skRepE']];
  async function jsonESI(path,token){const resp=await fetch('https://esi.evetech.net/latest/'+path+'?compatibility_date=2026-10-01',{headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store'});if(!resp.ok)throw Error('ESI HTTP '+resp.status);return resp.json();}
  // Restricted read capability; tokens never leave this closure. Uses the shared
  // network semaphore and respects Retry-After without persisting private assets.
  async function productionRead(path,permission,body){
    const epoch=sessionEpoch,id=session?.id;
    if(!id)throw Error('Not connected');
    for(let attempt=0;attempt<3;attempt++){
      if(session&&Date.now()>session.expires)await renew();
      if(epoch!==sessionEpoch||session?.id!==id||!session.scopes.includes(permission))throw Error('Inventory permission required');
      const r=await esiNetworkFetch('https://esi.evetech.net/latest/'+path,{method:body?'POST':'GET',credentials:'omit',referrerPolicy:'no-referrer',headers:{Authorization:'Bearer '+session.token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
      if(epoch!==sessionEpoch||session?.id!==id)throw Error('Character changed');
      if(r.ok)return r;
      if(r.status===401&&attempt===0){await renew();continue;}
      if((r.status===420||r.status===429)&&attempt<2){const delay=Number(r.headers.get('Retry-After'));if(!Number.isFinite(delay)||delay<=0||delay>30)throw Error('ESI rate limited; retry later');await sleep(delay*1000);continue;}
      throw Error('Inventory ESI HTTP '+r.status);
    }
    throw Error('Inventory unavailable');
  }
  const inventoryRequest=(suffix,body)=>productionRead('characters/'+session?.id+'/assets/'+suffix,assetsScope,body);
  const inventoryTarget=()=>session?.id??accounts.read().active??null;
  window.mmProductionInventoryAuth=Object.freeze({
    identity:()=>session?{id:session.id,name:session.name,assets:session.scopes.includes(assetsScope),structures:session.scopes.includes(structureScope)}:null,
    // REVISION-3-2 P0: the character is fixed once (by the caller with target, or here on entry) and is never
    // read again after the renewal: the consent goes to that one even if another page changes the active record.
    target:inventoryTarget,
    authorize:async(char=inventoryTarget())=>{if(!Number.isSafeInteger(char))char=null;
      if(!session&&char!=null&&char===accounts.read().active){try{await renew();}catch(e){/* Consent can establish a new session. */}}
      return startLogin({char,scopes:accounts.scopesFor(char)});},
    structure:id=>{if(!Number.isSafeInteger(id)||id<=0)throw Error('Invalid structure ID');return productionRead('universe/structures/'+id+'/?compatibility_date=2026-10-01',structureScope);},
    assets:page=>{if(!Number.isSafeInteger(page)||page<1)throw Error('Invalid page');return inventoryRequest('?compatibility_date=2026-10-01&page='+page);},
    names:ids=>{if(!Array.isArray(ids)||ids.length>1000||ids.some(id=>!Number.isSafeInteger(id)||id<=0))throw Error('Invalid asset IDs');return inventoryRequest('names/?compatibility_date=2026-10-01',ids);}
  });
  // IND-03: the records for the Industry tab and Planeación, without tokens. «Dar Permiso» asks only what is missing.
  const industryChars=()=>Object.values(accounts.read().chars).map(c=>({id:c.id,name:c.name,access:c.refresh!=null,scopes:[...c.scopes]}));
  // REVISION-1-1 P1: each button asks only the scope of its own read (kind); the card of a record Sin Acceso only reconnects.
  function industryAuthorize(id,kind){
    const c=accounts.read().chars[id];if(!c)return;
    startLogin({char:id,scopes:accounts.scopesFor(id,{add:Industry.grantScopes(c,kind)})});
  }
  // REVISION-1-1 P1: read(id, kind) only; the path comes from a closed list inside the capability and the control of the
  // flow (guard, signal) stays private.
  window.mmIndustryAuth=Object.freeze({read:(id,kind)=>industryAuth.read(id,kind),authorize:industryAuthorize});
  window.mmIndustry=Object.freeze({chars:industryChars,get:industry.get,view:industry.view,ensure:industry.ensure,next:industry.next,invalidate:industry.invalidate,
    clear:industry.clear,names:industry.names,nameOf:industry.nameOf,onChange:industry.onChange,authorize:industryAuthorize});
  // C3: every ESI-sourced field goes back to the manual value it replaced and is marked manual.
  function restoreManual(){
    applyingESI=true;
    // Rates driven by an ESI field go back last, after the skills and standings that recompute them.
    const linked=Object.entries(ST_LINKED).filter(([rate,sources])=>sources.some(s=>esiSourced($e(s)))&&stLinkedManual(rate)!==undefined)
      .map(([rate])=>[rate,stLinkedManual(rate)]);
    try{
      document.querySelectorAll('#settings [data-mm-skill-source="esi"]').forEach(e=>{
        const manual=e.dataset.mmManual;e.dataset.mmSkillSource='manual';delete e.dataset.mmManual;
        if(manual!==undefined&&[...e.options].some(o=>o.value===manual))e.value=manual;
        e.dispatchEvent(new Event('change',{bubbles:true}));
      });
      ['cStdFac','cStdCorp','refImp'].forEach(id=>{
        const e=$e(id);if(e.dataset.mmSettingSource!=='esi')return;
        const manual=e.dataset.mmManual;delete e.dataset.mmSettingSource;delete e.dataset.mmManual;
        if(manual!==undefined&&e.value!==manual){e.value=manual;e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));}
      });
      // Typing the rate is what re-derives the manual levels (a custom tax selects «Personalizado» again).
      for(const [rate,manual] of linked){const e=$e(rate);if(e.value!==manual){e.value=manual;e.dispatchEvent(new Event('input',{bubbles:true}));}}
      for(const rate of Object.keys(ST_LINKED)){delete $e(rate).dataset.mmManual;delete $e(rate).dataset.mmManualFrom;}
    }finally{applyingESI=false;}
    mmUpdateSettingsSkillNotes();
  }
  function saveSetting(id,value){const e=$e(id);if(e.dataset.mmSettingSource!=='esi'){keepLinked(id);e.dataset.mmManual=e.value;}e.dataset.mmSettingSource='esi';e.value=String(value);e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));}
  // Usar otro, Olvidar/Quitar en el activo, logout or another tab invalidating it: nothing of the previous
  // character survives in memory or in the Settings fields.
  function dropSession(){
    // REVISION-1-2 P1: a profile update of the previous character never blocks the next one's sync.
    sessionEpoch++;syncButton.disabled=false;esiProcessingSkills=null;restoreManual();readSkills(false);SkillUI.setPilot(null);
    window.mmOmegaSkills?.(null);session=null;
    if(setAlliance('')&&typeof refresh==='function')refresh();refreshUI();
  }
  // REVISION-2-2 P1: the manual prices typed for one market never price another. Whenever the automatic market
  // changes with the character (switch, no alliance, failed lookup), they go, as when the user picks a market.
  function setAlliance(name){
    const previousHub=activeNullMarket();marketAlliance=name;
    const changed=activeNullMarket()!==previousHub;if(changed)S.refinedMan.null=Object.create(null);
    refreshMarketControls();syncNullRouteLabels();return changed;
  }
  // Session for the active record: refresh → alliance → sync.
  async function activate(){
    const epoch=sessionEpoch,id=accounts.read().active;
    if(id==null||accounts.read().chars[id]?.refresh==null){refreshUI();return;}
    try{await renew();if(epoch!==sessionEpoch||session?.id!==id)return;await syncAlliance();await sync();}
    catch(err){console.warn('EVE session restore failed',err);}
  }
  async function syncAlliance(){
    if(!session)return;
    const epoch=sessionEpoch,pilotId=session.id;
    try{
      const info=await fetch('https://esi.evetech.net/latest/characters/'+session.id+'/?compatibility_date=2026-10-01').then(r=>{if(!r.ok)throw Error('Character ESI '+r.status);return r.json();});
      if(epoch!==sessionEpoch||session?.id!==pilotId)return;
      if(!info.alliance_id){if(setAlliance('')&&typeof refresh==='function')refresh();return;}
      const alliance=await fetch('https://esi.evetech.net/latest/alliances/'+info.alliance_id+'/?compatibility_date=2026-10-01').then(r=>{if(!r.ok)throw Error('Alliance ESI '+r.status);return r.json();});
      if(epoch!==sessionEpoch||session?.id!==pilotId)return;
      setAlliance(alliance.name||'');
      if(marketChoice==='auto'&&typeof refresh==='function')refresh();
    }catch(e){console.warn('Unable to detect market affiliation',e);}
  }
  async function sync(showResult=false){
    if(!session||(!showResult&&syncButton.disabled))return;
    const epoch=sessionEpoch,pilotId=session.id,serial=++syncSerial,snapshot=new Map(revisions);
    const current=()=>epoch===sessionEpoch&&session?.id===pilotId&&serial===syncSerial;
    const unchanged=(...ids)=>ids.every(id=>(revisions.get(id)||0)===(snapshot.get(id)||0));
    status(tx('sso.syncingSettings'));
    if(Date.now()>session.expires){
      try{await renew();}
      catch(err){if(epoch===sessionEpoch&&serial===syncSerial)status(tx('sso.syncFailed',{error:err.message}));return;}
      if(!current())return;
    }
    const token=session.token,allowed=session.scopes;
    if(!allowed.includes(skillScope))window.mmOmegaSkills?.(null);
    const tasks=allowed.includes(skillScope)?[(async()=>{
      let data;
      try{data=await jsonESI('characters/'+pilotId+'/skills/',token);}
      catch(error){if(current()&&/^ESI HTTP (401|403)$/.test(error.message))window.mmOmegaSkills?.(null);throw error;}
      if(!Array.isArray(data.skills)||data.skills.some(x=>!Number.isSafeInteger(x.skill_id)||!Number.isInteger(x.active_skill_level)||x.active_skill_level<0||x.active_skill_level>5))throw Error('Invalid ESI skills');
      const names=[...mapping.map(x=>x[0]),...processingNames];
      const idsResp=await fetch('https://esi.evetech.net/latest/universe/ids/?compatibility_date=2026-10-01',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(names)});
      if(!idsResp.ok)throw Error('ESI catalog HTTP '+idsResp.status);
      const ids=await idsResp.json(),resolved=new Map((ids.inventory_types||[]).map(x=>[x.name,x.id]));
      if(names.some(name=>!Number.isSafeInteger(resolved.get(name))))throw Error('Incomplete ESI skill catalog');
      if(!current())return;
      const skills=new Map(data.skills.map(x=>[x.skill_id,x.active_skill_level]));
      // A missing skill in a COMPLETE successful response is level zero.
      // A failed/invalid response never becomes level zero or a fake level V.
      const processing=Object.fromEntries(processingNames.map(name=>[name,skills.get(resolved.get(name))??0]));
      applyingESI=true;
      try{
        mapping.forEach(([name,id])=>{if(unchanged(id,...(id==='skAcc'?['cTax']:id==='skBR'?['cBroker']:[])))saveSkill(id,skills.get(resolved.get(name))??0);});
        if(unchanged('skOre')){esiProcessingSkills=processing;syncProcessingControl();}
        readSkills(false);
      }finally{applyingESI=false;}
      SkillUI.setPilot({name:session.name,skills:data.skills});
      window.mmOmegaSkills?.({id:pilotId,name:session.name,skills:data.skills});
    })()]:[];
    // Optional scopes (Implantes…) never count as missing access (ESI-ACC-001 §5).
    const missing=ESI_SCOPES.base.some(scope=>!allowed.includes(scope));
    if(allowed.includes(standingsScope))tasks.push((async()=>{
      const data=await jsonESI('characters/'+pilotId+'/standings/',token);
      if(!Array.isArray(data)||data.some(x=>!Number.isSafeInteger(x.from_id)||!['faction','npc_corp','agent'].includes(x.from_type)||!Number.isFinite(x.standing)||x.standing < -10||x.standing > 10))throw Error('Invalid ESI standings');
      // Jita 4-4: Caldari State faction, Caldari Navy station owner.
      const faction=data.find(x=>x.from_type==='faction'&&x.from_id===500001)?.standing??0;
      const corp=data.find(x=>x.from_type==='npc_corp'&&x.from_id===1000035)?.standing??0;
      if(!current())return;
      applyingESI=true;
      try{if(unchanged('cBroker')){if(unchanged('cStdFac'))saveSetting('cStdFac',faction);if(unchanged('cStdCorp'))saveSetting('cStdCorp',corp);brokerFromBR();}}finally{applyingESI=false;}
    })());
    if(allowed.includes(implantsScope))tasks.push((async()=>{
      const data=await jsonESI('characters/'+pilotId+'/implants/',token);
      if(!Array.isArray(data)||data.some(x=>!Number.isSafeInteger(x)))throw Error('Invalid ESI implants');
      // Official type IDs RX-801, RX-802 and RX-804. Active clone only.
      const implant=Math.max(0,...data.map(id=>({27175:.01,27169:.02,27174:.04})[id]||0));
      if(current()&&unchanged('refImp')){applyingESI=true;try{saveSetting('refImp',implant);}finally{applyingESI=false;}}
    })());
    const results=await Promise.allSettled(tasks);
    if(!current())return;
    const failed=results.filter(x=>x.status==='rejected');
    const message=tx(failed.length?'sso.syncPartial':missing?'sso.settingsPermissionsNeeded':'sso.settingsSynced');
    status(message);
    if(!showResult&&!failed.length&&!missing)$e('eveLoginStatus').hidden=true;
    mmUpdateSettingsSkillNotes();stSave();refresh();
  }
  syncButton.addEventListener('click',async()=>{
    if(!session||syncButton.disabled)return;
    const epoch=sessionEpoch;
    syncButton.disabled=true;
    try{await sync(true);}
    catch(err){if(epoch===sessionEpoch)status(tx('sso.syncFailed',{error:err.message}));}
    finally{if(epoch===sessionEpoch)syncButton.disabled=false;}
  });
  $e('eveAuthorizeSettings').addEventListener('click',()=>{if(session)startLogin({char:session.id,scopes:accounts.scopesFor(session.id)});});
  $e('eveInventoryAccess').addEventListener('click',()=>{selectAppModule('production');ProductionUI.setTab('materials');const trigger=document.querySelector('[data-import-open]');if(trigger?.getAttribute('aria-expanded')!=='true')trigger?.click();});
  // «Desconectar» = Olvidar Personaje on the active record; the next record (if any) becomes active.
  $e('eveLogout').addEventListener('click',()=>{
    const id=session?.id??accounts.read().active;
    dropSession();closeMenu();status(tx('sso.disconnected'));
    if(id!=null)accounts.forget(id).then(reconcile);
  });
  // Row actions and permission switches.
  $e('eveAccountsTable').addEventListener('click',async e=>{
    const b=e.target.closest('button[data-char]');if(!b||b.disabled)return;
    const id=Number(b.dataset.char);
    if(b.dataset.perm){
      const scope=ESI_SCOPES.optional[b.dataset.perm];if(!scope)return;
      if(b.getAttribute('aria-checked')!=='true'){startLogin({char:id,scopes:accounts.scopesFor(id,{add:[scope]})});return;}
      // EVE never narrows an issued token: forget it locally and ask for a new one without this scope.
      const scopes=await accounts.removePermission(id,scope);
      if(session?.id===id)dropSession();else refreshUI();
      if(scopes)startLogin({char:id,scopes});
      return;
    }
    if(b.dataset.act==='use'){await accounts.use(id);if(session?.id!==id){dropSession();activate();}else refreshUI();}
    else if(b.dataset.act==='reconnect')startLogin({char:id,scopes:accounts.scopesFor(id)});
    // REVISION-3-1 P0: without Web Locks a refresh still in flight may install the session while Forget waits;
    // the session follows what the records say once Forget is done.
    else if(b.dataset.act==='forget'){if(session?.id===id)dropSession();await accounts.forget(id);reconcile();}
  });
  // The records changed (another tab, or a write of this tab that waited for the lock): drop this tab's session if
  // its record changed identity or access, and activate the active record.
  function reconcile(){
    const doc=accounts.read(),activeOK=doc.active!=null&&doc.chars[doc.active]?.refresh!=null;
    if(session){
      const c=doc.chars[session.id];
      if(doc.active!==session.id||!c||c.gen!==session.gen||c.refresh==null){dropSession();if(activeOK)activate();return;}
      session.refresh=c.refresh;
    }else if(refreshPending&&pendingFor!==doc.active){
      // REVISION-1-1 P0: a restore of another record is in flight: invalidate it and activate the current one.
      sessionEpoch++;if(activeOK){activate();return;}
    }else if(activeOK&&!refreshPending){activate();return;}
    refreshUI();
  }
  window.addEventListener('storage',e=>{
    // REVISION-1-1 P1: another tab is importing a backup or running «Borrar Todo». No pending or pagehide save
    // of this tab may write the keys it replaces; once it is done this tab reloads with what is stored.
    // REVISION-3-1 P1: a rolled-back operation marks the signal before removing it; then nothing was replaced and
    // this tab thaws (its pending saves are written) instead of reloading.
    if(e.key===Accounts.RESTORE_KEY){
      if(e.newValue!=null){if(e.newValue!==Accounts.RESTORE_REVERTED)stFreeze();}
      else if(e.oldValue===Accounts.RESTORE_REVERTED)stThaw();else if(e.oldValue!=null)location.reload();
      return;
    }
    if(e.key!==null&&e.key!==Accounts.KEY)return;
    // Another tab changed the records (access, scope, generation or the active one): what was read is no longer trusted.
    industryCheck();
    reconcile();
  });
  // Backup. «Incluir Acceso» is never saved: unchecked on every load and after every export (C7).
  const accessBox=document.querySelector('[data-backup-access]'),accessWarning=document.querySelector('[data-backup-warning]'),backupFile=document.querySelector('[data-backup-file]');
  const resetAccess=()=>{accessBox.checked=false;accessWarning.hidden=true;};
  resetAccess();
  accessBox.addEventListener('change',()=>{accessWarning.hidden=!accessBox.checked;});
  $e('eveBackupExport').addEventListener('click',()=>{
    const data=accounts.exportBackup({includeAccess:accessBox.checked});resetAccess();
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='market-moves-'+data.exportedAt.slice(0,10)+'.json';a.hidden=true;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  $e('eveBackupImport').addEventListener('click',()=>{backupFile.value='';backupFile.click();});
  const clearDrafts=()=>{try{sessionStorage.removeItem(key);sessionStorage.removeItem('mm.production.authDraft');}catch(e){}};
  backupFile.addEventListener('change',async()=>{
    const file=backupFile.files?.[0];backupFile.value='';if(!file)return;
    const invalid=()=>{openProfile();status(tx('sso.accounts.invalidBackup'));};
    if(file.size>5*1024*1024){invalid();return;}
    let text;try{text=await file.text();}catch(e){invalid();return;}
    if(accounts.validateBackup(text).status!=='ok'){invalid();return;}
    if(!confirm(tx('sso.accounts.importConfirm')))return;
    stFreeze();
    const r=await accounts.importBackup(text);
    if(r.status==='ok'){clearDrafts();location.reload();return;}
    stThaw();
    // REVISION-2-1 P1: other tabs could not be told to freeze (storage full): the file is valid and can be used again.
    if(r.status==='signal-failed'){openProfile();status(tx('sso.accounts.storageFull'));}else invalid();
  });
  $e('eveClearCache').addEventListener('click',async()=>{await accounts.clearCache();esiClearCache();industry.clear();status(tx('sso.accounts.cacheCleared'));});
  $e('eveClearAll').addEventListener('click',async()=>{
    if(!confirm(tx('sso.accounts.clearAllConfirm')))return;
    stFreeze();const r=await accounts.clearAll();
    // REVISION-1-2 P1: other tabs could not be told to freeze their saves (storage full): nothing was cleared.
    if(r.status!=='ok'){stThaw();openProfile();status(tx('sso.accounts.storageFull'));return;}
    clearDrafts();location.reload();
  });
  refreshUI();
  (async()=>{
    try{await accounts.migrate();}catch(e){console.warn('EVE session migration failed',e);}
    const u=new URL(location.href),code=u.searchParams.get('code'),state=u.searchParams.get('state');
    if(!code&&!u.searchParams.has('error')){await activate();return;}
    u.searchParams.delete('code');u.searchParams.delete('state');u.searchParams.delete('error');u.searchParams.delete('error_description');history.replaceState(null,'',u.pathname+u.search+u.hash);
    const saved=sessionStorage.getItem(key);sessionStorage.removeItem(key);
    if(!saved){openProfile();status(tx('sso.requestMissing'));await activate();status(tx('sso.requestMissing'));return;}
    try{const req=JSON.parse(saved);
      if(!code||!state||req.state!==state||req.redirect!==base||Date.now()-req.at>600000)throw Error('Callback no coincide o expiró.');
      const data=new URLSearchParams({grant_type:'authorization_code',code,client_id:req.client,code_verifier:req.verifier,redirect_uri:req.redirect});
      const tokenResp=await fetch('https://login.eveonline.com/v2/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:data});
      if(!tokenResp.ok)throw Error('Intercambio de token HTTP '+tokenResp.status);const tokens=await tokenResp.json();
      const pilot=await verifyJwt(tokens.access_token,{signature:true});
      const scopeOK=Array.isArray(pilot.scp)?pilot.scp.includes(skillScope):typeof pilot.scp==='string'&&pilot.scp.split(/\s+/).includes(skillScope);
      if(!scopeOK)throw Error('EVE no concedió el permiso de lectura de skills.');
      const id=Number(String(pilot.sub||'').match(/^CHARACTER:EVE:(\d+)$/)?.[1]),name=pilot.name;
      if(!Number.isSafeInteger(id)||!name)throw Error('Identidad de personaje no verificada.');
      const want=Number.isSafeInteger(req.intent?.char)?req.intent.char:null,scopes=scopesOf(tokens.access_token);
      const rev=Number.isSafeInteger(req.intent?.rev)?req.intent.rev:undefined;
      const result=await accounts.login({id,name,refresh:tokens.refresh_token||null,scopes},{char:want,rev});
      // C2: the token of another character, or one that would narrow an existing record, is discarded;
      // so is a consent older than the last change of the records (OQ-032).
      if(['other','already','stale'].includes(result.status)){
        const message=tx({other:'sso.accounts.otherCharacter',already:'sso.accounts.alreadyConnected',stale:'sso.accounts.staleConsent'}[result.status]);
        openProfile();status(message);await activate();status(message);return;
      }
      if(result.status!=='ok')throw Error('Character limit');
      if(result.doc.active===id){
        if(session&&session.id!==id)dropSession();
        session={id,name,token:tokens.access_token,scopes,expires:Date.now()+(tokens.expires_in||1200)*1000-30000,refresh:result.char.refresh,gen:result.char.gen};
      }
      refreshUI();closeMenu();
      if(!location.hash&&typeof req.route==='string'&&req.route.startsWith('#')){
        applyAppRoute(req.route);
        syncAppRoute(true);
      }
      if(session?.id===id){await syncAlliance();await sync();}else if(!session)await activate();
    }catch(err){const message=tx('sso.callbackFailed',{error:err.message});openProfile();status(message);if(!session){await activate();status(message);}}
  })();
})();
