import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { retailSurveyConfig as retail } from '@/config/luandaRetailSurvey';
import { customerSurveyConfig as customer } from '@/config/luandaCustomerSurvey';
import { resolveQuestions } from '../engine/resolveQuestions.js';
import { PHOTO_VALUE, RETAIL_HAPPY } from '../testHelpers.js';
import { getOwnerKey } from '../security/localCrypto.js';
import { createAttachmentStore } from './luandaAttachmentStore.js';
import { createDraftStore } from './luandaDraftStore.js';
import { createLuandaDb } from './luandaDb.js';
import { createLuandaStore, StorageError } from './luandaLocalStore.js';

const A = { ownerId: 'oid-a', tenantId: 't1' };
const B = { ownerId: 'oid-b', tenantId: 't1' };
let n = 0;
const setup = () => { const db = createLuandaDb(`draft-db-${n++}`); return { db, drafts: createDraftStore(db) }; };
const state = () => resolveQuestions(retail, { answers: { ...RETAIL_HAPPY, branding_photo: PHOTO_VALUE } }).state;
const memStorage = () => {
  const m = new Map();
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('encrypted draft store', () => {
  it('round-trips a draft and keeps the survey id stable', async () => {
    const { drafts } = setup();
    await drafts.saveDraft(A, retail, { surveyId: 'sid-1', startedAt: 's', state: state() });
    const got = await drafts.loadDraft(A, retail);
    expect(got.status).toBe('ok');
    expect(got.draft).toMatchObject({ survey_id: 'sid-1', owner_id: 'oid-a', started_at: 's' });
    expect(got.draft.state.answers.seller_phone).toBe(RETAIL_HAPPY.seller_phone);
  });

  it('stores ciphertext only: no phone, GPS or labels in the raw row', async () => {
    const { db, drafts } = setup();
    await drafts.saveDraft(A, retail, { surveyId: 'sid-1', startedAt: 's', state: state() });
    const raw = JSON.stringify(await db.drafts.toArray(), (k, v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? '[bytes]' : v));
    for (const secret of [RETAIL_HAPPY.seller_phone, '-8.84', 'AFRICELL', 'seller_phone']) expect(raw).not.toContain(secret);
  });

  it('isolates owners; others are only counted', async () => {
    const { drafts } = setup();
    await drafts.saveDraft(A, retail, { surveyId: 'sid-1', startedAt: 's', state: state() });
    expect((await drafts.loadDraft(B, retail)).status).toBe('none');
    expect(await drafts.countOtherOwners(B)).toBe(1);
    expect(await drafts.countOtherOwners(A)).toBe(0);
    await drafts.clearDraft(B, retail.type);
    expect((await drafts.loadDraft(A, retail)).status).toBe('ok');
  });

  it('reports an incompatible version instead of resuming it', async () => {
    const { drafts } = setup();
    await drafts.saveDraft(A, retail, { surveyId: 'sid-1', startedAt: 's', state: state() });
    const next = { ...retail, version: retail.version + 1 };
    expect(await drafts.loadDraft(A, next)).toMatchObject({ status: 'incompatible', reason: 'survey_version_mismatch' });
  });

  it('a draft that cannot be decrypted is an error, never "no draft"', async () => {
    const { db, drafts } = setup();
    await drafts.saveDraft(A, retail, { surveyId: 'sid-1', startedAt: 's', state: state() });
    await db.keys.clear(); // key lost: a new key is generated and cannot read the old box
    await expect(drafts.loadDraft(A, retail)).rejects.toBeInstanceOf(StorageError);
  });

  it('clearDraft removes only on explicit call', async () => {
    const { drafts } = setup();
    await drafts.saveDraft(A, retail, { surveyId: 'sid-1', startedAt: 's', state: state() });
    await drafts.clearDraft(A, retail.type);
    expect((await drafts.loadDraft(A, retail)).status).toBe('none');
  });
});

describe('migration of plaintext localStorage drafts', () => {
  const plain = (extra = {}) => {
    const local = createLuandaStore(memStorage());
    local.saveDraft(A, retail, { surveyId: 'old-1', startedAt: 's0', state: state() }, extra);
    return local;
  };

  it('encrypts, verifies, then removes the plaintext copy', async () => {
    const { db, drafts } = setup();
    const local = plain();
    expect(await drafts.migrateLocalDraft(A, retail, local)).toEqual({ migrated: true });
    expect(local.loadDraft(A, retail).status).toBe('none');
    expect((await drafts.loadDraft(A, retail)).draft.survey_id).toBe('old-1');
    expect(await db.drafts.count()).toBe(1);
  });

  it('never overwrites a newer encrypted draft and keeps the plaintext one', async () => {
    const { drafts } = setup();
    await drafts.saveDraft(A, retail, { surveyId: 'new-1', startedAt: 's1', state: state() });
    const local = plain();
    expect(await drafts.migrateLocalDraft(A, retail, local)).toMatchObject({ migrated: false, kept: 'encrypted_draft_exists' });
    expect(local.loadDraft(A, retail).status).toBe('ok');
    expect((await drafts.loadDraft(A, retail)).draft.survey_id).toBe('new-1');
  });

  it('an old-version plaintext draft stays incompatible after migration', async () => {
    const { drafts } = setup();
    const local = plain();
    const newer = { ...retail, version: retail.version + 1 };
    // the old draft is incompatible with the newer config; migration must not relabel it
    expect((await drafts.migrateLocalDraft(A, newer, local)).migrated).toBe(true);
    expect((await drafts.loadDraft(A, newer)).status).toBe('incompatible');
  });

  it('does nothing when there is no plaintext draft, and ignores other accounts', async () => {
    const { drafts } = setup();
    const local = plain();
    expect(await drafts.migrateLocalDraft(B, retail, local)).toEqual({ migrated: false });
    expect(await drafts.migrateLocalDraft(A, customer, local)).toEqual({ migrated: false });
    expect(local.loadDraft(A, retail).status).toBe('ok');
  });
});

describe('Dexie v2 -> v3 upgrade keeps queue and photos', () => {
  it('adds the drafts store without touching existing data', async () => {
    const name = `draft-db-${n++}`;
    const v2 = new Dexie(name);
    v2.version(1).stores({ attachments: 'attachment_id, survey_id, owner_id' });
    v2.version(2).stores({ attachments: 'attachment_id, survey_id, owner_id', surveys: 'survey_id, owner_id, status, survey_type, next_retry_at', keys: 'key_id' });
    await v2.attachments.put({ attachment_id: 'p', survey_id: 's', owner_id: 'oid-a', tenant_id: 't1', blob: new Blob(['x']), sha256: 'h', size_bytes: 1 });
    await v2.surveys.put({ survey_id: 's', owner_id: 'oid-a', status: 'open', survey_type: 'x', next_retry_at: null });
    v2.close();
    const db = createLuandaDb(name);
    await db.open();
    expect(db.tables.map((t) => t.name).sort()).toEqual(['attachments', 'drafts', 'keys', 'surveys']);
    expect(await db.surveys.count()).toBe(1);
    expect((await createAttachmentStore(name).getPhoto(A, 'p')).blob.size).toBe(1);
    expect(await getOwnerKey(db, A)).toBeTruthy();
  });
});
