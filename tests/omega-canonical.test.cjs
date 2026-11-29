const test = require('node:test');
const assert = require('node:assert/strict');
const {canonical} = require('../tools/mining/omega_canonical.cjs');
test('hash projection normalizes ordering and floating point noise without mutating evidence', () => {
  const raw = {z: [2.47158000000001, -0.0000000000001], a: 100};
  assert.equal(canonical(raw), canonical({a: 100, z: [2.47158, 0]}));
  assert.equal(raw.z[0], 2.47158000000001);
  assert.equal(canonical({x: '1'}), '{"x":"1"}');
  assert.throws(() => canonical({x: Infinity}));
});
