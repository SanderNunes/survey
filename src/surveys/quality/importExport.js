// Reads a SharePoint "Export to Excel / CSV" (or a JSON array) of the Luanda
// survey lists into normalised records for indicators.js. In-memory only:
// nothing is uploaded or stored. Rows that cannot be read are LISTED, never
// silently dropped.
import * as XLSX from 'xlsx';

const TYPE_BY_LIST_HINT = [['retail', 'luanda_retail'], ['customer', 'luanda_customer']];

function toIso(v) {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (typeof v === 'number' && v > 20000 && v < 80000) { // Excel serial date
    return new Date(Math.round((v - 25569) * 86400 * 1000)).toISOString();
  }
  if (typeof v === 'string' && v.trim()) {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : new Date(t).toISOString();
  }
  return null;
}

const truthy = (v) => v === true || /^(true|yes|sim|1)$/i.test(String(v ?? ''));

/** @returns {{records: Array, unreadable: Array, conflicts: Array, duplicatesIgnored: number}} */
export function normalizeRows(rows, { defaultType = null } = {}) {
  const records = [];
  const unreadable = [];
  const conflicts = [];
  const seen = new Map();
  let duplicatesIgnored = 0;

  rows.forEach((row, i) => {
    const line = i + 2; // spreadsheet line (header is line 1)
    const surveyId = String(row.SurveyId ?? '').trim();
    if (!surveyId) { unreadable.push({ line, reason: 'sem SurveyId' }); return; }
    let envelope;
    try {
      envelope = JSON.parse(row.ResponsesJson);
      if (!envelope || !Array.isArray(envelope.answers)) throw new Error('shape');
    } catch {
      unreadable.push({ line, survey_id: surveyId, reason: 'ResponsesJson ilegível' });
      return;
    }
    const started = toIso(row.StartedAt);
    const completed = toIso(row.CompletedAt);
    if (!started || !completed) { unreadable.push({ line, survey_id: surveyId, reason: 'datas inválidas' }); return; }
    const hash = String(row.PayloadHash ?? '');
    if (seen.has(surveyId)) {
      if (seen.get(surveyId) !== hash) conflicts.push({ survey_id: surveyId, hashes: [seen.get(surveyId), hash] });
      else duplicatesIgnored += 1;
      return;
    }
    seen.set(surveyId, hash);
    const type = row.SurveyType || envelope.survey_type
      || TYPE_BY_LIST_HINT.find(([h]) => String(defaultType || '').includes(h))?.[1] || defaultType;
    records.push({
      survey_id: surveyId,
      survey_type: type,
      owner_id: String(row.OwnerId ?? ''),
      interviewer: String(row.Interviewer ?? ''),
      started_at: started,
      completed_at: completed,
      payload_hash: hash,
      collected_while_mode_unknown: truthy(row.CollectedModeUnknown),
      campaign_id: row.CampaignId || null,
      envelope,
    });
  });
  return { records, unreadable, conflicts, duplicatesIgnored };
}

/** @param {ArrayBuffer|string} data xlsx/csv bytes or a JSON text */
export function parseExportFile(data, { name = '' } = {}) {
  let rows;
  if (typeof data === 'string' && /^\s*[[{]/.test(data)) {
    const parsed = JSON.parse(data);
    rows = Array.isArray(parsed) ? parsed : parsed.value ?? [];
  } else {
    const wb = XLSX.read(data, { type: typeof data === 'string' ? 'string' : 'array', cellDates: true });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  }
  return normalizeRows(rows, { defaultType: name.toLowerCase() });
}

export function flaggedToWorkbookBytes(items) {
  const ws = XLSX.utils.json_to_sheet(items);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sinalizados');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}
