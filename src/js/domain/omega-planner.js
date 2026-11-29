// Canonical orchestration of the independently testable Omega domain modules.
// All rates come from fitting evaluation; all money from an identified quote snapshot.
const OmegaPlanner = (() => {
  const dependencies = () => typeof module !== 'undefined' && module.exports ? {
    fits: require('./omega-fit-cycles.js'), dogma: require('./omega-dogma.js'),
    extraction: require('./omega-extraction.js'), training: require('./omega-training.js'),
    qualification: require('./omega-qualification.js'), economy: require('./omega-economy.js'),
    simulate: require('./omega-simulation.js'), project: require('./omega-scaling.js'),
    catalog: require('./omega-catalog.js'),
  } : { fits: OmegaFitCycles, dogma: OmegaDogma, extraction: OmegaExtraction, training: OmegaTraining,
    qualification: OmegaQualification, economy: OmegaEconomy, simulate: simulateOmega, project: projectOmegaFleet, catalog: OmegaCatalog,
    materialEconomy: typeof MaterialEconomy === 'undefined' ? null : MaterialEconomy,
    pack: typeof freightPack === 'undefined' ? null : freightPack };
  const level = value => Number.isInteger(value) && value >= 0 && value <= 5;
  const amount = value => Number.isFinite(value) && value >= 0;
  const unavailable = (reason, extra = {}) => ({ status: 'unavailable', reason, ...extra });
  function profile(fit) {
    if (!fit || typeof fit.variant !== 'string' || typeof fit.profile !== 'string' || !/^All [0-5]$/.test(fit.profile)) return null;
    const defaultLevel = Number(fit.profile.slice(-1)), overrides = fit.skill_overrides ?? {};
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides) || !Object.values(overrides).every(level)) return null;
    return { defaultLevel, overrides: { ...overrides } };
  }
  // Canonical packing consumes actual whole-unit cargo, its transported volume,
  // and gross Sell collateral from the same quote snapshot.
  function freightForCargo(config, cargo, snapshot, deps) {
    if (config?.enabled === false) return deps.economy.freight({ enabled: false });
    if (config?.enabled !== true || !Array.isArray(cargo)) return unavailable('freight-input');
    const entries = [];
    for (const item of cargo) {
      if (item.quantity === 0) continue;
      const sell = config.collateralQuotes ? config.collateralQuotes[item.id]?.unitISK : snapshot?.quotes?.[item.id]?.sell?.unitISK;
      if (!amount(sell) || !Number.isFinite(item.unitVolume) || item.unitVolume <= 0) return unavailable('freight-collateral');
      entries.push({ n: item.name, q: item.quantity, u: item.unitVolume, c: sell });
    }
    return deps.economy.freight({ ...config, entries }, deps.pack);
  }
  function commercialCosts(c, gross, refineryISK, freightLegs, accounts, deps) {
    if (![c.salesTaxPct, c.brokerPct, c.relistPct].every(x => amount(x) && x <= 100) ||
        !amount(c.plexUnitISK) || !Number.isSafeInteger(c.plexPerAccount) || c.plexPerAccount <= 0)
      return unavailable('commercial-input');
    const reconciliation = deps.economy.reconcile({ proceedsISK: gross,
      salesTaxISK: gross * c.salesTaxPct / 100, brokerISK: gross * c.brokerPct / 100,
      relistISK: gross * c.relistPct / 100, refineryISK, freightLegs });
    if (reconciliation.status !== 'ok') return reconciliation;
    const omegaISK = accounts * c.plexPerAccount * c.plexUnitISK;
    if (!Number.isFinite(omegaISK)) return unavailable('omega-cost');
    return { ...reconciliation, netCommercialISK: reconciliation.netISK, omegaISK };
  }
  function prepare(group, deps) {
    const start = profile(group.fit);
    if (!start) return unavailable('profile');
    const milestones = [{ elapsedMinutes: 0, overrides: { ...start.overrides } }];
    let queue = null;
    if (group.training) {
      const { progress } = group.training;
      if (!progress || Object.entries(progress).some(([skill, data]) =>
        !data || !level(data.level) || data.level !== (start.overrides[skill] ?? start.defaultLevel))) return unavailable('training-profile');
      let starterTargets = group.training.starterTargets;
      if (starterTargets != null && !group.startFit) return unavailable('training-stage');
      if (group.startFit && starterTargets == null) {
        const base = deps.catalog?.variants?.[group.startFit.variant]?.requirements;
        if (!base) return unavailable('training-starter-targets');
        starterTargets = { ...base };
        for (const [skill, required] of Object.entries(deps.catalog.implants?.[group.startFit.implant]?.requirements || {}))
          starterTargets[skill] = Math.max(starterTargets[skill] || 0, required);
      }
      if (starterTargets != null && (!starterTargets || typeof starterTargets !== 'object' || Array.isArray(starterTargets)))
        return unavailable('training-starter-targets');
      // Train the starter's exact prerequisites before the target, instead of
      // merging overlapping skills to their maximum and delaying mining.
      const initialTarget = group.startFit && deps.fits.fleet({ ...group.fit, skill_overrides: start.overrides,
        miner_count: 1 }, deps.dogma, deps.extraction);
      if (starterTargets != null && initialTarget.status !== 'ok') {
        const starterQueue = deps.training.queue({ ...group.training, targets: starterTargets });
        if (starterQueue.status !== 'ok') return unavailable('training', { training: starterQueue, stage: 'starter' });
        const afterStarter = Object.fromEntries(Object.entries(progress).map(([skill, data]) => [skill, { ...data }]));
        for (const step of starterQueue.steps)
          afterStarter[step.skill] = { level: step.level, sp: Math.max(afterStarter[step.skill].sp, step.targetSP) };
        const targetQueue = deps.training.queue({ ...group.training, progress: afterStarter, referredSP: starterQueue.unusedReferredSP });
        if (targetQueue.status !== 'ok') return unavailable('training', { training: targetQueue, stage: 'target' });
        const offset = starterQueue.elapsedMinutes;
        queue = { status: 'ok', steps: [
          ...starterQueue.steps.map(step => ({ ...step, stage: 'starter' })),
          ...targetQueue.steps.map(step => ({ ...step, stage: 'target', elapsedMinutes: step.elapsedMinutes + offset })),
        ], milestones: [
          ...starterQueue.milestones.map(m => ({ ...m, stage: 'starter' })),
          ...targetQueue.milestones.map(m => ({ ...m, stage: 'target', elapsedMinutes: m.elapsedMinutes + offset })),
        ], elapsedMinutes: offset + targetQueue.elapsedMinutes,
        starterStageElapsedMinutes: offset, usedReferredSP: starterQueue.usedReferredSP + targetQueue.usedReferredSP,
        unusedReferredSP: targetQueue.unusedReferredSP };
      } else queue = deps.training.queue(group.training);
      if (queue.status !== 'ok') return unavailable('training', { training: queue });
      const overrides = { ...start.overrides };
      for (const step of queue.steps) {
        overrides[step.skill] = step.level;
        milestones.push({ elapsedMinutes: step.elapsedMinutes, overrides: { ...overrides } });
      }
    }
    return { status: 'ok', start, milestones, training: queue };
  }
  // Every production milestone uses miner and booster levels at that instant.
  // A training-only skill shortage is a zero-production phase, not an invented rate.
  function rates(group, prepared, booster, support, deps) {
    const times = [...new Set([...prepared.milestones, ...(support?.milestones || [])].map(m => m.elapsedMinutes))].sort((a, b) => a - b);
    const current = (prepared, time) => prepared.milestones.filter(m => m.elapsedMinutes <= time).at(-1).overrides;
    const milestones = [];
    let transition = null, targetActive = false;
    const supportFields = ['support', 'booster_profile', 'charges', 'mindlink', 'core_active', 'coverage', 'core_uptime'];
    const startFit = group.startFit;
    if (startFit != null) {
      const permitted = deps.catalog?.legacyProgression?.[group.fit.variant];
      if (typeof startFit.variant !== 'string' || startFit.variant === group.fit.variant ||
          !(Array.isArray(permitted) ? permitted.includes(startFit.variant) : permitted === startFit.variant))
        return unavailable('unsupported-progression');
      if (supportFields.some(key => startFit[key] != null) ||
          (startFit.profile != null && startFit.profile !== group.fit.profile) ||
          startFit.skill_overrides != null)
        return unavailable('starter-profile-fields');
      if (group.upgradeInvestmentISK != null && !amount(group.upgradeInvestmentISK))
        return unavailable('upgrade-investment');
    }
    const evaluateAt = (fit, elapsedMinutes) => {
      const row = { ...fit, profile: group.fit.profile, skill_overrides: current(prepared, elapsedMinutes), miner_count: 1 };
      if (booster) Object.assign(row, {
        support: booster.fit.variant, booster_profile: { defaultLevel: support.start.defaultLevel, overrides: current(support, elapsedMinutes) },
        mindlink: booster.fit.mindlink, charges: booster.fit.charges, core_active: booster.fit.core_active,
        coverage: booster.fit.coverage, core_uptime: booster.fit.core_uptime,
      });
      let result = deps.fits.fleet(row, deps.dogma, deps.extraction);
      // A pilot who has not trained the booster yet can only mine unboosted.
      if (result.status === 'booster-skill-required' && support?.training) {
        const solo = { ...row, support: null, booster_profile: null, mindlink: null, charges: null, core_active: false, coverage: 0, core_uptime: 0 };
        result = deps.fits.fleet(solo, deps.dogma, deps.extraction);
      }
      return result;
    };
    for (const elapsedMinutes of times) {
      // Support is derived only from the separate group; do not accept miner-level overrides.
      if (supportFields.some(key => group.fit[key] != null))
        return unavailable('miner-support-fields', { elapsedMinutes });
      let variant = group.fit.variant;
      let result = evaluateAt(group.fit, elapsedMinutes);
      if (result.status === 'ok' && !targetActive) {
        targetActive = true;
        // When qualified at time zero there is no starter purchase/switch:
        // the caller's initial investment must be the target fitting instead.
        if (startFit && elapsedMinutes > 0) transition = { elapsedMinutes,
          fromVariant: startFit.variant, toVariant: group.fit.variant,
          unitInvestmentISK: group.upgradeInvestmentISK ?? null };
      } else if (result.status === 'skill-required' && startFit && !targetActive) {
        variant = startFit.variant;
        result = evaluateAt({ ...startFit, uptime: startFit.uptime ?? group.fit.uptime }, elapsedMinutes);
      }
      if (result.status === 'skill-required' && prepared.training) {
        milestones.push({ elapsedMinutes, variant: null, rate: null, reason: result.status });
      } else if (result.status !== 'ok') return unavailable(result.status, { elapsedMinutes });
      else milestones.push({ elapsedMinutes, variant, rate: { receivedPerHour: result.receivedPerHour, residuePerHour: result.residuePerHour } });
    }
    return { status: 'ok', milestones, transition,
      initialVariant: startFit && milestones[0].variant !== group.fit.variant ? startFit.variant : group.fit.variant };
  }
  // Direct sale of whole material units, once per modeled period, carrying fractions
  // to the next period. Reprocessing and freight may be supplied via a route adapter.
  function directValuer(commercial, deps) {
    let remainderM3 = 0;
    return ({ period, received, residue, accounts }) => {
      const c = commercial;
      if (!c || typeof c.materialId !== 'string' || !Number.isFinite(c.unitM3) || c.unitM3 <= 0 ||
          ![c.salesTaxPct, c.brokerPct, c.relistPct].every(x => amount(x) && x <= 100) ||
          ![c.plexUnitISK, c.refineryISK].every(amount) || !Number.isSafeInteger(c.plexPerAccount) || c.plexPerAccount <= 0)
        return unavailable('commercial-input');
      const totalM3 = received + remainderM3;
      const quantity = Math.floor(totalM3 / c.unitM3);
      if (!Number.isSafeInteger(quantity) || quantity < 0) return unavailable('material-quantity');
      remainderM3 = totalM3 - quantity * c.unitM3;
      const quote = deps.economy.valueCargo({ lines: [{ id: c.materialId, quantity }], snapshot: c.snapshot, mode: c.mode, buyback: c.buyback });
      if (quote.status !== 'ok') return { ...quote, quantity, remainderM3 };
      const gross = quote.proceedsISK;
      const freightLegs = c.freight ? [freightForCargo(c.freight, [{ id: c.materialId, quantity,
        name: c.freight.materialName, unitVolume: c.freight.unitVolume }], c.snapshot, deps)] :
        typeof c.freightForLot === 'function' ? c.freightForLot({ quantity, quote, period }) : c.freightLegs;
      const reconciliation = commercialCosts(c, gross, c.refineryISK, freightLegs, accounts, deps);
      if (reconciliation.status !== 'ok') return reconciliation;
      return { ...reconciliation, quantity, remainderM3, quote, received, residue };
    };
  }
  function refinedValuer(c, deps) {
    let remainderM3 = 0;
    return ({ period, received, accounts }) => {
      const r = c.refinery;
      if (!deps.materialEconomy || !r || !r.ore || r.ore.d?.cat === 'gas' ||
          !Number.isFinite(c.unitM3) || c.unitM3 <= 0 || !r.productIds) return unavailable('refinery-input');
      const availableM3 = received + remainderM3;
      const quantity = Math.floor(availableM3 / c.unitM3);
      if (!Number.isSafeInteger(quantity) || quantity < 0) return unavailable('material-quantity');
      const recovery = deps.materialEconomy.recover(r.ore, quantity, r.yieldPercent);
      if (!recovery) return unavailable('refinery-input');
      // Reprocessing leaves incomplete batches in inventory, not monetized.
      remainderM3 = availableM3 - recovery.processed * c.unitM3;
      const products = [];
      const productIds = new Set();
      for (const [name, count] of Object.entries(recovery.output)) {
        if (!count) continue;
        const id = r.productIds[name];
        if (typeof id !== 'string' || !id || productIds.has(id)) return unavailable('refinery-product-id', { recovery });
        productIds.add(id);
        products.push({ id, name, quantity: count });
      }
      const quote = deps.economy.valueCargo({ lines: products.map(({ id, quantity }) => ({ id, quantity })),
        snapshot: c.snapshot, mode: c.mode, buyback: c.buyback });
      if (quote.status !== 'ok') return { ...quote, recovery, remainderM3 };
      const prices = Object.fromEntries(products.map(({ id, name }) => [name, quote.valued.find(line => line.id === id)?.unitISK]));
      // Fee basis is explicit and can be calculated per lot by the approved
      // appraisal adapter. It is not assumed to equal sale proceeds.
      const feeBaseISK = typeof r.feeBasisForLot === 'function' ? r.feeBasisForLot({ recovery, period, snapshot: c.snapshot }) : r.feeBaseISK;
      const refined = deps.economy.refine({ ore: r.ore, quantity, yieldPercent: r.yieldPercent,
        prices, feePercent: r.feePercent, feeBaseISK }, deps.materialEconomy);
      if (refined.status !== 'ok') return { ...refined, quote, remainderM3 };
      const freightLegs = r.freight ? [
        freightForCargo(r.freight.before, [{ id: c.materialId, name: r.freight.before?.materialName,
          quantity: refined.recovery.processed, unitVolume: r.freight.before?.unitVolume }], c.snapshot, deps),
        freightForCargo(r.freight.after, products.map(item => ({ ...item,
          unitVolume: r.freight.after?.productVolumes?.[item.name] })), c.snapshot, deps),
      ] : typeof r.freightForLot === 'function' ? r.freightForLot({ products, refined, quote, period }) : r.freightLegs;
      const valuation = commercialCosts(c, refined.proceedsISK, refined.refineryISK, freightLegs, accounts, deps);
      return { ...valuation, refined, quote, quantity, remainderM3 };
    };
  }
  function run(scenario, overrides = {}) {
    const deps = { ...dependencies(), ...overrides };
    if (!scenario || !Array.isArray(scenario.groups) || !Array.isArray(scenario.periods)) return unavailable('scenario');
    if (scenario.security != null && !['highsec','lowsec','nullsec','wormhole'].includes(scenario.security)) return unavailable('security');
    let groups = scenario.groups;
    let initialInvestmentISK = scenario.initialInvestmentISK;
    if (scenario.projection?.additions?.length) {
      const projection = deps.project(groups, scenario.projection.additions);
      if (!projection || !amount(initialInvestmentISK)) return unavailable('projection');
      // An already quoted fixed freight bill cannot be reused for a larger lot.
      if (!scenario.commercial?.freight && Array.isArray(scenario.commercial?.freightLegs) && scenario.commercial.freightLegs.some(leg => leg?.costISK > 0) &&
          typeof scenario.commercial.freightForLot !== 'function' && typeof scenario.valuePeriod !== 'function')
        return unavailable('projection-freight');
      const r = scenario.commercial?.refinery;
      if (r && ((!r.freight && Array.isArray(r.freightLegs) && r.freightLegs.some(leg => leg?.costISK > 0) &&
          typeof r.freightForLot !== 'function') || (r.feePercent > 0 && typeof r.feeBasisForLot !== 'function')))
        return unavailable('projection-refinery');
      groups = projection.groups.map(group => {
        if (!group.virtual || !group.referenceId) return group;
        const reference = scenario.groups.find(g => g.id === group.referenceId);
        const configuration = group.training === 'replicate' ? reference : scenario.projection.newProfiles?.[group.referenceId];
        if (!reference || !configuration || !amount(configuration.unitInvestmentISK)) return null;
        // The caller must supply a real starting profile and its training queue.
        if (group.training === 'new' && (!configuration.training || !configuration.fit ||
            configuration.fit.variant !== reference.fit.variant)) return null;
        initialInvestmentISK += configuration.unitInvestmentISK * group.count;
        return { ...reference, ...configuration, id: group.id, role: 'miner', count: group.count, virtual: true };
      });
      if (groups.some(g => !g)) return unavailable('projection-profile');
    }
    const ids = new Set();
    const prepared = new Map();
    let accounts = 0, booster = null;
    for (const group of groups) {
      if (!group || typeof group.id !== 'string' || !group.id || ids.has(group.id) ||
          !['miner', 'booster'].includes(group.role) || !Number.isSafeInteger(group.count) || group.count < 1) return unavailable('group');
      ids.add(group.id);
      accounts += group.count;
      if (group.role === 'booster') {
        if (booster || group.count !== 1) return unavailable('booster-count');
        if (scenario.security === 'highsec' && group.fit?.variant === 'rorqual-r2') return unavailable('support-security');
        booster = group;
      }
      const evidence = prepare(group, deps);
      if (evidence.status !== 'ok') return { ...evidence, groupId: group.id };
      prepared.set(group.id, evidence);
    }
    if (accounts > 100 || accounts <= (booster ? 1 : 0)) return unavailable('account-count');
    const simulationGroups = [];
    for (const group of groups) {
      const evidence = prepared.get(group.id);
      if (group.role === 'booster') {
        simulationGroups.push({ ...group, training: evidence.training });
        continue;
      }
      const result = rates(group, evidence, booster, booster && prepared.get(booster.id), deps);
      if (result.status !== 'ok') return { ...result, groupId: group.id };
      simulationGroups.push({ ...group, milestones: result.milestones, training: evidence.training,
        transition: result.transition, initialVariant: result.initialVariant });
    }
    const valuePeriod = typeof scenario.valuePeriod === 'function' ? scenario.valuePeriod : directValuer(scenario.commercial, deps);
    const simulation = deps.simulate({ groups: simulationGroups, periods: scenario.periods, initialInvestmentISK }, {
      qualification: deps.qualification, economy: deps.economy, valuePeriod,
    });
    const result = { ...simulation, groups: simulationGroups, accounts, initialInvestmentISK };
    if (scenario.commercial?.refinery) {
      const refined = deps.simulate({ groups: simulationGroups, periods: scenario.periods, initialInvestmentISK }, {
        qualification: deps.qualification, economy: deps.economy, valuePeriod: refinedValuer(scenario.commercial, deps),
      });
      result.alternatives = { refined };
      if (simulation.status === 'ok' && refined.status === 'ok' && typeof scenario.valuePeriod !== 'function') {
        const differenceISK = refined.timeline.balanceISK - simulation.timeline.balanceISK;
        if (Number.isFinite(differenceISK)) result.routeComparison = { status: 'ok', differenceISK,
          best: differenceISK === 0 ? 'tie' : differenceISK > 0 ? 'refined' : 'direct' };
      }
      result.routeComparison ??= { status: 'unavailable', reason: 'incomparable-routes' };
    }
    return result;
  }
  return Object.freeze({ run });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = OmegaPlanner;
