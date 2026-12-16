import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { retailSurveyConfig as retail } from '@/config/luandaRetailSurvey';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';
import { resolveQuestions } from '../engine/resolveQuestions.js';
import { PHOTO_VALUE, RETAIL_HAPPY } from '../testHelpers.js';
import { createAttachmentStore } from '../storage/luandaAttachmentStore.js';
import { createQueueStore } from '../storage/luandaQueueStore.js';
import { classifyError, SyncError } from './errors.js';
import { backoffDelay, BACKOFF_MS, createSyncEngine } from './luandaSyncEngine.js';
import { deriveOverallStatus } from './status.js';

const A = { ownerId: 'oid-a', tenantId: 't1', displayName: 'Ana' };
const B = { ownerId: 'oid-b', tenantId: 't1' };
let n = 0;
const photo = { ...PHOTO_VALUE, attachment_id: 'p1' };
const photoRow = { attachment_id: 'p1', blob: new Blob(['jpeg']), mime_type: 'image/jpeg', size_bytes: PHOTO_VALUE.size_bytes, sha256: PHOTO_VALUE.sha256 };

async function world({ withPhoto = true, required = ['sharepoint'] } = {}) {
  const att = createAttachmentStore(`sync-db-${n++}`);
  const queue = createQueueStore(att.db);
  const answers = { ...RETAIL_HAPPY, branding_photo: photo };
  const r = resolveQuestions(retail, { answers });
  if (withPhoto) await att.putPhoto(A, 'sid-1', photoRow);
  await queue.enqueue(A, retail, {
    surveyId: 'sid-1', startedAt: '2026-12-15T09:00:00Z', completedAt: '2026-12-15T09:10:00Z',
    state: r.state, envelope: buildResultEnvelope(retail, r, { now: 'x' }), required,
  });
  return { att, queue };
}
const ok = (extra = {}) => ({ send: vi.fn(async () => ({ verified: true, ...extra })) });
const failing = (err) => ({ send: vi.fn(async () => { throw err; }) });
const make = (w, destinations, opts = {}) => {
  const clock = { t: Date.parse('2026-12-15T10:00:00Z') };
  const engine = createSyncEngine({
    queue: w.queue, attachments: w.att, destinations, getToken: async () => 'tok',
    now: () => clock.t, random: () => 0.5, locks: undefined, holder: 'h1', ...opts,
  });
  return { engine, clock };
};
const rec = (w) => w.queue.get(A, 'sid-1');

