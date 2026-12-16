import { describe, expect, it } from 'vitest';
import { getLastAuth, recordAuth } from './authMarker.js';
import { createCampaignSource, createSharePointCampaignLoader } from './campaignSource.js';
import { canStartNewSurvey, MODE_FRESH_MS, OFFLINE_PERIOD_MS } from './offlinePolicy.js';

const NOW = Date.parse('2026-12-15T12:00:00Z');
const ago = (ms) => new Date(NOW - ms).toISOString();
const active = (fetchedAgo = 1000, extra = {}) => ({ mode: 'active', source: 'remote', fetchedAt: ago(fetchedAgo), ...extra });
const mem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
};

describe('offline authorization (D15, 72 h)', () => {
  it('T28/T32: allows within the period, blocks after it, and with no session', () => {
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(1000), campaign: active() })).toMatchObject({ allowed: true });
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(OFFLINE_PERIOD_MS - 1), campaign: active() }).allowed).toBe(true);
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(OFFLINE_PERIOD_MS + 1), campaign: active() }))
      .toMatchObject({ allowed: false, reason: 'offline_period_expired' });
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: null, campaign: active() })).toMatchObject({ allowed: false, reason: 'no_session' });
  });

  it('T40: paused and disabled block new surveys only, with distinct reasons', () => {
    for (const mode of ['paused', 'disabled']) {
      expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(1000), campaign: active(1000, { mode }) }))
        .toMatchObject({ allowed: false, reason: `campaign_${mode}` });
    }
  });

  it('validity window and unknown mode fail as expected', () => {
    const past = active(1000, { validUntil: ago(1) });
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(1000), campaign: past }).reason).toBe('campaign_disabled');
    const future = active(1000, { validFrom: new Date(NOW + 1000).toISOString() });
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(1000), campaign: future }).reason).toBe('campaign_not_started');
  });

  it('flags surveys collected on a stale or default mode (collected_while_mode_unknown)', () => {
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(1000), campaign: active(1000) }).modeUnknown).toBe(false);
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(1000), campaign: active(MODE_FRESH_MS + 1) }).modeUnknown).toBe(true);
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(1000), campaign: { mode: 'active', source: 'default', fetchedAt: null } }))
      .toMatchObject({ allowed: true, modeUnknown: true });
  });

  it('the cached mode expires with the authorization period', () => {
    expect(canStartNewSurvey({ now: NOW, lastAuthAt: ago(1000), campaign: active(OFFLINE_PERIOD_MS + 1) }).reason).toBe('mode_cache_expired');
  });
});

describe('auth marker', () => {
  it('is per owner', () => {
    const s = mem();
    recordAuth({ ownerId: 'a', tenantId: 't' }, s, () => 'T');
    expect(getLastAuth({ ownerId: 'a', tenantId: 't' }, s)).toBe('T');
    expect(getLastAuth({ ownerId: 'b', tenantId: 't' }, s)).toBeNull();
  });
});

describe('campaign source', () => {
  it('defaults to active/unknown, caches a successful load, keeps the cache on failure', async () => {
    const storage = mem();
    let fail = false;
    const src = createCampaignSource({
      type: 'luanda_retail', storage, now: () => 'T1',
      load: async () => { if (fail) throw new Error('offline'); return { mode: 'paused' }; },
    });
    expect(src.get()).toMatchObject({ mode: 'active', source: 'default' });
    expect(await src.refresh()).toMatchObject({ mode: 'paused', source: 'remote', fetchedAt: 'T1' });
    fail = true;
    expect(await src.refresh()).toMatchObject({ mode: 'paused' });
    expect(src.get()).toMatchObject({ mode: 'paused' });
  });

  it('SharePoint loader fails closed on an unknown mode value', async () => {
    const sp = { web: { lists: { getByTitle: () => ({ items: { select: () => ({ filter: () => ({ top: () => async () => [{ Mode: 'weird' }] }) }) } }) } } };
    expect((await createSharePointCampaignLoader({ getSp: () => sp, type: 'luanda_retail' })()).mode).toBe('disabled');
  });
});
