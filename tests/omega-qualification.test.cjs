const assert = require('node:assert/strict');
const test = require('node:test');
const qualification = require('../src/js/domain/omega-qualification.js');

const rate = (receivedPerHour, residuePerHour = 0) => ({ receivedPerHour, residuePerHour });
const range = (startMinute, endMinute) => ({ startMinute, endMinute });
const milestone = (elapsedMinutes, value) => ({ elapsedMinutes, rate: value });

test('clips qualified production and fitting upgrades to operational windows and period boundaries', () => {
  const result = qualification.production({
    period: range(60, 360),
    windows: [range(0, 120), range(180, 240), range(300, 420)],
    milestones: [milestone(90, rate(60, 12)), milestone(150, rate(120, 0)), milestone(330, rate(180, 0))],
  });
  assert.deepEqual(result, {
    status: 'ok', scheduledMinutes: 180, productiveMinutes: 150, unqualifiedMinutes: 30,
    received: 300, residue: 6,
    segments: [
      { ...range(90, 120), received: 30, residue: 6 },
      { ...range(180, 240), received: 120, residue: 0 },
      { ...range(300, 330), received: 60, residue: 0 },
      { ...range(330, 360), received: 90, residue: 0 },
    ],
  });
});

test('handles instant milestone chains and an explicitly unqualified transition', () => {
  const result = qualification.production({
    period: range(0, 120), windows: [range(0, 120)],
    milestones: [milestone(0, rate(30)), milestone(0, rate(60)), milestone(60, null)],
  });
  assert.equal(result.received, 60);
  assert.equal(result.unqualifiedMinutes, 60);
  assert.equal(result.segments.length, 1);
});

test('rejects overlapping windows, reversed milestones and unknown rates', () => {
  const input = { period: range(0, 120), windows: [range(0, 120)], milestones: [] };
  assert.equal(qualification.production({ ...input, windows: [range(0, 60), range(30, 120)] }).status,
    'invalid-schedule');
  assert.equal(qualification.production({ ...input, milestones: [milestone(20, null), milestone(10, rate(5))] }).status,
    'invalid-milestones');
  assert.equal(qualification.production({ ...input, milestones: [milestone(10, { receivedPerHour: 2 })] }).status,
    'invalid-milestones');
  assert.equal(qualification.production(input).unqualifiedMinutes, 120);
});
