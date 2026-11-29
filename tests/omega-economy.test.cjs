const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const economy = require('../src/js/domain/omega-economy.js');

const courierSource = fs.readFileSync(path.join(__dirname, '../src/js/domain/courier.js'), 'utf8');
const pack = vm.runInNewContext(courierSource + '\nfreightPack;', {});
const materialSource = fs.readFileSync(path.join(__dirname, '../src/js/domain/material-economics.js'), 'utf8');
const materialEconomy = vm.runInNewContext(materialSource + '\nMaterialEconomy;', {});
const freight = { enabled: true, maxVol: 10, base: 100001, perM3: 1, collPct: 0.01 };

const marketSnapshot = {
  id: 'valuation-1', market: 'Jita 4-4', source: 'test market snapshot', at: '2026-11-24T00:00:00Z',
  quotes: { ore: { buy: { unitISK: 10, quotedUnits: 5 }, sell: { unitISK: 15 }, manual: { unitISK: 20 } } },
};

test('uses the explicit quote side and reports depth against combined lots', () => {
  const cargo = { snapshot: marketSnapshot, lines: [{ id: 'ore', quantity: 3 }, { id: 'ore', quantity: 4 }] };
  const buy = economy.valueCargo({ ...cargo, mode: 'buy' });
  assert.equal(buy.proceedsISK, 70);
  assert.equal(buy.valued[0].depthShortfall, 2);
  assert.equal(buy.snapshotId, 'valuation-1');
  assert.equal(buy.market, 'Jita 4-4');
  assert.equal(buy.indicative, true);
  const sell = economy.valueCargo({ ...cargo, mode: 'sell' });
  assert.equal(sell.proceedsISK, 105);
  assert.equal(sell.valued[0].depthShortfall, null);
  const manual = economy.valueCargo({ ...cargo, mode: 'manual', buyback: { basis: 'buy', percent: 50 } });
  assert.equal(manual.proceedsISK, 140);
  assert.equal(manual.indicative, false);
});

test('buyback requires its own explicit base and percentage', () => {
  const cargo = { snapshot: marketSnapshot, lines: [{ id: 'ore', quantity: 2 }], mode: 'buyback' };
  assert.equal(economy.valueCargo(cargo).reason, 'buyback-input');
  const value = economy.valueCargo({ ...cargo, buyback: { basis: 'sell', percent: 80 } });
  assert.equal(value.proceedsISK, 24);
  assert.equal(value.basis, 'sell');
  assert.equal(value.indicative, true);
});

test('quotes never fall back to another side or count missing cargo as zero', () => {
  const result = economy.valueCargo({
    snapshot: { ...marketSnapshot, quotes: { ...marketSnapshot.quotes, ice: { sell: { unitISK: 15 } } } },
    mode: 'buy',
    lines: [{ id: 'ore', quantity: 1 }, { id: 'ice', quantity: 2 }, { id: 'none', quantity: 0 }],
  });
  assert.equal(result.status, 'incomplete');
  assert.equal(result.pricedValueISK, 10);
  assert.deepEqual(result.unpricedIds, ['ice']);
  assert.equal(result.proceedsISK, undefined);
});

test('seller selection is deterministic and exposes exact ties', () => {
  const entry = (id, salesTaxISK, brokerISK) => ({ id, status: 'ok', salesTaxISK, brokerISK, relistISK: 0 });
  const result = economy.selectSeller([entry('b', 10, 20), entry('a', 20, 10), entry('c', 4, 27),
    { id: 'd', status: 'ineligible' }]);
  assert.equal(result.status, 'ok');
  assert.equal(result.seller.id, 'a');
  assert.deepEqual(result.tiedIds, ['a', 'b']);
  assert.deepEqual(result.comparable.map(({ id }) => id), ['a', 'b', 'c']);
});

test('missing costs never yield a definitive seller', () => {
  const known = { id: 'a', status: 'ok', salesTaxISK: 0, brokerISK: 0, relistISK: 0 };
  const result = economy.selectSeller([known, { id: 'b', status: 'unavailable' }]);
  assert.equal(result.status, 'incomplete');
  assert.equal(result.seller, null);
  assert.equal(result.lowestKnown.id, 'a');
  assert.deepEqual(result.unresolvedIds, ['b']);
  assert.equal(economy.selectSeller([{ ...known, salesTaxISK: null }]).reason, 'seller-cost');
  assert.equal(economy.selectSeller([known, known]).reason, 'seller-input');
  assert.equal(economy.selectSeller([]).status, 'no-eligible-seller');
});

const refinery = {
  ore: { d: { batch: 100, out: { Tritanium: 100, Pyerite: 0 } }, mult: 1 },
  quantity: 250, yieldPercent: 50, prices: { Tritanium: 10 }, feePercent: 0.5, feeBaseISK: 2000,
};

