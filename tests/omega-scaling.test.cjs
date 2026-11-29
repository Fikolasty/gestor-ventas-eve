const assert = require('node:assert/strict');
const test = require('node:test');
const project = require('../src/js/domain/omega-scaling.js');

const base = Object.freeze([
  Object.freeze({ id: 'miner', role: 'miner', count: 4, fittingId: 'fit', characterId: 42 }),
  Object.freeze({ id: 'boost', role: 'booster', count: 1 }),
]);

test('projects 5 to 25 to 100 and restores base without copying pilot identity', () => {
  for (const count of [20, 95]) {
    const result = project(base, [{ referenceId: 'miner', count, training: 'replicate' }]);
    assert.equal(result.accounts, count + 5);
    assert.equal(result.groups[2].characterId, undefined);
    assert.equal(result.groups[2].referenceId, 'miner');
    assert.equal(result.groups.filter(group => group.role === 'booster').length, 1);
  }
  assert.deepEqual(project(base, []).groups, base);
});

test('rejects an invalid total, booster reference or fractional group', () => {
  for (const [referenceId, count] of [['miner', 96], ['boost', 1], ['miner', 0.5]]) {
    assert.equal(project(base, [{ referenceId, count, training: 'new' }]), null);
  }
});

test('supports mixed training modes and resolves projected IDs without sharing nested base data', () => {
  const groups = [
    { ...base[0], settings: { level: 4 } },
    { id: 'projection:miner', role: 'miner', count: 1, fittingId: 'other' },
  ];
  const result = project(groups, [
    { referenceId: 'miner', count: 2, training: 'new' },
    { referenceId: 'miner', count: 3, training: 'replicate' },
    { referenceId: 'projection:miner', count: 1, training: 'new' },
  ]);
  assert.equal(result.accounts, 11);
  assert.equal(new Set(result.groups.map(group => group.id)).size, 5);
  assert.deepEqual(result.groups.slice(2).map(group => group.training), ['new', 'replicate', 'new']);
  result.groups[0].settings.level = 5;
  assert.equal(groups[0].settings.level, 4);
});
