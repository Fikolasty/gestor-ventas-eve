const assert = require('node:assert/strict');
const test = require('node:test');
const dogma = require('../src/js/domain/omega-dogma.js');
const extraction = require('../src/js/domain/omega-extraction.js');
const fits = require('../src/js/domain/omega-fit-cycles.js');

test('gas implants shorten cycles and preserve collected amount and residue per cycle', () => {
  const input = { variant: 'gas-tech-ii', profile: 'All 5' };
  const base = fits.evaluate(input, dogma, extraction).expected;
  for (const [suffix, factor] of [['801', .99], ['803', .97], ['805', .95]]) {
    const withImplant = fits.evaluate({ ...input, implant: "Eifyr and Co. 'Alchemist' Gas Harvesting GH-" + suffix }, dogma, extraction).expected;
    assert.ok(Math.abs(withImplant.seconds - base.seconds * factor) < 1e-9);
    assert.equal(withImplant.received, base.received);
    assert.equal(withImplant.residue, base.residue);
  }
});

test('fleet phase excludes booster extraction and includes only deployed mining drone', () => {
  const input = { variant: 'ice-tech-ii-r2', profile: 'All 5', support: 'orca', core_active: true, deploy: true,
    booster_profile: { defaultLevel: 5 }, charges: ['Mining Laser Optimization Charge', 'Mining Laser Efficiency Charge', 'Mining Laser Field Enhancement Charge'] };
  const result = fits.fleet(input, dogma, extraction);
  assert.equal(result.status, 'ok');
  assert.equal(result.accounts, 2);
  const module = fits.evaluate(input, dogma, extraction).expected;
  const drone = fits.drone('Ice Harvesting Drone II', extraction,{defaultLevel:5});
  assert.ok(Math.abs(result.receivedPerHour - 3600 * (2 * module.received / module.seconds + drone.received / drone.seconds)) < 1e-8);
});

test('catalog rejects an ineligible pilot and incompatible implant or charge set', () => {
  const base = { variant: 'gas-tech-ii', profile: 'All 5' };
  assert.equal(fits.evaluate({ ...base, profile: 'All 4' }, dogma, extraction).status, 'skill-required');
  assert.equal(fits.evaluate({ ...base, implant: "Inherent Implants 'Yeti' Ice Harvesting IH-1005" }, dogma, extraction).status, 'unsupported-implant');
  assert.equal(fits.evaluate({ ...base, support: 'orca', booster_profile: { defaultLevel: 5 }, charges: ['Mining Laser Optimization Charge'] }, dogma, extraction).status, 'unsupported-charges');
});

test('booster skills are explicit and independent of miner profile', () => {
  const input = { variant: 'gas-tech-ii', profile: 'All 5', support: 'orca',
    charges: ['Mining Laser Optimization Charge', 'Mining Laser Efficiency Charge', 'Mining Laser Field Enhancement Charge'] };
  assert.equal(fits.evaluate(input, dogma, extraction).status, 'missing-booster-profile');
  assert.equal(fits.evaluate({ ...input, booster_profile: { defaultLevel: 0 } }, dogma, extraction).status, 'booster-skill-required');
  assert.equal(fits.evaluate({ ...input, booster_profile: { defaultLevel: 5, overrides: { 'Mining Director': 0 } } }, dogma, extraction).status, 'booster-skill-required');
  const valid = { ...input, booster_profile: { defaultLevel: 5 } };
  assert.equal(fits.evaluate(valid, dogma, extraction).status, 'ok');
  assert.equal(fits.evaluate({ ...valid, charges: [input.charges[0], input.charges[0], input.charges[2]] }, dogma, extraction).status, 'unsupported-charges');
  assert.equal(fits.evaluate({ ...valid, charges: [input.charges[0], input.charges[1], 'Shield Harmonizing Charge'] }, dogma, extraction).status, 'unsupported-charges');
  assert.equal(fits.evaluate({ ...valid, support: null, core_active: true }, dogma, extraction).status, 'invalid-support');
  assert.equal(fits.evaluate({ ...valid, booster_profile: { defaultLevel: 5, overrides: { 'Mining Director': 6 } } }, dogma, extraction).status, 'booster-skill-required');
});

