// Error classification for the Luanda sync. Anything not clearly permanent is
// retryable: a record is NEVER discarded because of an error.

export class SyncError extends Error {
  /** @param {'retryable'|'throttled'|'permanent'|'conflict'|'auth'} kind */
  constructor(kind, message, { retryAfterMs = null, cause } = {}) {
    super(message);
    this.name = 'SyncError';
    this.kind = kind;
    this.retryAfterMs = retryAfterMs;
    this.cause = cause;
  }
}

export function httpStatusOf(err) {
  if (typeof err?.status === 'number') return err.status;
  if (typeof err?.statusCode === 'number') return err.statusCode;
  if (typeof err?.response?.status === 'number') return err.response.status;
  const m = String(err?.message || '').match(/\[(\d{3})\]/);
  return m ? Number(m[1]) : null;
}

export function retryAfterMsOf(err) {
  const h = err?.response?.headers;
  const raw = (typeof h?.get === 'function' ? h.get('Retry-After') : h?.['retry-after']) ?? err?.retryAfter;
  if (raw === undefined || raw === null) return null;
  const secs = Number(raw);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const when = Date.parse(raw);
  return Number.isFinite(when) ? Math.max(0, when - Date.now()) : null;
}

/** @returns {SyncError} */
export function classifyError(err) {
  if (err instanceof SyncError) return err;
  const status = httpStatusOf(err);
  const msg = String(err?.message || err);
  if (status === 401) return new SyncError('auth', msg, { cause: err });
  if (status === 429 || status === 503) {
    return new SyncError('throttled', msg, { retryAfterMs: retryAfterMsOf(err), cause: err });
  }
  if (status === 400 || status === 403 || status === 404) return new SyncError('permanent', msg, { cause: err });
  return new SyncError('retryable', msg, { cause: err });
}
