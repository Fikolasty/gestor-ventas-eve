const assert = require('node:assert/strict');
const test = require('node:test');
const navigation = require('../src/js/ui/omega-navigation.js');

const key = (state, value) => navigation.transition(state, { type: 'key', key: value });

test('arrows wrap and Home/End move focus without selecting a panel', () => {
  const start = navigation.initial();
  assert.deepEqual(start, { active: 'scenario', focused: 'scenario' });
  const left = key(start, 'ArrowLeft');
  assert.deepEqual(left, { active: 'scenario', focused: 'compare' });
  assert.deepEqual(key(left, 'ArrowRight'), start);
  assert.equal(key(left, 'Home').focused, 'scenario');
  assert.equal(key(start, 'End').focused, 'compare');
  assert.equal(key(start, 'Tab'), null);
  assert.deepEqual(navigation.transition(left, { type: 'leave' }), start);
});

test('Space, Enter and clicked tabs select and focus the same tab', () => {
  const end = key(navigation.initial(), 'End');
  assert.deepEqual(key(end, ' '), { active: 'compare', focused: 'compare' });
  assert.deepEqual(key(end, 'Enter'), key(end, ' '));
  assert.deepEqual(navigation.transition(end, { type: 'select', tab: 'action' }),
    { active: 'action', focused: 'action' });
  assert.equal(navigation.transition(end, { type: 'select', tab: 'unknown' }), null);
});

test('describes four uniquely paired panels, one selected panel and one focus stop', () => {
  const state = key(navigation.initial('results'), 'ArrowRight');
  const entries = navigation.describe(state, 'plan-omega');
  assert.deepEqual(entries.map(row => row.key), ['scenario', 'results', 'action', 'compare']);
  assert.equal(entries.filter(row => row.tab['aria-selected'] === 'true').length, 1);
  assert.equal(entries.filter(row => row.tab.tabindex === '0').length, 1);
  assert.equal(entries.find(row => !row.panel.hidden).key, 'results');
  assert.equal(entries.find(row => row.tab.tabindex === '0').key, 'action');
  for (const row of entries) {
    assert.equal(row.tab['aria-controls'], row.panel.id);
    assert.equal(row.panel['aria-labelledby'], row.tab.id);
  }
  assert.equal(navigation.describe(state, 'invalid markup'), null);
});
