// Offline authorization period and campaign mode (D15, ADR 4.7). Pure.
//
// Only STARTING a new interview is gated. Finishing drafts, keeping completed
// records and syncing already-collected data are never blocked by this policy.

export const OFFLINE_PERIOD_MS = 72 * 60 * 60 * 1000; // D15, InfoSec may change
export const MODE_FRESH_MS = 15 * 60 * 1000;           // older than this: mode is "unknown"

/**
 * @param {{now:number, lastAuthAt:?string|number, campaign:?{mode:string, source:string, fetchedAt:?string, validFrom?:?string, validUntil?:?string},
 *          periodMs?:number}} p
 * @returns {{allowed: boolean, reason: ?string, modeUnknown: boolean}}
 */
export function canStartNewSurvey({ now, lastAuthAt, campaign, periodMs = OFFLINE_PERIOD_MS }) {
  const auth = lastAuthAt ? Date.parse(lastAuthAt) || Number(lastAuthAt) : NaN;
  if (!Number.isFinite(auth)) return { allowed: false, reason: 'no_session', modeUnknown: true };
  if (now - auth > periodMs) return { allowed: false, reason: 'offline_period_expired', modeUnknown: true };

  const c = campaign ?? { mode: 'active', source: 'default', fetchedAt: null };
  const fetched = c.fetchedAt ? Date.parse(c.fetchedAt) : NaN;
  if (c.source !== 'default' && Number.isFinite(fetched) && now - fetched > periodMs) {
    return { allowed: false, reason: 'mode_cache_expired', modeUnknown: true };
  }
  const modeUnknown = c.source === 'default' || !Number.isFinite(fetched) || now - fetched > MODE_FRESH_MS;
  if (c.validFrom && now < Date.parse(c.validFrom)) return { allowed: false, reason: 'campaign_not_started', modeUnknown };
  if (c.validUntil && now > Date.parse(c.validUntil)) return { allowed: false, reason: 'campaign_disabled', modeUnknown };
  if (c.mode === 'paused') return { allowed: false, reason: 'campaign_paused', modeUnknown };
  if (c.mode === 'disabled') return { allowed: false, reason: 'campaign_disabled', modeUnknown };
  return { allowed: true, reason: null, modeUnknown };
}
