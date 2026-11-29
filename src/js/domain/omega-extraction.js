// Inputs are effective cycle statistics, supplied by a validated fitting model.
// Coverage is a fraction of productive time; core uptime is conditional on coverage.
const OmegaExtraction = Object.freeze({
  // The catalog supplies already resolved factors for the specific fit and pilot.
  // Each outcome has its own residue expectation, independent of received volume.
  moduleCycle(base, factors) {
    if (!base || !factors) return null;
    const { duration, amount, residue, criticalChance } = factors;
    if (![duration, amount, residue].every((value) => Number.isFinite(value) && value >= 0) ||
        !Number.isFinite(base.seconds) || !base.normal) return null;
    const scale = (outcome) => outcome && ({
      received: outcome.received * amount,
      residue: outcome.residue * residue,
    });
    const cycle = {
      seconds: base.seconds * duration,
      criticalChance,
      normal: scale(base.normal),
      critical: scale(base.critical),
    };
    return OmegaExtraction.expectedCycle(cycle) ? cycle : null;
  },

  expectedCycle(cycle) {
    if (!cycle) return null;
    const { seconds, criticalChance, normal, critical } = cycle;
    if (!Number.isFinite(seconds) || seconds <= 0 ||
        !Number.isFinite(criticalChance) || criticalChance < 0 || criticalChance > 1) return null;
    const outcomes = [[normal, 1 - criticalChance], [critical, criticalChance]];
    let received = 0;
    let residue = 0;
    for (const [outcome, probability] of outcomes) {
      if (!probability) continue;
      if (!outcome || ![outcome.received, outcome.residue].every(
        (value) => Number.isFinite(value) && value >= 0)) return null;
      received += probability * outcome.received;
      residue += probability * outcome.residue;
    }
    return { seconds, received, residue };
  },

  // The fitting evaluator owns Dogma, stacking, fitting legality and effect order.
  // Resolve each distinct group once; a booster contributes no extraction.
  fleet({ groups, uptime, coverage, coreUptime }, evaluateFit) {
    if (!Array.isArray(groups) || !groups.length || typeof evaluateFit !== 'function') {
      return { status: 'invalid-input' };
    }
    let accounts = 0;
    let boosters = 0;
    for (const group of groups) {
      if (!group || !Number.isSafeInteger(group.count) || group.count < 1 ||
          !['miner', 'booster'].includes(group.role)) return { status: 'invalid-input' };
      accounts += group.count;
      if (group.role === 'booster') boosters += group.count;
    }
    if (accounts > 100 || boosters > 1 || accounts === boosters) return { status: 'invalid-input' };
    const booster = groups.find((group) => group.role === 'booster');
    let receivedPerHour = 0;
    let residuePerHour = 0;
    for (const group of groups) {
      if (group.role === 'booster') continue;
      const fit = evaluateFit(group, booster);
      if (fit?.status !== 'ok' || !Array.isArray(fit.sources)) {
        return { status: 'fit-unavailable', groupId: group.id, reason: fit?.status };
      }
      const sources = fit.sources.map((source) => ({
        kind: source.kind,
        count: source.count,
        unboosted: OmegaExtraction.expectedCycle(source.unboosted),
        boosted: OmegaExtraction.expectedCycle(source.boosted),
        core: OmegaExtraction.expectedCycle(source.core),
      }));
      const result = OmegaExtraction.calculate({
        uptime, coverage: booster ? coverage : 0, coreUptime, sources,
      });
      if (result.status !== 'ok') return { ...result, groupId: group.id };
      receivedPerHour += result.receivedPerHour * group.count;
      residuePerHour += result.residuePerHour * group.count;
    }
    if (![receivedPerHour, residuePerHour].every(Number.isFinite)) return { status: 'invalid-input' };
    return { status: 'ok', accounts, miners: accounts - boosters, boosters, receivedPerHour, residuePerHour };
  },

  calculate({ uptime, coverage, coreUptime, sources }) {
    const fraction = (value) => Number.isFinite(value) && value >= 0 && value <= 1;
    if (![uptime, coverage, coreUptime].every(fraction) || !Array.isArray(sources) || !sources.length) {
      return { status: 'invalid-input' };
    }
    const phases = [
      ['unboosted', 1 - coverage],
      ['boosted', coverage * (1 - coreUptime)],
      ['core', coverage * coreUptime],
    ];
    let receivedPerHour = 0;
    let residuePerHour = 0;
    for (const source of sources) {
      if (!source || !Number.isSafeInteger(source.count) || source.count < 1 ||
          !['module', 'drone'].includes(source.kind)) return { status: 'invalid-input' };
      for (const [phase, share] of phases) {
        if (!share || !uptime) continue;
        // Fleet mining bursts do not modify mining drones.
        const cycle = source[source.kind === 'drone' ? 'unboosted' : phase];
        if (!cycle) return { status: 'missing-cycle', phase };
        const { seconds, received, residue } = cycle;
        if (!Number.isFinite(seconds) || seconds <= 0 ||
            ![received, residue].every((value) => Number.isFinite(value) && value >= 0)) {
          return { status: 'invalid-cycle', phase };
        }
        const cycles = 3600 * uptime * share * source.count / seconds;
        receivedPerHour += received * cycles;
        residuePerHour += residue * cycles;
      }
    }
    if (![receivedPerHour, residuePerHour].every(Number.isFinite)) return { status: 'invalid-input' };
    return { status: 'ok', receivedPerHour, residuePerHour };
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaExtraction;
