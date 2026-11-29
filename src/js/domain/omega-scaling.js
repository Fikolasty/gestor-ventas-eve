// A projection adds anonymous miners referencing existing fitting and pilot profiles.
function projectOmegaFleet(groups, additions) {
  if (!Array.isArray(groups) || !groups.length || !Array.isArray(additions)) return null;
  const miners = new Map();
  const ids = new Set();
  let total = 0;
  let boosters = 0;
  for (const group of groups) {
    if (!group || typeof group.id !== 'string' || !group.id || ids.has(group.id) ||
        !Number.isSafeInteger(group.count) || group.count < 1 ||
        !['miner', 'booster'].includes(group.role)) return null;
    ids.add(group.id);
    total += group.count;
    if (group.role === 'miner') miners.set(group.id, group);
    else boosters += group.count;
  }
  if (!miners.size || boosters > 1 || total > 100) return null;
  const baseAccounts = total;
  const projected = structuredClone(groups);
  const modesByReference = new Map();
  for (const addition of additions) {
    if (!addition || !Number.isSafeInteger(addition.count) || addition.count < 1 ||
        !['replicate', 'new'].includes(addition.training) ||
        !miners.has(addition.referenceId)) return null;
    const modes = modesByReference.get(addition.referenceId) ?? new Set();
    if (modes.has(addition.training)) return null;
    total += addition.count;
    if (total > 100) return null;
    modes.add(addition.training);
    modesByReference.set(addition.referenceId, modes);
    const reference = miners.get(addition.referenceId);
    let id = `projection:${reference.id}`;
    while (ids.has(id)) id += ':';
    ids.add(id);
    projected.push({
      id, role: 'miner', count: addition.count, fittingId: reference.fittingId,
      referenceId: reference.id, training: addition.training, virtual: true,
    });
  }
  return { groups: projected, baseAccounts, accounts: total, additionalAccounts: total - baseAccounts };
}

if (typeof module !== 'undefined' && module.exports) module.exports = projectOmegaFleet;
