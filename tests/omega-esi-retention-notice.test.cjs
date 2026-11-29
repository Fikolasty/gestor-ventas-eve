// D13 (owner decision): an explicit save of an ESI profile or scenario keeps the
// character ID, skill levels and SP in the local library and in the exported
// backup. The save logic is unchanged; the candidate view must say so, in ES
// and EN, next to the controls that save.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const EN = 'Saving an ESI profile or scenario keeps the character ID, skill levels and SP in this browser and in exported backups.';
const key = 'omega.product.' + EN.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');

test('D13 notice has ES and EN catalog entries under the view translation key', () => {
  const ui = JSON.parse(read('src', 'i18n', 'ui.json'));
  assert.ok(ui[key], key);
  assert.equal(ui[key].en, EN);
  for (const lang of ['es', 'en']) {
    const text = ui[key][lang];
    assert.ok(text.trim().length > 0, lang);
    assert.match(text, /ESI/);
    assert.match(text, /\bID\b/);
    assert.match(text, /\bSP\b/);
    assert.doesNotMatch(text, /[ÍÌ]tem/i);
  }
  assert.match(ui[key].es, /respaldo/);
  assert.match(ui[key].en, /backups/);
});

test('D13 notice is rendered next to the scenario and profile save controls', () => {
  const view = read('src', 'js', 'ui', 'omega-product-view.js');
  const helper = view.match(/const esiRetentionNote=\(\)=>node\('p','omega-product-note omega-esi-retention',t\('([^']+)','([^']+)'\)\);/);
  assert.ok(helper, 'esiRetentionNote helper');
  assert.equal(helper[2], EN);
  assert.match(view, /panels\.scenario\.append\(scenarioBar,scenarioActions,esiRetentionNote\(\)\);/);
  assert.match(view, /profileDetails\.append\(esiRetentionNote\(\),profileGrid\);/);
});

test('D13 keeps the existing save semantics (ID, levels and SP are still recorded)', () => {
  const view = read('src', 'js', 'ui', 'omega-product-view.js');
  assert.match(view, /record\.characterId=omegaPilotSkills\.id;record\.observedAt=/);
  assert.match(view, /if\(omegaPilotSkills\.completeSP\)record\.points=/);
  assert.match(view, /profileRecord\.characterId=omegaPilotSkills\.id;profileRecord\.observedAt=/);
  assert.match(view, /s\.customMinerSP=omegaPilotSkills\.completeSP\?\{\.\.\.omegaPilotSkills\.points\}:\{\};/);
});
