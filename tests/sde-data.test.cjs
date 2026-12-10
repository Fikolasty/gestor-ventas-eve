'use strict';
// Datos SDE estáticos (src/data/sde). Sin red: solo lee los JSON versionados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'src', 'data', 'sde');
const FILES = ['blueprints', 'fuel_blocks', 'ice_yields', 'skills', 'ice_by_region', 'types'];

const raw = {};
const data = {};
for (const name of FILES) {
  const file = path.join(dir, `${name}.json`);
  raw[name] = fs.readFileSync(file, 'utf8');
  data[name] = JSON.parse(raw[name]);
}
const { types } = data.types;
const nameEn = (id) => {
  assert.ok(types[String(id)], `typeId ${id} sin entrada en types.json`);
  return types[String(id)].en;
};
const byName = (en) => {
  const hit = Object.entries(types).filter(([, t]) => t.en === en);
  assert.equal(hit.length, 1, `se esperaba un único tipo llamado ${en}`);
  return Number(hit[0][0]);
};

test('SDE-01: los 6 archivos comparten build y fecha del SDE', () => {
  const builds = new Set();
  const dates = new Set();
  for (const name of FILES) {
    const { sde } = data[name];
    assert.ok(Number.isInteger(sde.buildNumber) && sde.buildNumber > 0, `${name}: buildNumber`);
    assert.ok(typeof sde.releaseDate === 'string' && sde.releaseDate.length > 0, `${name}: releaseDate`);
    builds.add(sde.buildNumber);
    dates.add(sde.releaseDate);
  }
  assert.equal(builds.size, 1);
  assert.equal(dates.size, 1);
});

test('SDE-02: receta del Helium Fuel Block (4247)', () => {
  const fb = data.fuel_blocks.fuelBlocks.find((f) => f.typeId === 4247);
  assert.ok(fb, 'Helium Fuel Block presente');
  assert.equal(fb.blocksPerRun, 40);
  const recipe = {};
  for (const m of fb.materials) recipe[nameEn(m.typeId)] = m.quantity;
  assert.deepEqual(recipe, {
    'Helium Isotopes': 450,
    'Liquid Ozone': 350,
    'Heavy Water': 170,
    'Strontium Clathrates': 20,
    Oxygen: 22,
    Coolant: 9,
    'Enriched Uranium': 4,
    'Mechanical Parts': 4,
    Robotics: 1,
  });
  assert.equal(fb.time, 900);
});

test('SDE-02: los 4 fuel blocks y sus blueprints (200 runs máximos por copia)', () => {
  const ids = data.fuel_blocks.fuelBlocks.map((f) => f.typeId).sort((a, b) => a - b);
  assert.deepEqual(ids, [4051, 4246, 4247, 4312]);
  assert.deepEqual(
    data.fuel_blocks.fuelBlocks.map((f) => nameEn(f.typeId)).sort(),
    ['Helium Fuel Block', 'Hydrogen Fuel Block', 'Nitrogen Fuel Block', 'Oxygen Fuel Block'],
  );
  for (const fb of data.fuel_blocks.fuelBlocks) {
    assert.equal(fb.maxProductionLimit, 200);
    const bp = data.blueprints.blueprints.find((b) => b.blueprintTypeId === fb.blueprintTypeId);
    assert.ok(bp, `blueprint ${fb.blueprintTypeId} en blueprints.json`);
    assert.equal(bp.productTypeId, fb.typeId);
    assert.equal(bp.maxProductionLimit, 200);
  }
});

test('SDE-02: Clear Icicle IV-Grade por unidad (cantidad / portionSize)', () => {
  const id = byName('Clear Icicle IV-Grade');
  const ice = data.ice_yields.ices.find((i) => i.typeId === id);
  assert.ok(ice, 'Clear Icicle IV-Grade en ice_yields.json');
  const perUnit = {};
  for (const m of ice.materials) perUnit[nameEn(m.typeId)] = m.quantity / ice.portionSize;
  assert.deepEqual(perUnit, {
    'Heavy Water': 104,
    'Liquid Ozone': 55,
    'Helium Isotopes': 483,
    'Strontium Clathrates': 1,
  });
  assert.equal(ice.volume, 1000);
});

