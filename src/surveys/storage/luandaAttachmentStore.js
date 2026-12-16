// Owner-bound storage for retail photos in its OWN IndexedDB database.
// The legacy AfricellSurveyDB (offlineDB.js) is deliberately not touched.
// Records stay `upload_status: 'pending'` until Phase 4 syncs them.
// Isolation by owner is a policy/usability control, not a security boundary.

import { StorageError } from './luandaLocalStore.js';
import { createLuandaDb, LUANDA_DB } from './luandaDb.js';
import {
  decryptBlob, encryptBlob, getOwnerKey, isCryptoAvailable,
} from '../security/localCrypto.js';

export const ATTACHMENTS_DB = LUANDA_DB;

function mapError(err) {
  if (err?.name === 'QuotaExceededError' || err?.inner?.name === 'QuotaExceededError') {
    return new StorageError('Sem espaço para guardar a fotografia.', err);
  }
  return new StorageError('Não foi possível guardar a fotografia no dispositivo.', err);
}

export function createAttachmentStore(dbName = ATTACHMENTS_DB, { encrypt = isCryptoAvailable() } = {}) {
  const db = createLuandaDb(dbName);

  const hydrate = async (record, owner) => {
    if (!record.encrypted) return record;
    const { box, ...rest } = record;
    return { ...rest, blob: await decryptBlob(await getOwnerKey(db, owner), box) };
  };

  const own = (record, owner) =>
    !!record && record.owner_id === owner.ownerId && record.tenant_id === owner.tenantId;

  return {
    db,

    async putPhoto(owner, surveyId, { attachment_id, blob, mime_type, size_bytes, sha256 }, { now = new Date().toISOString() } = {}) {
      try {
        // New photos are encrypted at rest (AES-GCM, per-owner key). Legacy
        // plaintext records (encrypted: undefined) stay readable.
        const stored = encrypt
          ? { encrypted: true, box: await encryptBlob(await getOwnerKey(db, owner), blob) }
          : { encrypted: false, blob };
        await db.attachments.put({
          attachment_id, survey_id: surveyId, owner_id: owner.ownerId, tenant_id: owner.tenantId,
          kind: 'photo', ...stored, mime_type, size_bytes, sha256, created_at: now, upload_status: 'pending',
        });
      } catch (err) {
        throw mapError(err);
      }
    },

    /** Returns the record only for its owner; otherwise undefined. */
    async getPhoto(owner, attachmentId) {
      const record = await db.attachments.get(attachmentId);
      if (!own(record, owner)) return undefined;
      return hydrate(record, owner);
    },

    /** Metadata only (no decrypt): used to verify a manifest cheaply. */
    async getMeta(owner, attachmentId) {
      const record = await db.attachments.get(attachmentId);
      if (!own(record, owner)) return undefined;
      const { blob: _b, box: _x, ...meta } = record;
      return meta;
    },

    async setUploadStatus(owner, attachmentId, upload_status) {
      const record = await db.attachments.get(attachmentId);
      if (own(record, owner)) await db.attachments.update(attachmentId, { upload_status });
    },

    async listForSurvey(owner, surveyId) {
      const rows = await db.attachments.where('survey_id').equals(surveyId).toArray();
      return Promise.all(rows.filter((r) => own(r, owner)).map((r) => hydrate(r, owner)));
    },

    async deletePhoto(owner, attachmentId) {
      const record = await db.attachments.get(attachmentId);
      if (own(record, owner)) await db.attachments.delete(attachmentId);
    },

    /** Explicit discard of an unfinished interview only. Never called on logout. */
    async deleteForSurvey(owner, surveyId) {
      const rows = await db.attachments.where('survey_id').equals(surveyId).toArray();
      const mine = rows.filter((r) => own(r, owner)).map((r) => r.attachment_id);
      await db.attachments.bulkDelete(mine);
    },

    /** Count of other accounts' photos on this device; never reads their blobs. */
    async countOtherOwners(owner) {
      return db.attachments.where('owner_id').notEqual(owner.ownerId).count();
    },
  };
}

let shared;
export function getAttachmentStore() {
  shared ||= createAttachmentStore();
  return shared;
}
