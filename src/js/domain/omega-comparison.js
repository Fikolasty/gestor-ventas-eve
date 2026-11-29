// Compare normalized scenario results. A signed delta is always B minus A.
const OmegaComparison = Object.freeze({
  compare(a, b) {
    if (![a, b].every((scenario) => scenario && typeof scenario.id === 'string' && scenario.id &&
      scenario.metrics && typeof scenario.metrics === 'object')) return { status: 'invalid-input' };
    const context = (left, right) => left == null || right == null ? 'unknown' : left === right ? 'same' : 'different';
    const snapshot = context(a.snapshotId, b.snapshotId);
    const horizon = context(a.horizonMinutes, b.horizonMinutes);
    const metrics = {};
    const keys = [
      'accounts', 'miners', 'boosters', 'receivedPerHour', 'residuePerHour', 'proceedsISK',
      'commercialNetISK', 'netISKPerHour', 'omegaISK', 'investmentISK', 'paybackMinutes', 'horizonProfitISK',
    ];
    const comparableAcrossHorizons = new Set(['accounts', 'miners', 'boosters', 'receivedPerHour',
      'residuePerHour', 'investmentISK', 'netISKPerHour']);
    for (const key of keys) {
      const left = Number.isFinite(a.metrics[key]) ? a.metrics[key] : null;
      const right = Number.isFinite(b.metrics[key]) ? b.metrics[key] : null;
      const contextKnown = comparableAcrossHorizons.has(key) || horizon === 'same';
      const delta = left === null || right === null || !contextKnown ? null : right - left;
      metrics[key] = { a: left, b: right, delta: Number.isFinite(delta) ? delta : null };
    }
    return {
      status: 'ok', scenarioIds: [a.id, b.id], snapshot, horizon,
      assumptions: context(a.assumptionsId, b.assumptionsId), metrics,
    };
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaComparison;
