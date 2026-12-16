// Normalisation and reconciliation of a single answer against what is
// currently applicable (resolved options, visible grid fields, exclusive
// options). Pure; returns undefined when the answer must be dropped.

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasCode = (options, code) => options.some((o) => o.code === code);

function normalizeNumber(value) {
  if (value === '' || value === null || value === undefined) return undefined;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function normalizeChoice(value, options) {
  return hasCode(options, value) ? value : undefined;
}

/** Exclusive rule: if an exclusive code is the most recent pick it wins, otherwise it is removed. */
function applyExclusive(values, exclusive = []) {
  const present = exclusive.filter((code) => values.includes(code));
  if (present.length === 0 || values.length === 1) return values;
  const last = values[values.length - 1];
  if (present.includes(last)) return [last];
  return values.filter((v) => !exclusive.includes(v));
}

function normalizeGrid(value, fields) {
  if (!isPlainObject(value)) return undefined;
  const out = {};
  for (const f of fields) {
    const raw = value[f.id];
    let v;
    if (f.type === 'NUM') v = normalizeNumber(raw);
    else v = normalizeChoice(raw, f.options || []);
    if (v !== undefined) out[f.id] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * @returns normalised value, or undefined if nothing valid remains
 */
export function normalizeAnswer(def, value, { options = [], fields = [] } = {}) {
  if (value === undefined || value === null) return undefined;
  switch (def.type) {
    case 'SC':
      return normalizeChoice(value, options);
    case 'MC': {
      if (!Array.isArray(value)) return undefined;
      const seen = [];
      for (const v of value) if (hasCode(options, v) && !seen.includes(v)) seen.push(v);
      const result = applyExclusive(seen, def.exclusive);
      return result.length ? result : undefined;
    }
    case 'LIK': {
      const n = normalizeNumber(value);
      return Number.isInteger(n) && hasCode(options, n) ? n : undefined;
    }
    case 'TXT': {
      const s = typeof value === 'string' ? value.trim() : String(value).trim();
      return s === '' ? undefined : s;
    }
    case 'NUM':
      return normalizeNumber(value);
    case 'GRID':
      return normalizeGrid(value, fields);
    case 'GPS':
    case 'PHOTO':
      return isPlainObject(value) ? value : undefined;
    default:
      return undefined;
  }
}

/** True when the answer selects the free-text "OTHER" option. */
export function selectsOther(def, value) {
  if (!def.other) return false;
  if (def.type === 'SC') return value === 'OTHER';
  if (def.type === 'MC') return Array.isArray(value) && value.includes('OTHER');
  return false;
}

export function normalizeOther(def, value, otherText) {
  if (!selectsOther(def, value)) return undefined;
  const s = typeof otherText === 'string' ? otherText.trim() : '';
  return s === '' ? undefined : s;
}
