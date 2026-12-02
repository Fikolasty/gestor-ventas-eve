const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const charter = read('docs/OQS/CHARTER.md');
const implementation = read('docs/OQS/MARKET_MOVES_IMPLEMENTATION.md');
const ledger = read('docs/OQS/QUALITY_LEDGER.md');

test('agents and canonical documents locate OQS', () => {
  for (const file of ['CHARTER.md', 'MARKET_MOVES_IMPLEMENTATION.md', 'QUALITY_LEDGER.md']) {
    assert.ok(fs.existsSync(path.join(root, 'docs/OQS', file)));
    assert.ok(read('AGENTS.md').includes('docs/OQS/' + file));
  }
  for (const file of ['EVE_PRODUCT_DESIGN_PROTOCOL.md', 'DSS.md', 'SDD.md', 'PLAN_OMEGA_HANDOFF_PROGRAMADOR.md', 'MARKET_MOVES_EXECUTION_PLAN.md']) {
    assert.ok(read('docs/' + file).includes('OQS/MARKET_MOVES_IMPLEMENTATION.md'));
  }
});

test('README continuity section links the OQS charter', () => {
  const readme = read('README.md');
  const start = readme.indexOf('## Continuidad de desarrollo');
  assert.ok(start >= 0);
  const next = readme.indexOf('\n## ', start + 1);
  const section = readme.slice(start, next < 0 ? undefined : next);
  assert.ok(section.includes('](docs/OQS/CHARTER.md)'));
  assert.ok(fs.existsSync(path.join(root, 'docs/OQS/CHARTER.md')));
});

test('charter defines severities, test statuses and independent certification', () => {
  for (const id of ['P0', 'P1', 'P2', 'P3', 'NOT_RUN', 'PASS', 'FAIL', 'BLOCKED', 'NOT_APPLICABLE']) {
    assert.match(charter, new RegExp('\\| ' + id + ' \\|'));
  }
  assert.match(charter, /Quien ejecuta no puede ser el único certificador/);
  assert.match(charter, /No contar NOT_RUN, BLOCKED ni FAIL como PASS/);
  assert.match(charter, /condición objetiva de reanudación/);
  assert.match(ledger, /Causa raíz.*Prevención.*Regresión/);
  assert.match(ledger, /Alcance Andon.*Condición de reanudación/);
});

test('pilot preserves pending checks and all block gates', () => {
  for (let i = 0; i <= 12; i++) assert.match(implementation, new RegExp('\\| B' + i + ' \\|'));
  for (const id of ['G06', 'G07', 'G08']) {
    assert.match(implementation, new RegExp('\\| ' + id + ' .*\\| NOT_RUN \\|'));
  }
  assert.match(implementation, /APPROVED_LOCAL — OQS v1.0 aprobado institucionalmente/);
  assert.match(implementation, /certificación independiente de G01–G04 NOT_RUN/i);
  assert.match(implementation, /Evidencia histórica \| Certificación OQS/);
  for (const id of ['G01', 'G02', 'G03', 'G04']) {
    assert.match(implementation, new RegExp('\\| ' + id + ' .*\\| PASS \\(.*\\) \\| NOT_RUN \\|'));
  }
  assert.ok(fs.existsSync(path.join(root, 'docs/Plan_Omega_Handoff_Asesor.md')));
});

test('audit conditions preserve approval boundaries, metric denominators and conflict escalation', () => {
  assert.match(read('AGENTS.md'), /APPROVED_LOCAL — aprobado institucionalmente por el propietario/);
  assert.match(read('AGENTS.md'), /metodología obligatoria para todos los agentes/);
  assert.match(implementation, /No se autorizan commits ni publicación de OQS/);
  assert.match(charter, /PASS \+ FAIL \+ BLOCKED \+ NOT_RUN/);
  assert.match(charter, /NOT_APPLICABLE se excluye de ambos denominadores únicamente/);
  assert.match(charter, /Si no hay elementos aplicables, el indicador es N\/A/);
  assert.match(charter, /dirección o el asesor están involucrados/);
  assert.match(charter, /escalar directamente al propietario por conflicto de interés/);
  assert.match(charter, /se abstiene de arbitrar y certificar/);
  assert.match(ledger, /Fecha de detección \| Fecha de resolución/);
  assert.match(implementation, /\| G09 .*\| PASS \|/);
  assert.match(ledger, /OQS-PILOT-001\/G09 — PASS/);
  assert.match(implementation, /\| G05 .*\| PASS \|/);
  assert.match(implementation, /próxima revisión G06\/G07 y G08/);
});

test('AGENTS.md keeps the permanent main publication rule and no TEMPORAL block', () => {
  const agents = read('AGENTS.md');
  assert.doesNotMatch(agents, /TEMPORAL · integración de Plan Omega/);
  assert.doesNotMatch(agents, /\*\*TEMPORAL:\*\*/);
  assert.match(agents, /## Publicación a main\s+Ningún push, merge ni publicación a `main` sin orden explícita del propietario\./);
  assert.match(agents, /prevalece sobre la «Autorización continua de publicación»/);
});
