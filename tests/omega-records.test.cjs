const assert = require('node:assert/strict');
const test = require('node:test');
const library = require('../src/js/domain/omega-library.js');
const records = require('../src/js/domain/omega-records.js');

test('validates the linked library and discards credentials throughout the envelope', () => {
  const input = { version: 1, profiles: [{ id: 'p', name: 'Pilot', source: 'esi', skills: { 3386: 4 }, token: 'secret' }],
    fittings: [{ id: 'f', name: 'Fit', hullId: 22544, eft: '[Hulk, Fit]' }],
    scenarios: [{ id: 's', name: 'Scenario', materialId: 18,
      groups: [{ id: 'g', profileId: 'p', fittingId: 'f', role: 'miner', count: 1, refreshToken: 'secret' }] }] };
  const result = library.read(JSON.stringify(input), records);
  assert.equal(result.status, 'ok');
  assert.equal(JSON.stringify(result.library).includes('secret'), false);
  input.scenarios[0].groups[0].profileId = 'absent';
  assert.equal(library.read(JSON.stringify(input), records).status, 'invalid-references');
  input.scenarios[0].groups[0].count = 101;
  assert.equal(library.read(JSON.stringify(input), records).status, 'invalid-record');
});
