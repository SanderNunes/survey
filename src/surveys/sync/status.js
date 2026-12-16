// Overall, user-facing status derived from per-destination state.
// A retail interview is NEVER "synced" while a required photo is pending.

export const OVERALL = Object.freeze({
  SAVED: 'saved_on_device',
  SYNCING: 'syncing',
  ATTACHMENTS_PENDING: 'attachments_pending',
  SYNC_PENDING: 'sync_pending',
  SYNCED: 'synced',
  RETRY_PENDING: 'retry_pending',
  ACTION_REQUIRED: 'action_required',
  CONFLICT: 'conflict',
});

export function deriveOverallStatus(record, now = Date.now()) {
  if (record.status === 'synced') return OVERALL.SYNCED;
  const dests = Object.entries(record.destinations).filter(([, d]) => d.status !== 'disabled');
  if (dests.some(([, d]) => d.status === 'conflict')) return OVERALL.CONFLICT;
  if (dests.some(([, d]) => d.status === 'action_required')) return OVERALL.ACTION_REQUIRED;
  if (record.lease && record.lease.until > now) return OVERALL.SYNCING;
  if (dests.some(([, d]) => d.status === 'failed')) return OVERALL.RETRY_PENDING;
  if (dests.every(([, d]) => d.status === 'pending' && d.attempts === 0)) return OVERALL.SAVED;
  const att = record.destinations.attachments;
  const surveyDone = dests.filter(([n]) => n !== 'attachments').every(([, d]) => d.status === 'done');
  if (surveyDone && att.status !== 'disabled' && att.status !== 'done') return OVERALL.ATTACHMENTS_PENDING;
  return OVERALL.SYNC_PENDING;
}
