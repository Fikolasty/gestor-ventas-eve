'use strict';
// Oscuro neutro estilo YouTube: sin gris cálido en el tema oscuro y foto al 5 % por una sola variable.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const styleFiles = fs.readdirSync(path.join(root, 'src/styles')).filter(n => /^[0-9].*\.css$/.test(n)).sort();
const foundation = read('src/styles/00-foundation.css');

function block(css, selector) {
  const i = css.indexOf(selector + '{');
  assert.ok(i >= 0, 'falta ' + selector);
  return css.slice(i, css.indexOf('}', i) + 1);
}

test('tokens :root del tema oscuro son neutros', () => {
  const rootBlock = block(foundation, ':root').replace(/\s+/g, '');
  for (const token of ['--void:#0f0f0f', '--bg-photo-opacity:.05', '--line:rgba(255,255,255,.10)', '--line2:rgba(255,255,255,.12)', '--txt:#f1f1f1', '--mut:#aaaaaa', '--dim:#909090', '--hull:#212121', '--hull2:#272727']) {
    assert.ok(rootBlock.includes(token), 'falta ' + token);
  }
});

test('ningún CSS modular conserva el gris cálido', () => {
  for (const n of styleFiles) {
    const css = read('src/styles/' + n);
    for (const bad of ['#262624', '222,220,209', '36,35,33', '#1f1e1d', '#30302e']) {
      assert.ok(!css.includes(bad), n + ' contiene ' + bad);
    }
  }
});

test('la foto va en body::before con la variable y sin filtros; body::after es simple', () => {
  const before = block(foundation, 'body::before');
  assert.match(before, /opacity:var\(--bg-photo-opacity\)/);
  assert.doesNotMatch(before, /filter|blur/);
  const after = block(foundation, 'body::after');
  assert.doesNotMatch(after, /repeating-linear-gradient/);
  const panels = read('src/styles/20-panels.css');
  assert.doesNotMatch(panels, /body::before\{[^}]*opacity:\.7/);
});

test('background.b64 es WebP y pesa menos que el JPEG anterior', () => {
  const p = path.join(root, 'src/assets/background.b64');
  assert.ok(fs.readFileSync(p, 'utf8').startsWith('data:image/webp;base64,'));
  assert.ok(fs.statSync(p).size < 524423);
});
