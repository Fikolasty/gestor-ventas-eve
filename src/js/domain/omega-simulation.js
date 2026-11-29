// Coordinates chronological production and route valuation for a fixed snapshot.
function simulateOmega(scenario, { qualification, economy, valuePeriod }) {
  const { groups, periods, initialInvestmentISK } = scenario;
  if (!Array.isArray(groups) || !Array.isArray(periods) || !groups.length || !periods.length ||
      typeof valuePeriod !== 'function') return { status: 'invalid-input' };
  let accounts = 0;
  let boosters = 0;
  const transitions = [];
  for (const group of groups) {
    if (!group || !['miner', 'booster'].includes(group.role) ||
        !Number.isSafeInteger(group.count) || group.count < 1) return { status: 'invalid-input' };
    accounts += group.count;
    if (group.role === 'booster') boosters += group.count;
    if (group.transition != null) {
      const event = group.transition;
      if (group.role !== 'miner' || !Number.isFinite(event.elapsedMinutes) || event.elapsedMinutes <= 0 ||
          typeof event.fromVariant !== 'string' || typeof event.toVariant !== 'string' || event.fromVariant === event.toVariant ||
          (event.unitInvestmentISK != null && (!Number.isFinite(event.unitInvestmentISK) || event.unitInvestmentISK < 0)))
        return { status: 'invalid-transition', groupId: group.id };
      const firstTarget = Array.isArray(group.milestones) && group.milestones.find(m => m.variant === event.toVariant && m.rate != null);
      if (!firstTarget || firstTarget.elapsedMinutes !== event.elapsedMinutes)
        return { status: 'invalid-transition', groupId: group.id };
      const investmentISK = event.unitInvestmentISK == null ? null : event.unitInvestmentISK * group.count;
      if (investmentISK != null && !Number.isFinite(investmentISK)) return { status: 'invalid-transition', groupId: group.id };
      transitions.push({ ...event, groupId: group.id, count: group.count, investmentISK });
    }
  }
  if (accounts > 100 || boosters > 1 || boosters === accounts) return { status: 'invalid-input' };
  const results = [];
  let lastEnd = 0;
  for (const period of periods) {
    if (!period || period.startMinute !== lastEnd || !Number.isFinite(period.startMinute) ||
        !Number.isFinite(period.endMinute) || period.endMinute <= period.startMinute) {
      return { status: 'invalid-period' };
    }
    lastEnd = period.endMinute;
    let received = 0;
    let residue = 0;
    for (const group of groups) {
      if (group.role === 'booster') continue;
      const production = qualification.production({ period, windows: group.windows, milestones: group.milestones });
      if (production.status !== 'ok') return { status: 'production-unavailable', groupId: group.id, reason: production.status };
      received += production.received * group.count;
      residue += production.residue * group.count;
    }
    if (![received, residue].every(Number.isFinite)) return { status: 'invalid-production' };
    const valuation = valuePeriod({ period, received, residue, accounts });
    // The fitting purchase belongs only to the interval starting at or before
    // its unlock; an event exactly at the boundary is charged in the next period.
    const events = transitions.filter(event => event.elapsedMinutes >= period.startMinute && event.elapsedMinutes < period.endMinute);
    const upgradeInvestmentISK = events.some(event => event.investmentISK === null) ? null :
      events.reduce((total, event) => total + event.investmentISK, 0);
    results.push({ period, received, residue, valuation, transitions: events, upgradeInvestmentISK });
  }
  if (results.some(({ valuation }) => valuation?.status !== 'ok')) {
    return { status: 'valuation-unavailable', accounts, periods: results };
  }
  const timeline = economy.timeline({
    initialInvestmentISK,
    periods: results.map(({ period, valuation, upgradeInvestmentISK }) => ({
      days: (period.endMinute - period.startMinute) / 1440,
      netCommercialISK: valuation.netCommercialISK,
      omegaISK: valuation.omegaISK,
      upgradeInvestmentISK,
    })),
  });
  return { status: timeline.status === 'ok' ? 'ok' : 'invalid-timeline', accounts, periods: results, timeline };
}

if (typeof module !== 'undefined' && module.exports) module.exports = simulateOmega;
