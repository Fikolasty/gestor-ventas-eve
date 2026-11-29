// Pure reconciliation for one monetization route. Rates, prices, quantities
// and shipping configuration come from a single explicit scenario snapshot.
const OmegaEconomy = Object.freeze({
  valueCargo({ lines, snapshot, mode, buyback }) {
    const modes = ['buy', 'sell', 'manual', 'buyback','7d','30d'];
    if (!modes.includes(mode) || !Array.isArray(lines) || !snapshot ||
        ![snapshot.id, snapshot.market, snapshot.source].every((value) => typeof value === 'string' && value.trim()) ||
        typeof snapshot.at !== 'string' || !Number.isFinite(Date.parse(snapshot.at)) ||
        !snapshot.quotes || typeof snapshot.quotes !== 'object') {
      return { status: 'unavailable', reason: 'quote-input' };
    }
    const isBuyback = mode === 'buyback';
    if (isBuyback && (!['buy', 'sell'].includes(buyback?.basis) ||
        !Number.isFinite(buyback.percent) || buyback.percent < 0)) {
      return { status: 'unavailable', reason: 'buyback-input' };
    }
    const basis = isBuyback ? buyback.basis : mode;
    const factor = isBuyback ? buyback.percent / 100 : 1;
    const lots = new Map();
    for (const line of lines) {
      if (!line || typeof line.id !== 'string' || !line.id.trim() ||
          !Number.isSafeInteger(line.quantity) || line.quantity < 0) {
        return { status: 'unavailable', reason: 'cargo-input' };
      }
      if (line.quantity === 0) continue;
      const quantity = (lots.get(line.id) ?? 0) + line.quantity;
      if (!Number.isSafeInteger(quantity)) return { status: 'unavailable', reason: 'cargo-input' };
      lots.set(line.id, quantity);
    }
    let pricedValueISK = 0;
    const valued = [];
    const unpricedIds = [];
    for (const [id, quantity] of lots) {
      const quote = Object.hasOwn(snapshot.quotes, id) ? snapshot.quotes[id]?.[basis] : undefined;
      if (!Number.isFinite(quote?.unitISK) || quote.unitISK < 0) {
        unpricedIds.push(id);
        continue;
      }
      const unitISK = quote.unitISK * factor;
      const valueISK = unitISK * quantity;
      pricedValueISK += valueISK;
      // Report depth of the reference book. It does not prove execution at
      // the quoted price, nor is it a commitment from a Buyback operator.
      const quotedUnits = basis !== 'manual' && Number.isSafeInteger(quote.quotedUnits) &&
        quote.quotedUnits >= 0 ? quote.quotedUnits : null;
      valued.push({ id, quantity, unitISK, valueISK, quotedUnits,
        depthShortfall: quotedUnits === null ? null : Math.max(0, quantity - quotedUnits) });
    }
    if (!Number.isFinite(pricedValueISK)) return { status: 'unavailable', reason: 'quote-result' };
    const evidence = {
      mode, basis, snapshotId: snapshot.id, market: snapshot.market, source: snapshot.source, at: snapshot.at,
      indicative: basis !== 'manual', valued,
    };
    return unpricedIds.length
      ? { status: 'incomplete', ...evidence, unpricedIds, pricedValueISK }
      : { status: 'ok', ...evidence, proceedsISK: pricedValueISK };
  },

  selectSeller(candidates) {
    if (!Array.isArray(candidates)) return { status: 'unavailable', reason: 'seller-input' };
    const ids = new Set();
    const comparable = [];
    const unresolved = [];
    for (const candidate of candidates) {
      if (!candidate || typeof candidate.id !== 'string' || !candidate.id ||
          ids.has(candidate.id) || !['ok', 'unavailable', 'ineligible'].includes(candidate.status)) {
        return { status: 'unavailable', reason: 'seller-input' };
      }
      ids.add(candidate.id);
      if (candidate.status === 'ineligible') continue;
      if (candidate.status === 'unavailable') {
        unresolved.push(candidate.id);
        continue;
      }
      const { salesTaxISK, brokerISK, relistISK } = candidate;
      if (![salesTaxISK, brokerISK, relistISK].every((value) => Number.isFinite(value) && value >= 0)) {
        return { status: 'unavailable', reason: 'seller-cost' };
      }
      const costISK = salesTaxISK + brokerISK + relistISK;
      if (!Number.isFinite(costISK)) return { status: 'unavailable', reason: 'seller-cost' };
      comparable.push({ id: candidate.id, salesTaxISK, brokerISK, relistISK, costISK });
    }
    const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    comparable.sort((a, b) => a.costISK - b.costISK || byId(a, b));
    const lowest = comparable[0] ?? null;
    const tiedIds = lowest ? comparable.filter((entry) => entry.costISK === lowest.costISK)
      .map((entry) => entry.id) : [];
    return {
      status: unresolved.length ? 'incomplete' : lowest ? 'ok' : 'no-eligible-seller',
      seller: unresolved.length ? null : lowest,
      lowestKnown: lowest,
      tiedIds,
      unresolvedIds: unresolved.sort(),
      comparable,
    };
  },

  refine({ ore, quantity, yieldPercent, prices, feePercent, feeBaseISK }, materialEconomy) {
    if (ore?.d?.cat === 'gas' || !Number.isSafeInteger(quantity) || quantity < 0 ||
        !Number.isFinite(yieldPercent) || yieldPercent < 0 || yieldPercent > 100 ||
        typeof materialEconomy?.recover !== 'function' || typeof materialEconomy?.feeISK !== 'function') {
      return { status: 'unavailable', reason: 'refinery-input' };
    }
    const recovery = materialEconomy.recover(ore, quantity, yieldPercent);
    if (!recovery || !Number.isSafeInteger(recovery.batches) ||
        ![recovery.processed, recovery.unused].every((value) => Number.isFinite(value) && value >= 0) ||
        !Object.values(recovery.output).every((value) => Number.isSafeInteger(value) && value >= 0)) {
      return { status: 'unavailable', reason: 'refinery-input' };
    }
    const refineryISK = materialEconomy.feeISK(feeBaseISK, feePercent);
    const unpriced = [];
    let pricedValueISK = 0;
    for (const [name, amount] of Object.entries(recovery.output)) {
      if (!amount) continue;
      const price = prices && Object.hasOwn(prices, name) ? prices[name] : undefined;
      if (!Number.isFinite(price) || price < 0) {
        unpriced.push(name);
      } else {
        pricedValueISK += amount * price;
      }
    }
    if (!Number.isFinite(pricedValueISK) || (refineryISK !== null && !Number.isFinite(refineryISK))) {
      return { status: 'unavailable', reason: 'refinery-result', recovery };
    }
    if (unpriced.length || refineryISK === null) {
      return { status: 'incomplete', recovery, unpriced, pricedValueISK, refineryISK };
    }
    return { status: 'ok', recovery, proceedsISK: pricedValueISK, feeBaseISK, refineryISK };
  },

  freight({ enabled, entries, maxVol, base, perM3, collPct }, pack) {
    if (enabled === false) return { status: 'ok', costISK: 0, contracts: [] };
    if (enabled !== true || typeof pack !== 'function' ||
        !Number.isFinite(maxVol) || maxVol <= 0 ||
        ![base, perM3, collPct].every((value) => Number.isFinite(value) && value >= 0) ||
        !Array.isArray(entries) || !Array.from(entries).every((item) => item &&
          typeof item.n === 'string' && Number.isSafeInteger(item.q) && item.q > 0 &&
          Number.isFinite(item.u) && item.u > 0 && item.u <= maxVol &&
          Number.isFinite(item.c) && item.c >= 0 &&
          Number.isFinite(item.q * item.u) && Number.isFinite(item.q * item.c))) {
      return { status: 'unavailable', reason: 'freight-input' };
    }
    // Bound synchronous contract allocation before handing cargo to the packer.
    const upperContractCount = entries.reduce((total, item) =>
      total + Math.ceil(item.q / Math.floor(maxVol / item.u)), 0);
    if (upperContractCount > 10000) return { status: 'unavailable', reason: 'freight-workload' };
    const contracts = pack(entries, maxVol, base, perM3, collPct);
    if (!Array.isArray(contracts) || (entries.length > 0 && !contracts.length) || Array.from(contracts).some((contract) =>
      !contract || !Number.isFinite(contract.reward) || contract.reward < 0)) {
      return { status: 'unavailable', reason: 'freight-result' };
    }
    const costISK = contracts.reduce((total, contract) => total + contract.reward, 0);
    if (!Number.isFinite(costISK)) return { status: 'unavailable', reason: 'freight-result' };
    return { status: 'ok', costISK, contracts };
  },

  reconcile({ proceedsISK, salesTaxISK, brokerISK, relistISK, refineryISK, freightLegs }) {
    const expenses = { salesTaxISK, brokerISK, relistISK, refineryISK };
    if (!Number.isFinite(proceedsISK) || proceedsISK < 0 ||
        !Object.values(expenses).every((value) => Number.isFinite(value) && value >= 0)) {
      return { status: 'unavailable', reason: 'valuation-input' };
    }
    if (!Array.isArray(freightLegs) || Array.from(freightLegs).some((leg) =>
      leg?.status !== 'ok' || !Number.isFinite(leg.costISK) || leg.costISK < 0)) {
      return { status: 'unavailable', reason: 'freight-leg' };
    }
    const freightISK = freightLegs.reduce((total, leg) => total + leg.costISK, 0);
    const expenseISK = Object.values(expenses).reduce((total, expense) => total + expense, freightISK);
    if (!Number.isFinite(expenseISK)) return { status: 'unavailable', reason: 'valuation-result' };
    return { status: 'ok', proceedsISK, ...expenses, freightISK, expenseISK, netISK: proceedsISK - expenseISK };
  },

  // Period-bucketed cash flow. Break-even is only observable at period close.
  timeline({ initialInvestmentISK, periods }) {
    if (!Number.isFinite(initialInvestmentISK) || initialInvestmentISK < 0 ||
        !Array.isArray(periods) || !periods.length) {
      return { status: 'unavailable', reason: 'timeline-input' };
    }
    let elapsedDays = 0;
    let balanceISK = -initialInvestmentISK;
    let firstPaybackDay = initialInvestmentISK === 0 ? 0 : null;
    let upgradeInvestmentISK = 0;
    // Full-plan recovery cannot be declared before a later scheduled investment
    // has occurred. Legacy scenarios with no upgrade retain first-crossing behavior.
    const lastUpgradeIndex = periods.reduce((last, period, index) => period?.upgradeInvestmentISK > 0 ? index : last, -1);
    let paybackDay = lastUpgradeIndex < 0 && initialInvestmentISK === 0 ? 0 : null;
    const rows = [];
    for (const period of periods) {
      if (!period || !Number.isSafeInteger(period.days) || period.days < 1 ||
          !Number.isFinite(period.netCommercialISK) ||
          !Number.isFinite(period.omegaISK) || period.omegaISK < 0) {
        return { status: 'unavailable', reason: 'period-input', periodIndex: rows.length };
      }
      const upgradeISK = Object.hasOwn(period, 'upgradeInvestmentISK') ? period.upgradeInvestmentISK : 0;
      if (!Number.isFinite(upgradeISK) || upgradeISK < 0)
        return { status: 'unavailable', reason: 'upgrade-investment', periodIndex: rows.length };
      const netAfterOmegaISK = period.netCommercialISK - period.omegaISK;
      const netAfterUpgradeISK = netAfterOmegaISK - upgradeISK;
      const startDay = elapsedDays;
      elapsedDays += period.days;
      balanceISK += netAfterUpgradeISK;
      upgradeInvestmentISK += upgradeISK;
      if (!Number.isSafeInteger(elapsedDays) || !Number.isFinite(balanceISK) || !Number.isFinite(upgradeInvestmentISK)) {
        return { status: 'unavailable', reason: 'timeline-result' };
      }
      if (firstPaybackDay === null && balanceISK >= 0) firstPaybackDay = elapsedDays;
      if (paybackDay === null && rows.length >= lastUpgradeIndex && balanceISK >= 0) paybackDay = elapsedDays;
      rows.push({
        startDay, endDay: elapsedDays, days: period.days, netCommercialISK: period.netCommercialISK,
        omegaISK: period.omegaISK, netAfterOmegaISK, upgradeInvestmentISK: upgradeISK, netAfterUpgradeISK, balanceISK,
      });
    }
    return { status: 'ok', initialInvestmentISK, upgradeInvestmentISK, periods: rows, elapsedDays, balanceISK, paybackDay, firstPaybackDay };
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaEconomy;
