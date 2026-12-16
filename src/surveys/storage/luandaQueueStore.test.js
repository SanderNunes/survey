import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { retailSurveyConfig as retail } from '@/config/luandaRetailSurvey';
import { customerSurveyConfig as customer } from '@/config/luandaCustomerSurvey';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';
import { resolveQuestions } from '../engine/resolveQuestions.js';
import { CUSTOMER_HAPPY, PHOTO_VALUE, RETAIL_HAPPY } from '../testHelpers.js';
import { createAttachmentStore } from './luandaAttachmentStore.js';
import { createLuandaDb } from './luandaDb.js';
import { createLuandaStore, StorageError } from './luandaLocalStore.js';
import { createQueueStore, migrateLocalCompleted } from './luandaQueueStore.js';

const A = { ownerId: 'oid-a', tenantId: 't1', displayName: 'Ana' };
const B = { ownerId: 'oid-b', tenantId: 't1' };
let n = 0;
const names = () => `queue-db-${n++}`;
const memStorage = () => {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i],
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
};
const photo = { ...PHOTO_VALUE, attachment_id: 'p1' };
const photoRow = { attachment_id: 'p1', blob: new Blob(['jpeg']), mime_type: 'image/jpeg', size_bytes: PHOTO_VALUE.size_bytes, sha256: PHOTO_VALUE.sha256 };

function setup() {
  const name = names();
  const att = createAttachmentStore(name);
  const queue = createQueueStore(att.db);
  return { att, queue, db: att.db };
}
const retailRun = (extra = {}) => {
  const r = resolveQuestions(retail, { answers: { ...RETAIL_HAPPY, branding_photo: photo } });
  return {
    surveyId: 'sid-1', startedAt: '2026-12-15T09:00:00Z', completedAt: '2026-12-15T09:10:00Z',
    state: r.state, envelope: buildResultEnvelope(retail, r, { now: '2026-12-15T09:10:00Z' }), ...extra,
  };
};
const customerRun = () => {
  const r = resolveQuestions(customer, { answers: CUSTOMER_HAPPY });
  return {
    surveyId: 'c-1', startedAt: 's', completedAt: '2026-12-15T09:10:00Z', state: r.state,
    envelope: buildResultEnvelope(customer, r, { now: '2026-12-15T09:10:00Z' }),
  };
};

describe('queue store', () => {
  it('enqueues atomically with an encrypted payload and a verified photo manifest', async () => {
    const { att, queue, db } = setup();
    await att.putPhoto(A, 'sid-1', photoRow);
    const { record, created } = await queue.enqueue(A, retail, retailRun({ campaignId: 'camp-1' }));
    expect(created).toBe(true);
    expect(record).toMatchObject({
      survey_id: 'sid-1', owner_id: 'oid-a', status: 'open', campaign_id: 'camp-1',
      attachments: [{ attachment_id: 'p1' }],
    });
    expect(record.payload_hash).toHaveLength(64);
    expect(record.destinations.attachments.status).toBe('pending');
    expect(record.destinations.supabase.status).toBe('disabled');
    // at rest: ciphertext only, no readable answers
    const raw = JSON.stringify(await db.surveys.get('sid-1'), (k, v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? '[bytes]' : v));
    expect(raw).not.toContain('seller_phone');
    expect(raw).not.toContain('Africell');
    const payload = await queue.readPayload(A, 'sid-1');
    expect(payload.envelope.answers.some((x) => x.id === 'seller_phone')).toBe(true);
  });

  it('rolls back and writes nothing when the photo is missing or changed', async () => {
    const { att, queue, db } = setup();
    await expect(queue.enqueue(A, retail, retailRun())).rejects.toThrow(StorageError);
    expect(await db.surveys.count()).toBe(0);
    await att.putPhoto(A, 'sid-1', { ...photoRow, sha256: 'different' });
    await expect(queue.enqueue(A, retail, retailRun())).rejects.toThrow(/fotografia/);
    expect(await db.surveys.count()).toBe(0);
  });

  it('is idempotent on survey_id and keeps the original payload hash', async () => {
    const { att, queue } = setup();
    await att.putPhoto(A, 'sid-1', photoRow);
    const first = await queue.enqueue(A, retail, retailRun());
    const second = await queue.enqueue(A, retail, retailRun());
    expect(second.created).toBe(false);
    expect(second.record.payload_hash).toBe(first.record.payload_hash);
    expect(await queue.list(A)).toHaveLength(1);
  });

  it('isolates owners; others are only counted; a foreign survey id cannot be taken over', async () => {
    const { queue } = setup();
    await queue.enqueue(A, customer, customerRun());
    expect(await queue.list(B)).toEqual([]);
    expect(await queue.get(B, 'c-1')).toBeUndefined();
    expect(await queue.readPayload(B, 'c-1')).toBeUndefined();
    expect(await queue.countOtherOwners(B)).toBe(1);
    expect(await queue.countOtherOwners(A)).toBe(0);
    await expect(queue.enqueue(B, customer, customerRun())).rejects.toThrow(StorageError);
    expect(await queue.claim(B, 'c-1', 'x', 1000)).toBeNull();
  });

  it('leases: second holder blocked, expired lease taken over (T45)', async () => {
    const { queue } = setup();
    await queue.enqueue(A, customer, customerRun());
    expect(await queue.claim(A, 'c-1', 'tab1', 1000, 1000)).toBeTruthy();
    expect(await queue.claim(A, 'c-1', 'tab2', 1000, 1500)).toBeNull();
    expect(await queue.claim(A, 'c-1', 'tab2', 1000, 2500)).toBeTruthy();
  });

  it('purges only when every required destination is done, keeping a receipt', async () => {
    const { att, queue } = setup();
    await att.putPhoto(A, 'sid-1', photoRow);
    await queue.enqueue(A, retail, retailRun());
    expect(await queue.purgeVerified(A, 'sid-1')).toBe(false);
    await queue.update(A, 'sid-1', (r) => {
      r.destinations.sharepoint = { ...r.destinations.sharepoint, status: 'done', receipt: { item_id: 7 } };
      return r;
    });
    expect(await queue.purgeVerified(A, 'sid-1')).toBe(false); // photo still pending
    await queue.update(A, 'sid-1', (r) => { r.destinations.attachments.status = 'done'; return r; });
    expect(await queue.purgeVerified(A, 'sid-1')).toBe(true);
    const rec = await queue.get(A, 'sid-1');
    expect(rec).toMatchObject({ status: 'synced', envelope: null, state: null });
    expect(rec.receipt.items.sharepoint).toEqual({ item_id: 7 });
    expect(await att.getPhoto(A, 'p1')).toBeUndefined();
  });
});