test('SDE-03: todo typeId usado tiene entrada en types.json con en y volume', () => {
  // Algunos blueprints y skills no traen volume en el SDE (null, no se inventa); el resto de tipos sí.
  const noVolume = new Set(data.skills.skills.map((s) => s.typeId));
  const used = new Set();
  const addMaterials = (list) => list.forEach((m) => used.add(m.typeId));
  for (const b of data.blueprints.blueprints) {
    noVolume.add(b.blueprintTypeId);
    used.add(b.blueprintTypeId);
    used.add(b.productTypeId);
    addMaterials(b.materials);
  }
  for (const f of data.fuel_blocks.fuelBlocks) {
    noVolume.add(f.blueprintTypeId);
    used.add(f.typeId);
    used.add(f.blueprintTypeId);
    addMaterials(f.materials);
  }
  for (const i of data.ice_yields.ices) {
    used.add(i.typeId);
    addMaterials(i.materials);
  }
  for (const s of data.skills.skills) used.add(s.typeId);
  assert.ok(used.size > 100);
  const missing = [];
  for (const id of used) {
    const t = types[String(id)];
    const okVolume = t && (typeof t.volume === 'number' || (noVolume.has(id) && t.volume === null));
    if (!t || typeof t.en !== 'string' || !t.en || !okVolume) missing.push(id);
  }
  assert.deepEqual(missing, []);
});

test('SDE-04: lo que no está en el SDE no se inventa', () => {
  assert.equal(data.ice_by_region.disponible, false);
  assert.deepEqual(data.ice_by_region.regiones, []);
  assert.ok(data.ice_by_region.nota.length > 0);
  assert.ok(data.ice_yields.nota.length > 0);
  for (const ice of data.ice_yields.ices) {
    for (const key of Object.keys(ice)) {
      assert.ok(!/time|tiempo/i.test(key), `ice_yields no debe llevar tiempo de refinado (${key})`);
    }
  }
});

test('SDE-04: skills con valor por nivel del SDE y fórmulas documentadas', () => {
  const skills = Object.fromEntries(data.skills.skills.map((s) => [nameEn(s.typeId), s]));
  assert.deepEqual(Object.keys(skills).sort(), [
    'Advanced Industry', 'Ice Processing', 'Industry', 'Reprocessing', 'Reprocessing Efficiency',
  ]);
  for (const s of Object.values(skills)) assert.equal(s.fuente, 'SDE');
  assert.equal(skills.Industry.valuePerLevel, -4);
  assert.equal(skills['Advanced Industry'].valuePerLevel, -3);
  assert.equal(skills.Reprocessing.valuePerLevel, 3);
  assert.equal(skills['Reprocessing Efficiency'].valuePerLevel, 2);
  assert.equal(skills['Ice Processing'].valuePerLevel, 2);
  for (const key of ['fabricacionMateriales', 'fabricacionTiempo', 'refinado']) {
    const f = data.skills.formulas[key];
    assert.ok(f && f.formula && f.fuente && f.referencia, `fórmula ${key}`);
  }
  assert.equal(data.skills.formulas.fabricacionMateriales.fuente, 'documentación');
  assert.equal(data.skills.formulas.refinado.fuente, 'documentación');
});

test('SDE-05: formato determinista (LF final, sin CR, claves de la raíz ordenadas)', () => {
  for (const name of FILES) {
    const text = raw[name];
    assert.ok(text.endsWith('\n'), `${name}: termina en LF`);
    assert.ok(!text.includes('\r'), `${name}: sin CR`);
    const keys = Object.keys(data[name]);
    assert.deepEqual(keys, [...keys].sort(), `${name}: claves de la raíz ordenadas`);
  }
});
