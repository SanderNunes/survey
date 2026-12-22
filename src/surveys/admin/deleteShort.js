import { shortInterviews } from './shortInterviews.js';

/** Short interviews that can be deleted, and those held back because their copies differ. */
export function planShortDelete({ records = [], conflicts = [], index = {} }) {
  const differing = new Set(conflicts.map((c) => c.survey_id));
  const short = shortInterviews(records).filter((r) => index[r.survey_id]);
  return { targets: short.filter((r) => !differing.has(r.survey_id)), skipped: short.filter((r) => differing.has(r.survey_id)) };
}

/** Why SharePoint refused: a translation key for the known statuses, else its own message. */
export function errorReason(err) {
  if (err?.status === 401 || err?.status === 403) return { key: 'noPermission' };
  if (err?.status === 404) return { key: 'notFound' };
  if (err?.status === 429) return { key: 'busy' };
  const text = String(err?.message ?? err ?? '').trim();
  return text ? { text: text.length > 200 ? `${text.slice(0, 200)}…` : text } : { key: 'unknown' };
}

/** One at a time; a failure is counted and the rest still run. */
export async function recycleAll(api, targets, index, onProgress = () => {}) {
  let deleted = 0;
  let failed = 0;
  for (const r of targets) {
    const { list, ids } = index[r.survey_id];
    onProgress(r.survey_id, 'deleting');
    try {
      await api.recycleSurvey(list, ids);
      deleted += 1;
      onProgress(r.survey_id, 'deleted');
    } catch (err) {
      failed += 1;
      onProgress(r.survey_id, 'failed', err);
    }
  }
  return { deleted, failed };
}
