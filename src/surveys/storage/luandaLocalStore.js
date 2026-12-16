// Owner-scoped localStorage persistence for Luanda drafts and completed
// interviews (Phase 2 interim store; Dexie + sync arrive in Phase 4).
//
// Key layout (ids are URI-encoded so ":" is always a separator):
//   luanda:v1:{tenant}:{owner}:{surveyType}:draft
//   luanda:v1:{tenant}:{owner}:{surveyType}:completed:{surveyId}
//
// Isolation here is a policy/usability control, not a security boundary.
// Records are plaintext until local encryption lands (D16); the customer
// survey collects no names or phone numbers.
// Nothing is ever deleted except by an explicit clearDraft().

import { isDraftCompatible, makeDraft } from '../engine/drafts.js';

export const COMPLETED_NOT_SYNCED = 'completed_not_synced';
const ROOT = 'luanda:v1';

export class StorageError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'StorageError';
    this.cause = cause;
  }
}

const enc = encodeURIComponent;
const ownerPrefix = (owner, type) => `${ROOT}:${enc(owner.tenantId)}:${enc(owner.ownerId)}:${type}`;
const draftKey = (owner, type) => `${ownerPrefix(owner, type)}:draft`;
const completedKey = (owner, type, surveyId) => `${ownerPrefix(owner, type)}:completed:${enc(surveyId)}`;

function assertOwner(owner) {
  if (!owner?.ownerId || !owner?.tenantId) throw new StorageError('Sessão inválida: utilizador não identificado.');
}

function isQuota(err) {
  return err && (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
}

function allKeys(storage) {
  const keys = [];
  for (let i = 0; i < storage.length; i += 1) keys.push(storage.key(i));
  return keys;
}

export function createLuandaStore(storage = globalThis.localStorage) {
  const write = (key, value) => {
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch (err) {
      if (isQuota(err)) {
        throw new StorageError('Sem espaço de armazenamento no dispositivo. Sincronize ou liberte espaço antes de continuar.', err);
      }
      throw new StorageError('Não foi possível guardar no dispositivo.', err);
    }
  };

  const read = (key) => {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  const belongsTo = (record, owner) =>
    !!record && record.owner_id === owner.ownerId && record.tenant_id === owner.tenantId;

  return {
    saveDraft(owner, config, { surveyId, startedAt, state }, { now } = {}) {
      assertOwner(owner);
      write(draftKey(owner, config.type), {
        ...makeDraft(config, state, { now }),
        owner_id: owner.ownerId,
        tenant_id: owner.tenantId,
        survey_id: surveyId,
        started_at: startedAt,
      });
    },

    /** @returns {{status: 'none'|'ok'|'incompatible', draft?: object, reason?: string}} */
    loadDraft(owner, config) {
      assertOwner(owner);
      const draft = read(draftKey(owner, config.type));
      if (!draft || !belongsTo(draft, owner)) return { status: 'none' };
      const compat = isDraftCompatible(draft, config);
      if (!compat.ok) return { status: 'incompatible', draft, reason: compat.reason };
      return { status: 'ok', draft };
    },

    /** Explicit discard only. */
    clearDraft(owner, type) {
      assertOwner(owner);
      storage.removeItem(draftKey(owner, type));
    },

    saveCompleted(owner, config, { surveyId, startedAt, state, envelope, completedAt }) {
      assertOwner(owner);
      write(completedKey(owner, config.type, surveyId), {
        owner_id: owner.ownerId,
        tenant_id: owner.tenantId,
        survey_id: surveyId,
        survey_type: config.type,
        survey_version: config.version,
        schema_version: config.schemaVersion,
        started_at: startedAt,
        completed_at: completedAt,
        status: COMPLETED_NOT_SYNCED,
        state,
        envelope,
      });
    },

    listCompleted(owner, type) {
      assertOwner(owner);
      const prefix = `${ownerPrefix(owner, type)}:completed:`;
      return allKeys(storage)
        .filter((k) => k.startsWith(prefix))
        .map(read)
        .filter((r) => belongsTo(r, owner))
        .sort((a, b) => (a.completed_at || '').localeCompare(b.completed_at || ''));
    },

    /** Raw completed entries incl. unparsable ones, for the one-time migration. */
    listCompletedRaw(owner, type) {
      assertOwner(owner);
      const prefix = `${ownerPrefix(owner, type)}:completed:`;
      return allKeys(storage)
        .filter((k) => k.startsWith(prefix))
        .map((key) => ({ key, record: read(key) }));
    },

    /** Removes one completed entry. Only the migration calls this, after read-back verification. */
    removeCompletedKey(key) {
      storage.removeItem(key);
    },

    /**
     * Number of drafts and completed interviews of OTHER accounts on this
     * device. Counts keys only; never parses another owner's content.
     */
    countOtherOwners(owner, type) {
      assertOwner(owner);
      const own = `${ownerPrefix(owner, type)}:`;
      return allKeys(storage).filter((k) => {
        if (!k.startsWith(`${ROOT}:`) || k.startsWith(own)) return false;
        const parts = k.split(':');
        return parts[4] === type && (parts[5] === 'draft' || parts[5] === 'completed');
      }).length;
    },
  };
}
