// ESI-IND-001: industry per character, read only (skills -> slots and levels, implants, jobs).
// Pure: the account reader, the token capability, the clock and the ESI fetch are injected. No DOM, no storage:
// the cache lives in the memory of the tab (like the assets) and is never saved, exported or copied into a plan.
// STATE RULE: nothing of a character is kept anywhere else; every use reads it by its id, and every access,
// scope, generation or cache event invalidates what was derived (epoch).
const Industry=(()=>{
  const SCOPE=Object.freeze({skills:'esi-skills.read_skills.v1',implants:'esi-clones.read_implants.v1',jobs:'esi-industry.read_character_jobs.v1'});
  const KINDS=Object.freeze(['skills','implants','jobs']);
  // Type IDs checked with POST /universe/ids on 2026-12-11.
  const SKILL=Object.freeze({massProduction:3387,advancedMassProduction:24625,laboratory:3406,advancedLaboratory:24624,industry:3380,advancedIndustry:3388});
  const SKILL_IDS=Object.freeze(Object.values(SKILL));
  const PATH=Object.freeze({skills:id=>`characters/${id}/skills/`,implants:id=>`characters/${id}/implants/`,jobs:id=>`characters/${id}/industry/jobs/`});
  const ESI_BASE='https://esi.evetech.net/latest/',COMPAT='?compatibility_date=2026-10-01';
  // Conservative: a job that is finished but not delivered, or paused, still holds its slot.
  const COUNTED=['active','paused','ready'];
  const MANUFACTURING=[1],RESEARCH=[3,4,5,8];
  const DEFAULT_TTL=300000,MAX_TTL=3600000,RETRY=60000;
  // REVISION-1-1 P1: one deadline for the whole read (the turn in the ESI queue, the request and its body).
  const DEADLINE=20000;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const count=(jobs,activities)=>(Array.isArray(jobs)?jobs:[]).filter(j=>activities.includes(j.activity)&&COUNTED.includes(j.status)).length;
  const level=(skills,id)=>{const v=Number(skills?.[id]);return Number.isInteger(v)&&v>=0&&v<=5?v:0;};

  const slots=skills=>({manufacturing:1+level(skills,SKILL.massProduction)+level(skills,SKILL.advancedMassProduction),
    research:1+level(skills,SKILL.laboratory)+level(skills,SKILL.advancedLaboratory)});
  const levels=skills=>({industry:level(skills,SKILL.industry),advanced:level(skills,SKILL.advancedIndustry)});
  const busy=jobs=>({manufacturing:count(jobs,MANUFACTURING),research:count(jobs,RESEARCH)});
  const free=(max,used)=>Math.max(0,max-used);
  const defaultTable=()=>typeof PRODUCTION_IMPLANTS!=='undefined'?PRODUCTION_IMPLANTS:{};
  // The best Zainou 'Beancounter' Industry BX of the clone: {code,time} or null.
  function implant(ids,table=defaultTable()){
    let best=null;
    for(const id of Array.isArray(ids)?ids:[]){
      const entry=own(table,id)?table[id]:null;
      if(entry&&(!best||entry[1]<best.time))best={code:entry[0],time:entry[1]};
    }
    return best;
  }
  const implantLabel=found=>`${found.code} −${Math.round((1-found.time)*100)}%`;
  // REVISION-1-2 P1: the ONE check of every Industry read, from the cache or from the ESI queue, made right before data
  // is given: the record as it is NOW against the generation the read started with (undefined: the current one).
  // 'ok' | 'none' (no record, or another generation) | 'noAccess' (Sin Acceso) | 'denied' (the scope is not granted).
  function standing(c,kind,gen){
    if(!c)return 'none';
    if(c.refresh==null)return 'noAccess';
    if(gen!==undefined&&c.gen!==gen)return 'none';
    return own(SCOPE,kind)&&c.scopes.includes(SCOPE[kind])?'ok':'denied';
  }
  // REVISION-1-1 P1: «Dar Permiso» of one read asks only its own scope (the ones granted are kept by scopesFor).
  // Without a kind (the card of a record «Sin Acceso») or without access it only reconnects: nothing is added.
  const grantScopes=(record,kind)=>!record||record.refresh==null||!own(SCOPE,kind)||record.scopes.includes(SCOPE[kind])?[]:[SCOPE[kind]];
  // A promise that gives up when the signal aborts (a body that never ends, a renewal that hangs).
  function until(promise,signal){
    if(!signal)return promise;
    return new Promise((resolve,reject)=>{
      const stop=()=>reject(signal.reason||Error('aborted'));
      if(signal.aborted)return stop();
      signal.addEventListener('abort',stop,{once:true});
      Promise.resolve(promise).then(v=>{signal.removeEventListener('abort',stop);resolve(v);},e=>{signal.removeEventListener('abort',stop);reject(e);});
    });
  }

  // What a Planeación row uses, from the saved preference (the checkbox) and what was read for its character.
  // `view` is null for a row not linked to a character: everything stays manual, as it always was.
  //  implant: 'manual' (checkbox, ×0.96) | 'code' (the BX that was read, ×its own) | 'none' (nothing worn, ×1) | 'pending' (×1)
  //  skills:  'manual' (the typed levels) | 'linked' (the levels read) | 'pending'
  // A dato pending or failed is never turned into a bonus: the time must not come out shorter than the real one.
  function rowExtra(preferred,view){
    const out={extra:{},implant:'manual',skills:'manual',pending:false,code:null};
    if(!view)return out;
    const wanted=preferred===true,imp=view.implants?.status,sk=view.skills?.status;
    if(imp==='ok'){
      if(view.implant){out.implant='code';out.code=view.implant.code;out.extra.implante=wanted;out.extra.implantTime=view.implant.time;}
      else{out.implant='none';out.extra.implante=false;}
    }else if(imp==='denied'||imp==='noAccess')out.implant='manual';
    else{out.implant='pending';out.extra.implante=false;out.pending=true;}
    if(sk==='ok'&&view.levels){out.skills='linked';out.extra.industry=view.levels.industry;out.extra.advanced=view.levels.advanced;}
    else if(sk==='denied'||sk==='noAccess')out.skills='manual';
    else{out.skills='pending';out.pending=true;}
    return out;
  }
  // rows: [{id,jobs,free}] (free null = unknown). Returns a Map id -> free for every id whose rows add up to more than its free slots.
  function overLimit(rows){
    const sum=new Map(),over=new Map();
    for(const r of rows)if(r.id!=null)sum.set(r.id,(sum.get(r.id)||0)+r.jobs);
    for(const r of rows)if(r.id!=null&&r.free!=null&&sum.get(r.id)>r.free)over.set(r.id,r.free);
    return over;
  }

  // ----- Bodies of ESI, reduced to what is used. A body that does not validate is an error, never a guess. -----
  function parseSkills(body){
    if(!body||!Array.isArray(body.skills)||body.skills.some(x=>!x||!Number.isSafeInteger(x.skill_id)||!Number.isInteger(x.active_skill_level)||x.active_skill_level<0||x.active_skill_level>5))
      throw Error('Invalid ESI skills');
    // A skill missing from a COMPLETE successful answer is level zero.
    const out={};for(const id of SKILL_IDS)out[id]=0;
    for(const x of body.skills)if(SKILL_IDS.includes(x.skill_id))out[x.skill_id]=x.active_skill_level;
    return out;
  }
  function parseImplants(body){
    if(!Array.isArray(body)||body.some(x=>!Number.isSafeInteger(x)))throw Error('Invalid ESI implants');
    return [...body];
  }
  function parseJobs(body){
    if(!Array.isArray(body))throw Error('Invalid ESI jobs');
    return body.map(j=>{
      if(!j||typeof j!=='object'||!Number.isSafeInteger(j.activity_id)||typeof j.status!=='string'||!Number.isSafeInteger(j.runs)||j.runs<0||
        !Number.isSafeInteger(j.blueprint_type_id)||(j.product_type_id!=null&&!Number.isSafeInteger(j.product_type_id))||!Number.isFinite(Date.parse(j.end_date)))
        throw Error('Invalid ESI jobs');
      return {activity:j.activity_id,status:j.status,runs:j.runs,type:j.product_type_id??j.blueprint_type_id,end:Date.parse(j.end_date)};
    });
  }
  const PARSE={skills:parseSkills,implants:parseImplants,jobs:parseJobs};

  // ----- The instance: one cache by character id, one epoch for the whole flow. -----
  // accounts: {read()}; auth: {read(id,kind,{guard,signal}), prune(), key()}; names: ids -> Promise<[{id,name}]>; table: the implant table.
  function create({accounts,auth,now=()=>Date.now(),names=null,table=null,timeout=DEADLINE}){
    let epoch=0,seq=0;
    const cache=new Map();      // id -> {gen, kinds:{kind:{status,data,expires}}}
    const pending=new Map();    // 'id:kind' -> {flow,promise}
    const listeners=new Set();
    const typeNames=new Map(),nameFail=new Map();
    const record=id=>accounts.read().chars[id]||null;
    // What decides whether a character read before is still trusted: who is active and each record's generation, access
    // and scopes (a refresh rotation changes none of it, so it does not discard loads in flight).
    const signature=()=>{const doc=accounts.read();return JSON.stringify([doc.active,Object.values(doc.chars).map(c=>[c.id,c.gen,c.refresh!=null,c.scopes])]);};
    // REVISION-2-1 P1: the session the tab has installed (id, gen). When another tab reauthorizes the active character, the reads
    // of the new generation are refused (stale) while the old session is still installed; installing the new one asks again.
    const seat=()=>{try{return JSON.stringify(auth?.key?.()??null);}catch(e){return 'null';}};
    let signed=signature(),seated=seat();
    const emit=reason=>{for(const fn of [...listeners]){try{fn(reason);}catch(e){console.warn('Industry listener failed',e);}}};
    // Whether something may be read, asked or shown: standing() over the record as it is NOW.
    const access=(id,kind,gen)=>standing(record(id),kind,gen);
    // No effects: it never asks, never deletes. Anything that does not pass access() is not data.
    function get(id,kind){
      const a=access(id,kind);
      if(a!=='ok')return {status:a,data:null};
      const c=record(id),e=cache.get(id),k=e&&e.gen===c.gen?e.kinds[kind]:null;
      // REVISION-1-1 P1: an expired read is no longer data (no implant bonus, no slots) while it reloads.
      // REVISION-1-2 P1: nor is an answer that was already expired when it was processed (it waits for its retry).
      if(k&&k.status!=='expired'&&!(k.status==='ok'&&now()>=k.expires))return {status:k.status,data:k.data};
      return {status:pending.has(id+':'+kind)?'loading':'none',data:null};
    }
    // REVISION-1-2 P1: the 300 s are only for an Expires header absent or invalid. A valid date already past when the answer
    // is processed is an expired answer: null, kept out of every calculation and asked again after RETRY.
    const expiry=header=>{const t=Number(header);if(!Number.isFinite(t))return now()+DEFAULT_TTL;return t>now()?Math.min(t,now()+MAX_TTL):null;};
    function write(flow,value){
      let e=cache.get(flow.id);
      if(!e||e.gen!==flow.gen){e={gen:flow.gen,kinds:{}};cache.set(flow.id,e);}
      e.kinds[flow.kind]=value;
      emit('load');
    }
    // The flow fixes {id, gen, epoch, req} once. It is valid only while all four still are, and the record still
    // grants the scope: checked before the token, before the request (token in hand) and before the write.
    function load(id,kind){
      const key=id+':'+kind,current=pending.get(key);
      if(current)return current.promise;
      if(access(id,kind)!=='ok')return Promise.resolve(false);
      const flow={id,kind,gen:record(id).gen,epoch,req:++seq};
      // REVISION-1-1 P1: an invalidation aborts the flow (also a turn still waiting in the ESI queue) and the deadline
      // covers the queue, the request and the body: a read never stays «loading» for good.
      const ctrl=new AbortController(),timer=setTimeout(()=>{const e=Error('Industry ESI timeout');e.name='TimeoutError';ctrl.abort(e);},timeout);
      const still=()=>!ctrl.signal.aborted&&flow.epoch===epoch&&pending.get(key)?.flow===flow&&access(id,kind,flow.gen)==='ok';
      const entry={flow,ctrl};pending.set(key,entry);
      entry.promise=(async()=>{
        try{
          if(!still())return false;
          const r=await until(auth.read(id,kind,{guard:still,signal:ctrl.signal}),ctrl.signal);
          if(r.status!=='ok'){
            // Refused by the token itself (scope missing from it, access lost): remembered for a while, not asked again.
            if((r.status==='denied'||r.status==='noAccess')&&still())write(flow,{status:r.status,data:null,expires:now()+RETRY});
            return false;
          }
          const data=PARSE[kind](r.body);
          if(!still())return false;
          const fresh=expiry(r.expires);
          if(fresh==null){write(flow,{status:'expired',data:null,expires:now()+RETRY});return false;}
          write(flow,{status:'ok',data,expires:fresh});
          return true;
        }catch(error){
          // The deadline is an error of this read; an invalidation is not (the flow is simply gone).
          const late=ctrl.signal.aborted&&ctrl.signal.reason?.name==='TimeoutError';
          if(late?flow.epoch===epoch&&pending.get(key)?.flow===flow&&access(id,kind,flow.gen)==='ok':still())write(flow,{status:'error',data:null,expires:now()+RETRY});
          return false;
        }finally{clearTimeout(timer);if(pending.get(key)===entry)pending.delete(key);}
      })();
      return entry.promise;
    }
    // Pairs that are valid to ask, and absent or expired (an entry that failed waits its time; force skips it).
    function ensure(ids,{force=false,kinds=KINDS}={}){
      const started=[];
      for(const id of new Set(Array.isArray(ids)?ids:[]))for(const kind of kinds){
        if(access(id,kind)!=='ok')continue;
        const c=record(id),e=cache.get(id),k=e&&e.gen===c.gen?e.kinds[kind]:null;
        if(!force&&k&&now()<k.expires)continue;
        started.push(load(id,kind));
      }
      return Promise.all(started);
    }
    // Every identity or cache event: a new epoch discards the answers still in flight and drops what no longer passes access().
    const abortAll=()=>{for(const entry of pending.values())try{entry.ctrl.abort(Error('Industry invalidated'));}catch(e){/* Already done. */}pending.clear();};
    function invalidate(){
      signed=signature();seated=seat();
      epoch++;abortAll();
      for(const [id,e] of [...cache]){
        const c=record(id);
        if(!c||c.gen!==e.gen){cache.delete(id);continue;}
        for(const kind of KINDS)if(e.kinds[kind]&&access(id,kind)!=='ok')delete e.kinds[kind];
      }
      try{auth?.prune?.();}catch(e){/* The memo is only an optimization. */}
      emit('reset');
    }
    // Any change of the records in this tab (a renewal of a character that is not active may leave it Sin Acceso or
    // with fewer scopes): invalidate once, and the screens hear it (reset).
    // REVISION-2-1 P1: a session installed (or dropped) with the records unchanged discards nothing; the screens hear it (reset)
    // and ask again for what is missing.
    function sync(){
      if(signature()!==signed){invalidate();return;}
      const now=seat();if(now!==seated){seated=now;emit('reset');}
    }
    function clear(){
      epoch++;abortAll();cache.clear();typeNames.clear();nameFail.clear();
      try{auth?.prune?.();}catch(e){/* Same. */}
      emit('reset');
    }
    // The soonest expiry among the visible pairs, for one timer in the UI.
    function next(ids){
      let soon=null;
      for(const id of new Set(Array.isArray(ids)?ids:[]))for(const kind of KINDS){
        if(access(id,kind)!=='ok')continue;
        const c=record(id),e=cache.get(id),k=e&&e.gen===c.gen?e.kinds[kind]:null;
        if(k&&(soon==null||k.expires<soon))soon=k.expires;
      }
      return soon;
    }
    // Everything the screens need about one character, derived from get() each time.
    function view(id){
      const c=record(id);
      if(!c)return null;
      const skills=get(id,'skills'),implants=get(id,'implants'),jobs=get(id,'jobs');
      const out={id,name:c.name,access:c.refresh==null?'noAccess':'ok',skills,implants,jobs,levels:null,slots:null,implant:undefined,list:[]};
      if(skills.status==='ok')out.levels=levels(skills.data);
      if(implants.status==='ok')out.implant=implant(implants.data,table||defaultTable());
      if(jobs.status==='ok')out.list=jobs.data;
      if(skills.status==='ok'&&jobs.status==='ok'){
        const max=slots(skills.data),used=busy(jobs.data);
        out.slots={manufacturing:{max:max.manufacturing,free:free(max.manufacturing,used.manufacturing)},
          research:{max:max.research,free:free(max.research,used.research)}};
      }
      return out;
    }
    // Product names are catalog data, not data of a character: one map, asked once, emptied by clear().
    function wantNames(ids){
      const miss=[...new Set((Array.isArray(ids)?ids:[]).filter(id=>Number.isSafeInteger(id)&&id>0&&!typeNames.has(id)&&!(nameFail.get(id)>now())))].slice(0,500);
      if(!miss.length||typeof names!=='function')return Promise.resolve(false);
      return Promise.resolve().then(()=>names(miss)).then(list=>{
        let added=false;
        for(const x of Array.isArray(list)?list:[])if(x&&Number.isSafeInteger(x.id)&&typeof x.name==='string'){typeNames.set(x.id,x.name);added=true;}
        for(const id of miss)if(!typeNames.has(id))nameFail.set(id,now()+RETRY);
        if(added)emit('names');
        return added;
      },()=>{for(const id of miss)nameFail.set(id,now()+RETRY);return false;});
    }
    const nameOf=id=>typeNames.get(id)??null;
    function onChange(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
    return Object.freeze({get,ensure,invalidate,sync,clear,next,view,names:wantNames,nameOf,onChange,epoch:()=>epoch});
  }

  // ----- Token capability for ANY character of the records, not only the active one. -----
  // session: () => {id,token,expires,gen,scopes} | null (the active session of the tab); renew: renews that session.
  // The token never leaves this closure. For another character a closed memo {token,expires,gen,refresh,scopes} is
  // renewed with accounts.refresh, which already serializes with the lock and the rotation between tabs.
  // changed: called after a renewal of another character wrote the records (access, scopes), so the cache looks again.
  function createAuth({accounts,now=()=>Date.now(),session=()=>null,renew=async()=>{},fetch,changed=null}){
    const memo=new Map();
    const recordOf=id=>accounts.read().chars[id]||null;
    // standing() of the record as it is now against the generation this read started with ('none' is 'stale' here).
    const standingOf=(id,kind,gen)=>{const s=standing(recordOf(id),kind,gen);return s==='none'?'stale':s;};
    async function tokenFor(id,kind,gen){
      const scope=SCOPE[kind],s=session();
      if(s&&s.id===id){
        memo.delete(id);
        if(now()>s.expires)await renew();
        const t=session();
        if(!t||t.id!==id||t.gen!==gen||!t.scopes.includes(scope))return {status:'stale'};
        return {status:'ok',token:t.token};
      }
      let m=memo.get(id);
      if(m&&m.gen!==gen){memo.delete(id);m=null;}
      if(!m||now()>=m.expires){
        const r=await accounts.refresh(id,m||{});
        // REVISION-1-1 P1: the renewal may have left the record Sin Acceso or with fewer scopes in this very tab (no
        // storage event comes for it): the screens are told now, not at the next get().
        try{changed?.();}catch(e){console.warn('Industry change check failed',e);}
        if(['no-access','lost','invalid'].includes(r.status)){memo.delete(id);return {status:'noAccess'};}
        if(r.status==='current'&&m&&m.gen===r.gen){m.refresh=r.refresh;}
        else if(r.status==='ok')m={token:r.token,expires:r.expires,gen:r.gen,refresh:r.refresh,scopes:r.scopes};
        else{memo.delete(id);return {status:'stale'};}
        if(m.gen!==gen){memo.delete(id);return {status:'stale'};}
        memo.set(id,m);
      }
      // The scopes of the TOKEN, not only the record's: EVE decides what a renewed token carries.
      if(!m.scopes.includes(scope))return {status:'denied'};
      const after=standingOf(id,kind,gen);
      if(after!=='ok'){if(after!=='denied')memo.delete(id);return {status:after};}
      return {status:'ok',token:m.token};
    }
    // REVISION-1-1 P1: the path is built here from a closed list of kinds; the caller gives an id and a kind, nothing else.
    // guard and signal are the private control of the flow (Industry.create); the window capability never passes them.
    // REVISION-1-2 P1: with or without them, standing() of the generation read at the start is checked before the token, when
    // the ESI limiter gives the turn and right before the body is handed over; any other answer carries no data.
    async function read(id,kind,{guard=null,signal=null}={}){
      if(!own(PATH,kind)||!Number.isSafeInteger(id)||id<=0)return {status:'denied'};
      const first=standingOf(id,kind);
      if(first!=='ok')return {status:first};
      const gen=recordOf(id).gen;
      const verdict=()=>{
        if(signal?.aborted)return 'stale';
        const s=standingOf(id,kind,gen);
        return s!=='ok'?s:typeof guard!=='function'||guard()?'ok':'stale';
      };
      const t=await tokenFor(id,kind,gen);
      if(t.status!=='ok')return t;
      // Token in hand: a look before the request is queued, and the last one when the ESI limiter gives the turn.
      const ready=()=>verdict()==='ok';
      let v=verdict();
      if(v!=='ok')return {status:v};
      let resp;
      try{resp=await fetch(ESI_BASE+PATH[kind](id)+COMPAT,{headers:{Authorization:'Bearer '+t.token},credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',...(signal?{signal}:{})},ready);}
      catch(error){v=verdict();if(v!=='ok')return {status:v};throw error;}
      if(resp.status===403)return {status:'denied'};
      if(resp.status===401)memo.delete(id);
      if(!resp.ok)throw Error('Industry ESI HTTP '+resp.status);
      const body=await until(resp.json(),signal),header=resp.headers&&typeof resp.headers.get==='function'?Date.parse(resp.headers.get('Expires')):NaN;
      v=verdict();
      if(v!=='ok')return {status:v};
      return {status:'ok',body,expires:header};
    }
    // A memo of a record that vanished, lost access or changed generation does not survive an invalidation.
    function prune(){
      for(const [id,m] of [...memo]){const c=recordOf(id);if(!c||c.refresh==null||c.gen!==m.gen)memo.delete(id);}
    }
    // REVISION-2-1 P1: who the installed session is (never its token), for Industry.create to hear a new session (seat).
    const key=()=>{const s=session();return s?[s.id,s.gen]:null;};
    return Object.freeze({read,prune,key});
  }

  return Object.freeze({SCOPE,KINDS,SKILL,SKILL_IDS,slots,levels,busy,free,implant,implantLabel,grantScopes,rowExtra,overLimit,create,createAuth});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Industry;
