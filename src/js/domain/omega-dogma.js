// Reads named Dogma attributes, normalized from SDE attribute IDs by the catalog.
// Base cycle evaluator for a single unboosted strip miner or harvester. Other effects
// require their own verified mappings before they can be admitted here.
const OmegaDogma = Object.freeze({
  source({ kind, count, cycle, fittingEffects, burstEffects, coreBurstEffects, travelSeconds = 0 }) {
    if (!['module', 'drone'].includes(kind) || !Number.isSafeInteger(count) || count < 1) return null;
    const unboosted = OmegaDogma.applyEffects(cycle, fittingEffects, travelSeconds);
    if (!unboosted) return null;
    if (kind === 'drone') return { kind, count, unboosted };
    const withBurst = (effects) => Array.isArray(effects)
      ? OmegaDogma.applyEffects(cycle, [...fittingEffects, ...effects], travelSeconds) : null;
    return { kind, count, unboosted, boosted: withBurst(burstEffects), core: withBurst(coreBurstEffects) };
  },

  // The catalog selects applicable effects and resolves stacking before this step.
  // Each multiplier applies to one outcome attribute. Travel is not boostable.
  applyEffects(cycle, effects, travelSeconds = 0) {
    if (!cycle || !Array.isArray(effects) || !Number.isFinite(travelSeconds) || travelSeconds < 0) return null;
    const factors = { duration: 1, amount: 1, residue: 1, criticalChance: 1, criticalExtra: 1 };
    for (const effect of effects) {
      if (!effect || !Object.hasOwn(factors, effect.attribute) ||
          !Number.isFinite(effect.multiplier) || effect.multiplier < 0) return null;
      factors[effect.attribute] *= effect.multiplier;
    }
    if (!cycle.normal || !cycle.critical) return null;
    const normal = {
      received: cycle.normal.received * factors.amount,
      residue: cycle.normal.residue * factors.amount * factors.residue,
    };
    const critical = {
      received: normal.received + (cycle.critical.received - cycle.normal.received) *
        factors.amount * factors.criticalExtra,
      residue: cycle.critical.residue * factors.amount * factors.residue,
    };
    const miningSeconds = cycle.seconds * factors.duration;
    if (!Number.isFinite(miningSeconds) || miningSeconds <= 0) return null;
    const result = {
      seconds: miningSeconds + travelSeconds,
      criticalChance: cycle.criticalChance * factors.criticalChance,
      normal, critical,
    };
    return Object.values(factors).every(Number.isFinite) &&
      Object.values(normal).concat(Object.values(critical), result.seconds, result.criticalChance)
        .every((value) => Number.isFinite(value) && value >= 0) &&
      result.seconds > 0 && result.criticalChance <= 1 ? result : null;
  },

  stripCycle({ module, skills, levels }) {
    if (module?.family !== 'strip-miner') return { status: 'unsupported-module' };
    return OmegaDogma.harvestCycle({ module, skills, levels });
  },

  harvestCycle({ module, skills, levels }) {
    if (!module || !skills || !levels ||
        !['strip-miner', 'ice-harvester', 'gas-cloud-harvester'].includes(module.family) ||
        !Array.isArray(module.requirements)) return { status: 'unsupported-module' };
    const required = new Map(module.requirements);
    for (const [skill, minimum] of required) {
      const level = levels[skill];
      if (!Number.isInteger(minimum) || minimum < 1 || minimum > 5) {
        return { status: 'invalid-dogma' };
      }
      if (level === undefined) return { status: 'unknown-skill-level', skill };
      if (!Number.isInteger(level) || level < 0 || level > 5) return { status: 'invalid-skill-level', skill };
      if (level < minimum) return { status: 'skill-required', skill, minimum };
    }
    const attrs = module.attributes || {};
    const factor = (skill, attr) => {
      const level = levels[skill], bonus = skills[skill]?.[attr];
      return Number.isInteger(level) && level >= 0 && level <= 5 && Number.isFinite(bonus)
        ? 1 + bonus * level / 100 : NaN;
    };
    const strip = module.family === 'strip-miner';
    const gas = module.family === 'gas-cloud-harvester';
    const ice = module.family === 'ice-harvester';
    const amount = strip ? attrs.miningAmount * factor('Mining', 'miningAmountBonus') *
      factor('Astrogeology', 'miningAmountBonus') : attrs.miningAmount;
    const chance = gas ? 0 : attrs.miningCritChance * factor('Mining Precision', 'miningCritChanceBonus');
    const extra = gas ? 0 : attrs.miningCritBonusYield * factor('Mining Exploitation', 'miningCritBonusYieldBonus');
    const duration = ice ? attrs.duration * factor('Ice Harvesting', 'iceHarvestCycleBonus') : attrs.duration;
    // Pyfa gets resource drain from ordinary yield and then adds the expected
    // critical bonus to collected yield. The waste probability is a percent.
    const wasteProbability = attrs.miningWasteProbability;
    const wasteMultiplier = attrs.miningWastedVolumeMultiplier;
    if (!Number.isFinite(wasteProbability) || !Number.isFinite(wasteMultiplier) ||
        wasteMultiplier < 0) return { status: 'invalid-dogma' };
    const residue = amount * Math.max(0, Math.min(100, wasteProbability)) / 100 * wasteMultiplier;
    if (![amount, chance, extra, residue].every((x) => Number.isFinite(x) && x >= 0) ||
        chance > 1 || !Number.isFinite(duration) || duration <= 0) return { status: 'invalid-dogma' };
    return { status: 'ok', cycle: {
      seconds: duration / 1000,
      criticalChance: chance,
      normal: { received: amount, residue },
      critical: { received: amount * (1 + extra), residue },
    } };
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaDogma;
