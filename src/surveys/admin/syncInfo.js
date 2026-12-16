// Describes how an interview reached SharePoint. Pure.
// "Enviado mais tarde" is INFERRED: SharePoint stores no offline marker, so a long gap
// between the interview ending on the phone (CompletedAt) and the item being created
// (Created) suggests it was collected offline. Interviews still waiting on a device are
// not in SharePoint and therefore invisible to the admin.
export const LATE_SYNC_MINUTES = 15;

export function syncLagMinutes(record) {
  const c = Date.parse(record.created_at ?? '');
  const e = Date.parse(record.completed_at ?? '');
  if (!Number.isFinite(c) || !Number.isFinite(e)) return null; // unknown, not zero
  return Math.max(0, Math.round((c - e) / 60000));
}

export function isLateSync(record, threshold = LATE_SYNC_MINUTES) {
  const lag = syncLagMinutes(record);
  return lag !== null && lag > threshold;
}
