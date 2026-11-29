// Product-domain path for gas/ice and historically documented Moon Ore loadouts.
// Attributes come from SDE; independent EOS evidence only gates catalog admissibility.
const OmegaFitCycles = Object.freeze({
  eligibility(requirements, defaultLevel, overrides = {}) {
    if (!Array.isArray(requirements) || !Number.isInteger(defaultLevel) || defaultLevel < 0 || defaultLevel > 5) return null;
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides) ||
        !Object.values(overrides).every(level => Number.isInteger(level) && level >= 0 && level <= 5)) return null;
    return requirements.every(({ name, level }) => (overrides[name] ?? defaultLevel) >= level);
  },
  evaluate(row, dogma, extraction, catalog = typeof module !== 'undefined' && module.exports ? require('./omega-catalog.js') : OmegaCatalog) {
    if (!row || typeof row.variant !== 'string' || typeof row.profile !== 'string') return { status: 'invalid-input' };
    if (!row.support && (row.core_active || row.mindlink || row.booster_profile)) return { status: 'invalid-support' };
    const ice = row.variant.startsWith('ice-');
    const moon = row.variant.startsWith('moon-');
    if (!ice && !moon && !row.variant.startsWith('gas-')) return { status: 'NOT_APPLICABLE' };
    const level = Number(row.profile.split(' ')[1]);
    const levels = { Mining: level, Astrogeology: level, 'Gas Cloud Harvesting': level, 'Mining Barge': level, Exhumers: level,
      ...row.skill_overrides };
    const base = catalog.variants[row.variant];
    if (!base || catalog.build !== 3724492 || !Number.isInteger(level) || level < 0 || level > 5) return { status: 'unsupported-fit' };
    const requirements = Object.entries(base.requirements).map(([name, level]) => ({ name, level }));
    const implant = row.implant ? catalog.implants[row.implant] : null;
    if (row.implant && (!implant || (implant.family ?? (row.implant.includes('Yeti') ? 'ice' : 'gas')) !== (moon ? 'moon' : ice ? 'ice' : 'gas'))) return { status: 'unsupported-implant' };
    if (implant) requirements.push(...Object.entries(implant.requirements).map(([name, level]) => ({ name, level })));
    if (!OmegaFitCycles.eligibility(requirements, level, row.skill_overrides)) return { status: 'skill-required' };
    // Hull 22544 SDE effects 8229/8301/8300: -3% per hull skill, -30% role.
    const initial = dogma.harvestCycle({
      module: { family: moon ? 'strip-miner' : ice ? 'ice-harvester' : 'gas-cloud-harvester',
        requirements: moon ? [['Mining', 1], ['Astrogeology', 1]] : ice ? [['Ice Harvesting', 1]] : [['Mining', 4], ['Gas Cloud Harvesting', row.variant === 'gas-tech-ii' ? 5 : 1]],
        attributes: { duration: base.duration, miningAmount: base.amount, miningWasteProbability: base.waste,
          miningWastedVolumeMultiplier: base.wasteMultiplier, miningCritChance: base.crit, miningCritBonusYield: base.critBonus } },
      skills: catalog.skillEffects,
      levels: { 'Ice Harvesting': level, 'Mining Precision': level, 'Mining Exploitation': level, ...levels },
    });
    if (initial.status !== 'ok') {
      return initial;
    }
    const effects = [
      { attribute: 'duration', multiplier: 1 + base.hull[0] / 100 },
      { attribute: 'duration', multiplier: 1 + base.hull[1] * levels['Mining Barge'] / 100 },
      { attribute: 'duration', multiplier: 1 + base.hull[2] * levels.Exhumers / 100 },
    ];
    let wasteEffects = [];
    if (ice || moon) {
      if (moon) {
        effects.push({ attribute: 'amount', multiplier: (1 + base.hullAmount[0] / 100) *
          (1 + base.hullAmount[1] * levels['Mining Barge'] / 100) *
          (1 + base.hullAmount[2] * levels.Exhumers / 100) * (1 + base.upgrade) ** base.upgradeCount });
      } else effects.push({ attribute: 'duration', multiplier: (1 - base.upgrade) ** base.upgradeCount * base.rig });
      effects.push({ attribute: 'criticalChance', multiplier: 1 + base.chip });
      effects.push({ attribute: 'criticalExtra', multiplier: 1 + base.chipExtra });
      wasteEffects.push(base.chipWaste);
    }
    // SDE 3724492: burst strength 1.25, Mining Director V +50%,
    // hull per-level 2/3/5%, core II +7.5/15/40%, mindlink +25%.
    // Loaded optimization/efficiency charges each reduce duration/residue by 15% × strength.
    if (row.support) {
      const support = catalog.support[row.support];
      if (!support) {
        return { status: 'NOT_RUN', reason: 'Unknown boost hull' };
      }
      const { hull, core } = support;
      if (!row.booster_profile) return { status: 'missing-booster-profile' };
      const { defaultLevel, overrides = {} } = row.booster_profile;
      const supportRequirements = Object.entries(support.requirements).map(([name, level]) => ({ name, level }));
      const bonus = catalog.bonus;
      const mindlink = row.mindlink ? catalog.mindlinks[row.mindlink] : null;
      if (row.mindlink && !mindlink) return { status: 'unsupported-mindlink' };
      if (mindlink) supportRequirements.push(...Object.entries(mindlink.requirements).map(([name, level]) => ({ name, level })));
      if (!OmegaFitCycles.eligibility(supportRequirements, defaultLevel, overrides)) return { status: 'booster-skill-required' };
      if (!Array.isArray(row.charges) || row.charges.length !== 3 ||
          new Set(row.charges).size !== 3 || !row.charges.includes('Mining Laser Optimization Charge') ||
          !row.charges.includes('Mining Laser Efficiency Charge') ||
          !row.charges.some(charge => ['Mining Laser Field Enhancement Charge', 'Mining Equipment Preservation Charge'].includes(charge)))
        return { status: 'unsupported-charges' };
      const directorLevel = overrides['Mining Director'] ?? defaultLevel;
      const hullLevel = overrides[support.skill] ?? defaultLevel;
      const strength = bonus.burst * (1 + bonus.director * directorLevel / 100) * (1 + hull * hullLevel / 100) *
        (row.core_active ? 1 + core / 100 : 1) * (mindlink ? 1 + mindlink.bonus / 100 : 1);
      effects.push({ attribute: 'duration', multiplier: 1 + bonus.optimization * strength / 100 });
      wasteEffects.push(-bonus.efficiency * strength / 100);
      if (ice || moon) effects.push({ attribute: 'criticalChance', multiplier: 1 + bonus.critical * strength / 100 });
    }
    // SDE/Pyfa stacking penalty order for residue reduction.
    wasteEffects.sort((a, b) => b - a);
    effects.push({ attribute: 'residue', multiplier: wasteEffects.reduce((total, bonus, index) =>
      total * (1 - bonus * Math.exp(-((index / 2.67) ** 2))), 1) });
    if (implant) effects.push(moon ? { attribute: 'amount', multiplier: implant.amount } : { attribute: 'duration', multiplier: implant.duration });
    const cycle = dogma.applyEffects(initial.cycle, effects);
    const expected = extraction.expectedCycle(cycle);
  
    if (!expected) return { status: 'invalid-cycle' };
    return { status: 'ok', cycle, expected };
  },
  drone(name, extraction, profile, catalog = typeof module !== 'undefined' && module.exports ? require('./omega-catalog.js') : OmegaCatalog) {
    const base=catalog.drones?.[name];
    if(!base||!profile)return null;
    const {defaultLevel,overrides={}}=profile;
    const requirements=Object.entries(base.requirements).map(([name,level])=>({name,level}));
    if(!OmegaFitCycles.eligibility(requirements,defaultLevel,overrides))return null;
    if(base.family==='moon'){
      const op=overrides['Mining Drone Operation']??defaultLevel;
      const interfacing=overrides['Drone Interfacing']??defaultLevel;
      const spec=overrides['Mining Drone Specialization']??defaultLevel;
      const amount=base.amount*(1+base.operationBonus*op/100)*(1+base.interfacingBonus*interfacing/100)*(1+base.specializationBonus*spec/100);
      return extraction.expectedCycle({seconds:base.duration/1000,criticalChance:0,
        normal:{received:amount,residue:amount*base.waste/100*base.wasteMultiplier}});
    }
    const op=overrides['Ice Harvesting Drone Operation']??defaultLevel;
    const spec=overrides['Ice Harvesting Drone Specialization']??defaultLevel;
    return extraction.expectedCycle({seconds:base.duration/1000*(1+base.operationBonus*op/100)*(1+base.specializationBonus*spec/100),
      criticalChance:0,normal:{received:base.amount,residue:base.amount*base.waste/100*base.wasteMultiplier}});
  },
  // Fleet entry point consumes the same resolved cycles as the per-module view.
  fleet(row, dogma, extraction, catalog=typeof module!=='undefined'&&module.exports?require('./omega-catalog.js'):OmegaCatalog) {
    const prediction = OmegaFitCycles.evaluate(row, dogma, extraction,catalog);
    if (prediction.status !== 'ok') return prediction;
    const base=catalog.variants[row.variant];
    const sources = [{ kind: 'module', count: base.harvesterCount, unboosted: prediction.cycle }];
    if (row.deploy) {
      const drone = OmegaFitCycles.drone(base.droneName, extraction,{defaultLevel:Number(row.profile.split(' ')[1]),overrides:row.skill_overrides||{}},catalog);
      if (!drone) return { status: 'unsupported-drone' };
      const count = base.droneCount ? Math.min(base.droneCount,base.droneBandwidthLimit,row.skill_overrides?.Drones??Number(row.profile.split(' ')[1])) : 1;
      if(!Number.isInteger(count)||count<1)return {status:'unsupported-drone'};
      const amountFactor=base.droneAmountFactor??1;
      sources.push({ kind: 'drone', count, unboosted: {
        seconds: drone.seconds * (base.droneCycleFactor ?? 1), criticalChance: 0,
        normal: { received: drone.received * amountFactor, residue: drone.residue * amountFactor },
      } });
    }
    // Resolve each phase through the same evaluator, not a second formula.
    const groups = [{ id: 'miner', role: 'miner', count: row.miner_count ?? 1 }];
    if (row.support) groups.push({ id: 'booster', role: 'booster', count: 1 });
    if (row.support) {
      const solo = OmegaFitCycles.evaluate({ ...row, support: null, core_active: false, mindlink: null,
        booster_profile: null, charges: null }, dogma, extraction,catalog);
      const boosted = OmegaFitCycles.evaluate({ ...row, core_active: false }, dogma, extraction,catalog);
      const core = OmegaFitCycles.evaluate({ ...row, core_active: true }, dogma, extraction,catalog);
      for (const phase of [solo, boosted, core]) if (phase.status !== 'ok') return phase;
      sources[0].unboosted = solo.cycle;
      sources[0].boosted = boosted.cycle;
      sources[0].core = core.cycle;
    }
    if (!row.support && ((row.coverage ?? 0) !== 0 || (row.core_uptime ?? 0) !== 0))
      return { status: 'invalid-support' };
    return extraction.fleet({ groups, uptime: row.uptime ?? 1, coverage: row.coverage ?? (row.support ? 1 : 0),
      coreUptime: row.core_uptime ?? (row.core_active ? 1 : 0) }, () => ({ status: 'ok', sources }));
  },
});
if (typeof module !== 'undefined' && module.exports) module.exports = OmegaFitCycles;