describe('Dexie v1 -> v2 upgrade keeps existing photos (T21 analogue)', () => {
  it('opens a populated Phase 3 database and adds the new stores', async () => {
    const name = names();
    const v1 = new Dexie(name);
    v1.version(1).stores({ attachments: 'attachment_id, survey_id, owner_id' });
    await v1.attachments.put({ attachment_id: 'old', survey_id: 's', owner_id: 'oid-a', tenant_id: 't1', blob: new Blob(['x']), sha256: 'h', size_bytes: 1 });
    v1.close();
    const db = createLuandaDb(name);
    await db.open();
    expect((await db.attachments.get('old')).sha256).toBe('h');
    expect(db.tables.map((t) => t.name).sort()).toEqual(['attachments', 'drafts', 'keys', 'surveys']);
    // legacy plaintext record still readable through the store
    const store = createAttachmentStore(name);
    expect((await store.getPhoto(A, 'old')).blob.size).toBe(1);
  });
});

describe('migration of Phase 2/3 localStorage records', () => {
  it('moves verified records, removes only those, keeps corrupt ones, is repeatable', async () => {
    const { att, queue } = setup();
    const storage = memStorage();
    const local = createLuandaStore(storage);
    await att.putPhoto(A, 'sid-1', photoRow);
    local.saveCompleted(A, retail, { ...retailRun() });
    local.saveCompleted(A, customer, customerRun());
    storage.setItem('luanda:v1:t1:oid-a:luanda_customer:completed:bad', '{not json');
    const args = { owner: A, configs: [customer, retail], localStore: local, queue, required: ['sharepoint'] };
    const first = await migrateLocalCompleted(args);
    expect(first.migrated).toBe(2);
    expect(first.kept).toEqual([{ key: 'luanda:v1:t1:oid-a:luanda_customer:completed:bad', reason: 'unreadable' }]);
    expect(local.listCompleted(A, retail.type)).toEqual([]);
    expect(storage.getItem('luanda:v1:t1:oid-a:luanda_customer:completed:bad')).toBe('{not json');
    expect(await queue.list(A)).toHaveLength(2);
    const again = await migrateLocalCompleted(args);
    expect(again.migrated).toBe(0);
  });

  it('keeps a record whose photo is missing instead of dropping it', async () => {
    const { queue } = setup();
    const storage = memStorage();
    const local = createLuandaStore(storage);
    local.saveCompleted(A, retail, retailRun());
    const rep = await migrateLocalCompleted({ owner: A, configs: [retail], localStore: local, queue, required: ['sharepoint'] });
    expect(rep.migrated).toBe(0);
    expect(rep.kept).toHaveLength(1);
    expect(local.listCompleted(A, retail.type)).toHaveLength(1);
  });
});
