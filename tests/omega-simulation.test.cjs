const assert = require('node:assert/strict');
const test = require('node:test');
const simulate = require('../src/js/domain/omega-simulation.js');
const qualification = require('../src/js/domain/omega-qualification.js');
const economy = require('../src/js/domain/omega-economy.js');

test('values total qualifying fleet production per period and charges Omega for each account', () => {
  const input = {
    initialInvestmentISK: 100,
    periods: [{ startMinute: 0, endMinute: 1440 }],
    groups: [
      { role: 'miner', count: 2, windows: [{ startMinute: 0, endMinute: 60 }],
        milestones: [{ elapsedMinutes: 30, rate: { receivedPerHour: 100, residuePerHour: 4 } }] },
      { role: 'booster', count: 1 },
    ],
  };
  const result = simulate(input, { qualification, economy, valuePeriod({ received, accounts }) {
    return { status: 'ok', netCommercialISK: received * 2, omegaISK: accounts * 10 };
  } });
  assert.equal(result.status, 'ok');
  assert.equal(result.periods[0].residue, 4);
  assert.equal(result.timeline.balanceISK, 70);
  assert.equal(result.timeline.paybackDay, 1);
  const missing = simulate(input, { qualification, economy, valuePeriod: () => ({ status: 'missing-price' }) });
  assert.equal(missing.status, 'valuation-unavailable');
  assert.equal(missing.periods[0].received, 100);
  assert.equal(missing.timeline, undefined);
});

test('upgrade events at exact period boundaries are charged in the next period once', () => {
  const periods = Array.from({length:3}, (_, i) => ({startMinute:i*1440,endMinute:(i+1)*1440}));
  const transition = {elapsedMinutes:1440,fromVariant:'starter',toVariant:'target',unitInvestmentISK:350};
  const input = {initialInvestmentISK:100, periods, groups:[{
    id:'m',role:'miner',count:2,windows:[{startMinute:0,endMinute:3*1440}],
    milestones:[{elapsedMinutes:0,variant:'starter',rate:{receivedPerHour:1,residuePerHour:0}},
                {elapsedMinutes:1440,variant:'target',rate:{receivedPerHour:1,residuePerHour:0}}],
    transition,
  }]};
  const net = [600,100,200];
  const deps = {qualification,economy,valuePeriod:({period}) => ({
    status:'ok',netCommercialISK:net[period.startMinute/1440],omegaISK:0,
  })};
  const result = simulate(input,deps);
  assert.equal(result.status,'ok');
  assert.deepEqual(result.periods.map(p=>p.upgradeInvestmentISK),[0,700,0]);
  assert.deepEqual(result.timeline.periods.map(p=>p.balanceISK),[500,-100,100]);
  assert.equal(result.timeline.firstPaybackDay,1);
  assert.equal(result.timeline.paybackDay,3);
  assert.equal(result.timeline.upgradeInvestmentISK,700);
  const future = simulate({...input,groups:[{...input.groups[0],milestones:[
    input.groups[0].milestones[0],{...input.groups[0].milestones[1],elapsedMinutes:3*1440}],transition:{
    ...transition,elapsedMinutes:3*1440,unitInvestmentISK:null,
  }}]},deps);
  assert.equal(future.status,'ok');
  assert.equal(future.timeline.upgradeInvestmentISK,0);
  assert.equal(simulate({...input,groups:[{...input.groups[0],transition:{
    ...transition,elapsedMinutes:1000,
  }}]},deps).status,'invalid-transition');
});
