const assert = require('node:assert/strict');
const test = require('node:test');
const persistence = require('../src/js/domain/omega-persistence.js');
const legacyKey = 'marketMoves.miningPlan.v1';
function memory() {
  const entries = new Map();
  return { entries,
    getItem(key) { return entries.get(key) ?? null; },
    setItem(key, value) { entries.set(key, value); }
  };
}
function fixture() {
  return {
    version: 1,
    profiles: [{ id: 'pilot', name: 'Pilot', source: 'manual', skills: { 3386: 4 } }],
    fittings: [{ id: 'fit', name: 'Hulk', hullId: 22544, eft: '[Hulk, Fit]' }],
    scenarios: [{ id: 'scenario', name: 'Gas', materialId: 25268,
      groups: [{ id: 'g1', profileId: 'pilot', fittingId: 'fit', role: 'miner', count: 3 }],
      settings: { materialId: 25268, variant: 'gas-tech-ii', hours: 5, accounts: 3, horizon: 6 } }],
    draft: { materialId: 25268, variant: 'gas-tech-ii', hours: 5, accounts: 3, horizon: 6 }
  };
}

test('custom skill levels and heterogeneous groups are allowlisted and round-trip without secrets',()=>{
  const storage=memory(),draft={accounts:3,customMinerSkills:{3386:4},
    otherGroups:[{variant:'gas-tech-ii',profile:'All 5',count:1,implant:'',deploy:false}]};
  assert.equal(persistence.saveDraft(storage,draft).status,'ok');
  assert.deepEqual(persistence.load(storage).library.draft,draft);
  assert.equal(persistence.saveDraft(storage,{...draft,customMinerSkills:{3386:6}}).status,'invalid-draft');
  assert.equal(persistence.saveDraft(storage,{...draft,otherGroups:[{...draft.otherGroups[0],token:'secret'}]}).status,'invalid-draft');
  assert.deepEqual(persistence.load(storage).library.draft,draft);
});
test('saved comparison evidence is immutable, source-labelled and strips secret fields',()=>{
  const storage=memory(),data=fixture();
  data.scenarios[0].evidence={version:1,status:'ok',at:'2026-11-25T00:00:00Z',
    summary:{snapshotId:'snapshot-1',horizonMinutes:40320,metrics:{accounts:3,horizonProfitISK:500}},
    snapshot:{market:'Jita',source:'manual',at:'2026-11-25T00:00:00Z',
      quotes:{25268:{manual:{unitISK:100,source:'manual',token:'do-not-store'}}}},
    costs:{plexUnitISK:100,investmentISK:50,token:'do-not-store'}};
  assert.equal(persistence.save(storage,data).status,'ok');
  const raw=storage.getItem(persistence.key);
  assert.ok(!raw.includes('do-not-store'));
  data.scenarios[0].evidence.summary.metrics.horizonProfitISK=999;
  assert.equal(persistence.load(storage).library.scenarios[0].evidence.summary.metrics.horizonProfitISK,500);
  data.scenarios[0].evidence.summary.metrics.horizonProfitISK=Infinity;
  assert.equal(persistence.save(storage,data).status,'invalid-record');
  assert.equal(storage.getItem(persistence.key),raw);
});

test('draft autosave restores exact typed inputs, strips unknown fields, and preserves legacy settings', () => {
  const storage = memory();
  const legacy = JSON.stringify({ version: 1, values: { hrs: 2, acc: 4 } });
  storage.setItem(legacyKey, legacy);
  storage.setItem('unrelated', 'unchanged');
  assert.equal(persistence.load(storage).status, 'empty');
  const draft = { variant: 'gas-tech-ii', profile: 'All 5', support: null, boosterProfile: 5,
    core: false, mindlink: null, implant: null, deploy: false, charges: ['optimization', 'efficiency'],
    accounts: 9, hours: 8.5, days: 28, horizon: 12, materialId: 25268, priceMode: 'manual',
    manualPrice: null, plexPrice: 4200000, plexPerAccount: 500, investment: 1000000,
    taxPct: 0, brokerPct: 2, freightISK: null, train: true, attributeValue: 27,
    referredSP: 1000000, format: 'compressed', token: 'not-allowed', esiPrices: { 25268: 123 } };
  const { token, esiPrices, ...expected } = draft;
  assert.equal(persistence.saveDraft(storage, draft).status, 'ok');
  assert.deepEqual(persistence.load(storage).library.draft, expected);
  assert.equal(storage.getItem(legacyKey), legacy);
  assert.equal(storage.getItem('unrelated'), 'unchanged');
  const raw = persistence.export(persistence.load(storage).library).raw;
  assert.equal(raw.includes('not-allowed'), false);
  assert.equal(raw.includes('esiPrices'), false);
  const before = storage.getItem(persistence.key);
  assert.equal(persistence.saveDraft(storage, { ...draft, plexPrice: Infinity }).status, 'invalid-draft');
  assert.equal(persistence.saveDraft(storage, { ...draft, accounts: 101 }).status, 'invalid-draft');
  assert.equal(storage.getItem(persistence.key), before);
});

