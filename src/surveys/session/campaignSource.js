// Campaign mode (Active / Paused / Disabled) with an offline cache. The loader
// is injected: SharePoint now, Supabase only after D1. A device that never
// reached the source defaults to `active` and marks the mode as unknown.

import { CAMPAIGN_LIST } from '../sync/schema.js';

const cacheKey = (type) => `luanda:v1:campaign:${type}`;

export function createCampaignSource({ type, load, storage = globalThis.localStorage, now = () => new Date().toISOString() }) {
  const readCache = () => {
    try { return JSON.parse(storage.getItem(cacheKey(type))); } catch { return null; }
  };
  return {
    /** Cached campaign or the safe default. */
    get() {
      return readCache() ?? { mode: 'active', source: 'default', fetchedAt: null };
    },
    /** Refresh from the source; on any failure the previous cache is kept. */
    async refresh() {
      try {
        const loaded = await load();
        if (!loaded) return this.get();
        const c = { ...loaded, source: 'remote', fetchedAt: now() };
        storage.setItem(cacheKey(type), JSON.stringify(c));
        return c;
      } catch {
        return this.get();
      }
    },
  };
}

/** Reads one row of the campaign list for this survey type. */
export function createSharePointCampaignLoader({ getSp, type }) {
  return async () => {
    const sp = getSp();
    if (!sp?.web) throw new Error('SharePoint not initialized');
    const rows = await sp.web.lists.getByTitle(CAMPAIGN_LIST).items
      .select('Mode', 'ValidFrom', 'ValidUntil', 'GpsAcceptM', 'GpsWarnUntilM')
      .filter(`SurveyType eq '${type}'`).top(1)();
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      mode: ['active', 'paused', 'disabled'].includes(r.Mode) ? r.Mode : 'disabled', // unknown value fails closed
      validFrom: r.ValidFrom ?? null,
      validUntil: r.ValidUntil ?? null,
      gps: r.GpsAcceptM && r.GpsWarnUntilM ? { acceptM: r.GpsAcceptM, warnUntilM: r.GpsWarnUntilM } : null,
    };
  };
}
