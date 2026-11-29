const test = require('node:test');
const assert = require('node:assert/strict');
const planner = require('../src/js/domain/omega-planner.js');
const fits = require('../src/js/domain/omega-fit-cycles.js');
const dogma = require('../src/js/domain/omega-dogma.js');
const extraction = require('../src/js/domain/omega-extraction.js');
const training = require('../src/js/domain/omega-training.js');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const canonicalDependencies = {
  materialEconomy: vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/js/domain/material-economics.js'), 'utf8') + '\nMaterialEconomy;', {}),
  pack: vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/js/domain/courier.js'), 'utf8') + '\nfreightPack;', {}),
};

const miner = { id: 'm', role: 'miner', count: 1, fit: { variant: 'gas-tech-ii', profile: 'All 5' },
  windows: [{ startMinute: 0, endMinute: 60 }], fittingId: 'gas-tech-ii', unitInvestmentISK: 200 };
const booster = { id: 'b', role: 'booster', count: 1,
  fit: { variant: 'orca', profile: 'All 5', coverage: 1, core_active: true,
    charges: ['Mining Laser Optimization Charge', 'Mining Laser Efficiency Charge', 'Mining Laser Field Enhancement Charge'] } };
const scenario = () => ({ groups: [miner, booster], periods: [{ startMinute: 0, endMinute: 28 * 1440 }], initialInvestmentISK: 1000,
  commercial: { materialId: 'gas-1', unitM3: 10, mode: 'manual',
    snapshot: { id: 'q1', market: 'manual', source: 'synthetic test', at: '2026-11-25T00:00:00Z', quotes: { 'gas-1': { manual: { unitISK: 5 } } } },
    salesTaxPct: 0, brokerPct: 0, relistPct: 0, refineryISK: 0, freightLegs: [{ status: 'ok', costISK: 100 }],
    plexPerAccount: 500, plexUnitISK: 1 } });

test('planner uses fit engine for extraction, then same economy timeline for whole units and all accounts', () => {
  const input = scenario(), pristine = structuredClone(input);
  const result = planner.run(input);
  const reference = fits.fleet({ ...miner.fit, support: 'orca', booster_profile: { defaultLevel: 5 },
    charges: booster.fit.charges, core_active: true }, dogma, extraction);
  assert.equal(result.status, 'ok');
  assert.equal(result.accounts, 2);
  assert.equal(result.periods[0].received, reference.receivedPerHour);
  assert.equal(result.periods[0].residue, reference.residuePerHour);
  const quantity = Math.floor(reference.receivedPerHour / 10);
  assert.equal(result.periods[0].valuation.quantity, quantity);
  assert.equal(result.timeline.balanceISK, quantity * 5 - 100 - 1000 - 1000);
  assert.deepEqual(input, pristine);
});

test('planner preserves production but never gives a balance without pricing or investment', () => {
  const input = scenario();
  const result = planner.run({ ...input, commercial: undefined });
  assert.equal(result.status, 'valuation-unavailable');
  assert.ok(result.periods[0].received > 0);
  assert.equal(result.timeline, undefined);
  const missing = planner.run({ ...input, initialInvestmentISK: undefined });
  assert.equal(missing.status, 'invalid-timeline');
  assert.notEqual(missing.timeline.status, 'ok');
});

test('separate profiles and illegal fitting combinations are explicit failures', () => {
  const input = scenario();
  const lowSkillBooster = { ...booster, fit: { ...booster.fit, profile: 'All 0' } };
  assert.equal(planner.run({ ...input, groups: [miner, lowSkillBooster] }).reason, 'booster-skill-required');
  assert.equal(planner.run({ ...input, groups: [miner, { ...booster, fit: { ...booster.fit, charges: ['invalid'] } }] }).reason, 'unsupported-charges');
  assert.equal(planner.run({ ...input, groups: [{ ...miner, fit: { ...miner.fit, support: 'orca' } }] }).reason, 'miner-support-fields');
  assert.equal(planner.run({ ...input, groups: [{ ...miner, fit: { ...miner.fit, variant: 'unsupported' } }] }).reason, 'NOT_APPLICABLE');
});

