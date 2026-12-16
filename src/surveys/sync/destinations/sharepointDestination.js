// SharePoint destination: delegated MSAL/Graph through the existing PnP `sp`.
// UNVERIFIED against a real site until the non-production run (T48); every
// call here is exercised only against fakes in unit tests.

import '@pnp/sp/attachments';
import { isSharePointItemNotFoundError } from '@/services/preLaunchSync.service';
import { getSurvey } from '../../registry.js';
import { SyncError } from '../errors.js';
import { toSharePointFields } from '../luandaSurveyMapper.js';
import { LIST_NAMES } from '../schema.js';

const esc = (v) => String(v ?? '').replace(/'/g, "''");

async function findBySurveyId(list, surveyId) {
  const rows = await list.items.select('Id', 'SurveyId', 'PayloadHash').filter(`SurveyId eq '${esc(surveyId)}'`).top(1)();
  return rows[0] || null;
}

/** Survey item: look up by unique SurveyId first (a lost acknowledgement is harmless). */
export function createSharePointSurveyDestination({ getSp }) {
  return {
    name: 'sharepoint',
    async send({ record, payload }) {
      const sp = getSp();
      if (!sp?.web) throw new SyncError('retryable', 'SharePoint not initialized');
      const listName = LIST_NAMES[record.survey_type];
      if (!listName) throw new SyncError('permanent', `no list for ${record.survey_type}`);
      const list = sp.web.lists.getByTitle(listName);
      try {
        const existing = await findBySurveyId(list, record.survey_id);
        if (existing) {
          if (existing.PayloadHash === record.payload_hash) return { item_id: existing.Id ?? existing.ID, verified: true, existing: true };
          throw new SyncError('conflict', 'SurveyId already exists with a different payload');
        }
        await list.items.add(toSharePointFields(getSurvey(record.survey_type).config, record, payload.envelope));
        const back = await findBySurveyId(list, record.survey_id);
        if (!back || back.PayloadHash !== record.payload_hash) throw new SyncError('retryable', 'read-back verification failed');
        return { item_id: back.Id ?? back.ID, verified: true };
      } catch (err) {
        if (err instanceof SyncError) throw err;
        if (isSharePointItemNotFoundError(err)) throw new SyncError('permanent', `SharePoint list "${listName}" not found`, { cause: err });
        throw err;
      }
    },
  };
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function downloadAttachment(att) {
  if (typeof att.getBuffer === 'function') return att.getBuffer();
  return (await att.getBlob()).arrayBuffer();
}

/**
 * Photos are ATTACHMENTS of the survey item, so they inherit the list's
 * own-items-only permissions (no separate library). Needs the item to exist:
 * the engine runs this only after the survey destination is done. Each file
 * is verified by downloading it and comparing byte length AND SHA-256.
 * Name: `<surveyId>_<attachmentId>.jpg`.
 */
export function createSharePointPhotoDestination({ getSp }) {
  return {
    name: 'attachments',
    async send({ owner, record, attachments }) {
      const sp = getSp();
      if (!sp?.web) throw new SyncError('retryable', 'SharePoint not initialized');
      const itemId = record.destinations.sharepoint?.receipt?.item_id;
      if (!itemId) throw new SyncError('permanent', 'no SharePoint item to attach photos to');
      const listName = LIST_NAMES[record.survey_type];
      const item = sp.web.lists.getByTitle(listName).items.getById(itemId);
      const existing = new Set((await item.attachmentFiles()).map((a) => a.FileName));
      const done = [];
      for (const ref of record.attachments) {
        const name = `${record.survey_id}_${ref.attachment_id}.jpg`;
        if (!existing.has(name)) {
          const photo = await attachments.getPhoto(owner, ref.attachment_id);
          if (!photo) throw new SyncError('permanent', `local photo ${ref.attachment_id} is missing`);
          await item.attachmentFiles.add(name, await photo.blob.arrayBuffer());
        }
        const back = await downloadAttachment(item.attachmentFiles.getByName(name));
        const sha = hex(await globalThis.crypto.subtle.digest('SHA-256', back));
        if (back.byteLength !== ref.size_bytes || sha !== ref.sha256) {
          throw new SyncError('retryable', `attachment ${name} failed verification`);
        }
        done.push(ref.attachment_id);
      }
      return { uploaded: done, item_id: itemId, verified: done.length === record.attachments.length };
    },
  };
}
