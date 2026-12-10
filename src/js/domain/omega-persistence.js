// B5: a versioned, allowlisted library and draft, isolated from legacy mining settings.
// No access to SSO storage, market caches, or unrelated application state.
const OmegaPersistence = (() => {
  const key = 'marketMoves.omegaLibrary.v1';
  const legacyKey = 'marketMoves.miningPlan.v1';
  const collections = ['profiles', 'fittings', 'scenarios'];
  const model = () => typeof module !== 'undefined' && module.exports
    ? { library: require('./omega-library.js'), records: require('./omega-records.js') }
    : { library: OmegaLibrary, records: OmegaRecords };
  const empty = () => ({ version: 1, profiles: [], fittings: [], scenarios: [], draft: null });
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const choice = values => value => values.includes(value);
  const text = value => typeof value === 'string' && value.length <= 160;
  const finite = (min, max, integer = false) => value => typeof value === 'number' &&
    Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isSafeInteger(value));
  const nullable = check => value => value === null || check(value);
  const amount = nullable(finite(0, Number.MAX_SAFE_INTEGER));
  const boolean = value => typeof value === 'boolean';
  const level = finite(0, 5, true);
  const profile = value => text(value) || level(value);
  const skillMap = validate => value => object(value) && Object.keys(value).length <= 1000 &&
    Object.entries(value).every(([id, amount]) =>
      /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)) && validate(amount));
  const skillLevels = skillMap(level);
  const skillPoints = skillMap(finite(0, Number.MAX_SAFE_INTEGER, true));
  const attribute = value => finite(0, 50)(value) && value > 0;
  const attributes = value => object(value) && Object.keys(value).every(key =>
    ['memory', 'intelligence', 'perception', 'willpower', 'charisma'].includes(key) && attribute(value[key]));
  const otherGroups = value => Array.isArray(value)&&value.length<=99&&value.every(group=>
    object(group)&&Object.keys(group).every(k=>['variant','profile','count','implant','deploy','customSkills','customSP','targetSkills','train','referredSP','attributes','unitInvestment','virtual'].includes(k))&&
    text(group.variant)&&choice(['All 0','All 4','All 5','minimum','mixed','custom'])(group.profile)&&
    finite(1,99,true)(group.count)&&nullable(text)(group.implant)&&boolean(group.deploy)&&
    (group.profile!=='custom'||skillLevels(group.customSkills))&&
    (!own(group,'customSkills')||skillLevels(group.customSkills))&&
    (!own(group,'customSP')||skillPoints(group.customSP))&&(!own(group,'targetSkills')||skillLevels(group.targetSkills))&&
    (!own(group,'train')||boolean(group.train))&&(!own(group,'referredSP')||finite(0,1000000,true)(group.referredSP))&&
    (!own(group,'attributes')||attributes(group.attributes))&&(!own(group,'unitInvestment')||amount(group.unitInvestment))&&
    (!own(group,'virtual')||boolean(group.virtual)));
  const sellerRates = value=>object(value)&&Object.keys(value).length<=101&&Object.entries(value).every(([id,rates])=>
    /^(?:miner(?:-(?:[2-9]|[1-9]\d|100))?|booster)$/.test(id)&&object(rates)&&Object.keys(rates).every(k=>['tax','broker','relist'].includes(k))&&
    ['tax','broker','relist'].every(k=>nullable(finite(0,100))(rates[k])));
  const charges = value => text(value) ||
    (Array.isArray(value) && value.length <= 3 && new Set(value).size === value.length && value.every(text));
  // Explicit fields only. Unknown keys never survive export/import or storage.
  const settingsSchema = Object.freeze({
    variant: text, profile, support: nullable(text), boosterProfile: nullable(profile),
    core: boolean, mindlink: nullable(text), implant: nullable(text), deploy: boolean, charges,
    accounts: finite(1, 100, true), hours: finite(0, 24), days: finite(1, 30, true),
    horizon: choice([1, 3, 6, 12]), materialId: finite(1, Number.MAX_SAFE_INTEGER, true),
    priceMode: choice(['buy', 'sell', 'manual', 'buyback', '7d', '30d']),
    saleMode:choice(['buy','sell','direct']),sellerMode:choice(['manual','auto']),sellerRates,
    manualPrice: amount, plexPrice: amount, plexPerAccount: amount, investment: amount,
    taxPct: nullable(finite(0, 100)), brokerPct: nullable(finite(0, 100)), relistPct: nullable(finite(0, 100)), freightISK: amount,
    uptime: finite(0, 1), coverage: finite(0, 1), coreUptime: finite(0, 1),
    security: choice(['highsec', 'lowsec', 'nullsec', 'wormhole']),
    operationSystem: text, operationStructure: text, refinerySystem: text, refineryStructure: text,
    saleSystem: text, saleStructure: text, market: text, refineryYieldPct: nullable(finite(0, 100)),
    refineryProfileMode:choice(['shared','manual-profile']),refineryR:level,refineryRe:level,refineryOp:level,
    refineryRig:choice(['none','t1','t2']),refinerySec:choice(['high','low','null']),
    refineryStruct:choice(['athanor','tatara']),refineryImplant:choice([0,0.01,0.02,0.04]),
    refineryFeePct: nullable(finite(0, 100)), buybackPct: amount, buybackBasis: choice(['buy', 'sell']),
    courier: boolean, refineryAtOrigin:boolean, referredSP: finite(0, 1000000, true),
    train: boolean, starter:boolean, upgradeInvestment:amount,
    boosterTrain:boolean, boosterReferredSP:finite(0,1000000,true),
    customMinerSkills:skillLevels,customBoosterSkills:skillLevels,otherGroups,
    customMinerSP:skillPoints,customBoosterSP:skillPoints,trainingAttributes:attributes,boosterTrainingAttributes:attributes,
    attributeValue: attribute,
    format: choice(['raw', 'compressed'])
  });
  const cleanSettings = input => {
    if (!object(input)) return null;
    const result = {};
    for (const [field, validate] of Object.entries(settingsSchema)) {
      if (!own(input, field)) continue;
      const value = input[field];
      if (!validate(value)) return null;
      // Do not retain aliases to live group, skill or seller settings.
      result[field] = Array.isArray(value)||object(value)?structuredClone(value):value;
    }
    return result;
  };
  // Context identity, not a cryptographic certification hash. Recompute from
  // allowlisted data instead of preserving opaque imported JSON strings.
  function contextFingerprint(value){
    const normalize=x=>Array.isArray(x)?x.map(normalize):object(x)?
      Object.fromEntries(Object.keys(x).sort().map(k=>[k,normalize(x[k])])):x;
    const serialized=JSON.stringify(normalize(value));
    let hash=0xcbf29ce484222325n;
    for(const char of serialized)hash=BigInt.asUintN(64,(hash^BigInt(char.codePointAt(0)))*0x100000001b3n);
    return 'context:'+hash.toString(16).padStart(16,'0');
  }
  function settingsMatchGroups(record, settings) {
    const accounts = record.groups.reduce((total, group) => total + group.count, 0);
    const supports = record.groups.filter(group => group.role === 'booster');
    const miners = record.groups.filter(group => group.role === 'miner');
    if (own(settings, 'accounts') && settings.accounts !== accounts) return false;
    if (own(settings, 'support') && Boolean(settings.support) !== (supports.length === 1)) return false;
    if (own(settings, 'otherGroups')) {
      // Product settings use positions for these same group IDs; do not
      // accept a backup whose displayed distribution differs from its refs.
      if (miners.length !== settings.otherGroups.length + 1 ||
          !miners.some(group => group.id === 'miner')) return false;
      if (!settings.otherGroups.every((group, index) => miners.some(recordGroup =>
        recordGroup.id === 'miner-' + (index + 2) && recordGroup.count === group.count))) return false;
    }
    return true;
  }
  function cleanEvidence(value){
    if(!object(value)||value.version!==1||!text(value.status)||typeof value.at!=='string'||!Number.isFinite(Date.parse(value.at)))return null;
    const summary=value.summary;
    if(!object(summary)||!object(summary.metrics))return null;
    if(summary.horizonMinutes!=null&&!finite(0,1000000)(summary.horizonMinutes))return null;
    const metrics={};
    for(const key of ['accounts','miners','boosters','receivedPerHour','residuePerHour','proceedsISK','commercialNetISK','netISKPerHour','omegaISK','investmentISK','upgradeInvestmentISK','paybackMinutes','horizonProfitISK']){
      if(!own(summary.metrics,key))continue;
      const number=summary.metrics[key];if(number!==null&&!Number.isFinite(number))return null;
      if(number!==null&&(['accounts','miners','boosters'].includes(key)&&(!Number.isSafeInteger(number)||number<0||number>100)||
          ['receivedPerHour','residuePerHour','proceedsISK','omegaISK','investmentISK','upgradeInvestmentISK','paybackMinutes'].includes(key)&&number<0))return null;
      metrics[key]=number;
    }
    if(Number.isFinite(metrics.boosters)&&metrics.boosters>1||
       [metrics.accounts,metrics.miners,metrics.boosters].every(Number.isFinite)&&metrics.accounts!==metrics.miners+metrics.boosters)return null;
    const clean={version:1,status:value.status,at:value.at,summary:{snapshotId:summary.snapshotId??null,
      assumptionsId:null,horizonMinutes:summary.horizonMinutes??null,metrics}};
    for(const key of ['dogmaBuild','materialBuild']){
      if(!own(value,key))continue;
      if(!Number.isSafeInteger(value[key])||value[key]<1)return null;clean[key]=value[key];
    }
    clean.summary.snapshotId=null;
    if(value.snapshot!=null){
      const snapshot=value.snapshot;
      const date=x=>x==null||(typeof x==='string'&&Number.isFinite(Date.parse(x)));
      if(!object(snapshot)||!text(snapshot.market)||!nullable(text)(snapshot.source??null)||!date(snapshot.at)||
        !object(snapshot.quotes)||Object.keys(snapshot.quotes).length>1000)return null;
      const quotes={};
      for(const [id,sides] of Object.entries(snapshot.quotes)){
        if(!/^[1-9]\d*$/.test(id)||!object(sides))return null;
        quotes[id]={};
        for(const [side,quote] of Object.entries(sides)){
          if(!['buy','sell','manual','7d','30d'].includes(side)||!object(quote))return null;
          if(!amount(quote.unitISK??null)||!nullable(text)(quote.source??null)||!date(quote.at)||
            !nullable(finite(0,Number.MAX_SAFE_INTEGER,true))(quote.quotedUnits??null))return null;
          quotes[id][side]={unitISK:quote.unitISK??null,source:quote.source??null,at:quote.at??null,
          quotedUnits:quote.quotedUnits??null,stale:quote.stale===true,lastDate:date(quote.lastDate)?quote.lastDate??null:null};
        }
      }
      clean.snapshot={market:snapshot.market,source:snapshot.source??null,at:snapshot.at??null,quotes};
      if(snapshot.collateralQuotes!=null){
        if(!object(snapshot.collateralQuotes)||Object.keys(snapshot.collateralQuotes).length>1000)return null;
        clean.snapshot.collateralQuotes={};
        for(const [id,quote] of Object.entries(snapshot.collateralQuotes)){
          if(!/^[1-9]\d*$/.test(id)||quote!==null&&(!object(quote)||!amount(quote.unitISK??null)||
            !nullable(text)(quote.source??null)||!date(quote.at)))return null;
          clean.snapshot.collateralQuotes[id]=quote===null?null:{unitISK:quote.unitISK??null,source:quote.source??null,at:quote.at??null};
        }
      }
    }
    if(value.costs!=null){
      if(!object(value.costs))return null;clean.costs={};
      for(const key of ['plexUnitISK','plexPerAccount','salesTaxPct','brokerPct','relistPct','refineryYieldPct','refineryFeePct','investmentISK','maxVol','base','perM3','collPct']){
        if(!own(value.costs,key))continue;
        const limit=['salesTaxPct','brokerPct','relistPct','refineryYieldPct','refineryFeePct'].includes(key)?nullable(finite(0,100)):amount;
        if(!limit(value.costs[key]??null))return null;clean.costs[key]=value.costs[key]??null;
      }
    }
    if(clean.snapshot)clean.summary.snapshotId=contextFingerprint([clean.snapshot,clean.costs?.plexUnitISK??null]);
    return clean;
  }
  function read(raw) {
    const { library, records } = model();
    // Existing schema validator keeps ID and dependency/reference contracts intact.
    const validators = {
      ...records,
      scenarios(record) {
        const clean = records.scenarios(record);
        if (!clean) return null;
        if (own(record, 'settings')) {
          const settings = cleanSettings(record.settings);
          if (!settings || (own(settings, 'materialId') && settings.materialId !== clean.materialId) ||
              !settingsMatchGroups(clean, settings)) return null;
          clean.settings = settings;
        }
        if(own(record,'evidence')){
          const evidence=cleanEvidence(record.evidence);if(!evidence)return null;
          if(clean.settings)evidence.summary.assumptionsId=contextFingerprint(clean.settings);
          clean.evidence=evidence;
        }
        return clean;
      }
    };
    const checked = library.read(raw, validators);
    if (checked.status !== 'ok') return checked;
    const input = JSON.parse(raw);
    if (input.draft == null) checked.library.draft = null;
    else {
      const draft = cleanSettings(input.draft);
      if (!draft) return { status: 'invalid-draft' };
      checked.library.draft = draft;
    }
    return checked;
  }
  function encode(data) {
    // Check direct settings before JSON.stringify, which turns NaN/Infinity into null.
    if (data?.draft != null && !cleanSettings(data.draft)) return { status: 'invalid-draft' };
    if (Array.isArray(data?.scenarios) && data.scenarios.some(record =>
      record && (own(record, 'settings') && !cleanSettings(record.settings)||own(record,'evidence')&&!cleanEvidence(record.evidence)))) return { status: 'invalid-record', key: 'scenarios' };
    let raw;
    try { raw = JSON.stringify(data); } catch { return { status: 'invalid-library' }; }
    const checked = read(raw);
    return checked.status === 'ok' ? { ...checked, raw: JSON.stringify(checked.library) } : checked;
  }
  function load(storage) {
    let raw;
    try { raw = storage.getItem(key); } catch { return { status: 'read-failed' }; }
    return raw === null ? { status: 'empty' } : read(raw);
  }
  function save(storage, data) {
    const checked = encode(data);
    if (checked.status !== 'ok') return checked;
    try { storage.setItem(key, checked.raw); } catch { return { status: 'write-failed' }; }
    return { status: 'ok', library: checked.library };
  }
  function saveDraft(storage, draft) {
    const clean = cleanSettings(draft);
    if (!clean) return { status: 'invalid-draft' };
    const before = load(storage);
    if (before.status !== 'ok' && before.status !== 'empty') return before;
    return save(storage, { ...(before.library ?? empty()), draft: clean });
  }
  function merge(current, raw, { collision = 'reject' } = {}) {
    if (!['reject', 'rename'].includes(collision)) return { status: 'invalid-collision-policy' };
    const base = encode(current);
    if (base.status !== 'ok') return base;
    const incoming = read(raw);
    if (incoming.status !== 'ok') return incoming;
    const maps = Object.fromEntries(collections.map(collection => [collection, new Map()]));
    const collisions = [];
    const merged = { ...base.library };
    for (const collection of collections) {
      const local = base.library[collection];
      const additions = incoming.library[collection];
      const used = new Set(local.map(record => record.id));
      // Reserve all input IDs first so a generated suffix cannot consume another ID.
      const reserved = new Set([...used, ...additions.map(record => record.id)]);
      for (const record of additions) {
        let newId = record.id;
        if (used.has(newId)) {
          collisions.push({ key: collection, id: record.id });
          let n = 1;
          do {
            const suffix = ':import-' + n++;
            newId = record.id.slice(0, 80 - suffix.length) + suffix;
          } while (reserved.has(newId));
          reserved.add(newId);
        }
        maps[collection].set(record.id, newId);
      }
      merged[collection] = [...local, ...additions.map(record => ({
        ...record,
        id: maps[collection].get(record.id),
        ...(collection === 'scenarios' ? { groups: record.groups.map(group => ({ ...group,
          profileId: maps.profiles.get(group.profileId),
          fittingId: maps.fittings.get(group.fittingId)
        })) } : {})
      }))];
    }
    // Keep current draft by default; import cannot silently override working edits.
    if (!merged.draft) merged.draft = incoming.library.draft;
    if (collision === 'reject' && collisions.length) return { status: 'collision', collisions };
    const checked = encode(merged);
    if (checked.status !== 'ok') return checked;
    return { status: 'ok', library: checked.library, collisions,
      draftPreserved: !!(base.library.draft && incoming.library.draft) };
  }
  function importBackup(storage, raw, options) {
    const before = load(storage);
    if (before.status !== 'ok' && before.status !== 'empty') return before;
    const result = merge(before.library ?? empty(), raw, options);
    if (result.status !== 'ok') return result;
    const saved = save(storage, result.library);
    return saved.status === 'ok' ? result : saved;
  }
  function upsert(storage, library, collection, record) {
    if (!collections.includes(collection) || !record || typeof record.id !== 'string')
      return { status: 'invalid-record' };
    const base = encode(library);
    if (base.status !== 'ok') return base;
    const rows = base.library[collection];
    const found = rows.some(row => row.id === record.id);
    return save(storage, { ...base.library,
      [collection]: found ? rows.map(row => row.id === record.id ? record : row) : [...rows, record] });
  }
  function remove(storage, library, collection, id, { confirmed = false } = {}) {
    if (!collections.includes(collection)) return { status: 'invalid-collection' };
    if (confirmed !== true) return { status: 'confirmation-required' };
    const base = encode(library);
    if (base.status !== 'ok') return base;
    const rows = base.library[collection];
    if (!rows.some(row => row.id === id)) return { status: 'not-found' };
    return save(storage, { ...base.library, [collection]: rows.filter(row => row.id !== id) });
  }
  // Non-destructive migration support: legacy data remains owned by Minería.
  // Read only known transferable fields; do not invent a fit, prices, or profile.
  function legacyDraft(storage) {
    let raw;
    try { raw = storage.getItem(legacyKey); } catch { return { status: 'read-failed' }; }
    if (raw === null) return { status: 'empty' };
    if (typeof raw !== 'string' || raw.length > 1000000) return { status: 'invalid-size' };
    let parsed;
    try { parsed = JSON.parse(raw); } catch { return { status: 'invalid-json' }; }
    if (parsed?.version !== 1 || !object(parsed.values)) return { status: 'unsupported-version' };
    const values = parsed.values;
    const candidates = { accounts: values.acc, hours: values.hrs, days: values.daysAfter };
    const draft = {};
    const skipped = [];
    for (const [field, value] of Object.entries(candidates)) {
      if (value === undefined) continue;
      if (settingsSchema[field](value)) draft[field] = value;
      else skipped.push(field);
    }
    return { status: 'ok', draft, skipped };
  }
  return Object.freeze({ key, empty, cleanSettings, load, save, saveDraft,
    export: encode, import: importBackup, merge, upsert, remove, legacyDraft });
})();

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaPersistence;
// ESI-ACC-001 (REVISION-1-1 P1): where this module is assembled (local build, D5) the library joins «Exportar
// Respaldo», «Importar Respaldo» and «Borrar Todo». A backup value is accepted only when load() returns it unchanged.
else if (typeof window !== 'undefined') (window.mmBackupPlans ??= []).push(Object.freeze({ key: OmegaPersistence.key,
  validate: raw => { const r = OmegaPersistence.load({ getItem: () => raw }); return r.status === 'ok' && JSON.stringify(r.library) === raw; } }));