test('training milestone unlocks production at the actual queue time, not interpolated rate', () => {
  const input = scenario();
  const group = { ...miner, fit: { ...miner.fit, skill_overrides: { 'Gas Cloud Harvesting': 4 } },
    windows: [{ startMinute: 0, endMinute: 60 }],
    training: { catalog: { 'Gas Cloud Harvesting': { rank: 1, primary: 'p', secondary: 's', requirements: [] } },
      targets: { 'Gas Cloud Harvesting': 5 }, progress: { 'Gas Cloud Harvesting': { level: 4, sp: 255500 } },
      attributes: { p: 20, s: 10 }, referredSP: 0 } };
  const duration = training.queue(group.training).elapsedMinutes;
  assert.equal(duration, 20);
  const result = planner.run({ ...input, groups: [group] });
  assert.equal(result.status, 'ok');
  const rate = fits.fleet(miner.fit, dogma, extraction).receivedPerHour;
  assert.ok(Math.abs(result.periods[0].received - rate * (60 - duration) / 60) < 1e-9);
  assert.equal(result.groups[0].milestones[0].rate, null);
  assert.equal(result.groups[0].training.elapsedMinutes, duration);
});

test('replicate projection recalculates physical production, investment, freight and Omega without mutating base', () => {
  const input = scenario();
  input.commercial.freightForLot = ({ quantity }) => [{status: 'ok', costISK: 100 * Math.ceil(quantity / 1000)}];
  const base = planner.run(input);
  const projection = planner.run({ ...input, projection: { additions: [{ referenceId: 'm', count: 2, training: 'replicate' }] } });
  assert.equal(projection.status, 'ok');
  assert.equal(projection.accounts, 4);
  assert.equal(projection.initialInvestmentISK, 1400);
  assert.equal(projection.periods[0].received, 3 * base.periods[0].received);
  assert.equal(projection.periods[0].valuation.omegaISK, 2000);
  assert.equal(projection.periods[0].valuation.freightISK, 100 * Math.ceil(projection.periods[0].valuation.quantity / 1000));
  assert.equal(input.groups.length, 2);
  assert.equal(planner.run({ ...input, projection: { additions: [{ referenceId: 'm', count: 2, training: 'new' }] } }).reason, 'projection-profile');
});

test('does not reuse freight bills and can project to 100 aggregate accounts', () => {
  const input = scenario();
  const projection = { additions: [{ referenceId: 'm', count: 98, training: 'replicate' }] };
  assert.equal(planner.run({ ...input, projection }).reason, 'projection-freight');
  input.commercial.freightLegs = [];
  const base = planner.run(input);
  const result = planner.run({ ...input, projection });
  assert.equal(result.status, 'ok');
  assert.equal(result.accounts, 100);
  assert.equal(result.periods[0].received, base.periods[0].received * 99);
  assert.equal(result.periods[0].valuation.omegaISK, 50000);
  assert.equal(result.initialInvestmentISK, 20600);
  assert.equal(planner.run({ ...input, projection: { additions: [{ referenceId: 'm', count: 99, training: 'replicate' }] } }).reason, 'projection');
});

