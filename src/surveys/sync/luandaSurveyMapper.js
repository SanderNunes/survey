// Maps a queued interview (record metadata + decrypted {code,label} envelope)
// to SharePoint item fields, using the schema generated from the config.

import { buildSchema } from './schema.js';

const codeOf = (a) => (a && typeof a === 'object' && 'code' in a ? a.code : a);

function valueForRepeat(entries) {
  const out = {};
  for (const e of entries) {
    const k = e.key ?? e.id;
    if (Array.isArray(e.answer)) out[k] = e.answer.map(codeOf);
    else if (e.answer && typeof e.answer === 'object' && 'code' in e.answer) out[k] = e.answer.code;
    else if (e.type === 'GRID') {
      out[k] = Object.fromEntries(Object.entries(e.answer).map(([f, c]) => [f, codeOf(c)]));
    } else out[k] = e.answer;
  }
  return out;
}

export function toSharePointFields(config, record, envelope, profile) {
  const { columns } = buildSchema(config, profile);
  const byTemplate = new Map();
  for (const e of envelope.answers) {
    const t = e.template_id ?? e.id;
    if (!byTemplate.has(t)) byTemplate.set(t, []);
    byTemplate.get(t).push(e);
  }

  const durationSeconds = Math.max(0, Math.round((Date.parse(record.completed_at) - Date.parse(record.started_at)) / 1000)) || 0;
  const fields = {
    Title: record.survey_id,
    SurveyId: record.survey_id,
    PayloadHash: record.payload_hash,
    SurveyType: record.survey_type,
    SurveyVersion: record.survey_version,
    SchemaVersion: record.schema_version,
    CampaignId: record.campaign_id ?? '',
    OwnerId: record.owner_id,
    Interviewer: record.interviewer ?? '',
    StartedAt: record.started_at,
    CompletedAt: record.completed_at,
    DurationSeconds: durationSeconds,
    CollectedModeUnknown: !!record.collected_while_mode_unknown,
    ResponsesJson: JSON.stringify(envelope),
  };

  for (const col of columns.filter((c) => !c.meta)) {
    const entries = byTemplate.get(col.source);
    if (!entries) continue;
    const repeated = entries.length > 1 || entries[0].key != null;
    const first = entries[0];
    if (col.json) {
      fields[col.name] = JSON.stringify(valueForRepeat(entries));
    } else if (col.part === 'other') {
      const txt = first.other_text;
      if (txt) fields[col.name] = txt;
    } else if (col.part === 'value') {
      if (repeated) continue;
      const a = first.answer;
      fields[col.name] = Array.isArray(a) ? a.map(codeOf) : codeOf(a);
    } else {
      const a = first.answer;
      if (a && a[col.part] !== undefined) fields[col.name] = a[col.part];
    }
  }
  return fields;
}
