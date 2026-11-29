// One group's paid-period extraction, based on explicit chronological windows.
// Each milestone replaces the previous rate starting at its elapsed minute.
const OmegaQualification = Object.freeze({
  production({ period, windows, milestones } = {}) {
    const minute = (value) => Number.isFinite(value) && value >= 0;
    const interval = (value) => value && minute(value.startMinute) &&
      minute(value.endMinute) && value.endMinute > value.startMinute;
    if (!interval(period) || !Array.isArray(windows) || !Array.isArray(milestones)) {
      return { status: 'invalid-input' };
    }
    let lastWindowEnd = 0;
    for (const window of windows) {
      if (!interval(window) || window.startMinute < lastWindowEnd) return { status: 'invalid-schedule' };
      lastWindowEnd = window.endMinute;
    }
    let lastMilestone = 0;
    for (const milestone of milestones) {
      if (!milestone || !minute(milestone.elapsedMinutes) || milestone.elapsedMinutes < lastMilestone ||
          (milestone.rate !== null && (!milestone.rate ||
            !minute(milestone.rate.receivedPerHour) || !minute(milestone.rate.residuePerHour)))) {
        return { status: 'invalid-milestones' };
      }
      lastMilestone = milestone.elapsedMinutes;
    }

    const segments = [];
    let scheduledMinutes = 0;
    let productiveMinutes = 0;
    let received = 0;
    let residue = 0;
    let next = 0;
    let rate = null;
    for (const window of windows) {
      let start = Math.max(window.startMinute, period.startMinute);
      const end = Math.min(window.endMinute, period.endMinute);
      if (end <= start) continue;
      scheduledMinutes += end - start;
      while (start < end) {
        while (next < milestones.length && milestones[next].elapsedMinutes <= start) {
          rate = milestones[next++].rate;
        }
        const stop = Math.min(end, milestones[next]?.elapsedMinutes ?? end);
        if (rate !== null) {
          const duration = stop - start;
          const hours = duration / 60;
          const segmentReceived = rate.receivedPerHour * hours;
          const segmentResidue = rate.residuePerHour * hours;
          productiveMinutes += duration;
          received += segmentReceived;
          residue += segmentResidue;
          segments.push({ startMinute: start, endMinute: stop, received: segmentReceived, residue: segmentResidue });
        }
        start = stop;
      }
    }
    if (![received, residue].every(Number.isFinite)) return { status: 'invalid-result' };
    return {
      status: 'ok', scheduledMinutes, productiveMinutes,
      unqualifiedMinutes: scheduledMinutes - productiveMinutes, received, residue, segments,
    };
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaQualification;
