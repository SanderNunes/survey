// Browser-based sync of queued Luanda interviews (ADR-5). Pure orchestration:
// every dependency is injected, so the whole engine is testable without a
// network. It only runs while the app is open and authenticated; there is no
// guarantee of sync after the browser closes.
//
// Rules enforced here:
//  * only the signed-in owner's records, with that owner's token;
//  * per-destination status; a retry repeats ONLY destinations not yet done;
//  * a destination counts as done only when its adapter returns verified: true;
//  * errors never discard a record; transient errors back off with jitter;
//  * 429/503 honour Retry-After; 401 stops the run without burning attempts;
//  * conflicts (same survey_id, different payload) are flagged, never overwritten;
//  * cross-tab safety via Web Locks plus a lease on each record.

import { classifyError } from './errors.js';
import { DESTINATIONS } from '../storage/luandaQueueStore.js';

// Same schedule as the legacy engine (src/services/syncEngine.js).
export const BACKOFF_MS = [2_000, 4_000, 8_000, 16_000, 32_000, 120_000, 300_000, 900_000, 3_600_000, 14_400_000];
export const LEASE_MS = 10 * 60 * 1000;
const isoAt = (ms) => new Date(ms).toISOString();

export function backoffDelay(attempts, random = Math.random) {
  const base = BACKOFF_MS[Math.min(Math.max(attempts, 1), BACKOFF_MS.length) - 1];
  return Math.round(base * (0.8 + 0.4 * random()));
}

// Kept out of the parameter defaults: the minifier miscompiles optional chains
// inside destructured defaults ("d is not defined" in production).
function defaultHolder() {
  const c = globalThis.crypto;
  return (c && typeof c.randomUUID === 'function') ? c.randomUUID() : `h-${Math.random()}`;
}
function defaultLocks() {
  const n = globalThis.navigator;
  return n ? n.locks : undefined;
}
function defaultIsOnline() {
  const n = globalThis.navigator;
  return !n || n.onLine !== false;
}

export function createSyncEngine({
  queue,
  attachments,
  destinations,           // { supabase?, sharepoint?, attachments? } adapters: { send(ctx) }
  getToken,               // async () => token | null (never interactive)
  isOnline = defaultIsOnline,
  now = () => Date.now(),
  random = Math.random,
  holder = defaultHolder(),
  locks = defaultLocks(),
  leaseMs = LEASE_MS,
  onChange = () => {},
}) {
  let running = false;

  async function runDestination(owner, record, name, token) {
    const dest = record.destinations[name];
    const adapter = destinations[name];
    if (!adapter || dest.status === 'disabled' || dest.status === 'done') return { stop: false };
    if (['conflict', 'action_required'].includes(dest.status)) return { stop: false };
    if (dest.next_retry_at && Date.parse(dest.next_retry_at) > now()) return { stop: false };
    // Photos are attachments of the survey item: wait until the item exists.
    if (name === 'attachments') {
      const survey = record.destinations.sharepoint;
      if (survey.status !== 'disabled' && survey.status !== 'done') return { stop: false };
    }

    const apply = (patch) => queue.update(owner, record.survey_id, (r) => {
      r.destinations[name] = { ...r.destinations[name], ...patch };
      const due = Object.values(r.destinations)
        .filter((d) => d.status === 'failed' && d.next_retry_at).map((d) => d.next_retry_at).sort();
      r.next_retry_at = due[0] ?? null;
      return r;
    });

    try {
      const payload = await queue.readPayload(owner, record.survey_id);
      const receipt = await adapter.send({ owner, record, payload, token, attachments });
      if (!receipt || receipt.verified !== true) {
        throw Object.assign(new Error(`${name}: result not verified`), { status: 500 });
      }
      await apply({ status: 'done', attempts: dest.attempts, next_retry_at: null, last_error: null, receipt });
      return { stop: false };
    } catch (raw) {
      const err = classifyError(raw);
      if (err.kind === 'auth') return { stop: true, reason: 'auth' }; // no attempt consumed
      if (err.kind === 'conflict') {
        await apply({ status: 'conflict', attempts: dest.attempts + 1, last_error: err.message });
      } else if (err.kind === 'permanent') {
        await apply({ status: 'action_required', attempts: dest.attempts + 1, last_error: err.message });
      } else {
        const attempts = dest.attempts + 1;
        const wait = Math.max(backoffDelay(attempts, random), err.kind === 'throttled' ? err.retryAfterMs ?? 0 : 0);
        await apply({ status: 'failed', attempts, next_retry_at: isoAt(now() + wait), last_error: err.message });
      }
      return { stop: false };
    }
  }

  async function syncRecord(owner, summary, token) {
    const claimed = await queue.claim(owner, summary.survey_id, holder, leaseMs, now());
    if (!claimed) return { stop: false, skipped: true };
    try {
      for (const name of DESTINATIONS) {
        const fresh = await queue.get(owner, summary.survey_id);
        const res = await runDestination(owner, fresh, name, token);
        if (res.stop) return res;
      }
      await queue.purgeVerified(owner, summary.survey_id);
      return { stop: false };
    } finally {
      await queue.release(owner, summary.survey_id, holder);
    }
  }

  async function runOwner(owner) {
    const token = await getToken(owner);
    if (!token) return { skipped: 'no_token' };
    const open = await queue.listOpen(owner);
    const result = { processed: 0, skipped: null };
    for (const rec of open) {
      if (!isOnline()) { result.skipped = 'offline'; break; }
      const res = await syncRecord(owner, rec, token);
      if (!res.skipped) result.processed += 1;
      if (res.stop) { result.skipped = res.reason; break; }
    }
    onChange(result);
    return result;
  }

  return {
    /** Sync the signed-in owner's due records once. */
    async processOwner(owner) {
      if (!owner?.ownerId) return { skipped: 'no_owner' };
      if (!isOnline()) return { skipped: 'offline' };
      if (running) return { skipped: 'busy' };
      running = true;
      try {
        if (locks?.request) {
          let out = { skipped: 'locked' };
          await locks.request(`luanda-sync:${owner.tenantId}:${owner.ownerId}`, { ifAvailable: true }, async (lock) => {
            if (lock) out = await runOwner(owner);
          });
          return out;
        }
        return await runOwner(owner);
      } finally {
        running = false;
      }
    },
  };
}
