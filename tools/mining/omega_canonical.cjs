// Hash-only projection. Raw evidence and numerical comparisons retain full precision.
const fs = require('node:fs');
const crypto = require('node:crypto');
function canonical(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite evidence');
    if (Number.isInteger(value)) return String(value);
    const rounded = value.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
    return rounded === '-0' ? '0' : rounded;
  }
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  }
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  throw new Error('Unsupported evidence value');
}
module.exports = { canonical };
if (require.main === module) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error('Usage: node omega_canonical.cjs input.json output.json');
  const normalized = canonical(JSON.parse(fs.readFileSync(input, 'utf8')));
  fs.writeFileSync(output, normalized);
  console.log(crypto.createHash('sha256').update(normalized).digest('hex'));
}
