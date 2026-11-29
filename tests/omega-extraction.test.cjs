const assert = require('node:assert/strict');
const test = require('node:test');
const motor = require('../src/js/domain/omega-extraction.js');

const unboosted = { seconds: 60, received: 10, residue: 2 };

test('resolved fitting factors affect duration, amount and residue independently', () => {
  const cycle = motor.moduleCycle({
    seconds: 60,
    normal: { received: 10, residue: 4 },
    critical: { received: 20, residue: 0 },
  }, { duration: 0.5, amount: 1.2, residue: 0.5, criticalChance: 0.25 });
  assert.deepEqual(motor.expectedCycle(cycle), { seconds: 30, received: 15, residue: 1.5 });
});

test('weighted critical outcome keeps resource loss separate', () => {
  assert.deepEqual(motor.expectedCycle({
    seconds: 60, criticalChance: 0.25,
    normal: { received: 10, residue: 4 }, critical: { received: 30, residue: 0 },
  }), { seconds: 60, received: 15, residue: 3 });
});

test('fleet evaluates mining groups once and excludes the booster from output', () => {
  let calls = 0;
  const booster = { role: 'booster', count: 1 };
  assert.deepEqual(motor.fleet({
    groups: [{ role: 'miner', count: 4 }, booster],
    uptime: 1, coverage: 0, coreUptime: 0,
  }, (group, support) => {
    calls++;
    assert.equal(group.role, 'miner');
    assert.equal(support, booster);
    return { status: 'ok', sources: [{
      kind: 'module', count: 1,
      unboosted: { seconds: 60, criticalChance: 0, normal: unboosted },
    }] };
  }), { status: 'ok', accounts: 5, miners: 4, boosters: 1, receivedPerHour: 2400, residuePerHour: 480 });
  assert.equal(calls, 1);
});
const moduleSource = {
  kind: 'module', count: 2, unboosted,
  boosted: { seconds: 30, received: 10, residue: 1 },
  core: { seconds: 15, received: 10, residue: 0 },
};

test('weights mutually exclusive phases and separates residue from yield', () => {
  const result = motor.calculate({
    uptime: 0.5, coverage: 0.5, coreUptime: 0.5,
    sources: [moduleSource, { kind: 'drone', count: 1, unboosted }],
  });
  assert.deepEqual(result, { status: 'ok', receivedPerHour: 1500, residuePerHour: 150 });
});

test('full coverage with inactive core uses only the boosted cycle', () => {
  assert.deepEqual(motor.calculate({
    uptime: 1, coverage: 1, coreUptime: 0, sources: [moduleSource],
  }), { status: 'ok', receivedPerHour: 2400, residuePerHour: 240 });
});

test('missing active cycle is distinct from zero output', () => {
  const input = { uptime: 1, coverage: 1, coreUptime: 1, sources: [{ kind: 'module', count: 1, unboosted }] };
  assert.deepEqual(motor.calculate(input), { status: 'missing-cycle', phase: 'core' });
  assert.deepEqual(motor.calculate({ ...input, uptime: 0 }),
    { status: 'ok', receivedPerHour: 0, residuePerHour: 0 });
});
