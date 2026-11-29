// Version 1 input records. Construct each record from a field allowlist.
const omegaId = (value) => typeof value === 'string' && /^[A-Za-z0-9:_-]{1,80}$/.test(value);
const omegaName = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 120;
const OmegaRecords = Object.freeze({
  profiles(record) {
    if (!record || !omegaId(record.id) || !omegaName(record.name) ||
        !['manual', 'esi'].includes(record.source) || !record.skills ||
        Array.isArray(record.skills) || typeof record.skills !== 'object') return null;
    const entries = Object.entries(record.skills);
    if (!entries.every(([id, level]) => /^\d+$/.test(id) && Number.isInteger(level) && level >= 0 && level <= 5)) return null;
    const clean={ id: record.id, name: record.name.trim(), source: record.source, skills: Object.fromEntries(entries) };
    if(Object.hasOwn(record,'points')){
      if(!record.points||typeof record.points!=='object'||Array.isArray(record.points)||
        !Object.entries(record.points).every(([id,sp])=>/^\d+$/.test(id)&&Number.isSafeInteger(sp)&&sp>=0&&Object.hasOwn(clean.skills,id)))return null;
      clean.points={...record.points};
    }
    if(Object.hasOwn(record,'attributes')){
      if(!record.attributes||typeof record.attributes!=='object'||Array.isArray(record.attributes)||
        !Object.entries(record.attributes).every(([key,value])=>['memory','intelligence','perception','willpower','charisma'].includes(key)&&Number.isFinite(value)&&value>0&&value<=50))return null;
      clean.attributes={...record.attributes};
    }
    if(Object.hasOwn(record,'observedAt')){
      if(typeof record.observedAt!=='string'||!Number.isFinite(Date.parse(record.observedAt)))return null;clean.observedAt=record.observedAt;
    }
    if(Object.hasOwn(record,'characterId')){
      if(record.source!=='esi'||!Number.isSafeInteger(record.characterId)||record.characterId<=0)return null;clean.characterId=record.characterId;
    }
    return clean;
  },
  fittings(record) {
    if (!record || !omegaId(record.id) || !omegaName(record.name) ||
        !Number.isSafeInteger(record.hullId) || record.hullId <= 0 ||
        typeof record.eft !== 'string' || !record.eft.trim() || record.eft.length > 50000) return null;
    return { id: record.id, name: record.name.trim(), hullId: record.hullId, eft: record.eft };
  },
  scenarios(record) {
    if (!record || !omegaId(record.id) || !omegaName(record.name) || !Array.isArray(record.groups) ||
        !Number.isSafeInteger(record.materialId) || record.materialId <= 0) return null;
    const ids = new Set();
    let accounts = 0, boosters = 0;
    const groups = [];
    for (const group of record.groups) {
      if (!group || ![group.id, group.profileId, group.fittingId].every(omegaId) ||
          ids.has(group.id) || !['miner', 'booster'].includes(group.role) ||
          !Number.isSafeInteger(group.count) || group.count <= 0) return null;
      ids.add(group.id);
      accounts += group.count;
      if (group.role === 'booster') boosters += group.count;
      const { id, profileId, fittingId, role, count } = group;
      groups.push({ id, profileId, fittingId, role, count });
    }
    if (accounts > 100 || boosters > 1 || accounts <= boosters) return null;
    return { id: record.id, name: record.name.trim(), materialId: record.materialId, groups };
  },
  references({ profiles, fittings, scenarios }) {
    const pilots = new Set(profiles.map(({ id }) => id));
    const fits = new Set(fittings.map(({ id }) => id));
    return scenarios.every(({ groups }) => groups.every(({ profileId, fittingId }) =>
      pilots.has(profileId) && fits.has(fittingId)));
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaRecords;