describe('sync engine', () => {
  it('T15: offline completion stays queued, nothing is attempted', async () => {
    const w = await world();
    const dest = { sharepoint: ok(), attachments: ok({ uploaded: ['p1'] }) };
    const { engine } = make(w, dest, { isOnline: () => false });
    expect(await engine.processOwner(A)).toEqual({ skipped: 'offline' });
    expect(dest.sharepoint.send).not.toHaveBeenCalled();
    const r = await rec(w);
    expect(r.status).toBe('open');
    expect(deriveOverallStatus(r)).toBe('saved_on_device');
  });

  it('syncs survey then photo, purges payload and photo only after both are verified', async () => {
    const w = await world();
    const { engine } = make(w, { sharepoint: ok({ item_id: 5 }), attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    const r = await rec(w);
    expect(r).toMatchObject({ status: 'synced', envelope: null });
    expect(r.receipt.items.sharepoint).toMatchObject({ item_id: 5 });
    expect(deriveOverallStatus(r)).toBe('synced');
    expect(await w.att.getPhoto(A, 'p1')).toBeUndefined();
  });

  it('T16: a new engine instance resumes the queue after reopening', async () => {
    const w = await world();
    const first = make(w, { sharepoint: failing(new Error('Failed to fetch')), attachments: ok({ uploaded: ['p1'] }) });
    await first.engine.processOwner(A);
    expect((await rec(w)).status).toBe('open');
    const second = make(w, { sharepoint: ok({ item_id: 9 }), attachments: ok({ uploaded: ['p1'] }) });
    second.clock.t += 60_000;
    await second.engine.processOwner(A);
    expect((await rec(w)).status).toBe('synced');
  });

  it('T17: retrying never creates a second item (idempotent adapter called once per success)', async () => {
    const w = await world();
    const sp = ok({ item_id: 1 });
    const { engine } = make(w, { sharepoint: sp, attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    await engine.processOwner(A);
    expect(sp.send).toHaveBeenCalledTimes(1);
  });

  it('T18: Supabase ok + SharePoint fails: only SharePoint is retried', async () => {
    const w = await world({ required: ['supabase', 'sharepoint'] });
    const supabase = ok({ existing: false });
    let calls = 0;
    const sharepoint = { send: vi.fn(async () => { calls += 1; if (calls === 1) throw new Error('boom 500'); return { verified: true, item_id: 3 }; }) };
    const { engine, clock } = make(w, { supabase, sharepoint, attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    let r = await rec(w);
    expect(r.destinations.supabase.status).toBe('done');
    expect(r.destinations.sharepoint.status).toBe('failed');
    expect(deriveOverallStatus(r)).toBe('retry_pending');
    clock.t += 10_000;
    await engine.processOwner(A);
    expect(supabase.send).toHaveBeenCalledTimes(1);
    expect(sharepoint.send).toHaveBeenCalledTimes(2);
    r = await rec(w);
    expect(r.status).toBe('synced');
  });

  it('T19: item created but acknowledgement lost, next try finds it and completes', async () => {
    const w = await world();
    let state = 'lost';
    const sharepoint = { send: vi.fn(async () => { if (state === 'lost') { state = 'found'; throw new Error('network'); } return { verified: true, existing: true, item_id: 8 }; }) };
    const { engine, clock } = make(w, { sharepoint, attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    clock.t += 10_000;
    await engine.processOwner(A);
    expect((await rec(w)).destinations.sharepoint.receipt).toMatchObject({ existing: true });
  });

  it('T20/T36: photo failure is independent; survey stays saved but not "synced"', async () => {
    const w = await world();
    const { engine } = make(w, { sharepoint: ok({ item_id: 2 }), attachments: failing(new Error('upload 500')) });
    await engine.processOwner(A);
    const r = await rec(w);
    expect(r.destinations.sharepoint.status).toBe('done');
    expect(r.destinations.attachments.status).toBe('failed');
    expect(r.status).toBe('open');
    expect(await w.att.getPhoto(A, 'p1')).toBeDefined();
    r.destinations.attachments.status = 'pending';
    r.destinations.attachments.attempts = 0;
    expect(deriveOverallStatus({ ...r, destinations: { ...r.destinations, attachments: { ...r.destinations.attachments, status: 'pending', attempts: 1 } } })).toBe('attachments_pending');
  });

  it('T36: survey submission fails, the photo waits (no orphan upload) and nothing is lost', async () => {
    const w = await world();
    const attachments = ok({ uploaded: ['p1'] });
    const { engine, clock } = make(w, { sharepoint: failing(new Error('503 boom')), attachments });
    await engine.processOwner(A);
    const r = await rec(w);
    expect(attachments.send).not.toHaveBeenCalled();
    expect(r.destinations.attachments).toMatchObject({ status: 'pending', attempts: 0 });
    expect(r.destinations.sharepoint.status).toBe('failed');
    expect(r.status).toBe('open');
    expect(await w.att.getPhoto(A, 'p1')).toBeDefined();
    // once the survey item exists the photo follows
    const second = make(w, { sharepoint: ok({ item_id: 4 }), attachments });
    second.clock.t = clock.t + 60_000;
    await second.engine.processOwner(A);
    expect(attachments.send).toHaveBeenCalledTimes(1);
    expect((await rec(w)).status).toBe('synced');
  });

  it('T27: second tab is skipped by the lock; the same instance is never re-entered', async () => {
    const w = await world();
    const sharepoint = ok({ item_id: 1 });
    const locks = { request: vi.fn(async (_n, _o, fn) => fn(null)) };
    const { engine } = make(w, { sharepoint, attachments: ok({ uploaded: ['p1'] }) }, { locks });
    expect(await engine.processOwner(A)).toEqual({ skipped: 'locked' });
    expect(sharepoint.send).not.toHaveBeenCalled();
  });

  it('T27b: a record leased by another holder is not processed', async () => {
    const w = await world();
    await w.queue.claim(A, 'sid-1', 'other-tab', 600_000, Date.parse('2026-12-15T10:00:00Z'));
    const sharepoint = ok({ item_id: 1 });
    const { engine } = make(w, { sharepoint, attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    expect(sharepoint.send).not.toHaveBeenCalled();
  });

  it('T45: an expired lease from a dead tab is taken over', async () => {
    const w = await world();
    await w.queue.claim(A, 'sid-1', 'dead-tab', 1000, Date.parse('2026-12-15T09:00:00Z'));
    const { engine } = make(w, { sharepoint: ok({ item_id: 1 }), attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    expect((await rec(w)).status).toBe('synced');
  });

  it('T33: same survey id with a different payload becomes a conflict and is never retried', async () => {
    const w = await world();
    const sharepoint = failing(new SyncError('conflict', 'different payload'));
    const { engine, clock } = make(w, { sharepoint, attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    clock.t += 99_999_999;
    await engine.processOwner(A);
    const r = await rec(w);
    expect(r.destinations.sharepoint.status).toBe('conflict');
    expect(sharepoint.send).toHaveBeenCalledTimes(1);
    expect(deriveOverallStatus(r)).toBe('conflict');
    expect(r.status).toBe('open');
  });

  it('permanent errors need intervention and the record is kept', async () => {
    const w = await world();
    const { engine } = make(w, { sharepoint: failing(Object.assign(new Error('Not found'), { status: 404 })), attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    const r = await rec(w);
    expect(r.destinations.sharepoint.status).toBe('action_required');
    expect(deriveOverallStatus(r)).toBe('action_required');
    expect(await w.queue.readPayload(A, 'sid-1')).toBeDefined();
  });

  it('token failure and 401 do not consume attempts', async () => {
    const w = await world();
    const sharepoint = ok();
    const noToken = make(w, { sharepoint, attachments: ok() }, { getToken: async () => null });
    expect(await noToken.engine.processOwner(A)).toEqual({ skipped: 'no_token' });
    const unauthorized = make(w, { sharepoint: failing(Object.assign(new Error('x'), { status: 401 })), attachments: ok() });
    expect(await unauthorized.engine.processOwner(A)).toMatchObject({ skipped: 'auth' });
    const r = await rec(w);
    expect(r.destinations.sharepoint.attempts).toBe(0);
    expect(r.destinations.sharepoint.status).toBe('pending');
  });

  it('backoff grows and 429 honours Retry-After', async () => {
    expect(backoffDelay(1, () => 0.5)).toBe(BACKOFF_MS[0]);
    expect(backoffDelay(3, () => 0.5)).toBe(BACKOFF_MS[2]);
    expect(backoffDelay(99, () => 0.5)).toBe(BACKOFF_MS[BACKOFF_MS.length - 1]);
    const w = await world();
    const err = Object.assign(new Error('Too many'), { status: 429, response: { headers: new Headers({ 'Retry-After': '120' }) } });
    const { engine, clock } = make(w, { sharepoint: failing(err), attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    const d = (await rec(w)).destinations.sharepoint;
    expect(d.status).toBe('failed');
    expect(Date.parse(d.next_retry_at) - clock.t).toBeGreaterThanOrEqual(120_000);
  });

  it('an unverified success is not accepted as done', async () => {
    const w = await world();
    const { engine } = make(w, { sharepoint: { send: async () => ({ item_id: 1 }) }, attachments: ok({ uploaded: ['p1'] }) });
    await engine.processOwner(A);
    expect((await rec(w)).destinations.sharepoint.status).toBe('failed');
  });

  it('syncs only the signed-in owner and counts nothing of others', async () => {
    const w = await world();
    const sharepoint = ok({ item_id: 1 });
    const { engine } = make(w, { sharepoint, attachments: ok({ uploaded: ['p1'] }) });
    expect(await engine.processOwner(B)).toMatchObject({ processed: 0 });
    expect(sharepoint.send).not.toHaveBeenCalled();
    expect((await rec(w)).status).toBe('open');
  });

  it('retail with a pending photo is never "synced"', async () => {
    const w = await world();
    const { engine } = make(w, { sharepoint: ok({ item_id: 1 }), attachments: { send: async () => ({ verified: false }) } });
    await engine.processOwner(A);
    const r = await rec(w);
    expect(r.status).toBe('open');
    expect(deriveOverallStatus(r)).not.toBe('synced');
  });
});

describe('error classification', () => {
  it.each([
    [{ status: 401 }, 'auth'], [{ status: 429 }, 'throttled'], [{ status: 503 }, 'throttled'],
    [{ status: 400 }, 'permanent'], [{ status: 403 }, 'permanent'], [{ status: 404 }, 'permanent'],
    [{ status: 500 }, 'retryable'], [{ message: 'Failed to fetch' }, 'retryable'],
    [{ message: 'Error making HttpClient request [403] ::> x' }, 'permanent'],
  ])('%j -> %s', (e, kind) => expect(classifyError(Object.assign(new Error(e.message || 'x'), e)).kind).toBe(kind));
});

describe('overall status table', () => {
  const dest = (status, attempts = 0) => ({ status, attempts });
  const r = (d, extra = {}) => ({ status: 'open', lease: null, destinations: { supabase: dest('disabled'), sharepoint: dest('pending'), attachments: dest('pending'), ...d }, ...extra });
  it.each([
    ['fresh', r({}), 'saved_on_device'],
    ['attempted pending', r({ sharepoint: dest('pending', 1) }), 'sync_pending'],
    ['failed', r({ sharepoint: dest('failed', 1) }), 'retry_pending'],
    ['survey done, photo pending', r({ sharepoint: dest('done', 1) }), 'attachments_pending'],
    ['conflict wins', r({ sharepoint: dest('conflict', 1), attachments: dest('done') }), 'conflict'],
    ['action', r({ attachments: dest('action_required') }), 'action_required'],
    ['leased', r({}, { lease: { holder: 'x', until: Date.now() + 1000 } }), 'syncing'],
    ['purged', r({}, { status: 'synced' }), 'synced'],
  ])('%s', (_n, rec2, expected) => expect(deriveOverallStatus(rec2)).toBe(expected));
});
