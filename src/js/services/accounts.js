// ESI-ACC-001 (B5 persistence + B6 ESI/SSO): character records, cross-tab lock and versioned backup.
// Pure: storage, locks, clock, fetch, JWT signature check and module readers are injected. No DOM.
// Three stores with distinct keys: records with refresh tokens (sensitive), the ESI cache, and the
// existing plan/setting keys (whitelist below). Access tokens never reach storage.
const Accounts=(()=>{
  const KEY='mm.eve.accounts.v1',CACHE_KEY='mm.esi.cache.v1',LEGACY_KEY='mm.eve.session.v1',LOCK='mm.eve.accounts';
  // Transient: present only while an import or «Borrar Todo» rewrites storage (never holds data).
  const RESTORE_KEY='mm.backup.restoring';
  // REVISION-3-1 P1: its last value before it goes when the operation was rolled back, so the other tabs thaw
  // their pending saves instead of reloading.
  const RESTORE_REVERTED='reverted';
  // OQ-032 (accepted by the owner, REVISION-2-2): revision of the records. It rises with every new generation,
  // Forget and Clear All, never with a rotation, and survives Clear All: a generation is never repeated for an ID
  // and a consent started before a newer change is discarded. A bare integer, never exported.
  const REV_KEY='mm.eve.accounts.rev';
  // The Plan Omega library exists only in the local candidate build (D5) and is not part of the published backup.
  const PLAN_KEYS=Object.freeze(['mm.production.plan.v1','mm.production.result.v1','mm.production.checklist.v1',
    'mm.production.jobs.v1','marketMoves.miningPlan.v1']);
  const SETTING_KEYS=Object.freeze(['gestorVentas.ajustes.v1','mm.nullMarket.v1','marketmoves.skillbooks.v1']);
  const TOKEN_URL='https://login.eveonline.com/v2/oauth/token';
  const ISSUERS=['https://login.eveonline.com','https://login.eveonline.com/','login.eveonline.com'];
  const MAX_BACKUP=5*1024*1024,MAX_VALUE=1024*1024,MAX_CHARS=50;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const onlyKeys=(o,allowed)=>Object.keys(o).every(k=>allowed.includes(k));
  const charId=v=>Number.isSafeInteger(v)&&v>0;
  const parse=raw=>{try{return JSON.parse(raw);}catch(e){return undefined;}};
  const b64json=part=>{
    const text=part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'=');
    return JSON.parse(typeof atob==='function'?atob(text):Buffer.from(text,'base64').toString('binary'));
  };
  function decodeJwt(token){
    try{const parts=String(token).split('.');if(parts.length!==3)return null;return {header:b64json(parts[0]),payload:b64json(parts[1])};}
    catch(e){return null;}
  }
  const scopesOf=payload=>Array.isArray(payload?.scp)?payload.scp.filter(s=>typeof s==='string')
    :typeof payload?.scp==='string'?payload.scp.split(/\s+/).filter(Boolean):[];
  function claimsOk(payload,id,client,now){
    const aud=Array.isArray(payload?.aud)?payload.aud:[payload?.aud];
    return payload?.sub==='CHARACTER:EVE:'+id&&aud.includes(client)&&aud.includes('EVE Online')&&
      ISSUERS.includes(payload.iss)&&Number.isFinite(payload.exp)&&payload.exp*1000>now;
  }

  // Same data whatever the key order: a reader that kept every field returns exactly what it was given.
  const canon=v=>Array.isArray(v)?v.map(canon):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
  const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
  // Backup validators per key, built from the reader each module already uses. The readers drop or default
  // invalid fields one by one, so a value is accepted only when the reader keeps it whole (REVISION-1-1 P1).
  function validatorsFrom(r){
    const safe=fn=>raw=>{try{return fn(raw)===true;}catch(e){return false;}};
    // REVISION-2-1 P1: the fields each jobs batch version writes; readJobsBatch returns the object it was given.
    const JOBS_FIELDS={1:['v','id','fuel','bp','runs','jobs','slots','perJob','startedAt','marks'],
      2:['v','id','fuel','bp','runs','jobs','split','perJob','perChar','repeat','startedAt','marks']};
    return Object.freeze({
      // v:2 = what productionPlanText writes; v:1 = the old split, kept stored (also above 11 jobs) until the cut is confirmed.
      'mm.production.plan.v1':safe(raw=>{const p=parse(raw);
        if(object(p)&&p.v===1)return onlyKeys(p,['v','split'])&&Array.isArray(p.split)&&p.split.length>0&&p.split.every(charId);
        return object(p)&&p.v===2&&onlyKeys(p,['v','chars','repeat'])&&Array.isArray(p.chars)&&p.chars.length>0&&
          same(JSON.parse(r.productionPlanText(r.readProductionPlan(raw),r.readProductionRepeat(raw))),p);}),
      'mm.production.result.v1':safe(raw=>{const p=parse(raw);return object(p)&&p.v===1&&same(r.readProductionResult(raw),p);}),
      'mm.production.checklist.v1':safe(raw=>{const p=parse(raw);
        return object(p)&&p.v===1&&onlyKeys(p,['v','plans'])&&object(p.plans)&&Object.entries(p.plans).every(([fuel,plan])=>{
          if(!/^[1-9]\d{0,9}$/.test(fuel)||!object(plan))return false;
          if(plan.v===1)return r.checklistV1Valid(plan)===true;
          const o=r.readChecklistPlan(plan);
          return plan.v===2&&same({v:2,done:o.done,mode:o.mode,includeBp:o.includeBp,over:o.over,custom:o.custom},plan);
        });}),
      'mm.production.jobs.v1':safe(raw=>{const o=r.readJobsBatch(raw),b=o?.batch;
        return !!o&&!o.unreadable&&object(b)&&onlyKeys(b,JOBS_FIELDS[b.v]||[])&&
          (b.bp===undefined||Number.isSafeInteger(b.bp)&&b.bp>0);}),
      // Mining's own reader (readMiningPlan in mining.js): every field known and kept as written (REVISION-1-2 P1).
      'marketMoves.miningPlan.v1':safe(raw=>{const p=parse(raw);return object(p)&&p.version===1&&object(p.values)&&r.miningPlanExact(raw)===true;}),
      'gestorVentas.ajustes.v1':safe(raw=>{const p=parse(raw);
        return object(p)&&p.v===1&&onlyKeys(p,['v','f','ui'])&&object(p.f)&&
          (p.ui===undefined||object(p.ui)&&Object.values(p.ui).every(v=>typeof v==='boolean'))&&
          Object.entries(p.f).every(([id,v])=>/^[A-Za-z][\w-]{0,63}$/.test(id)&&
            (typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=100000));}),
      'marketmoves.skillbooks.v1':safe(raw=>{const p=parse(raw);return object(p)&&Object.values(p).every(v=>typeof v==='boolean');}),
      // Plain text, not JSON: 'auto' or a known market key.
      'mm.nullMarket.v1':safe(raw=>raw==='auto'||own(r.nullMarkets||{},raw))
    });
  }

  // extraPlans: () => [{key, validate}] — plan keys of modules present only in some builds (the Plan Omega library
  // of the local build, D5). Resolved on use, so a module declared later in the bundle is found.
  function create({storage,locks=null,now=()=>Date.now(),fetch,client,base=[],catalog=[],verifyJwt=null,validators={},timeoutMs=15000,extraPlans=()=>[]}){
    const empty=()=>({version:1,client,active:null,chars:{}});
    const extras=()=>{try{return (extraPlans()||[]).filter(p=>p&&typeof p.key==='string'&&typeof p.validate==='function');}catch(e){return [];}};
    const planKeys=()=>[...PLAN_KEYS,...extras().map(p=>p.key).filter(k=>!PLAN_KEYS.includes(k))];
    const validatorOf=k=>typeof validators[k]==='function'?validators[k]:extras().find(p=>p.key===k)?.validate;
    // Other tabs freeze their pending saves while an import or «Borrar Todo» rewrites the whitelist (REVISION-1-1 P1).
    // Set before the first write and removed after the last one; storage events keep that order in every tab.
    // REVISION-1-2 P1: false when it cannot be stored (quota); then nothing is cleared or imported.
    // REVISION-3-1 P1: a rollback marks the signal before removing it (shorter than the time it holds, so it fits).
    const signal=(on,reverted=false)=>{try{if(on)storage.setItem(RESTORE_KEY,String(now()));
      else{if(reverted){try{storage.setItem(RESTORE_KEY,RESTORE_REVERTED);}catch(e){}}storage.removeItem(RESTORE_KEY);}return true;}catch(e){return false;}};
    const validChar=(c,id)=>object(c)&&c.id===id&&typeof c.name==='string'&&c.name.length>=1&&
      (c.refresh===null||typeof c.refresh==='string'&&c.refresh.length>=1)&&Array.isArray(c.scopes)&&
      c.scopes.every(s=>typeof s==='string')&&Number.isSafeInteger(c.gen)&&typeof c.verified==='boolean';
    function read(){
      let raw;try{raw=storage.getItem(KEY);}catch(e){return empty();}
      const d=raw==null?null:parse(raw);
      if(!object(d)||d.version!==1||d.client!==client||!object(d.chars))return empty();
      const chars={};
      for(const [k,c] of Object.entries(d.chars)){const id=Number(k);if(charId(id)&&validChar(c,id))chars[id]={...c,scopes:[...c.scopes]};}
      return {version:1,client,active:charId(d.active)&&chars[d.active]?d.active:null,chars};
    }
    const write=doc=>storage.setItem(KEY,JSON.stringify(doc));
    // Records written before the revision existed: their generations count as revisions already used.
    function revision(){
      let stored=0;try{stored=Number(storage.getItem(REV_KEY));}catch(e){}
      const gens=Object.values(read().chars).map(c=>c.gen);
      return Math.max(Number.isSafeInteger(stored)&&stored>0?stored:0,0,...gens);
    }
    // Inside the lock, before the write it accounts for: a write that fails afterwards only skips a number.
    function bump(){const next=revision()+1;storage.setItem(REV_KEY,String(next));return next;}
    // One lock for every write of the records: refresh (with its POST), login, remove, forget, use, clear and import.
    let chain=Promise.resolve();
    function withLock(fn){
      if(locks&&typeof locks.request==='function')return locks.request(LOCK,{mode:'exclusive'},()=>fn());
      const run=chain.then(()=>fn());chain=run.catch(()=>{});return run;
    }
    const ordered=list=>{const set=new Set(list);return [...catalog.filter(s=>set.has(s)),...[...set].filter(s=>!catalog.includes(s))];};
    function scopesFor(id,{add=[],remove=[]}={}){
      const c=id==null?null:read().chars[id];
      return ordered([...base,...(c?.scopes||[]),...add]).filter(s=>!remove.includes(s)||base.includes(s));
    }
    // Every wait inside the lock has a deadline: a stalled request, body or JWKS lookup rejects and frees the lock.
    function deadline(work,ctrl=null){
      let timer=0;
      const late=new Promise((_,reject)=>{timer=setTimeout(()=>{try{ctrl?.abort();}catch(e){}
        const error=Error('EVE token refresh timeout');error.timeout=true;reject(error);},timeoutMs);});
      return Promise.race([Promise.resolve().then(work),late]).finally(()=>clearTimeout(timer));
    }
    // {status, ok, tokens}: the body is read under the same deadline as the headers.
    function post(refresh){
      const ctrl=typeof AbortController==='function'?new AbortController():null;
      return deadline(async()=>{
        const resp=await fetch(TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
          body:new URLSearchParams({grant_type:'refresh_token',refresh_token:refresh,client_id:client}),cache:'no-store',...(ctrl?{signal:ctrl.signal}:{})});
        return resp.ok?{status:resp.status,ok:true,tokens:await resp.json()}:{status:resp.status,ok:false};
      },ctrl);
    }
    // Mark Sin Acceso only if the record is still the one this POST used.
    function lose(id,gen,used){
      const d=read(),cur=d.chars[id];
      if(cur&&cur.gen===gen&&cur.refresh===used){cur.refresh=null;write(d);}
    }
    // REVISION-3-2 P1: EVE rotated the refresh but its signature could not be checked yet: the record keeps the new
    // one, still unverified, and the next renewal checks it again; if it cannot be stored, the record goes Sin Acceso.
    function rotate(id,gen,used,next){
      if(typeof next!=='string'||!next||next===used)return;
      try{const d=read(),cur=d.chars[id];if(cur&&cur.gen===gen&&cur.refresh===used){cur.refresh=next;write(d);}}
      catch(e){try{lose(id,gen,used);}catch(err){/* Storage refuses every write: the timeout is still reported. */}}
    }
    async function refreshLocked(id,memo){
      const c=read().chars[id];
      if(!c||c.refresh==null)return {status:'no-access'};
      // Another tab rotated the refresh and this tab's access token is still valid: nothing to do.
      if(memo.refresh&&memo.gen===c.gen&&c.refresh!==memo.refresh&&memo.expires>now())
        return {status:'current',refresh:c.refresh,scopes:[...c.scopes],gen:c.gen};
      let used=c.refresh;
      for(let attempt=0;attempt<2;attempt++){
        const resp=await post(used);
        if(resp.status===400||resp.status===401){
          const cur=read().chars[id];
          if(!cur||cur.gen!==c.gen)return {status:'stale'};
          // Without locks another tab may have rotated it meanwhile: use the stored one once.
          if(attempt===0&&cur.refresh!=null&&cur.refresh!==used){used=cur.refresh;continue;}
          lose(id,c.gen,used);return {status:'lost',httpStatus:resp.status};
        }
        if(!resp.ok){const error=Error('EVE token refresh HTTP '+resp.status);error.httpStatus=resp.status;throw error;}
        const tokens=resp.tokens,token=tokens?.access_token,jwt=decodeJwt(token);
        if(!jwt||!claimsOk(jwt.payload,id,client,now())){lose(id,c.gen,used);return {status:'invalid'};}
        if(!c.verified){
          // A JWKS lookup that never ends is a network failure, not a bad signature: the record keeps its access.
          // REVISION-4-1 P1: the deadline aborts the lookup too, so the next renewal of this tab starts a new one.
          const stop=typeof AbortController==='function'?new AbortController():null;
          let signed=false;try{signed=!!verifyJwt&&!!await deadline(()=>verifyJwt(token,{signature:true,...(stop?{signal:stop.signal}:{})}),stop);}catch(e){if(e?.timeout){rotate(id,c.gen,used,tokens.refresh_token);throw e;}signed=false;}
          if(!signed){lose(id,c.gen,used);return {status:'invalid'};}
        }
        const d=read(),cur=d.chars[id];
        if(!cur||cur.gen!==c.gen||cur.refresh!==used)return {status:'stale'};
        cur.refresh=typeof tokens.refresh_token==='string'&&tokens.refresh_token?tokens.refresh_token:used;
        cur.scopes=scopesOf(jwt.payload);cur.verified=true;
        // REVISION-4-1 P0: EVE consumed the refresh used and storage refuses the rotated one: the record goes
        // Sin Acceso now (if it is still the one this POST used), so the row offers «Reconectar» at once.
        try{write(d);}
        catch(e){
          if(cur.refresh===used)throw e;
          const stored=read().chars[id];if(!stored||stored.gen!==c.gen||stored.refresh!==used)return {status:'stale'};
          try{lose(id,c.gen,used);}catch(err){/* Storage refuses every write: report the loss all the same. */}
          return {status:'lost'};
        }
        return {status:'ok',id,name:cur.name,token,scopes:[...cur.scopes],refresh:cur.refresh,gen:cur.gen,
          expires:now()+(Number(tokens.expires_in)||1200)*1000-30000};
      }
      return {status:'lost'};
    }
    const refresh=(id,memo={})=>withLock(()=>refreshLocked(id,memo||{}));
    // Login rules (C2): a consent aimed at one character never writes another; an open consent («Añadir
    // Personaje», «Conectar») only replaces an existing record, «Sin Acceso» included, when it keeps every scope it had.
    const login=(identity,intent={})=>withLock(()=>{
      const d=read(),id=identity.id,want=intent?.char??null,c=d.chars[id];
      if(!charId(id))return {status:'invalid'};
      if(want!=null&&want!==id)return {status:'other'};
      // OQ-032: the records changed after this consent started (a newer consent, Quitar, Olvidar, Borrar Todo).
      if(Number.isSafeInteger(intent?.rev)&&intent.rev!==revision())return {status:'stale'};
      if(want==null&&c&&!c.scopes.every(s=>identity.scopes.includes(s)))return {status:'already'};
      if(!c&&Object.keys(d.chars).length>=MAX_CHARS)return {status:'full'};
      d.chars[id]={id,name:String(identity.name).slice(0,64),refresh:typeof identity.refresh==='string'&&identity.refresh?identity.refresh:null,
        scopes:[...identity.scopes],gen:bump(),verified:true,addedAt:c?.addedAt??now()};
      if(d.active==null)d.active=id;
      write(d);return {status:'ok',doc:d,char:{...d.chars[id]}};
    });
    const removePermission=(id,scope)=>withLock(()=>{
      const d=read(),c=d.chars[id];if(!c)return null;
      c.refresh=null;c.gen=bump();c.scopes=c.scopes.filter(s=>s!==scope);write(d);
      return ordered([...base,...c.scopes]);
    });
    function dropCache(id){
      let raw;try{raw=storage.getItem(CACHE_KEY);}catch(e){return;}
      const cache=raw==null?null:parse(raw);
      if(object(cache)&&object(cache.chars)&&own(cache.chars,String(id))){delete cache.chars[id];storage.setItem(CACHE_KEY,JSON.stringify(cache));}
    }
    const forget=id=>withLock(()=>{
      const d=read();if(!d.chars[id])return {status:'missing',doc:d,wasActive:false};
      const wasActive=d.active===id;bump();delete d.chars[id];
      if(wasActive)d.active=Number(Object.keys(d.chars)[0])||null;
      write(d);dropCache(id);return {status:'ok',doc:d,wasActive};
    });
    const use=id=>withLock(()=>{const d=read();if(!d.chars[id])return {status:'missing',doc:d};d.active=id;write(d);return {status:'ok',doc:d};});
    const clearCache=()=>withLock(()=>{storage.setItem(CACHE_KEY,JSON.stringify({version:1,chars:{}}));return {status:'ok'};});
    const clearAll=()=>withLock(()=>{
      if(!signal(true))return {status:'signal-failed'};
      try{bump();}catch(e){signal(false,true);return {status:'signal-failed'};}
      try{for(const k of [...planKeys(),...SETTING_KEYS,KEY,CACHE_KEY,LEGACY_KEY])storage.removeItem(k);}
      finally{signal(false);}
      return {status:'ok'};
    });
    function migrate(){
      let raw;try{raw=storage.getItem(LEGACY_KEY);}catch(e){return Promise.resolve({status:'none'});}
      if(raw==null)return Promise.resolve({status:'none'});
      return withLock(()=>{
        const v=parse(storage.getItem(LEGACY_KEY)),d=read();
        let status='dropped';
        if(!Object.keys(d.chars).length&&object(v)&&v.client===client&&typeof v.refresh==='string'&&v.refresh&&
          charId(v.id)&&typeof v.name==='string'&&v.name){
          d.chars[v.id]={id:v.id,name:v.name.slice(0,64),refresh:v.refresh,scopes:[],gen:bump(),verified:true,addedAt:now()};
          d.active=v.id;write(d);status='migrated';
        }
        storage.removeItem(LEGACY_KEY);return {status};
      });
    }
    function exportBackup({includeAccess=false}={}){
      const pick=keys=>{const out={};for(const k of keys){let v=null;try{v=storage.getItem(k);}catch(e){}if(typeof v==='string')out[k]=v;}return out;};
      const out={version:1,app:'market-moves',exportedAt:new Date(now()).toISOString(),plans:pick(planKeys()),settings:pick(SETTING_KEYS)};
      if(includeAccess===true){
        const d=read();
        out.accounts={client,active:d.active,chars:Object.values(d.chars).map(c=>({id:c.id,name:c.name,refresh:c.refresh,scopes:[...c.scopes]}))};
      }
      return out;
    }
    function validateBackup(text){
      const no=reason=>({status:'invalid',reason});
      if(typeof text!=='string'||text.length>MAX_BACKUP)return no('size');
      const b=parse(text);
      if(!object(b)||!onlyKeys(b,['version','app','exportedAt','plans','settings','accounts']))return no('shape');
      if(b.version!==1||b.app!=='market-moves')return no('version');
      if(typeof b.exportedAt!=='string'||b.exportedAt.length>64||!Number.isFinite(Date.parse(b.exportedAt)))return no('date');
      for(const [group,keys] of [['plans',planKeys()],['settings',SETTING_KEYS]]){
        if(!object(b[group]))return no(group);
        for(const [k,v] of Object.entries(b[group])){
          const valid=validatorOf(k);
          if(!keys.includes(k)||typeof v!=='string'||v.length>MAX_VALUE||typeof valid!=='function'||!valid(v))return no(k);
        }
      }
      if(own(b,'accounts')){
        const a=b.accounts;
        if(!object(a)||!onlyKeys(a,['client','active','chars'])||a.client!==client||!Array.isArray(a.chars)||a.chars.length>MAX_CHARS)return no('accounts');
        const ids=new Set();
        for(const c of a.chars){
          if(!object(c)||!onlyKeys(c,['id','name','refresh','scopes'])||!charId(c.id)||ids.has(c.id))return no('char');
          if(typeof c.name!=='string'||c.name.length<1||c.name.length>64)return no('name');
          if(!(c.refresh===null||typeof c.refresh==='string'&&c.refresh.length>=1&&c.refresh.length<=1024))return no('refresh');
          if(!Array.isArray(c.scopes)||new Set(c.scopes).size!==c.scopes.length||!c.scopes.every(s=>catalog.includes(s)))return no('scopes');
          ids.add(c.id);
        }
        if(!(a.active===null||ids.has(a.active)))return no('active');
      }
      return {status:'ok',data:b};
    }
    // Import = restore (C5): plan/setting keys are replaced (absent ones removed), records replaced only when
    // the backup carries them, cache emptied. Any failed write restores the in-memory snapshot of every key.
    function importBackup(text){
      const checked=validateBackup(text);
      if(checked.status!=='ok')return Promise.resolve(checked);
      const b=checked.data;
      return withLock(()=>{
        // REVISION-3-1 P0: the revision is part of the snapshot, so a rollback never lacks the byte it grew by.
        const plans=planKeys(),keys=[...plans,...SETTING_KEYS,KEY,CACHE_KEY,REV_KEY],snapshot=new Map();
        try{for(const k of keys)snapshot.set(k,storage.getItem(k));}catch(e){return {status:'write-failed',restored:true};}
        // REVISION-2-1 P1: nothing was written; its own status, so the page reports the full storage, not the file.
        if(!signal(true))return {status:'signal-failed'};
        let reverted=false;
        try{
          for(const [group,list] of [['plans',plans],['settings',SETTING_KEYS]])
            for(const k of list){if(own(b[group],k))storage.setItem(k,b[group][k]);else storage.removeItem(k);}
          // REVISION-3-1 P1: replacing the records always takes a new revision, even when none is left; it is
          // stored last, so a failed write before it leaves nothing to undo there.
          const rev=b.accounts?revision()+1:null;
          if(b.accounts){
            const d=empty();d.active=b.accounts.active;
            for(const c of b.accounts.chars)d.chars[c.id]={id:c.id,name:c.name,refresh:c.refresh,scopes:[...c.scopes],
              gen:rev,verified:false,addedAt:now()};
            write(d);
          }
          storage.setItem(CACHE_KEY,JSON.stringify({version:1,chars:{}}));
          if(rev!=null)storage.setItem(REV_KEY,String(rev));
          return {status:'ok'};
        }catch(e){
          // Free the space of every whitelisted key first: the originals fitted together, so they fit again
          // even with a quota that counts what the import already wrote. Then check nothing was left behind.
          for(const k of keys){try{storage.removeItem(k);}catch(_){}}
          for(const [k,v] of snapshot){try{if(v!=null)storage.setItem(k,v);}catch(_){}}
          let restored=true;
          for(const [k,v] of snapshot){try{if(storage.getItem(k)!==v)restored=false;}catch(_){restored=false;}}
          reverted=restored;
          return {status:'write-failed',restored};
        }finally{signal(false,reverted);}
      });
    }
    return Object.freeze({read,revision,withLock,refresh,login,removePermission,forget,use,clearCache,clearAll,migrate,
      exportBackup,validateBackup,importBackup,scopesFor});
  }
  return Object.freeze({KEY,CACHE_KEY,LEGACY_KEY,LOCK,RESTORE_KEY,RESTORE_REVERTED,REV_KEY,PLAN_KEYS,SETTING_KEYS,decodeJwt,scopesOf,claimsOk,validatorsFrom,create});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Accounts;