test('backup imports reject invalid data or collisions atomically and explicitly rename linked copies', () => {
  const storage = memory();
  const base = fixture();
  assert.equal(persistence.save(storage, base).status, 'ok');
  const before = storage.getItem(persistence.key);
  assert.equal(persistence.import(storage, '{').status, 'invalid-json');
  assert.equal(persistence.import(storage, '{"version":2}').status, 'unsupported-version');
  assert.equal(persistence.import(storage, ' '.repeat(1000001)).status, 'invalid-size');
  const incoming = fixture();
  incoming.profiles.push({ ...incoming.profiles[0], id: 'pilot:import-1' });
  incoming.scenarios[0].settings.token = 'secret';
  incoming.draft.accounts = 10;
  const raw = JSON.stringify(incoming);
  assert.equal(persistence.import(storage, raw).status, 'collision');
  assert.equal(storage.getItem(persistence.key), before);
  const result = persistence.import(storage, raw, { collision: 'rename' });
  assert.equal(result.status, 'ok');
  assert.equal(result.draftPreserved, true);
  assert.equal(result.library.draft.accounts, 3);
  assert.equal(result.library.scenarios[1].groups[0].profileId, 'pilot:import-2');
  assert.equal(result.library.scenarios[1].groups[0].fittingId, 'fit:import-1');
  assert.equal(result.library.scenarios[1].id, 'scenario:import-1');
  assert.equal(JSON.stringify(result.library).includes('secret'), false);
  assert.deepEqual(persistence.load(storage).library, result.library);
  assert.deepEqual(result.library.scenarios[0], base.scenarios[0]);
  incoming.scenarios[0].groups[0].fittingId = 'missing';
  const saved = storage.getItem(persistence.key);
  assert.equal(persistence.import(storage, JSON.stringify(incoming), { collision: 'rename' }).status, 'invalid-references');
  assert.equal(storage.getItem(persistence.key), saved);
});

test('migration offers a read-only subset without guessing fitting/skills or modifying legacy data', () => {
  const storage = memory();
  const legacy = JSON.stringify({ version: 1, values: {
    acc: 101, hrs: 2.5, daysAfter: 20, ship: 'Hulk', mat: 'moon', token: 'secret'
  } });
  storage.setItem(legacyKey, legacy);
  assert.deepEqual(persistence.legacyDraft(storage), {
    status: 'ok', draft: { hours: 2.5, days: 20 }, skipped: ['accounts']
  });
  assert.equal(storage.getItem(legacyKey), legacy);
  assert.equal(storage.getItem(persistence.key), null);
  assert.equal(persistence.saveDraft(storage, persistence.legacyDraft(storage).draft).status, 'ok');
  assert.equal(storage.getItem(legacyKey), legacy);
});

test('edits and confirmed deletion preserve references and failed writes preserve previous valid copy', () => {
  const storage = memory();
  const base = fixture();
  assert.equal(persistence.save(storage, base).status, 'ok');
  const before = storage.getItem(persistence.key);
  assert.equal(persistence.remove(storage, base, 'scenarios', 'scenario').status, 'confirmation-required');
  assert.equal(persistence.remove(storage, base, 'profiles', 'pilot', { confirmed: true }).status, 'invalid-references');
  assert.equal(storage.getItem(persistence.key), before);
  const updated = persistence.upsert(storage, base, 'scenarios', { ...base.scenarios[0], name: 'Renamed' });
  assert.equal(updated.status, 'ok');
  assert.equal(updated.library.scenarios[0].name, 'Renamed');
  assert.equal(base.scenarios[0].name, 'Gas');
  const corrupt = storage.getItem(persistence.key);
  const invalid = fixture();
  invalid.scenarios[0].settings.materialId = 18;
  assert.equal(persistence.save(storage, invalid).status, 'invalid-record');
  invalid.scenarios[0].settings.materialId = 25268;
  invalid.draft.manualPrice = NaN;
  assert.equal(persistence.save(storage, invalid).status, 'invalid-draft');
  assert.equal(storage.getItem(persistence.key), corrupt);
  const blockedStorage = { getItem: storage.getItem, setItem() { throw Error('quota'); } };
  assert.equal(persistence.saveDraft(blockedStorage, { accounts: 8 }).status, 'write-failed');
  assert.equal(storage.getItem(persistence.key), corrupt);
  assert.equal(persistence.remove(storage, updated.library, 'scenarios', 'scenario', { confirmed: true }).status, 'ok');
  assert.equal(persistence.load(storage).library.scenarios.length, 0);
});

