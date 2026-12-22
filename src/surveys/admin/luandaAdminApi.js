// SharePoint access for the admin "Luanda" tab. Uses the signed-in admin's own
// delegated token through the existing PnP `sp`; SharePoint itself decides what
// that account may read or change (site owners only). Nothing is cached.
import '@pnp/sp/attachments';
import { normalizeRows } from '../quality/importExport.js';

export const CUSTOMER_LIST = 'Luanda_Customer_Survey';
export const RETAIL_LIST = 'Luanda_Retail_Survey';
export const CAMPAIGN_LIST = 'Luanda_Campaigns';
export const MODES = ['active', 'paused', 'disabled'];

const META = ['Id', 'Created', 'SurveyId', 'PayloadHash', 'SurveyType', 'SurveyVersion', 'SchemaVersion', 'CampaignId',
  'OwnerId', 'Interviewer', 'StartedAt', 'CompletedAt', 'DurationSeconds', 'CollectedModeUnknown', 'ResponsesJson'];
const RETAIL_EXTRA = ['Q12GpsLat', 'Q12GpsLng', 'Q12GpsAccM', 'Q12GpsState', 'Q14BrandingPhotoFile', 'Q14BrandingPhotoSha'];

/** Attachment id of the branding photo, read from the stored interview (source of truth). */
export const attachmentIdOf = (envelope) => envelope?.answers?.find((a) => a.id === 'branding_photo')?.answer?.attachment_id ?? null;

/**
 * Photos are attachments named `<surveyId>_<attachmentId>.jpg`; the list column only holds the id.
 * Returns the file name to download from the item's attachment list, or null.
 */
export function pickAttachment(files, { name, attachmentId }) {
  const names = (files ?? []).map((f) => f.FileName).filter(Boolean);
  if (name && names.includes(name)) return name;
  if (attachmentId) {
    const hit = names.find((n) => n.endsWith(`_${attachmentId}.jpg`) || n.includes(attachmentId));
    if (hit) return hit;
  }
  const images = names.filter((n) => /\.(jpe?g|png|webp)$/i.test(n));
  return images.length === 1 ? images[0] : null;
}

export const isListMissing = (err) =>
  err?.status === 404 || /does not exist|not found|list .* not/i.test(String(err?.message ?? ''));

async function readAll(query) {
  const all = [];
  for await (const page of query.top(4999)) all.push(...page);
  return all;
}

export function createLuandaAdminApi(sp) {
  const need = () => {
    if (!sp?.web) throw new Error('SharePoint not initialized');
    return sp.web.lists;
  };

  async function readList(name, fields, filter) {
    try {
      let q = need().getByTitle(name).items.select(...fields);
      if (filter) q = q.filter(filter);
      return { rows: await readAll(q), missing: false };
    } catch (err) {
      if (isListMissing(err)) return { rows: [], missing: true };
      throw err;
    }
  }

  return {
    /** Both survey lists, normalised for the quality module; keeps the list item id per survey. */
    async loadSurveys() {
      // `failed` lists are reported beside the other list's data (partial failure), never thrown away.
      const out = { records: [], unreadable: [], conflicts: [], missing: [], failed: [], index: {} };
      for (const [list, fields] of [[CUSTOMER_LIST, META], [RETAIL_LIST, [...META, ...RETAIL_EXTRA]]]) {
        let read;
        try { read = await readList(list, fields); } catch { out.failed.push(list); continue; }
        const { rows, missing } = read;
        if (missing) { out.missing.push(list); continue; }
        const n = normalizeRows(rows, { defaultType: list.toLowerCase() });
        const created = new Map(rows.map((r) => [r.SurveyId, r.Created]));
        out.records.push(...n.records.map((rec) => ({ ...rec, created_at: created.get(rec.survey_id) ?? null })));
        out.unreadable.push(...n.unreadable.map((u) => ({ ...u, list })));
        out.conflicts.push(...n.conflicts);
        const byId = new Map(n.records.map((x) => [x.survey_id, x]));
        for (const r of rows) {
          if (!r.SurveyId) continue;
          const seen = out.index[r.SurveyId];
          const ids = seen?.list === list ? [...seen.ids, r.Id] : [r.Id];
          const stored = r.Q14BrandingPhotoFile || null;
          const attachmentId = attachmentIdOf(byId.get(r.SurveyId)?.envelope) ?? (stored && !/\.\w{3,4}$/.test(stored) ? stored : null);
          const photoName = attachmentId ? `${r.SurveyId}_${attachmentId}.jpg` : (stored || null);
          out.index[r.SurveyId] = { list, id: r.Id, ids, attachmentId, photoName };
        }
      }
      return out;
    },

    /** The signed-in interviewer's own interviews of one list (by stable OwnerId). A missing list reads as empty. */
    async loadMyRows(list, ownerId) {
      const esc = String(ownerId).replace(/'/g, "''");
      const { rows, missing } = await readList(list, ['SurveyId', 'CompletedAt', 'ResponsesJson'], `OwnerId eq '${esc}'`);
      const out = [];
      for (const r of rows) {
        let envelope = null;
        try { envelope = JSON.parse(r.ResponsesJson); } catch { /* count it, municipality unknown */ }
        const answer = envelope?.answers?.find((a) => ['municipality', 'seller_municipality'].includes(a.template_id) || ['municipality', 'seller_municipality'].includes(a.id));
        out.push({ survey_id: r.SurveyId, completed_at: r.CompletedAt, municipality: answer?.answer?.label ?? null });
      }
      return { rows: out, missing };
    },

    async loadCampaigns() {
      const { rows, missing } = await readList(CAMPAIGN_LIST, ['Id', 'Title', 'SurveyType', 'Mode']);
      return { missing, rows: rows.map((r) => ({ id: r.Id, title: r.Title, type: r.SurveyType, mode: MODES.includes(r.Mode) ? r.Mode : 'disabled', raw: r.Mode })) };
    },

    /** Writes the mode, then re-reads the row; throws if SharePoint did not keep it. */
    async setCampaignMode(id, mode) {
      if (!MODES.includes(mode)) throw new Error(`Invalid mode: ${mode}`);
      const item = need().getByTitle(CAMPAIGN_LIST).items.getById(id);
      await item.update({ Mode: mode });
      const after = await need().getByTitle(CAMPAIGN_LIST).items.getById(id).select('Mode')();
      if (after.Mode !== mode) throw new Error('SharePoint did not keep the new mode');
      return mode;
    },

    /** Moves every list item of one interview (photos are its attachments) to the site recycle bin. */
    async recycleSurvey(list, ids) {
      for (const id of ids) await need().getByTitle(list).items.getById(id).recycle();
    },

    /** Downloads the photo. If the exact name is not found, looks the item's attachments up by id. */
    async getPhotoBlob(list, id, name, attachmentId) {
      const item = need().getByTitle(list).items.getById(id);
      try {
        return await item.attachmentFiles.getByName(name).getBlob();
      } catch (err) {
        const found = pickAttachment(await item.attachmentFiles(), { name, attachmentId });
        if (!found || found === name) throw err;
        return item.attachmentFiles.getByName(found).getBlob();
      }
    },
  };
}
