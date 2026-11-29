// Omega queue math for one skill, retaining partial SP and elapsed precision.
const OmegaTraining = Object.freeze({
  queue({ catalog, targets, progress, attributes, referredSP = 0 }) {
    if (!catalog || !targets || !progress || !attributes ||
        !Number.isSafeInteger(referredSP) || referredSP < 0 || referredSP > 1000000) {
      return { status: 'invalid-input' };
    }
    const steps = [];
    const completed = new Map();
    const reachedAt = new Map();
    const visiting = new Set();
    let elapsedMinutes = 0;
    let unusedReferredSP = referredSP;
    function train(skill, target) {
      const meta = catalog[skill];
      if (!meta || !Array.isArray(meta.requirements) || visiting.has(skill) ||
          OmegaTraining.threshold(meta.rank, target) === null) return false;
      const current = completed.get(skill) ?? progress[skill]?.level;
      const sp = progress[skill]?.sp;
      const initialLevel=progress[skill]?.level;
      if (OmegaTraining.threshold(meta.rank, current) === null || !Number.isSafeInteger(sp) ||
          sp < OmegaTraining.threshold(meta.rank, initialLevel) ||
          (initialLevel<5&&sp>=OmegaTraining.threshold(meta.rank,initialLevel+1)) ||
          (initialLevel===5&&sp!==OmegaTraining.threshold(meta.rank,5))) return false;
      if (current >= target) return true;
      visiting.add(skill);
      for (const [dependency, level] of meta.requirements) {
        if (!train(dependency, level)) return false;
      }
      visiting.delete(skill);
      let currentSP = Math.max(sp, OmegaTraining.threshold(meta.rank, current));
      for (let level = current + 1; level <= target; level++) {
        const result = OmegaTraining.time({
          rank: meta.rank, level, currentSP,
          primary: attributes[meta.primary], secondary: attributes[meta.secondary],
        });
        if (!result) return false;
        const appliedSP = Math.min(unusedReferredSP, result.remainingSP);
        unusedReferredSP -= appliedSP;
        const trainedSP = result.remainingSP - appliedSP;
        const minutes = trainedSP / (attributes[meta.primary] + attributes[meta.secondary] / 2);
        elapsedMinutes += minutes;
        steps.push({ skill, level, ...result, appliedSP, trainedSP, minutes, elapsedMinutes });
        if (!reachedAt.has(skill)) reachedAt.set(skill, new Map());
        reachedAt.get(skill).set(level, elapsedMinutes);
        currentSP = Math.max(currentSP, result.targetSP);
      }
      completed.set(skill, target);
      return true;
    }
    const milestones = [];
    for (const [skill, level] of Object.entries(targets)) {
      if (!train(skill, level)) return { status: 'unresolved-skill', skill };
      milestones.push({ skill, level, elapsedMinutes: reachedAt.get(skill)?.get(level) ?? 0 });
    }
    return { status: 'ok', steps, milestones, elapsedMinutes,
      usedReferredSP: referredSP - unusedReferredSP, unusedReferredSP };
  },

  threshold(rank, level) {
    if (!Number.isSafeInteger(rank) || rank < 1 || !Number.isInteger(level) || level < 0 || level > 5) return null;
    return level === 0 ? 0 : Math.ceil(250 * rank * 2 ** (2.5 * (level - 1)));
  },
  time({ rank, level, currentSP, primary, secondary }) {
    const targetSP = OmegaTraining.threshold(rank, level);
    if (targetSP === null || !Number.isSafeInteger(currentSP) || currentSP < 0 ||
        ![primary, secondary].every((value) => Number.isFinite(value) && value > 0)) return null;
    const remainingSP = Math.max(0, targetSP - currentSP);
    return { targetSP, remainingSP, minutes: remainingSP / (primary + secondary / 2) };
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaTraining;