test('two routes refine material with canonical batch recovery, distinct actual cargo and shared quotes', () => {
  const input = scenario();
  input.groups = [{ ...miner, fit: { variant: 'ice-basic', profile: 'All 5' } }];
  const freight = { enabled: true, maxVol: 50000, base: 100001, perM3: 1, collPct: 0.01 };
  input.commercial = { ...input.commercial, materialId: 'ice-1', unitM3: 1000,
    snapshot: { ...input.commercial.snapshot, quotes: {
      'ice-1': { manual: { unitISK: 25 }, sell: { unitISK: 50 } },
      product: { manual: { unitISK: 100 }, sell: { unitISK: 200 } },
    } }, freight: { ...freight, unitVolume: 10, materialName: 'Ice' }, refinery: {
      ore: { d: { cat: 'ice', batch: 1, out: { Isotope: 10 } }, mult: 1 },
      yieldPercent: 50, productIds: { Isotope: 'product' },
      feePercent: 1, feeBasisForLot: ({ recovery }) => recovery.processed * 20,
      freight: { before: { enabled: false }, after: { ...freight, productVolumes: { Isotope: 1 } } },
    } };
  const result = planner.run(input, canonicalDependencies);
  assert.equal(result.status, 'ok');
  assert.equal(result.alternatives.refined.status, 'ok');
  const direct = result.periods[0].valuation, refined = result.alternatives.refined.periods[0].valuation;
  assert.equal(direct.quantity, Math.floor(result.periods[0].received / 1000));
  assert.equal(refined.refined.recovery.output.Isotope, direct.quantity * 5);
  assert.equal(direct.proceedsISK, direct.quantity * 25);
  assert.equal(refined.proceedsISK, direct.quantity * 500);
  assert.equal(refined.refineryISK, direct.quantity * 0.2);
  const expectedDirectFreight = canonicalDependencies.pack([{ n: 'Ice', q: direct.quantity, u: 10, c: 50 }], 50000, 100001, 1, 0.01)
    .reduce((sum, leg) => sum + leg.reward, 0);
  const expectedRefinedFreight = canonicalDependencies.pack([{ n: 'Isotope', q: direct.quantity * 5, u: 1, c: 200 }], 50000, 100001, 1, 0.01)
    .reduce((sum, leg) => sum + leg.reward, 0);
  assert.equal(direct.freightISK, expectedDirectFreight);
  assert.equal(refined.freightISK, expectedRefinedFreight);
  assert.equal(result.routeComparison.status, 'ok');
  assert.equal(result.routeComparison.differenceISK, refined.netISK - direct.netISK);
  const missing = { ...input, commercial: { ...input.commercial,
    snapshot: { ...input.commercial.snapshot, quotes: { 'ice-1': input.commercial.snapshot.quotes['ice-1'] } } } };
  const incomplete = planner.run(missing, canonicalDependencies);
  assert.equal(incomplete.status, 'ok');
  assert.equal(incomplete.alternatives.refined.status, 'valuation-unavailable');
  assert.equal(incomplete.routeComparison.status, 'unavailable');
});

// Synthetic domain sequencing fixture: EOS fitting evidence is a separate gate.
// Exact rate changes here prove chronology and accounting, not Pyfa equivalence.
const progressionDeps = {
  catalog: { legacyProgression: { target: ['starter'] }, variants: { starter: { requirements: { Barge: 1 } } } },
  fits: { fleet(row) {
    const level = name => row.skill_overrides[name] ?? Number(row.profile.slice(-1));
    if (row.variant === 'starter' && level('Barge') >= 1)
      return { status: 'ok', receivedPerHour: 100, residuePerHour: 0 };
    if (row.variant === 'target' && level('Barge') >= 2 && level('Exhumer') >= 1)
      return { status: 'ok', receivedPerHour: 200, residuePerHour: 0 };
    return { status: 'skill-required' };
  } }
};
const stagedGroup = () => ({
  id: 'm', role: 'miner', count: 2, fit: { variant: 'target', profile: 'All 0' },
  startFit: { variant: 'starter', implant: null, deploy: false }, upgradeInvestmentISK: 500,
  windows: [{ startMinute: 0, endMinute: 120 }],
  training: { catalog: {
    Barge: { rank: 1, primary: 'p', secondary: 's', requirements: [] },
    Exhumer: { rank: 1, primary: 'p', secondary: 's', requirements: [['Barge', 2]] },
  }, starterTargets: { Barge: 1 }, targets: { Barge: 2, Exhumer: 1 },
  progress: { Barge: { level: 0, sp: 0 }, Exhumer: { level: 0, sp: 0 } },
  attributes: { p: 20, s: 10 }, referredSP: 0 },
});

