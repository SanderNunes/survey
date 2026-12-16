// Per-account persistence of admin filter preferences (sessionStorage, this tab only).
// The key carries tenant and owner so another account on the same browser never sees or
// reuses them. Free-text search is NEVER stored (it can contain phone numbers or answers),
// and nothing here ever goes into a URL.
const PREFIX = 'luanda:admin:filters:v2:';
const SAFE = ['survey', 'preset', 'from', 'to', 'municipality', 'interviewer', 'flaggedOnly'];

const pick = (f) => Object.fromEntries(SAFE.filter((k) => k in f).map((k) => [k, f[k]]));

export function saveFilters(scope, filters, storage = globalThis.sessionStorage) {
  try { storage?.setItem(PREFIX + scope, JSON.stringify(pick(filters))); } catch { /* storage unavailable */ }
}

export function loadFilters(scope, storage = globalThis.sessionStorage) {
  try {
    const raw = storage?.getItem(PREFIX + scope);
    return raw ? pick(JSON.parse(raw)) : {};
  } catch { return {}; }
}