test('phase aggregation uses distinct solo, boosted and core cycles', () => {
  const input = { variant: 'gas-tech-ii', profile: 'All 5', support: 'orca',
    booster_profile: { defaultLevel: 5 },
    charges: ['Mining Laser Optimization Charge', 'Mining Laser Efficiency Charge', 'Mining Laser Field Enhancement Charge'] };
  const solo = fits.fleet({ variant: input.variant, profile: input.profile }, dogma, extraction);
  const boost = fits.fleet(input, dogma, extraction);
  const core = fits.fleet({ ...input, core_active: true }, dogma, extraction);
  const mixed = fits.fleet({ ...input, coverage: .5, core_uptime: .5, uptime: .8, miner_count: 2 }, dogma, extraction);
  assert.equal(mixed.status, 'ok');
  assert.equal(mixed.accounts, 3);
  assert.ok(core.receivedPerHour > boost.receivedPerHour && boost.receivedPerHour > solo.receivedPerHour);
  assert.ok(Math.abs(mixed.receivedPerHour - 1.6 * (.5 * solo.receivedPerHour + .25 * boost.receivedPerHour + .25 * core.receivedPerHour)) < 1e-8);
  const drone=fits.drone('Ice Harvesting Drone I',extraction,{defaultLevel:5,overrides:{'Ice Harvesting Drone Operation':4}});
  assert.equal(drone.seconds,288);
  assert.equal(fits.drone('Ice Harvesting Drone II',extraction,{defaultLevel:4}),null);
});

test('Moon uses SDE amount modifiers, deployed drone capacity, and a conservative capacity floor',()=>{
  const catalog=require('../src/js/domain/omega-catalog.js');
  const variant='moon-legacy-covetor-t2';
  const input={variant,profile:'All 5',deploy:true};
  const fleet=fits.fleet(input,dogma,extraction);
  assert.equal(fleet.status,'ok');
  const reduced=fits.fleet({...input,skill_overrides:{Drones:1}},dogma,extraction);
  assert.equal(reduced.status,'ok');
  const solo=fits.fleet({...input,deploy:false},dogma,extraction);
  assert.ok(Math.abs((fleet.receivedPerHour-solo.receivedPerHour)-5*(reduced.receivedPerHour-solo.receivedPerHour))<1e-8);
  assert.ok(fleet.residuePerHour>0&&solo.residuePerHour===0);
  const pair='Moon implant pair (MX-1005 + Michi)';
  const implanted=fits.fleet({...input,implant:pair},dogma,extraction);
  assert.ok(Math.abs(implanted.receivedPerHour-(solo.receivedPerHour*catalog.implants[pair].amount+(fleet.receivedPerHour-solo.receivedPerHour)))<1e-8);
  assert.equal(fits.fleet({...input,skill_overrides:{'CPU Management':4}},dogma,extraction).status,'skill-required');
  assert.equal(fits.fleet({...input,skill_overrides:{'Mining Upgrades':4}},dogma,extraction).status,'skill-required');
  assert.equal(fits.fleet({...input,skill_overrides:{'Drones Rigging':4}},dogma,extraction).status,'skill-required');
  assert.equal(fits.fleet({...input,implant:"Inherent Implants 'Yeti' Ice Harvesting IH-1005"},dogma,extraction).status,'unsupported-implant');
  const minimal='moon-legacy-skiff-t1';
  assert.equal(fits.fleet({variant:minimal,profile:'All 0',skill_overrides:catalog.variants[minimal].requirements,deploy:true},dogma,extraction).status,'ok');
});
test('new non-Hulk T2 and faction cases reject CPU-infeasible minimum profiles',()=>{
  const catalog=require('../src/js/domain/omega-catalog.js');
  const observed=['ice-legacy-skiff-t2','ice-legacy-mackinaw-t2','ice-legacy-covetor-t2','ice-legacy-retriever-t2','ice-legacy-procurer-t2','ice-legacy-covetor-faction','ice-legacy-retriever-faction'];
  for(const variant of observed){
    assert.deepEqual(catalog.variants[variant].capacityFloor,{'CPU Management':5,'Mining Upgrades':5,'Drones Rigging':5});
    assert.equal(fits.fleet({variant,profile:'All 5',deploy:true},dogma,extraction).status,'ok');
    assert.equal(fits.fleet({variant,profile:'All 5',skill_overrides:{'CPU Management':4},deploy:true},dogma,extraction).status,'skill-required');
  }
  for(const variant of ['gas-legacy-skiff-t2','ice-legacy-skiff-faction']){
    const base=catalog.variants[variant];
    assert.ok(!base.capacityFloor);
    assert.equal(fits.fleet({variant,profile:'All 0',skill_overrides:base.requirements,deploy:!!base.droneName},dogma,extraction).status,'ok');
  }
});
