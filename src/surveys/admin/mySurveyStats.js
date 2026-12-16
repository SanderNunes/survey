// Pure per-interviewer counts for the home dashboard. No storage or network.
// Counts only: Luanda has no quotas (decision D10), so there is no target or percentage here.
import { localDay } from './filters.js';

const MUNICIPALITY_IDS = ['municipality', 'seller_municipality'];

/** Municipality label from a decrypted/parsed envelope, or null. */
export function municipalityOf(envelope) {
  const a = envelope?.answers?.find((x) => MUNICIPALITY_IDS.includes(x.template_id) || MUNICIPALITY_IDS.includes(x.id));
  return a?.answer?.label ?? null;
}

/**
 * @param synced rows already in SharePoint: {survey_id, completed_at, municipality}
 * @param local  rows still on this device:  {survey_id, completed_at, municipality}
 * A local row whose survey_id is already synced is counted once (as synced).
 */
export function aggregateMine({ synced = [], local = [], now = new Date() }) {
  const today = localDay(now.toISOString());
  const seen = new Set(synced.map((r) => r.survey_id));
  const unsynced = local.filter((r) => !seen.has(r.survey_id));
  const isToday = (r) => r.completed_at && localDay(r.completed_at) === today;
  const municipalities = {};
  for (const r of [...synced, ...unsynced]) {
    const k = r.municipality || '–';
    municipalities[k] = (municipalities[k] || 0) + 1;
  }
  return {
    total: synced.length + unsynced.length,
    today: synced.filter(isToday).length + unsynced.filter(isToday).length,
    sharePoint: synced.length,
    localUnsynced: unsynced.length,
    municipalities,
  };
}
