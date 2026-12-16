// Durable, owner-scoped queue of completed Luanda interviews (Phase 4).
//
// * Payload (`state`, `envelope`) is AES-GCM encrypted at rest (see localCrypto).
// * enqueue() verifies the photo manifest and writes the record in ONE
//   transaction: an interview never exists without its photos being present.
// * Every read/write is scoped to the signed-in owner. Other accounts' records
//   can only be counted. There is no general delete: a payload is purged only
//   after every required destination is verified (purgeVerified).
// Isolation by owner is a policy/usability control, not a security boundary.

import { StorageError } from './luandaLocalStore.js';
import {
  canonicalJson, decryptJson, encryptJson, getOwnerKey, isCryptoAvailable, sha256OfText,
} from '../security/localCrypto.js';

export const DESTINATIONS = Object.freeze(['supabase', 'sharepoint', 'attachments']);
const pendingDest = () => ({ status: 'pending', attempts: 0, next_retry_at: null, last_error: null, receipt: null });
const disabledDest = () => ({ status: 'disabled', attempts: 0, next_retry_at: null, last_error: null, receipt: null });

function photoRefs(envelope) {
  return envelope.answers
    .filter((a) => a.type === 'PHOTO')
    .map((a) => ({
      attachment_id: a.answer.attachment_id,
      sha256: a.answer.sha256,
      size_bytes: a.answer.size_bytes,
      mime_type: a.answer.mime_type,
    }));
}

/** Seller phone and GPS kept (encrypted) after sync only for the retail duplicate warning. */
export const DUP_SIGNATURE_RETENTION_DAYS = 30; // 30 days confirmed by the project owner; Legal/D9 may still change it

function signatureOf(envelope) {
  const get = (id) => envelope?.answers?.find((a) => a.id === id)?.answer;
  const gps = get('gps');
  return {
    phone: get('seller_phone') ?? null,
    gps: gps?.status === 'captured'
      ? { status: 'captured', latitude: gps.latitude, longitude: gps.longitude, accuracy_m: gps.accuracy_m }
      : null,
  };
}

const own = (r, owner) => !!r && r.owner_id === owner.ownerId && r.tenant_id === owner.tenantId;

