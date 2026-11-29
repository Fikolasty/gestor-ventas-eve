// Compares supported product-domain paths with actual Pyfa EOS outputs.
// Unsupported effect chains are reported explicitly, never fit to the reference.
const fs = require('node:fs');
const dogma = require('../../src/js/domain/omega-dogma.js');
const extraction = require('../../src/js/domain/omega-extraction.js');
const fits = require('../../src/js/domain/omega-fit-cycles.js');
const [referencePath, outputPath] = process.argv.slice(2);
if (!referencePath || !outputPath) throw Error('Usage: node omega_compare_reference.cjs reference.json comparison.json');
const reference = JSON.parse(fs.readFileSync(referencePath, 'utf8'));
const tolerance = 1e-8;
const result = [];
const eligibilityChecks = [];
for (const row of reference.fits) {
  // Prior EOS batch explicitly constructed support with Character.getAll5().
  // Preserve evidence; adapter declares that reference profile instead of assuming miner skills.
  const scenario = { ...row, booster_profile: row.support ? { defaultLevel: 5 } : null,
    charges: row.support ? row.charges || ['Mining Laser Optimization Charge', 'Mining Laser Efficiency Charge',
      'Mining Laser Field Enhancement Charge'] : null };
  const context = { variant: row.variant, profile: row.profile, support: row.support,
    core_active: row.core_active, overrides: row.skill_overrides, implant: row.implant, mindlink: row.mindlink,
    booster_profile: scenario.booster_profile, charges: scenario.charges };
  if (row.status !== 'OBSERVED') {
    result.push({ ...context, status: 'BLOCKED', reason: row.error });
    continue;
  }
  const eligible = fits.eligibility(row.all_requirements, Number(row.profile.split(' ')[1]), row.skill_overrides);
  eligibilityChecks.push({ ...context, expected: row.eligible_skills, observed: eligible,
    status: eligible === row.eligible_skills ? 'PASS' : 'FAIL' });
  if (!row.eligible_skills) {
    result.push({ ...context, status: 'NOT_APPLICABLE', reason: 'Reference profile cannot use complete fit' });
    continue;
  }
  const ice = row.variant.startsWith('ice-');
  if (!ice && !row.variant.startsWith('gas-')) {
    result.push({ ...context, status: 'NOT_APPLICABLE', reason: 'Support-only fit has no miner extraction contract' });
    continue;
  }
  const prediction = fits.evaluate(scenario, dogma, extraction);
  if (prediction.status !== 'ok') {
    result.push({ ...context, status: 'FAIL', reason: prediction.status });
    continue;
  }
  const { cycle, expected } = prediction;
  const modules = row.modules.filter(m => ice ? /Ice Harvester$|Ice Harvester I/.test(m.name) : /Gas Cloud Harvester/.test(m.name));
  const checks = modules.flatMap((module, index) => [
    ['duration_ms', expected.seconds * 1000],
    ['yield_m3_s', expected.received / expected.seconds],
    ['drain_m3_s', (cycle.normal.received + expected.residue) / expected.seconds],
  ].map(([metric, actual]) => ({ index, metric, product: actual, pyfa: module[metric],
    delta: actual - module[metric], tolerance, status: Math.abs(actual - module[metric]) <= tolerance ? 'PASS' : 'FAIL' })));
  if (row.deploy) {
    const drone = row.drones.find(d => d.active === 1 && /Ice Harvesting Drone/.test(d.name));
    const expected = fits.drone(drone?.name, extraction,{defaultLevel:Number(row.profile.split(' ')[1]),overrides:row.skill_overrides||{}});
    if (!expected) {
      result.push({ ...context, status: 'FAIL', reason: 'Expected deployed mining drone missing' });
      continue;
    }
    for (const [metric, actual] of [['yield_m3_s', expected.received / expected.seconds],
      ['drain_m3_s', (expected.received + expected.residue) / expected.seconds]]) {
      checks.push({ index: 'drone', metric, product: actual, pyfa: drone[metric], delta: actual - drone[metric],
        tolerance, status: Math.abs(actual - drone[metric]) <= tolerance ? 'PASS' : 'FAIL' });
    }
  }
  const fleet = fits.fleet(scenario, dogma, extraction);
  const observedFleet = 3600 * (modules.reduce((sum, module) => sum + module.yield_m3_s, 0) +
    row.drones.filter(d => d.active > 0).reduce((sum, d) => sum + d.active * d.yield_m3_s, 0));
  const fleetDelta = fleet.receivedPerHour - observedFleet;
  checks.push({ index: 'fleet', metric: 'receivedPerHour', product: fleet.receivedPerHour,
    pyfa: observedFleet, delta: fleetDelta, tolerance,
    status: fleet.status === 'ok' && Math.abs(fleetDelta) <= tolerance ? 'PASS' : 'FAIL' });
  result.push({ ...context, status: modules.length === 2 && checks.every(c => c.status === 'PASS') ? 'PASS' : 'FAIL', checks });
}
fs.writeFileSync(outputPath, JSON.stringify({ sde_build: reference.sde_build, results: result, eligibilityChecks }, null, 2));
const counts = result.reduce((out, row) => { out[row.status] = (out[row.status] || 0) + 1; return out; }, {});
console.log(JSON.stringify(counts));
process.exitCode = counts.FAIL || counts.BLOCKED || eligibilityChecks.some(check => check.status !== 'PASS') ? 1 : 0;