test('corrupted existing storage never gets silently reset by draft autosave or import', () => {
  const storage = memory();
  storage.setItem(persistence.key, '{');
  assert.equal(persistence.saveDraft(storage, { accounts: 3 }).status, 'invalid-json');
  assert.equal(persistence.import(storage, JSON.stringify(fixture())).status, 'invalid-json');
  assert.equal(storage.getItem(persistence.key), '{');
  assert.equal(persistence.load({ getItem() { throw Error('unavailable'); } }).status, 'read-failed');
});

test('saved group refs must agree with the commercial settings and fleet distribution', () => {
  const storage = memory();
  const data = fixture();
  const scenario = data.scenarios[0];
  scenario.groups[0].id = 'miner';
  scenario.groups[0].count = 1;
  scenario.groups.push({ ...scenario.groups[0], id: 'miner-2', count: 2 });
  scenario.settings.otherGroups = [{ variant: 'gas-tech-ii', profile: 'All 5', count: 2, implant: '', deploy: false }];
  scenario.settings.support = '';
  assert.equal(persistence.save(storage, data).status, 'ok');
  const before = storage.getItem(persistence.key);
  scenario.settings.accounts = 4;
  assert.equal(persistence.save(storage, data).status, 'invalid-record');
  scenario.settings.accounts = 3;
  scenario.settings.otherGroups[0].count = 1;
  assert.equal(persistence.save(storage, data).status, 'invalid-record');
  scenario.settings.otherGroups[0].count = 2;
  scenario.settings.support = 'orca';
  assert.equal(persistence.save(storage, data).status, 'invalid-record');
  assert.equal(storage.getItem(persistence.key), before);
});

test('typed skill maps, partial SP and attributes round trip without nested seller aliases', () => {
  const storage = memory();
  const draft = {
    customMinerSkills: { 3386: 3 }, customBoosterSkills: { 22536: 2 },
    customMinerSP: { 3386: 9000 }, customBoosterSP: { 22536: 40 },
    trainingAttributes: {memory: 25, intelligence: 24, perception: 20, willpower: 19, charisma: 20},
    sellerRates: { miner: {tax: 1, broker: 2, relist: null}, 'miner-100': {tax: null, broker: null, relist: 1} }
  };
  const clean = persistence.cleanSettings(draft);
  assert.deepEqual(clean, draft);
  clean.sellerRates.miner.tax = 99;
  assert.equal(draft.sellerRates.miner.tax, 1);
  assert.equal(persistence.saveDraft(storage, draft).status, 'ok');
  assert.deepEqual(persistence.load(storage).library.draft, draft);
  const before = storage.getItem(persistence.key);
  for (const change of [
    {customMinerSP:{3386:-1}},
    {customBoosterSP:{22536:0.5}},
    {customMinerSP:{3386:Infinity}},
    {customMinerSkills:{'0':3}},
    {customBoosterSkills:{'9007199254740992':2}},
    {trainingAttributes:{memory:0}},
    {trainingAttributes:{intelligence:51}},
    {trainingAttributes:{token:'secret'}},
    {sellerRates:{'miner-1':{tax:1,broker:2,relist:3}}},
    {sellerRates:{miner:{tax:1,broker:2,relist:null,token:'secret'}}}
  ]) {
    assert.equal(persistence.saveDraft(storage, {...draft,...change}).status, 'invalid-draft');
    assert.equal(storage.getItem(persistence.key), before);
  }
});

test('staged upgrade assumptions and explicit refinery profile are typed and round-trip without changing old records', () => {
  const storage = memory(), data = fixture();
  const saved = {
    starter:true, train:true, upgradeInvestment:45000000,
    refineryProfileMode:'manual-profile',refineryR:5,refineryRe:4,refineryOp:3,
    refineryRig:'t2',refinerySec:'null',refineryStruct:'tatara',refineryImplant:.04,
    refineryYieldPct:null
  };
  Object.assign(data.scenarios[0].settings,saved);
  data.scenarios[0].evidence={version:1,status:'ok',at:'2026-11-25T00:00:00Z',
    summary:{metrics:{accounts:3,upgradeInvestmentISK:135000000}}};
  assert.equal(persistence.save(storage,data).status,'ok');
  const original=persistence.load(storage).library.scenarios[0];
  for(const [key,value] of Object.entries(saved))assert.equal(original.settings[key],value);
  assert.equal(original.evidence.summary.metrics.upgradeInvestmentISK,135000000);
  const before=storage.getItem(persistence.key);
  for(const change of [
    {upgradeInvestment:-1},{upgradeInvestment:Infinity},{starter:'true'},
    {refineryR:6},{refineryImplant:.03},{refineryRig:'custom'},{refinerySec:'highsec'},{refineryStruct:'station'}
  ]) {
    assert.equal(persistence.saveDraft(storage,{...saved,...change}).status,'invalid-draft');
    assert.equal(storage.getItem(persistence.key),before);
  }
  const old=fixture();assert.equal(persistence.save(memory(),old).status,'ok');
});
