import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { StorageError } from './luandaLocalStore.js';
import { createAttachmentStore } from './luandaAttachmentStore.js';

const A = { ownerId: 'oid-a', tenantId: 't1' };
const B = { ownerId: 'oid-b', tenantId: 't1' };
let n = 0;
const fresh = () => createAttachmentStore(`test-db-${n++}`);
const photo = (id) => ({ attachment_id: id, blob: new Blob(['jpeg']), mime_type: 'image/jpeg', size_bytes: 4, sha256: 'h' });

describe('luandaAttachmentStore', () => {
  it('stores a photo as pending with owner and survey binding', async () => {
    const s = fresh();
    await s.putPhoto(A, 'sid-1', photo('p1'), { now: 'T' });
    const rec = await s.getPhoto(A, 'p1');
    expect(rec).toMatchObject({ attachment_id: 'p1', survey_id: 'sid-1', owner_id: 'oid-a', kind: 'photo', upload_status: 'pending', created_at: 'T', size_bytes: 4 });
    expect(rec.blob.size).toBe(4);
  });

  it('isolates owners: B cannot read, list or delete A\'s photos', async () => {
    const s = fresh();
    await s.putPhoto(A, 'sid-1', photo('p1'));
    expect(await s.getPhoto(B, 'p1')).toBeUndefined();
    expect(await s.listForSurvey(B, 'sid-1')).toEqual([]);
    await s.deletePhoto(B, 'p1');
    await s.deleteForSurvey(B, 'sid-1');
    expect(await s.getPhoto(A, 'p1')).toBeDefined();
  });

  it('counts other accounts\' photos without exposing them', async () => {
    const s = fresh();
    await s.putPhoto(A, 'sid-1', photo('p1'));
    await s.putPhoto(A, 'sid-2', photo('p2'));
    expect(await s.countOtherOwners(B)).toBe(2);
    expect(await s.countOtherOwners(A)).toBe(0);
  });

  it('deleteForSurvey removes only that survey\'s photos for the owner', async () => {
    const s = fresh();
    await s.putPhoto(A, 'sid-1', photo('p1'));
    await s.putPhoto(A, 'sid-2', photo('p2'));
    await s.deleteForSurvey(A, 'sid-1');
    expect(await s.getPhoto(A, 'p1')).toBeUndefined();
    expect(await s.getPhoto(A, 'p2')).toBeDefined();
  });

  it('replacing the same attachment id keeps one record', async () => {
    const s = fresh();
    await s.putPhoto(A, 'sid-1', photo('p1'));
    await s.putPhoto(A, 'sid-1', photo('p1'));
    expect(await s.listForSurvey(A, 'sid-1')).toHaveLength(1);
  });

  it('maps storage failures to a Portuguese StorageError', async () => {
    const s = fresh();
    s.db.attachments.put = async () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
    await expect(s.putPhoto(A, 'sid-1', photo('p1'))).rejects.toThrow(StorageError);
    await expect(s.putPhoto(A, 'sid-1', photo('p1'))).rejects.toThrow(/espaço/);
  });

  it('uses its own database, not the legacy AfricellSurveyDB', () => {
    expect(fresh().db.name).not.toBe('AfricellSurveyDB');
  });
});
