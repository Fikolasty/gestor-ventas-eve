// Keep library persistence isolated from application settings and credentials.
const OmegaLibrary = Object.freeze({
  merge(current, incomingRaw, validators) {
    let currentRaw;
    try { currentRaw = JSON.stringify(current); } catch { return { status: 'invalid-library' }; }
    const base = OmegaLibrary.read(currentRaw, validators);
    if (base.status !== 'ok') return base;
    const incoming = OmegaLibrary.read(incomingRaw, validators);
    if (incoming.status !== 'ok') return incoming;
    const merged = { version: 1 };
    const collisions = [];
    for (const key of ['profiles', 'fittings', 'scenarios']) {
      const ids = new Set(base.library[key].map(({ id }) => id));
      for (const { id } of incoming.library[key]) {
        if (ids.has(id)) collisions.push({ key, id });
      }
      merged[key] = [...base.library[key], ...incoming.library[key]];
    }
    return collisions.length ? { status: 'collision', collisions }
      : OmegaLibrary.read(JSON.stringify(merged), validators);
  },

  save(storage, key, draft, validators) {
    let raw;
    try { raw = JSON.stringify(draft); } catch { return { status: 'invalid-library' }; }
    const checked = OmegaLibrary.read(raw, validators);
    if (checked.status !== 'ok') return checked;
    try {
      storage.setItem(key, JSON.stringify(checked.library));
    } catch {
      return { status: 'write-failed' };
    }
    return checked;
  },

  load(storage, key, validators) {
    let raw;
    try { raw = storage.getItem(key); } catch { return { status: 'read-failed' }; }
    return raw === null ? { status: 'empty' } : OmegaLibrary.read(raw, validators);
  },

  read(raw, validators) {
    if (typeof raw !== 'string' || raw.length > 1000000) return { status: 'invalid-size' };
    let decoded;
    try { decoded = JSON.parse(raw); } catch { return { status: 'invalid-json' }; }
    if (decoded?.version !== 1) return { status: 'unsupported-version' };
    const library = { version: 1 };
    for (const key of ['profiles', 'fittings', 'scenarios']) {
      const convert = validators?.[key];
      if (!Array.isArray(decoded[key]) || typeof convert !== 'function') return { status: 'invalid-library', key };
      const ids = new Set();
      library[key] = [];
      for (const record of decoded[key]) {
        let clean;
        try { clean = convert(record); } catch { return { status: 'invalid-record', key }; }
        if (!clean || typeof clean.id !== 'string' || !clean.id || ids.has(clean.id)) {
          return { status: 'invalid-record', key };
        }
        ids.add(clean.id);
        library[key].push(clean);
      }
    }
    try {
      if (typeof validators.references === 'function' && validators.references(library)) {
        return { status: 'ok', library };
      }
    } catch {
      return { status: 'invalid-references' };
    }
    return { status: 'invalid-references' };
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaLibrary;