test('staged starter qualifies first, changes at exact target unlock, and buys upgrade once per account', () => {
  const input = scenario(), group = stagedGroup();
  const result = planner.run({ ...input, groups: [group] }, progressionDeps);
  assert.equal(result.status, 'ok');
  const staged = result.groups[0];
  assert.equal(staged.initialVariant, 'starter');
  assert.equal(staged.training.starterStageElapsedMinutes, 10);
  assert.equal(staged.training.steps[0].stage, 'starter');
  assert.equal(staged.milestones[0].variant, null);
  assert.equal(staged.milestones.find(m => m.variant === 'starter').elapsedMinutes, 10);
  const switchMinute = staged.transition.elapsedMinutes;
  assert.equal(staged.transition.toVariant, 'target');
  assert.equal(switchMinute, staged.training.elapsedMinutes);
  assert.equal(staged.milestones.find(m => m.variant === 'target').elapsedMinutes, switchMinute);
  const expected = 2 * ((switchMinute - 10) * 100 + (120 - switchMinute) * 200) / 60;
  assert.ok(Math.abs(result.periods[0].received - expected) < 1e-9);
  assert.equal(result.periods[0].upgradeInvestmentISK, 1000);
  assert.equal(result.periods[0].transitions.length, 1);
  assert.equal(result.timeline.upgradeInvestmentISK, 1000);
  assert.equal(result.timeline.balanceISK, result.periods[0].valuation.netCommercialISK - 1000 - 1000 - input.initialInvestmentISK);
});

test('starter and target training share referral SP only once and preserve partial SP', () => {
  const group = stagedGroup();
  group.training.progress.Barge.sp = 100;
  group.training.referredSP = 300;
  const result = planner.run({ ...scenario(), groups: [group] }, progressionDeps);
  assert.equal(result.status, 'ok');
  const queue = result.groups[0].training;
  assert.equal(queue.starterStageElapsedMinutes, 0);
  assert.equal(queue.usedReferredSP, 300);
  assert.equal(queue.steps[0].appliedSP, 150);
  assert.equal(queue.steps[1].appliedSP, 150);
  assert.equal(queue.unusedReferredSP, 0);
  assert.equal(result.groups[0].milestones[0].variant, 'starter');
});

test('staged progression rejects unsupported paths and preserves production when upgrade cost unknown', () => {
  const input = scenario(), group = stagedGroup();
  const unsupported = planner.run({ ...input, groups: [{ ...group, startFit: { variant: 'other' } }] }, progressionDeps);
  assert.equal(unsupported.reason, 'unsupported-progression');
  const incomplete = planner.run({ ...input, groups: [{ ...group, upgradeInvestmentISK: null }] }, progressionDeps);
  assert.equal(incomplete.status, 'invalid-timeline');
  assert.equal(incomplete.timeline.reason, 'upgrade-investment');
  assert.ok(incomplete.periods[0].received > 0);
  assert.equal(incomplete.periods[0].upgradeInvestmentISK, null);
  const alreadyQualified = planner.run({ ...input, groups: [{
    ...group, fit: { variant: 'target', profile: 'All 5' }, training: undefined, upgradeInvestmentISK: null,
  }] }, progressionDeps);
  assert.equal(alreadyQualified.status, 'ok');
  assert.equal(alreadyQualified.groups[0].initialVariant, 'target');
  assert.equal(alreadyQualified.groups[0].transition, null);
  assert.equal(alreadyQualified.timeline.upgradeInvestmentISK, 0);
});

test('replicated staged groups preserve reference and scale acquisition and transition costs once', () => {
  const input=scenario(),group={...stagedGroup(),unitInvestmentISK:250};
  input.commercial.freightLegs=[];
  const base=planner.run({...input,groups:[group]},progressionDeps);
  const projected=planner.run({...input,groups:[group],projection:{
    additions:[{referenceId:'m',count:2,training:'replicate'}],
  }},progressionDeps);
  assert.equal(base.status,'ok');
  assert.equal(projected.status,'ok');
  assert.equal(projected.accounts,4);
  assert.equal(projected.initialInvestmentISK,input.initialInvestmentISK+500);
  assert.equal(projected.timeline.upgradeInvestmentISK,2000);
  assert.equal(projected.periods[0].received,2*base.periods[0].received);
  assert.equal(projected.periods[0].transitions.length,2);
  assert.equal(group.count,2);
});

test('explicit zone rejects Rorqual in highsec without inventing location availability',()=>{
 const input=scenario();input.groups[1]={...input.groups[1],fit:{...input.groups[1].fit,variant:'rorqual-r2'}};
 input.security='highsec';assert.equal(planner.run(input).reason,'support-security');
 input.security='nullsec';assert.equal(planner.run(input).status,'ok');
 input.security='invalid';assert.equal(planner.run(input).reason,'security');
});