export function createQueueStore(db, { encrypt = isCryptoAvailable(), now = () => new Date().toISOString() } = {}) {
  const seal = async (owner, value) =>
    (encrypt ? { enc: true, box: await encryptJson(await getOwnerKey(db, owner), value) } : { enc: false, value });
  const open = async (owner, sealed) =>
    (sealed.enc ? decryptJson(await getOwnerKey(db, owner), sealed.box) : sealed.value);

  return {
    db,

    /**
     * @param {object} p {surveyId, startedAt, completedAt, state, envelope, campaignId?,
     *                    modeUnknown?, required: ['sharepoint', 'supabase'?]}
     * @returns {Promise<{record: object, created: boolean}>} idempotent on survey_id
     */
    async enqueue(owner, config, p) {
      const manifest = photoRefs(p.envelope);
      const required = new Set(p.required || ['sharepoint']);
      if (manifest.length) required.add('attachments');
      const payload_hash = await sha256OfText(canonicalJson({
        survey_id: p.surveyId, survey_type: config.type, survey_version: config.version,
        schema_version: config.schemaVersion, started_at: p.startedAt, completed_at: p.completedAt,
        envelope: p.envelope,
      }));
      const payload = {
        state: await seal(owner, p.state),
        envelope: await seal(owner, p.envelope),
      };
      const record = {
        survey_id: p.surveyId,
        owner_id: owner.ownerId,
        tenant_id: owner.tenantId,
        interviewer: owner.displayName ?? null,
        survey_type: config.type,
        survey_version: config.version,
        schema_version: config.schemaVersion,
        campaign_id: p.campaignId ?? null,
        collected_while_mode_unknown: !!p.modeUnknown,
        started_at: p.startedAt,
        completed_at: p.completedAt,
        queued_at: now(),
        payload_hash,
        ...payload,
        attachments: manifest,
        destinations: Object.fromEntries(
          DESTINATIONS.map((d) => [d, required.has(d) ? pendingDest() : disabledDest()]),
        ),
        status: 'open',
        next_retry_at: null,
        lease: null,
        receipt: null,
      };
      try {
        return await db.transaction('rw', db.surveys, db.attachments, async () => {
          const existing = await db.surveys.get(p.surveyId);
          if (existing) {
            if (!own(existing, owner)) throw new StorageError('Identificador de inquérito já existe noutra conta.');
            return { record: existing, created: false };
          }
          for (const ref of manifest) {
            const meta = await db.attachments.get(ref.attachment_id);
            if (!own(meta, owner) || meta.sha256 !== ref.sha256 || meta.size_bytes !== ref.size_bytes) {
              throw new StorageError('A fotografia do inquérito não está disponível. Tire-a novamente.');
            }
          }
          await db.surveys.add(record);
          return { record, created: true };
        });
      } catch (err) {
        if (err instanceof StorageError) throw err;
        const quota = err?.name === 'QuotaExceededError' || err?.inner?.name === 'QuotaExceededError';
        throw new StorageError(
          quota
            ? 'Sem espaço de armazenamento no dispositivo. Sincronize ou liberte espaço antes de continuar.'
            : 'Não foi possível guardar o inquérito no dispositivo.',
          err,
        );
      }
    },

    async get(owner, surveyId) {
      const r = await db.surveys.get(surveyId);
      return own(r, owner) ? r : undefined;
    },

    async list(owner) {
      const rows = await db.surveys.where('owner_id').equals(owner.ownerId).toArray();
      return rows.filter((r) => own(r, owner)).sort((a, b) => a.completed_at.localeCompare(b.completed_at));
    },

    async listOpen(owner) {
      return (await this.list(owner)).filter((r) => r.status === 'open');
    },

    async countOtherOwners(owner) {
      return db.surveys.where('owner_id').notEqual(owner.ownerId).count();
    },

    /** Decrypted payload of the owner's own record. */
    async readPayload(owner, surveyId) {
      const r = await this.get(owner, surveyId);
      if (!r || !r.envelope) return undefined;
      return { state: await open(owner, r.state), envelope: await open(owner, r.envelope) };
    },

    /** Atomic read-modify-write of one of the owner's records. */
    async update(owner, surveyId, mutate) {
      return db.transaction('rw', db.surveys, async () => {
        const r = await db.surveys.get(surveyId);
        if (!own(r, owner)) return undefined;
        const next = mutate(structuredClone(r)) ?? r;
        await db.surveys.put(next);
        return next;
      });
    },

    /**
     * Claim a lease. Returns the record if claimed. Expired leases are taken
     * over, which re-queues work interrupted by a closed tab (T45).
     */
    async claim(owner, surveyId, holder, leaseMs, at = Date.now()) {
      let claimed = false;
      const rec = await this.update(owner, surveyId, (r) => {
        if (r.status !== 'open') return r;
        if (r.lease && r.lease.until > at && r.lease.holder !== holder) return r;
        r.lease = { holder, until: at + leaseMs };
        claimed = true;
        return r;
      });
      return claimed ? rec : null;
    },

    async release(owner, surveyId, holder) {
      return this.update(owner, surveyId, (r) => {
        if (r.lease?.holder === holder) r.lease = null;
        return r;
      });
    },

    /**
     * Signatures {survey_id, phone, gps} of the owner's earlier retail interviews,
     * for the duplicate WARNING only. Open records are read from their payload;
     * synced ones from the encrypted dup_sig, which is dropped after the retention.
     */
    async signatures(owner, { at = Date.now() } = {}) {
      const out = [];
      for (const r of await this.list(owner)) {
        if (r.survey_type !== 'luanda_retail') continue;
        if (r.envelope) {
          out.push({ survey_id: r.survey_id, ...signatureOf(await open(owner, r.envelope)) });
        } else if (r.dup_sig) {
          const expired = at - Date.parse(r.completed_at) > DUP_SIGNATURE_RETENTION_DAYS * 86_400_000;
          if (expired) await this.update(owner, r.survey_id, (x) => { x.dup_sig = null; return x; });
          else out.push({ survey_id: r.survey_id, ...(await open(owner, r.dup_sig)) });
        }
      }
      return out;
    },

    /**
     * Drops the local payload once everything required is verified. Keeps a
     * minimal receipt. Refuses (returns false) if anything is not done.
     */
    async purgeVerified(owner, surveyId) {
      const r = await this.get(owner, surveyId);
      if (!r || r.status !== 'open') return false;
      const required = Object.values(r.destinations).filter((d) => d.status !== 'disabled');
      if (required.some((d) => d.status !== 'done')) return false;
      let dupSig = null;
      if (r.survey_type === 'luanda_retail' && r.envelope) {
        dupSig = await seal(owner, signatureOf(await open(owner, r.envelope)));
      }
      await db.transaction('rw', db.surveys, db.attachments, async () => {
        const fresh = await db.surveys.get(surveyId);
        await db.surveys.put({
          ...fresh,
          state: null,
          envelope: null,
          dup_sig: dupSig,
          status: 'synced',
          lease: null,
          receipt: {
            survey_id: fresh.survey_id,
            completed_at: fresh.completed_at,
            payload_hash: fresh.payload_hash,
            synced_at: now(),
            items: Object.fromEntries(Object.entries(fresh.destinations).map(([k, d]) => [k, d.receipt])),
          },
        });
        for (const a of fresh.attachments) {
          const meta = await db.attachments.get(a.attachment_id);
          if (own(meta, owner)) await db.attachments.delete(a.attachment_id);
        }
      });
      return true;
    },
  };
}

/**
 * One-time move of Phase 2/3 `completed_not_synced` localStorage records into
 * the durable queue. Idempotent by survey_id. A localStorage entry is removed
 * ONLY after the queued record has been read back and its hash matches; entries
 * that cannot be parsed or queued are kept and reported, never deleted.
 */
export async function migrateLocalCompleted({ owner, configs, localStore, queue, required }) {
  const report = { migrated: 0, alreadyQueued: 0, kept: [] };
  for (const config of configs) {
    for (const { key, record } of localStore.listCompletedRaw(owner, config.type)) {
      if (!record || record.owner_id !== owner.ownerId || !record.state || !record.envelope) {
        report.kept.push({ key, reason: 'unreadable' });
        continue;
      }
      try {
        const { record: queued, created } = await queue.enqueue(owner, config, {
          surveyId: record.survey_id,
          startedAt: record.started_at,
          completedAt: record.completed_at,
          state: record.state,
          envelope: record.envelope,
          required,
        });
        const back = await queue.readPayload(owner, queued.survey_id);
        if (!back || canonicalJson(back.envelope) !== canonicalJson(record.envelope)) {
          report.kept.push({ key, reason: 'verify_failed' });
          continue;
        }
        localStore.removeCompletedKey(key);
        if (created) report.migrated += 1; else report.alreadyQueued += 1;
      } catch (err) {
        report.kept.push({ key, reason: err?.message || 'error' });
      }
    }
  }
  return report;
}
