const assert = require('node:assert/strict');
const test = require('node:test');
const comparison = require('../src/js/domain/omega-comparison.js');

const baseline = Object.freeze({
  id: 'base', snapshotId: 'a', horizonMinutes: 43200, assumptionsId: 'session',
  metrics: Object.freeze({ accounts: 5, horizonProfitISK: -100, investmentISK: 0, paybackMinutes: null }),
});
const projection = Object.freeze({
  id: 'projection', snapshotId: 'a', horizonMinutes: 43200, assumptionsId: 'session',
  metrics: Object.freeze({ accounts: 25, horizonProfitISK: 400, investmentISK: 500, paybackMinutes: 120 }),
});

test('compares signed changes and preserves known zero and unavailable values', () => {
  const result = comparison.compare(baseline, projection);
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.scenarioIds, ['base', 'projection']);
  assert.equal(result.snapshot, 'same');
  assert.deepEqual(result.metrics.accounts, { a: 5, b: 25, delta: 20 });
  assert.deepEqual(result.metrics.horizonProfitISK, { a: -100, b: 400, delta: 500 });
  assert.deepEqual(result.metrics.investmentISK, { a: 0, b: 500, delta: 500 });
  assert.deepEqual(result.metrics.paybackMinutes, { a: null, b: 120, delta: null });
  assert.equal(baseline.metrics.horizonProfitISK, -100);
});

test('reports comparison context mismatch and suppresses across-horizon total deltas', () => {
  const result = comparison.compare(baseline, {
    ...projection, snapshotId: 'b', horizonMinutes: 86400, assumptionsId: undefined,
  });
  assert.equal(result.snapshot, 'different');
  assert.equal(result.horizon, 'different');
  assert.equal(result.assumptions, 'unknown');
  assert.deepEqual(result.metrics.horizonProfitISK, { a: -100, b: 400, delta: null });
  assert.equal(result.metrics.accounts.delta, 20);
  assert.equal(comparison.compare(null, projection).status, 'invalid-input');
});