test('refines complete batches and applies verified fee basis once in ISK', () => {
  const result = economy.refine(refinery, materialEconomy);
  assert.equal(result.status, 'ok');
  assert.equal(result.recovery.output.Tritanium, 100);
  assert.equal(result.recovery.unused, 50);
  assert.equal(result.proceedsISK, 1000);
  assert.equal(result.refineryISK, 10);
  assert.equal(economy.reconcile({
    ...result, salesTaxISK: 0, brokerISK: 0, relistISK: 0, freightLegs: [],
  }).netISK, 990);
});

test('returns incomplete quotes with useful recovery and no artificial proceeds', () => {
  const result = economy.refine({ ...refinery, prices: {}, feeBaseISK: null }, materialEconomy);
  assert.equal(result.status, 'incomplete');
  assert.deepEqual(result.unpriced, ['Tritanium']);
  assert.equal(result.refineryISK, null);
  assert.equal(result.recovery.output.Tritanium, 100);
  assert.equal(result.proceedsISK, undefined);
});

test('refuses gas as a refining route', () => {
  assert.equal(economy.refine({
    ...refinery, ore: { ...refinery.ore, d: { ...refinery.ore.d, cat: 'gas' } },
  }, materialEconomy).reason, 'refinery-input');
});

test('packs indivisible units and rounds freight reward per contract', () => {
  const result = economy.freight({ ...freight, entries: [{ n: 'Ore', q: 5, u: 4, c: 0.25 }] }, pack);
  assert.equal(result.status, 'ok');
  assert.equal(result.costISK, 3_000_000);
  assert.equal(result.contracts.map(({ v, c }) => `${v}:${c}`).join(','), '8:1,8:1,4:1');
});

test('freight off is zero, freight on with missing or oversized cargo is unavailable', () => {
  assert.equal(economy.freight({ enabled: false }).costISK, 0);
  for (const item of [{ n: 'Ore', q: 1, u: 4 }, { n: 'Ore', q: 1, u: 11, c: 3 }]) {
    assert.equal(economy.freight({ ...freight, entries: [item] }, pack).reason, 'freight-input');
  }
});

test('rejects unbounded packing work before allocating contracts', () => {
  const result = economy.freight({
    ...freight, entries: [{ n: 'Ore', q: Number.MAX_SAFE_INTEGER, u: 10, c: 0 }],
  }, () => assert.fail('packer must not run'));
  assert.equal(result.reason, 'freight-workload');
});

test('reconciles each transport leg and retains negative net valuation', () => {
  const result = economy.reconcile({
    proceedsISK: 1000, salesTaxISK: 30, brokerISK: 40, relistISK: 10, refineryISK: 50,
    freightLegs: [{ status: 'ok', costISK: 400 }, { status: 'ok', costISK: 600 }],
  });
  assert.equal(result.expenseISK, 1130);
  assert.equal(result.netISK, -130);
});

test('detects missing market charges and missing transport legs', () => {
  const directSale = { proceedsISK: 1000, salesTaxISK: 0, brokerISK: 0, relistISK: 0, refineryISK: 0, freightLegs: [] };
  assert.equal(economy.reconcile(directSale).netISK, 1000);
  assert.equal(economy.reconcile({ ...directSale, salesTaxISK: null }).reason, 'valuation-input');
  assert.equal(economy.reconcile({ ...directSale, freightLegs: [{ status: 'unavailable' }] }).reason, 'freight-leg');
});

test('charges initial investment once and observes payback at period close', () => {
  const result = economy.timeline({
    initialInvestmentISK: 1000,
    periods: [{ days: 28, netCommercialISK: 800, omegaISK: 200 },
      { days: 30, netCommercialISK: 650, omegaISK: 250 }],
  });
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.periods.map(({ startDay, endDay, netAfterOmegaISK, balanceISK }) =>
    [startDay, endDay, netAfterOmegaISK, balanceISK]), [[0, 28, 600, -400], [28, 58, 400, 0]]);
  assert.equal(result.paybackDay, 58);
});

test('distinguishes missing Omega from no payback and no initial investment', () => {
  const period = { days: 28, netCommercialISK: -50, omegaISK: 25 };
  assert.equal(economy.timeline({ initialInvestmentISK: 100, periods: [period] }).paybackDay, null);
  assert.equal(economy.timeline({ initialInvestmentISK: 0, periods: [period] }).paybackDay, 0);
  assert.deepEqual(economy.timeline({
    initialInvestmentISK: 100, periods: [period, { ...period, omegaISK: null }],
  }), { status: 'unavailable', reason: 'period-input', periodIndex: 1 });
});
