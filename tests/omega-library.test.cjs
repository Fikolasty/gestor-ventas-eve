const assert = require('node:assert/strict');
const test = require('node:test');
const library = require('../src/js/domain/omega-library.js');

const clean = (record) => record && ({ id: record.id });
const validators = { profiles: clean, fittings: clean, scenarios: clean, references: () => true };
const data = { version: 1, profiles: [{ id: 'p1', token: 'test-secret' }], fittings: [], scenarios: [] };

test('backup merge reports ID collisions without replacing local data', () => {
  assert.deepEqual(library.merge(data, JSON.stringify(data), validators),
    { status: 'collision', collisions: [{ key: 'profiles', id: 'p1' }] });
  const other = { ...data, profiles: [{ id: 'p2' }] };
  assert.deepEqual(library.merge(data, JSON.stringify(other), validators).library.profiles,
    [{ id: 'p1' }, { id: 'p2' }]);
  assert.equal(data.profiles.length, 1);
});

test('imports only canonical records and detects duplicate identifiers', () => {
  assert.deepEqual(library.read(JSON.stringify(data), validators).library.profiles, [{ id: 'p1' }]);
  const duplicate = { ...data, profiles: [...data.profiles, { id: 'p1' }] };
  assert.equal(library.read(JSON.stringify(duplicate), validators).status, 'invalid-record');
});

test('rejects corrupted payloads, unknown versions and unresolved references', () => {
  assert.equal(library.read('{', validators).status, 'invalid-json');
  assert.equal(library.read('{"version":2}', validators).status, 'unsupported-version');
  assert.equal(library.read(JSON.stringify(data), { ...validators, references: () => false }).status,
    'invalid-references');
});

test('storage writes only canonical data and an invalid edit preserves the saved library', () => {
  const entries = new Map();
  const storage = {
    setItem(key, value) { entries.set(key, value); },
    getItem(key) { return entries.get(key) ?? null; },
  };
  assert.equal(library.load(storage, 'omega', validators).status, 'empty');
  assert.equal(library.save(storage, 'omega', data, validators).status, 'ok');
  const before = entries.get('omega');
  assert.equal(before.includes('test-secret'), false);
  assert.equal(library.save(storage, 'omega', { ...data, version: 2 }, validators).status, 'unsupported-version');
  assert.equal(entries.get('omega'), before);
  assert.equal(library.load(storage, 'omega', validators).status, 'ok');
});
