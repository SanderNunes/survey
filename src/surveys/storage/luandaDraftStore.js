// Encrypted, owner-scoped storage for IN-PROGRESS interviews (Phase 4B).
// Replaces the plaintext localStorage drafts of Phases 2/3: retail drafts can
// hold seller phone and GPS. AES-GCM per-owner key (see localCrypto, D16).
//
// Nothing is removed except by an explicit clearDraft(), or by the one-time
// migration after the encrypted copy has been read back and compared.
// There is NO plaintext fallback: if IndexedDB fails, the caller sees an error.

import { isDraftCompatible, makeDraft } from '../engine/drafts.js';
import {
  canonicalJson, decryptJson, encryptJson, getOwnerKey, isCryptoAvailable,
} from '../security/localCrypto.js';
import { StorageError } from './luandaLocalStore.js';

const draftKey = (o, type) => `${o.tenantId}:${o.ownerId}:${type}`;
const own = (r, o) => !!r && r.owner_id === o.ownerId && r.tenant_id === o.tenantId;

function assertOwner(o) {
  if (!o?.ownerId || !o?.tenantId) throw new StorageError('Sessão inválida: utilizador não identificado.');
}

export function createDraftStore(db, { now = () => new Date().toISOString() } = {}) {
  if (!isCryptoAvailable()) throw new StorageError('Este browser não suporta armazenamento seguro de rascunhos.');

  const wrap = (err, msg) => {
    const quota = err?.name === 'QuotaExceededError' || err?.inner?.name === 'QuotaExceededError';
    return new StorageError(
      quota ? 'Sem espaço de armazenamento no dispositivo. Sincronize ou liberte espaço antes de continuar.' : msg,
      err,
    );
  };

  /** Encrypts a draft object exactly as given (keeps its version metadata). */
  const putDraft = async (owner, type, draft) => {
    try {
      await db.drafts.put({
        draft_key: draftKey(owner, type), owner_id: owner.ownerId, tenant_id: owner.tenantId,
        survey_type: type, updated_at: now(),
        box: await encryptJson(await getOwnerKey(db, owner), draft),
      });
    } catch (err) {
      throw wrap(err, 'Não foi possível guardar o rascunho no dispositivo.');
    }
  };

  return {
    async saveDraft(owner, config, { surveyId, startedAt, state }, { now: at } = {}) {
      assertOwner(owner);
      await putDraft(owner, config.type, {
        ...makeDraft(config, state, { now: at }),
        owner_id: owner.ownerId, tenant_id: owner.tenantId, survey_id: surveyId, started_at: startedAt,
      });
    },

    /** @returns {Promise<{status: 'none'|'ok'|'incompatible', draft?: object, reason?: string}>} */
    async loadDraft(owner, config) {
      assertOwner(owner);
      const row = await db.drafts.get(draftKey(owner, config.type));
      if (!own(row, owner)) return { status: 'none' };
      let draft;
      try {
        draft = await decryptJson(await getOwnerKey(db, owner), row.box);
      } catch (err) {
        // Never pretend there is no draft: the data exists but cannot be read.
        throw new StorageError('Não foi possível ler o rascunho guardado neste dispositivo.', err);
      }
      if (!own(draft, owner)) return { status: 'none' };
      const compat = isDraftCompatible(draft, config);
      return compat.ok ? { status: 'ok', draft } : { status: 'incompatible', draft, reason: compat.reason };
    },

    /** Explicit discard only. */
    async clearDraft(owner, type) {
      assertOwner(owner);
      const row = await db.drafts.get(draftKey(owner, type));
      if (own(row, owner)) await db.drafts.delete(row.draft_key);
    },

    /** Other accounts' drafts on this device: count only, never decrypted. */
    async countOtherOwners(owner) {
      assertOwner(owner);
      return db.drafts.where('owner_id').notEqual(owner.ownerId).count();
    },

    /**
     * One-time move of a plaintext localStorage draft into the encrypted store.
     * Removes the plaintext copy only after the encrypted one reads back equal.
     * @returns {Promise<{migrated: boolean, kept?: string}>}
     */
    async migrateLocalDraft(owner, config, localStore) {
      assertOwner(owner);
      const found = localStore.loadDraft(owner, config);
      if (found.status === 'none' || !found.draft) return { migrated: false };
      if (await db.drafts.get(draftKey(owner, config.type))) {
        return { migrated: false, kept: 'encrypted_draft_exists' }; // never overwrite a newer encrypted draft
      }
      try {
        const d = found.draft; // stored AS IS: an old-version draft must stay incompatible
        await putDraft(owner, config.type, d);
        const row = await db.drafts.get(draftKey(owner, config.type));
        const back = await decryptJson(await getOwnerKey(db, owner), row.box);
        if (canonicalJson(back.state) !== canonicalJson(d.state) || back.survey_id !== d.survey_id) {
          await db.drafts.delete(row.draft_key);
          return { migrated: false, kept: 'verify_failed' };
        }
        localStore.clearDraft(owner, config.type);
        return { migrated: true };
      } catch (err) {
        return { migrated: false, kept: err?.message || 'error' };
      }
    },
  };
}
