const assert = require('node:assert/strict');
const test = require('node:test');
const dogma = require('../src/js/domain/omega-dogma.js');
const extraction = require('../src/js/domain/omega-extraction.js');

const fixture = {
  module: { family: 'strip-miner', requirements: [['Mining', 4]], attributes: {
    miningAmount: 100, duration: 60000, miningCritChance: 0.1,
    miningCritBonusYield: 1, miningWasteProbability: 20, miningWastedVolumeMultiplier: 1,
  } },
  skills: {
    Mining: { miningAmountBonus: 5 }, Astrogeology: { miningAmountBonus: 5 },
    'Mining Precision': { miningCritChanceBonus: 0 },
    'Mining Exploitation': { miningCritBonusYieldBonus: 0 },
  },
  levels: { Mining: 4, Astrogeology: 0, 'Mining Precision': 0, 'Mining Exploitation': 0 },
};

test('named Dogma attributes feed the extraction cycle without rounding intermediates', () => {
  const result = dogma.stripCycle(fixture);
  assert.equal(result.status, 'ok');
  assert.deepEqual(extraction.expectedCycle(result.cycle), { seconds: 60, received: 132, residue: 24 });
});

test('insufficient and unknown skills cannot silently substitute a module', () => {
  assert.equal(dogma.stripCycle({ ...fixture, levels: { Mining: 3 } }).status, 'skill-required');
  assert.equal(dogma.stripCycle({ ...fixture, levels: {} }).status, 'unknown-skill-level');
});

test('resolved effects compose without shortening travel time', () => {
  const cycle = dogma.stripCycle(fixture).cycle;
  const result = dogma.applyEffects(cycle, [
    { attribute: 'duration', multiplier: 0.5 },
    { attribute: 'amount', multiplier: 1.25 },
    { attribute: 'criticalExtra', multiplier: 0.5 },
  ], 10);
  assert.equal(result.seconds, 40);
  assert.deepEqual(result.normal, { received: 150, residue: 30 });
  assert.deepEqual(result.critical, { received: 225, residue: 30 });
  assert.equal(dogma.applyEffects(cycle, [{ attribute: 'duration', multiplier: 0 }], 10), null);
});

test('Tranquility build 3724492 baseline agrees with Pyfa v2.70.1 source formula', () => {
  // CCP typeDogma 17482 and 28754; Pyfa source eos/saveddata/module.py.
  // One active module, no hull effects, Mining IV, Astrogeology I,
  // Mining Precision V and Mining Exploitation IV, no fatigue/travel.
  for (const [baseAmount, expectedYieldPerHour] of [[150, 15664.32], [200, 20885.76]]) {
    const result = dogma.stripCycle({
      module: { ...fixture.module, requirements: [['Mining', 4], ['Astrogeology', 1]], attributes: {
        miningAmount: baseAmount, duration: 45000, miningCritChance: 0.01,
        miningCritBonusYield: 2, miningWasteProbability: 0, miningWastedVolumeMultiplier: 0,
      } },
      skills: { ...fixture.skills,
        'Mining Precision': { miningCritChanceBonus: 10 },
        'Mining Exploitation': { miningCritBonusYieldBonus: 5 },
      },
      levels: { Mining: 4, Astrogeology: 1, 'Mining Precision': 5, 'Mining Exploitation': 4 },
    });
    assert.equal(result.status, 'ok');
    const cycle = extraction.expectedCycle(result.cycle);
    assert.ok(Math.abs(cycle.received * 3600 / cycle.seconds - expectedYieldPerHour) < 1e-8);
    assert.equal(cycle.residue, 0);
  }
});

test('core and standard burst phases are alternatives; drones ignore both', () => {
  const input = {
    count: 1, cycle: dogma.stripCycle(fixture).cycle, fittingEffects: [],
    burstEffects: [{ attribute: 'duration', multiplier: 0.8 }],
    coreBurstEffects: [{ attribute: 'duration', multiplier: 0.5 }],
  };
  const source = dogma.source({ ...input, kind: 'module' });
  assert.deepEqual([source.unboosted.seconds, source.boosted.seconds, source.core.seconds], [60, 48, 30]);
  const drone = dogma.source({ ...input, kind: 'drone', travelSeconds: 10 });
  assert.equal(drone.unboosted.seconds, 70);
  assert.equal(drone.boosted, undefined);
});

test('Ice Harvester I matches SDE and Pyfa baseline with Ice Harvesting III', () => {
  // 16278 and 16281, Tranquility build 3724492 / Pyfa v2.70.1.
  const result = dogma.harvestCycle({
    module: { family: 'ice-harvester', requirements: [['Ice Harvesting', 1]], attributes: {
      miningAmount: 1000, duration: 240000, miningCritChance: 0.01,
      miningCritBonusYield: 2, miningWasteProbability: 0, miningWastedVolumeMultiplier: 0,
    } },
    skills: { 'Ice Harvesting': { iceHarvestCycleBonus: -5 },
      'Mining Precision': { miningCritChanceBonus: 10 },
      'Mining Exploitation': { miningCritBonusYieldBonus: 5 } },
    levels: { 'Ice Harvesting': 3, 'Mining Precision': 5, 'Mining Exploitation': 4 },
  });
  assert.equal(result.status, 'ok');
  const cycle = extraction.expectedCycle(result.cycle);
  assert.deepEqual(cycle, { seconds: 204, received: 1036, residue: 0 });
});

test('Gas Cloud Harvester I baseline has no critical attributes or cycle skill bonus', () => {
  // 60313, Tranquility build 3724492 / Pyfa v2.70.1.
  const result = dogma.harvestCycle({
    module: { family: 'gas-cloud-harvester', requirements: [['Gas Cloud Harvesting', 1]], attributes: {
      miningAmount: 50, duration: 100000, miningWasteProbability: 0, miningWastedVolumeMultiplier: 0,
    } },
    skills: {},
    levels: { 'Gas Cloud Harvesting': 5 },
  });
  assert.equal(result.status, 'ok');
  const cycle = extraction.expectedCycle(result.cycle);
  assert.deepEqual(cycle, { seconds: 100, received: 50, residue: 0 });
  assert.equal(cycle.received * 3600 / cycle.seconds, 1800);
});
